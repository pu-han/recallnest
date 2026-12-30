import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

test('模型切换：清空旧向量、更新向量身份、排队重建并保留派生字段', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-model-switch-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off', autoInstall: { dir: join(dir, 'vector') } }, dualProcess: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const source = await svc.save({ scope: 'global', kind: 'fact', content: 'source memory' });
        const derived = await svc.save({
            scope: 'global',
            kind: 'fact',
            content: 'derived memory',
            derivedFrom: [source.id],
        } as never);
        const scopeStore = svc.store.scope('global');
        scopeStore.appendVector(source.id, Float32Array.from([1, 0, 0]));
        scopeStore.appendVector(derived.id, Float32Array.from([0, 1, 0]));
        const beforeModel = svc.cfg.vector.model;
        const result = svc.selectVectorModel({
            custom: { url: 'https://example.com/other-model.gguf', dims: 4, pooling: 'mean' },
        });
        assert.equal(result.ok, true);
        assert.equal(result.identityChanged, true);
        assert.equal(result.dims, 4);
        assert.equal(result.cleared, 2);
        assert.equal(svc.cfg.vector.dims, 4);
        assert.notEqual(svc.cfg.vector.model, beforeModel);
        const after = svc.store.scope('global');
        assert.equal(after.vectors.size, 0, '旧模型的向量必须失效');
        assert.ok(after.embedPending.has(source.id));
        assert.ok(after.embedPending.has(derived.id));
        const persistedDerived = after.records.get(derived.id) as {
            derivedFrom?: string[];
        };
        assert.deepEqual(persistedDerived.derivedFrom, [source.id], '模型切换不能破坏派生溯源');
        const audit = svc.panelAudit(20).find((entry) => entry.action === 'vector:identity-change');
        assert.ok(audit, '模型切换要写入审计');
        assert.equal(audit.detail.clearedRecords, 2);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('模型切换：新模型可用后自动按新身份重建向量', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-model-switch-rebuild-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off', autoInstall: { dir: join(dir, 'vector') } }, dualProcess: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const record = await svc.save({ scope: 'global', kind: 'fact', content: 'rebuild after switch' });
        let embedCalls = 0;
        const fake = {
            kind: 'openai',
            isLocalServer: false,
            identity: { model: 'new-model', dims: 4 },
            isHealthy: true,
            async embed(texts: string[]) {
                embedCalls += 1;
                return texts.map(() => Float32Array.from([1, 2, 3, 4]));
            },
            async embedBatch(texts: string[]) {
                embedCalls += 1;
                return texts.map(() => Float32Array.from([1, 2, 3, 4]));
            },
            async healthCheck() { return true; },
            markUp() { },
            markDown() { },
        };
        (svc as unknown as { createEmbed: () => unknown }).createEmbed = () => fake;
        svc.cfg.vector.provider = 'openai';
        svc.cfg.vector.enabled = true;
        svc.cfg.vector.configured = true;
        const result = svc.selectVectorModel({
            custom: { url: 'https://example.com/new-model.gguf', dims: 4, pooling: 'mean' },
        });
        assert.equal(result.identityChanged, true);
        for (let i = 0; i < 30 && svc.store.scope('global').vectors.size === 0; i += 1)
            await new Promise((resolve) => setTimeout(resolve, 10));
        const after = svc.store.scope('global');
        assert.equal(after.vectors.size, 1, '切换后应自动重建');
        assert.equal(after.vectors.get(record.id)?.length, 4);
        assert.ok(embedCalls > 0);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
