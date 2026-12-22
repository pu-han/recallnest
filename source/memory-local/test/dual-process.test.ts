import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService, resolveConfig } from '../src/index.ts';

test('双过程配置：默认开启，可显式关闭', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-dual-cfg-'));
    try {
        const config = resolveConfig({ storeDir: join(dir, 'store') });
        assert.equal(config.dualProcess.enabled, true);
        assert.equal(config.dualProcess.minCoverage, 0.9);
        assert.equal(config.dualProcess.adaptive, true);
        const off = resolveConfig({ storeDir: join(dir, 'store2'), retrieval: { dualProcess: { enabled: false } } });
        assert.equal(off.dualProcess.enabled, false);
        const fixed = resolveConfig({ storeDir: join(dir, 'store3'), retrieval: { dualProcess: { adaptive: false } } });
        assert.equal(fixed.dualProcess.adaptive, false);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('双过程自适应：快通道反馈质量低会收紧阈值并持久化', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-dual-adaptive-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: {
            vector: { enabled: false, dims: 4, autoBootstrap: 'off' },
            dualProcess: { enabled: true, minCoverage: 0.9, minCandidates: 1, adaptive: true },
        },
        cognitive: { arbiter: { enabled: false } },
    } as never);
    try {
        const mutable = svc.cfg as unknown as {
            vector: { enabled: boolean; configured: boolean; dims: number };
        };
        mutable.vector.enabled = true;
        mutable.vector.configured = true;
        mutable.vector.dims = 4;
        svc.embed.embed = async () => [new Float32Array([1, 0, 0, 0])];
        const rec = await svc.save({ scope: 'global', kind: 'fact', content: 'alpha beta gamma delta' });
        for (let i = 0; i < 8; i++) {
            const hits = await svc.search({ text: 'alpha beta gamma', scopes: ['global'], topK: 5 });
            assert.equal(hits[0]?.fastPath, true, '反馈前的快通道必须仍然生效');
            svc.recordOutcome([rec.id], 1);
        }
        const stats = svc.dualProcessStats();
        assert.equal(stats.fastSamples, 8);
        assert.equal(stats.effectiveMinCoverage, 1);
        assert.ok(stats.effectiveMinCoverage > stats.baseMinCoverage);
        svc.flushSync();
        const reloaded = new LocalMemoryService({
            storeDir: dir,
            scopes: { global: true },
            retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
            cognitive: { arbiter: { enabled: false } },
        } as never);
        const persisted = reloaded.dualProcessStats();
        assert.equal(persisted.fastSamples, 8);
        assert.equal(persisted.effectiveMinCoverage, 1);
        reloaded.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('双过程检索：高词法覆盖走快通道不调用嵌入，弱命中升级到向量慢通道', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-dual-fast-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, dims: 4, autoBootstrap: 'off' }, dualProcess: { enabled: true, minCoverage: 0.9, minCandidates: 1 } },
        cognitive: { arbiter: { enabled: false } },
    } as never);
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: 'alpha beta gamma delta' });
        const mutable = svc.cfg as unknown as {
            vector: { enabled: boolean; configured: boolean; dims: number };
            dualProcess: { enabled: boolean };
        };
        mutable.vector.enabled = true;
        mutable.vector.configured = true;
        mutable.vector.dims = 4;
        let embedCalls = 0;
        svc.embed.embed = async () => {
            embedCalls += 1;
            return [new Float32Array([1, 0, 0, 0])];
        };
        const fast = await svc.search({ text: 'alpha beta gamma', scopes: ['global'], topK: 5 });
        assert.equal(embedCalls, 0, '高覆盖快通道不应调用查询嵌入');
        assert.equal(fast[0]?.fastPath, true);
        const slow = await svc.search({ text: 'omega psi chi', scopes: ['global'], topK: 5 });
        assert.equal(embedCalls, 1, '弱命中必须进入慢通道');
        assert.equal(slow[0]?.fastPath, undefined);
        mutable.dualProcess.enabled = false;
        embedCalls = 0;
        const disabled = await svc.search({ text: 'alpha beta gamma', scopes: ['global'], topK: 5 });
        assert.equal(embedCalls, 1, '关闭双过程后不走快通道');
        assert.equal(disabled[0]?.fastPath, undefined);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
