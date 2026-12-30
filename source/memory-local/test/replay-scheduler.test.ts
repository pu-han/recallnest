import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replayPriority, selectReplayBatch } from '../src/cognitive/replay-scheduler.ts';
const now = Date.UTC(2026, 11, 19, 8, 0, 0);
test('回放调度：优先级包含 utility/不稳定/冲突/新鲜度/重要性，且冲突与陈旧可拉开差距', () => {
    const base = { id: 'base', content: '项目使用本地缓存', kind: 'fact', importance: 0.8, createdAt: now, accessCount: 0 };
    const plain = replayPriority(base, { now });
    assert.ok(plain.utility > 0 && plain.utility <= 1);
    assert.ok(plain.instability >= 0 && plain.instability <= 1);
    assert.equal(plain.conflictSignal, 0);
    const conflicted = replayPriority({ ...base, conflictWith: ['x', 'y', 'z'] }, { now });
    assert.ok(conflicted.conflictSignal > 0.5);
    assert.ok(conflicted.score > plain.score, '冲突记忆优先回放');
    const old = replayPriority({ ...base, createdAt: now - 60 * 86400000, updatedAt: now - 60 * 86400000 }, { now });
    assert.ok(old.recency < plain.recency && old.score < plain.score, '陈旧记忆新鲜度更低');
    const important = replayPriority({ ...base, importance: 1 }, { now });
    assert.ok(important.score > plain.score);
    const noConflictBoost = replayPriority({ ...base, conflictWith: ['x'] }, { now, weights: { conflict: 0 } });
    assert.equal(noConflictBoost.score, replayPriority({ ...base, importance: 0.8 }, { now, weights: { conflict: 0 } }).score, '关闭冲突权重后同配置分数一致');
});
test('回放调度：按分数排序并截断 batch，limit 0 返回空', () => {
    const records = [
        { id: 'low', content: '普通记录', kind: 'fact', importance: 0.2, createdAt: now },
        { id: 'high', content: '重要冲突记录', kind: 'fact', importance: 0.9, createdAt: now, conflictWith: ['a'] },
        { id: 'mid', content: '中等记录', kind: 'fact', importance: 0.5, createdAt: now - 10 * 86400000 },
    ];
    const batch = selectReplayBatch(records, { now, limit: 2 });
    assert.equal(batch.length, 2);
    assert.equal(batch[0].record.id, 'high');
    assert.ok(batch[0].priority.score >= batch[1].priority.score);
    assert.deepEqual(selectReplayBatch(records, { now, limit: 0 }), []);
});
