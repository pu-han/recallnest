import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analogousEpisodes, findRepeatedPatterns } from '../src/cognitive/abstraction.ts';
test('归纳：重复 episode 按共享标签/类型聚类成模式，支持数阈值生效', () => {
    const records = [
        { id: 'a1', episodeId: 'ep-a', kind: 'procedure', tags: ['部署', '发布'], content: '发布流程' },
        { id: 'b1', episodeId: 'ep-b', kind: 'procedure', tags: ['部署', '发布', '回滚'], content: '发布流程' },
        { id: 'c1', episodeId: 'ep-c', kind: 'procedure', tags: ['部署', '发布'], content: '发布流程' },
        { id: 'd1', episodeId: 'ep-d', kind: 'fact', tags: ['财务'], content: '报销' },
    ];
    const patterns = findRepeatedPatterns(records, { minEpisodes: 3, minSimilarity: 0.5 });
    assert.equal(patterns.length, 1);
    assert.deepEqual(patterns[0]?.tags, ['发布', '部署']);
    assert.equal(patterns[0]?.support, 3);
    assert.deepEqual(patterns[0]?.episodeIds, ['ep-a', 'ep-b', 'ep-c']);
    assert.equal(patterns[0]?.recordIds.length, 3);
    assert.deepEqual(findRepeatedPatterns(records, { minEpisodes: 4, minSimilarity: 0.5 }), []);
    assert.deepEqual(findRepeatedPatterns([{ id: 'x', episodeId: 'e', kind: 'fact', tags: [] }], { minEpisodes: 2 }), []);
});
test('类比检索：按标签/类型相似度找相似 episode，排除自身并排序', () => {
    const records = [
        { id: 'a1', episodeId: 'ep-a', kind: 'procedure', tags: ['部署', '发布'], content: '发布流程' },
        { id: 'b1', episodeId: 'ep-b', kind: 'procedure', tags: ['部署', '发布', '回滚'], content: '发布回滚' },
        { id: 'c1', episodeId: 'ep-c', kind: 'procedure', tags: ['部署'], content: '仅部署' },
        { id: 'd1', episodeId: 'ep-d', kind: 'fact', tags: ['财务'], content: '报销' },
    ];
    const result = analogousEpisodes(records, 'ep-a', { minSimilarity: 0.2, limit: 5 });
    assert.equal(result.some((entry) => entry.episodeId === 'ep-a'), false);
    assert.equal(result[0]?.episodeId, 'ep-b', '更相似的 episode 排在前面');
    assert.ok((result[0]?.similarity ?? 0) > (result[1]?.similarity ?? 0));
    assert.ok(result[0]?.sharedTags.includes('发布'));
    assert.equal(result.some((entry) => entry.episodeId === 'ep-d'), false);
    assert.deepEqual(analogousEpisodes(records, 'missing'), []);
});
