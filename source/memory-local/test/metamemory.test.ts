import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimateCoverage } from '../src/retrieval/metamemory.ts';
test('无命中时覆盖度为 0 并给出"可能没记过"提示', () => {
    const coverage = estimateCoverage([], '完全没记过的事情');
    assert.equal(coverage.confidence, 0);
    assert.equal(coverage.covered, false);
    assert.ok((coverage.hint ?? '').includes('可能没记过'));
});
test('强命中且命中数足够时判定已覆盖', () => {
    const coverage = estimateCoverage([0.9, 0.8, 0.7], '部署脚本');
    assert.equal(coverage.covered, true);
    assert.ok(coverage.confidence >= 0.5);
    assert.equal(coverage.hint, undefined);
});
test('弱命中给出覆盖度提示', () => {
    const coverage = estimateCoverage([0.2], '边缘查询');
    assert.equal(coverage.covered, false);
    assert.ok((coverage.hint ?? '').includes('覆盖度'));
    assert.ok(coverage.confidence < 0.5);
});
