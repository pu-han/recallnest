import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HnswLiteIndex } from '../src/ann/hnsw-lite.ts';
test('HNSW-lite 可序列化并原样恢复（搜索结果一致）', () => {
    const index = new HnswLiteIndex({ dims: 4, M: 8, efConstruction: 32, efSearch: 16, seed: 7 });
    const vectors = [
        { id: 'a', vector: new Float32Array([1, 0, 0, 0]) },
        { id: 'b', vector: new Float32Array([0, 1, 0, 0]) },
        { id: 'c', vector: new Float32Array([0.9, 0.1, 0, 0]) },
    ];
    index.build(vectors);
    const before = index.search(new Float32Array([1, 0, 0, 0]), 2);
    const restored = HnswLiteIndex.fromJSON(index.toJSON(), { dims: 4, M: 8, efConstruction: 32, efSearch: 16, seed: 7 });
    const after = restored.search(new Float32Array([1, 0, 0, 0]), 2);
    assert.deepEqual(after.map((hit) => hit.id), before.map((hit) => hit.id));
    assert.equal(restored.size, index.size);
});
