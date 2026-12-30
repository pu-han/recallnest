import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EntityIndex } from '../src/retrieval/entity-index.ts';
test('实体索引：hash 对账只对变化的记录重新抽取', () => {
    const idx = new EntityIndex();
    const records = [
        { id: 'a', content: '部署 脚本 A', tags: [] },
        { id: 'b', content: '缓存 结论 B', tags: [] },
    ];
    let calls = 0;
    const extract = (record: { content?: string }) => {
        calls += 1;
        return (record.content ?? '').split(/\s+/u);
    };
    idx.reconcile(records, extract);
    assert.equal(calls, 2);
    idx.reconcile(records, extract);
    assert.equal(calls, 2, '内容没变不应重新抽取');
    idx.reconcile([records[0]!, { id: 'b', content: '缓存 结论 B 更新', tags: [] }], extract);
    assert.equal(calls, 3, '只有变化的 b 重新抽取');
    assert.equal(idx.size, 2);
    assert.deepEqual(idx.neighbors(['部署'], 10), ['a']);
    assert.deepEqual(idx.neighbors(['缓存'], 10), ['b']);
});
test('实体索引：snapshot/restore 后无需重新抽取', () => {
    const idx = new EntityIndex();
    idx.reconcile([{ id: 'a', content: '发布 审计', tags: [] }, { id: 'b', content: '发布 回滚', tags: [] }], (record) => (record.content ?? '').split(/\s+/u));
    const restored = new EntityIndex();
    assert.equal(restored.restore(JSON.parse(JSON.stringify(idx.snapshot()))), true);
    let calls = 0;
    const changed = restored.reconcile([{ id: 'a', content: '发布 审计', tags: [] }, { id: 'b', content: '发布 回滚', tags: [] }], () => { calls += 1; return []; });
    assert.equal(changed, 0);
    assert.equal(calls, 0, '快照命中时不应抽取');
    assert.deepEqual(restored.neighbors(['回滚'], 10), ['b']);
    assert.equal(restored.restore({ v: 9, docs: [] }), false);
});
