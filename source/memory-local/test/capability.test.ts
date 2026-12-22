import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { resolveCapabilitySnapshot, type CapabilityInputs } from '../src/capability.ts';

const vectorOn = { enabled: true, configured: true, healthy: true, model: 'bge-m3', dims: 1024 };
const llmOn = { available: true, provider: 'host', model: 'current-model', source: 'current' as const };
const rerank = { rerank: { enabled: true, requires: 'llm' as const } };

test('能力快照：三档模式、LLM 单开降级与原因码', () => {
    const base: CapabilityInputs = { vector: vectorOn, llm: llmOn, features: rerank };
    const full = resolveCapabilitySnapshot(base, { now: 100, revision: 3 });
    assert.equal(full.mode, 'full');
    assert.equal(full.label, '全开');
    assert.equal(full.vector.available, true);
    assert.equal(full.llm.enabled, true);
    assert.equal(full.features.rerank?.available, true);
    assert.equal(full.revision, 3);
    assert.equal(full.generatedAt, 100);
    assert.deepEqual(full.issues, []);

    const local = resolveCapabilitySnapshot({ ...base, llm: { ...llmOn, available: false, reason: 'no-model' } });
    assert.equal(local.mode, 'local');
    assert.equal(local.llm.enabled, true);
    assert.equal(local.features.rerank?.available, false);
    assert.equal(local.features.rerank?.reason, 'no-model');
    assert.deepEqual(local.reasons, ['no-model']);
    assert.deepEqual(local.issues.map((issue) => issue.code), ['llm-unavailable']);

    const localWithoutLlmFeature = resolveCapabilitySnapshot({ ...base, llm: { available: false }, features: {} });
    assert.equal(localWithoutLlmFeature.mode, 'local');
    assert.equal(localWithoutLlmFeature.llm.enabled, false);
    assert.deepEqual(localWithoutLlmFeature.reasons, []);

    const minimal = resolveCapabilitySnapshot({ vector: { ...vectorOn, enabled: false }, features: {} });
    assert.equal(minimal.mode, 'minimal');
    assert.equal(minimal.label, '底线');
    assert.equal(minimal.vector.available, false);
    assert.equal(minimal.vector.reason, 'vector-disabled');
    assert.deepEqual(minimal.reasons, ['vector-disabled']);
    assert.deepEqual(minimal.issues, []);

    const warming = resolveCapabilitySnapshot({ vector: { ...vectorOn, healthy: false, warming: true }, features: {} });
    assert.equal(warming.mode, 'minimal');
    assert.equal(warming.vector.reason, 'vector-warming');
    assert.deepEqual(warming.issues.map((issue) => issue.code), ['vector-warming']);

    const llmOnly = resolveCapabilitySnapshot({ vector: { ...vectorOn, configured: false }, llm: llmOn, features: rerank });
    assert.equal(llmOnly.mode, 'llm-only');
    assert.equal(llmOnly.label, 'LLM 单开（降级）');
    assert.equal(llmOnly.vector.available, false);
    assert.equal(llmOnly.features.rerank?.available, true);
    assert.deepEqual(llmOnly.reasons, ['vector-unconfigured']);
    assert.deepEqual(llmOnly.issues.map((issue) => issue.code), ['vector-unconfigured']);
});

