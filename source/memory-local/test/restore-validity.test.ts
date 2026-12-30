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
test('restoreValidity：只有休眠标记的记录也能恢复', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-restore-dormant-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const rec = await svc.save({ scope: 'global', kind: 'fact', content: '休眠中的低价值记录' });
        const scopeStore = svc.store.scope('global');
        const current = scopeStore.records.get(rec.id)! as Record<string, unknown>;
        current.dormantAt = Date.now() - 2000;
        current.dormantReason = 'low-value';
        scopeStore.insert(current as never);
        const before = await svc.search({ text: '休眠中的低价值记录', scope: 'global', topK: 5 });
        assert.equal(before.some((hit) => hit.record.id === rec.id), false, '休眠记录默认不可检索');
        assert.deepEqual(svc.restoreValidity(rec.id), { restored: true });
        const restored = scopeStore.records.get(rec.id) as Record<string, unknown>;
        assert.equal(restored.dormantAt, undefined);
        assert.equal(restored.dormantReason, undefined);
        const after = await svc.search({ text: '休眠中的低价值记录', scope: 'global', topK: 5 });
        assert.ok(after.some((hit) => hit.record.id === rec.id), '恢复后重新可检索');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('restoreValidity：墓碑、隔离、候选、过期、被取代时拒绝并给出原因', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-restore-validity-states-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    const mark = (id: string, fields: Record<string, unknown>): void => {
        const scopeStore = svc.store.scope('global');
        const record = scopeStore.records.get(id)! as Record<string, unknown>;
        Object.assign(record, fields);
        scopeStore.insert(record as never);
    };
    try {
        const tomb = await svc.save({ scope: 'global', kind: 'fact', content: '墓碑状态的记录' });
        mark(tomb.id, { validUntil: Date.now() - 1000 });
        await svc.forget({ id: tomb.id });
        assert.deepEqual(svc.restoreValidity(tomb.id), { restored: false, reason: 'tombstoned' });
        assert.equal((svc.store.scope('global').records.get(tomb.id) as { validUntil?: number }).validUntil !== undefined, true, '失败时不能清掉失效标记');

        const candidate = await svc.save({ scope: 'global', kind: 'fact', content: '候选状态的记录', candidate: true } as never);
        mark(candidate.id, { validUntil: Date.now() - 1000 });
        assert.deepEqual(svc.restoreValidity(candidate.id), { restored: false, reason: 'candidate' });

        const quarantined = await svc.save({ scope: 'global', kind: 'fact', content: '隔离状态的记录' });
        mark(quarantined.id, { validUntil: Date.now() - 1000, quarantinedAt: Date.now() - 1000 });
        assert.deepEqual(svc.restoreValidity(quarantined.id), { restored: false, reason: 'quarantined' });

        const expired = await svc.save({ scope: 'global', kind: 'fact', content: '过期状态的记录' });
        mark(expired.id, { validUntil: Date.now() - 1000, expiredAt: Date.now() - 1000 });
        assert.deepEqual(svc.restoreValidity(expired.id), { restored: false, reason: 'expired' });

        const older = await svc.save({ scope: 'global', kind: 'fact', content: '被取代的旧记录' });
        await svc.save({ scope: 'global', kind: 'fact', content: '取代它的新记录', supersedes: older.id });
        mark(older.id, { validUntil: Date.now() - 1000 });
        assert.deepEqual(svc.restoreValidity(older.id), { restored: false, reason: 'superseded' });
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
