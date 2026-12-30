import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InjectionState } from '../src/state.ts';
test('同内容不同 updatedAt 仍判为已注入（按内容哈希去重）', () => {
    const state = new InjectionState();
    state.markContent('s1', [{ id: 'm1', updatedAt: 1000, content: '部署脚本在 scripts/deploy.sh' }]);
    const result = state.filterNewContent('s1', [{ id: 'm1', updatedAt: 2000, content: '部署脚本在 scripts/deploy.sh' }]);
    assert.deepEqual(result.deduplicated, ['m1']);
    assert.equal(result.fresh.length, 0);
});
test('内容变化时判为更新，允许重新注入', () => {
    const state = new InjectionState();
    state.markContent('s1', [{ id: 'm1', updatedAt: 1000, content: '部署脚本在 scripts/deploy.sh' }]);
    const result = state.filterNewContent('s1', [{ id: 'm1', updatedAt: 1000, content: '部署脚本已改到 tools/deploy.sh' }]);
    assert.deepEqual(result.updated, ['m1']);
    assert.equal(result.fresh.length, 1);
});
test('空白差异不触发重复注入', () => {
    const state = new InjectionState();
    state.markContent('s1', [{ id: 'm1', updatedAt: 1, content: 'a  b' }]);
    const result = state.filterNewContent('s1', [{ id: 'm1', updatedAt: 2, content: 'a b' }]);
    assert.deepEqual(result.deduplicated, ['m1']);
});
