import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AssociationStore } from '../src/cognitive/association-store.ts';
import { LocalMemoryService } from '../src/index.ts';
const DAY = 86400000;
test('联想边：Hebbian 强化饱和、时间衰减、持久化与遗忘清理', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-assoc-store-'));
    try {
        const file = join(dir, 'associations.json');
        const store = new AssociationStore(file, { halfLifeDays: 1, eta: 0.5 });
        const now = Date.UTC(2026, 11, 19, 8, 0, 0);
        store.strengthen(['a', 'b', 'c'], 1, now);
        assert.equal(store.weightBetween('a', 'b', now), 0.5);
        assert.equal(store.weightBetween('b', 'c', now), 0.5);
        store.strengthen(['a', 'b'], 1, now);
        assert.equal(store.weightBetween('a', 'b', now), 0.75);
        assert.equal(store.weightBetween('a', 'b', now + DAY), 0.375, '1 个半衰期后减半');
        assert.equal(store.neighbors('a', 5, now).length, 2);
        store.weaken(['a'], 0.5, now);
        assert.equal(store.weightBetween('a', 'b', now), 0.375);
        store.flush(now);
        const reloaded = new AssociationStore(file, { halfLifeDays: 1, eta: 0.5 });
        assert.equal(reloaded.weightBetween('a', 'b', now), 0.375, '落盘/重载后权重保持');
        reloaded.forget(['a']);
        assert.equal(reloaded.neighbors('a', 5, now).length, 0, '遗忘的记录移除关联边');
        assert.equal(reloaded.weightBetween('b', 'c', now), 0.5, '其它边不受影响');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('联想塑性：共激活学习后，只匹配 A 的查询也能通过联想召回 B（并跨重启保持）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-assoc-recall-'));
    const make = () => new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false }, activationField: true },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const svc = make();
        const a = await svc.save({ scope: 'global', kind: 'fact', content: '周一 星图 项目 使用 redis 缓存' });
        const b = await svc.save({ scope: 'global', kind: 'fact', content: '周一 值班负责人 陈默 联系方式见值班表' });
        const before = await svc.search({ text: '星图 redis', scopes: ['global'], topK: 5 });
        assert.equal(before.some((hit) => hit.record.id === b.id), false, '学习前查询只匹配 A');
        for (let i = 0; i < 3; i += 1)
            await svc.search({ text: '周一', scopes: ['global'], topK: 2 });
        const after = await svc.search({ text: '星图 redis', scopes: ['global'], topK: 5 });
        assert.equal(after.some((hit) => hit.record.id === a.id), true);
        assert.equal(after.some((hit) => hit.record.id === b.id), true, '学习后 B 通过联想被召回');
        const bHit = after.find((hit) => hit.record.id === b.id);
        assert.ok((bHit?.activation?.association ?? 0) > 0, '命中带联想激活强度');
        svc.flushSync();
        const reopened = make();
        const persisted = await reopened.search({ text: '星图 redis', scopes: ['global'], topK: 5 });
        assert.equal(persisted.some((hit) => hit.record.id === b.id), true, '联想边跨重启保持');
        reopened.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
