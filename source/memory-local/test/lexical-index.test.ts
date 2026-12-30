import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LexicalIndex } from '../src/retrieval/lexical-index.ts';
import { tokenize } from '../src/scoring.ts';
test('倒排索引：标签可命中、更新与删除即时生效、通用词不算内容命中', () => {
    const idx = new LexicalIndex();
    idx.upsert({ id: 'a', content: '项目结论：发布前必须跑 verify:all', tags: ['release'] });
    idx.upsert({ id: 'b', content: '用户偏好：结论直接写进回复' });
    assert.deepEqual(idx.search(['release'], 5).map((h) => h.id), ['a'], '标签应命中');
    assert.deepEqual(idx.search(['release'], 5).length, 1);
    const ratio = idx.lexicalRatio('a', ['结论', 'release']);
    assert.ok(ratio > 0.5 && ratio <= 1, `标签+正文命中率应偏高，实际 ${ratio}`);
    assert.equal(idx.hasContentHit('a', ['release']), true, '标签算命中');
    assert.equal(idx.hasContentHit('b', ['怎么办']), false, '纯功能词不算内容命中');
    idx.upsert({ id: 'a', content: '改成了缓存结论', tags: [] });
    assert.equal(idx.search(['verify'], 5).length, 0, '更新后旧词不再命中');
    assert.equal(idx.search(['缓存'], 5)[0]?.id, 'a');
    idx.remove('a');
    assert.equal(idx.size, 1);
    assert.equal(idx.search(['缓存'], 5).length, 0, '删除后不再命中');
    idx.reconcile([{ id: 'b', content: '用户偏好：结论直接写进回复' }, { id: 'c', content: '新增：审计链可验证' }]);
    assert.equal(idx.size, 2);
    assert.equal(idx.search(['审计'], 5)[0]?.id, 'c');
});
test('倒排索引：reconcile 只重建变化的文档', () => {
    const idx = new LexicalIndex();
    const keep = { id: 'k', content: '稳定内容 alpha' };
    idx.upsert(keep);
    const before = idx.search(['alpha'], 5)[0]?.score ?? 0;
    idx.reconcile([keep, { id: 'n', content: '新内容 beta' }]);
    assert.ok((idx.search(['alpha'], 5)[0]?.score ?? 0) > 0, '未变化的文档仍应命中');
    assert.ok(before > 0);
    assert.equal(idx.search(['beta'], 5)[0]?.id, 'n');
});
test('倒排索引：snapshot/restore 往返后检索与标签邻居一致', () => {
    const idx = new LexicalIndex();
    idx.upsert({ id: 'a', content: '发布前必须跑 verify:all', tags: ['release'] });
    idx.upsert({ id: 'b', content: '审计链可以验证', tags: ['audit'] });
    const snap = JSON.parse(JSON.stringify(idx.snapshot()));
    const restored = new LexicalIndex();
    assert.equal(restored.restore(snap), true);
    assert.equal(restored.size, 2);
    assert.deepEqual(restored.search(['verify'], 5).map((h) => h.id), ['a']);
    assert.deepEqual(restored.byTags(new Set(['audit']), 10), ['b']);
    assert.equal(restored.lexicalRatio('a', ['verify']), idx.lexicalRatio('a', ['verify']));
    assert.equal(new LexicalIndex().restore({ v: 2, docs: [] }), false, '版本不符应拒绝');
});
test('倒排索引：高频词不参与候选生成，稀有词命中不被淹没', () => {
    const idx = new LexicalIndex();
    for (let i = 0; i < 600; i += 1)
        idx.upsert({ id: `c${i}`, content: `公共词 内容 ${i}`, tags: ['common'] });
    idx.upsert({ id: 'rare', content: '公共词 稀有标记', tags: ['common'] });
    const hits = idx.search(['common', ...tokenize('稀有标记')], 5);
    assert.equal(hits[0]?.id, 'rare', '高频词不应把候选扩成全库并淹没稀有命中');
    assert.equal(idx.search(['common'], 5).length, 5, '全部是高频词时仍可检索');
});