test('能力服务：配置/LLM 变化递增 revision、通知订阅者并驱动模式', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-capability-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const initial = svc.capabilities();
        assert.equal(initial.mode, 'minimal');
        assert.equal(initial.features.vectorSearch?.enabled, false);
        assert.equal(initial.features.dualProcess?.available, false);
        assert.equal(initial.features.graphExpansion?.available, true);
        const seen: string[] = [];
        const unsubscribe = svc.subscribeCapabilities((snapshot) => { seen.push(snapshot.mode); });
        svc.setLlmCapabilityProvider(() => ({ available: true, provider: 'host', model: 'm1', source: 'current' }));
        assert.equal(svc.capabilities().llm.available, true);
        assert.equal(svc.capabilities().llm.enabled, false);
        svc.updateInjectSettings({ extract: { enabled: true } });
        const llmOnly = svc.capabilities();
        assert.equal(llmOnly.mode, 'llm-only');
        assert.equal(llmOnly.llm.enabled, true);
        assert.equal(llmOnly.features.extract?.available, true);
        assert.equal(llmOnly.cause, 'settings:inject');
        assert.ok(llmOnly.revision > initial.revision);
        assert.ok(seen.includes('llm-only'));

        svc.embed = {
            kind: 'local',
            isLocalServer: true,
            identity: { model: 'bge-m3', dims: 1024 },
            isHealthy: true,
            embed: async () => null,
            healthCheck: async () => true,
            markUp() { },
            markDown() { },
        } as never;
        svc.cfg.vector.enabled = true;
        svc.cfg.vector.configured = true;
        svc.refreshCapabilities('vector:test');
        const full = svc.capabilities();
        assert.equal(full.mode, 'full');
        assert.equal(full.vector.available, true);
        assert.equal(full.features.vectorSearch?.available, true);
        assert.equal(full.features.dualProcess?.available, true);
        assert.ok(full.revision > llmOnly.revision);

        svc.setLlmCapabilityProvider(() => ({ available: false, reason: 'no-model', source: 'none' }));
        const local = svc.capabilities();
        assert.equal(local.mode, 'local');
        assert.equal(local.features.extract?.available, false);
        assert.equal(local.features.extract?.reason, 'no-model');
        unsubscribe();
        const count = seen.length;
        svc.updateInjectSettings({ extract: { enabled: false } });
        assert.equal(seen.length, count, '取消订阅后不应再收到通知');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('底线模式：向量关闭时检索不调用嵌入，仍返回词法结果', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-capability-minimal-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, dualProcess: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    let embedCalls = 0;
    svc.embed = {
        kind: 'local',
        isLocalServer: true,
        identity: { model: 'bge-m3', dims: 1024 },
        isHealthy: true,
        embed: async () => { embedCalls += 1; return null; },
        healthCheck: async () => true,
        markUp() { },
        markDown() { },
    } as never;
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: 'alpha lexical fallback' });
        const hits = await svc.search({ text: 'alpha', scopes: ['global'], topK: 5 });
        assert.equal(hits.length, 1);
        assert.equal(embedCalls, 0, '向量关闭时绝不能调用嵌入');
        assert.equal(svc.capabilities().mode, 'minimal');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('能力主动探针：健康变化触发重算，TTL 内去重，force 可绕过', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-capability-probe-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    let healthy = false;
    let calls = 0;
    svc.embed = {
        kind: 'local',
        isLocalServer: true,
        identity: { model: 'bge-m3', dims: 1024 },
        get isHealthy() { return healthy; },
        embed: async () => null,
        healthCheck: async () => { calls += 1; healthy = true; return true; },
        markUp() { healthy = true; },
        markDown() { healthy = false; },
    } as never;
    svc.cfg.vector.enabled = true;
    svc.cfg.vector.configured = true;
    try {
        const before = svc.capabilities();
        assert.equal(before.vector.available, false);
        assert.equal(before.vector.reason, 'vector-unhealthy');
        const probed = await svc.probeCapabilities(true);
        assert.equal(calls, 1);
        assert.equal(probed.vector.available, true);
        assert.ok(probed.revision > before.revision);
        await svc.probeCapabilities();
        assert.equal(calls, 1, 'TTL 内不重复探针');
        await svc.probeCapabilities(true);
        assert.equal(calls, 2, 'force 必须绕过 TTL');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('能力熔断：LLM 连续失败后快照降级，成功后恢复', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-capability-circuit-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        svc.setLlmCapabilityProvider(() => ({ available: true, provider: 'host', model: 'm', source: 'current' }));
        svc.updateInjectSettings({ extract: { enabled: true } });
        assert.equal(svc.capabilities().llm.available, true);
        assert.equal(svc.capabilities().mode, 'llm-only');
        svc.noteLlmOutcome('host', 'm', false);
        svc.noteLlmOutcome('host', 'm', false);
        svc.noteLlmOutcome('host', 'm', false);
        const open = svc.capabilities();
        assert.equal(svc.llmCallAllowed('host', 'm'), false);
        assert.equal(open.llm.available, false);
        assert.equal(open.llm.reason, 'llm-circuit-open');
        assert.equal(open.mode, 'minimal');
        assert.equal(open.features.extract?.available, false);
        assert.equal(open.features.extract?.reason, 'llm-circuit-open');
        svc.noteLlmOutcome('host', 'm', true);
        const closed = svc.capabilities();
        assert.equal(closed.llm.available, true);
        assert.equal(closed.llm.reason, undefined);
        assert.equal(closed.mode, 'llm-only');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
