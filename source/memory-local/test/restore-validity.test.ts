import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

test('restoreValidity：清除自动失效与冲突标记，记录重新可检索', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-restore-validity-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const rec = await svc.save({ scope: 'global', kind: 'fact', content: '服务端口是 9090' });
        const scopeStore = svc.store.scope('global');
        const current = scopeStore.records.get(rec.id)! as Record<string, unknown>;
        current.validUntil = Date.now() - 1000;
        current.conflictWith = ['other-id'];
        current.conflictConfidence = 0.8;
        current.dormantAt = Date.now() - 2000;
        scopeStore.insert(current as never);
        const before = await svc.search({ text: '服务端口', scope: 'global', topK: 5 });
        assert.equal(before.some((hit) => hit.record.id === rec.id), false, '失效记录默认不可检索');
        assert.deepEqual(svc.restoreValidity(rec.id), { restored: true });
        const restored = scopeStore.records.get(rec.id) as Record<string, unknown>;
        assert.equal(restored.validUntil, undefined);
        assert.equal(restored.conflictWith, undefined);
        assert.equal(restored.conflictConfidence, undefined);
        assert.equal(restored.dormantAt, undefined);
        assert.equal(typeof restored.restoredAt, 'number');
        const after = await svc.search({ text: '服务端口', scope: 'global', topK: 5 });
        assert.ok(after.some((hit) => hit.record.id === rec.id), '恢复后重新可见');
        assert.deepEqual(svc.restoreValidity(rec.id), { restored: false, reason: 'not-invalidated' });
        assert.equal(svc.restoreValidity('missing-id').reason, 'not-found');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
