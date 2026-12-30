import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
import { rankForDigest } from '../src/digest.ts';
function open(dir: string): LocalMemoryService {
    return new LocalMemoryService({
        cognitive: { arbiter: { enabled: false } },
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false }, lexicalPrf: { enabled: false } },
    });
}
test('前瞻记忆：todo 的 dueAt 落盘并在摘要排序里优先', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-prospective-'));
    const svc = open(dir);
    try {
        const soon = Date.now() + 3600000;
        const todo = await svc.save({ scope: 'global', kind: 'todo', content: '一小时后提交实验报告', dueAt: soon, importance: 0.3 });
        assert.equal((todo as any).dueAt, soon);
        const fact = await svc.save({ scope: 'global', kind: 'fact', content: '一条高重要度的普通事实', importance: 1 });
        const records = await svc.list({ scope: 'global', limit: 10 });
        assert.equal((records.find((r) => r.id === todo.id) as any)?.dueAt, soon);
        const ranked = rankForDigest(records, Date.now());
        assert.equal(ranked[0]?.id, todo.id, '临近到期的 todo 应排在普通高重要度事实之前');
        assert.ok(ranked.some((r) => r.id === fact.id));
        svc.flushSync();
        const reopened = open(dir);
        try {
            const again = await reopened.list({ scope: 'global', limit: 10 });
            assert.equal((again.find((r) => r.id === todo.id) as any)?.dueAt, soon, '重启后 dueAt 仍在');
        }
        finally {
            reopened.flushSync();
        }
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('前瞻记忆：越接近到期的 todo 排名越高', () => {
    const now = 1_800_000_000_000;
    const base = {
        scope: 'global',
        kind: 'todo',
        tags: [],
        importance: 0.4,
        createdAt: now,
        updatedAt: now,
        lastAccessedAt: now,
        accessCount: 0,
        content: '待办',
    };
    const overdue = { ...base, id: 'a', content: '已过期', dueAt: now - 60000 };
    const soon = { ...base, id: 'b', content: '一小时内', dueAt: now + 3600000 };
    const later = { ...base, id: 'c', content: '三天后', dueAt: now + 5 * 86400000 };
    const ranked = rankForDigest([later, soon, overdue] as any, now);
    assert.deepEqual(ranked.map((r) => r.id), ['a', 'b', 'c']);
});
test('前瞻记忆：prospectiveRecords 只取临近到期的可见记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-prospective-list-'));
    const svc = open(dir);
    try {
        const now = Date.now();
        const dueSoon = await svc.save({ scope: 'global', kind: 'todo', content: '一小时内到期', dueAt: now + 3600000 });
        const dueFar = await svc.save({ scope: 'global', kind: 'todo', content: '十天后到期', dueAt: now + 10 * 86400000 });
        const candidate = await svc.save({ scope: 'global', kind: 'todo', content: '候选待办', dueAt: now + 3600000, candidate: true });
        const list = svc.prospectiveRecords({ now, horizonMs: 3 * 86400000 });
        assert.equal(list.some((r) => r.id === dueSoon.id), true);
        assert.equal(list.some((r) => r.id === dueFar.id), false, '超出时间窗的不返回');
        assert.equal(list.some((r) => r.id === candidate.id), false, '候选不返回');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
