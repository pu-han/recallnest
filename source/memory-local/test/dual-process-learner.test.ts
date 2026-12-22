import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendDualProcessObservations, computeDualProcessStats, DUAL_PROCESS_MAX_OBSERVATIONS, normalizeDualProcessObservations } from '../src/retrieval/dual-process-learner.ts';

const now = 1_800_000_000_000;
const fast = (count: number, quality: number) => Array.from({ length: count }, (_, index) => ({ path: 'fast' as const, quality, at: now + index }));
const slow = (count: number, quality: number) => Array.from({ length: count }, (_, index) => ({ path: 'slow' as const, quality, at: now + index }));

test('双过程学习器：样本不足或快通道质量不低时保持基础阈值', () => {
    assert.equal(computeDualProcessStats([], 0.9, now).effectiveMinCoverage, 0.9);
    const few = computeDualProcessStats(fast(7, 1), 0.9, now);
    assert.equal(few.effectiveMinCoverage, 0.9);
    const good = computeDualProcessStats(fast(8, 4), 0.9, now);
    assert.equal(good.effectiveMinCoverage, 0.9);
    assert.equal(good.penalty, 0);
});
test('双过程学习器：快通道质量低于慢通道时按边界收紧阈值，绝不自动放宽', () => {
    const poor = computeDualProcessStats([...fast(8, 1), ...slow(5, 4)], 0.9, now);
    assert.equal(poor.fastSamples, 8);
    assert.equal(poor.slowSamples, 5);
    assert.equal(poor.fastMeanQuality, 1);
    assert.equal(poor.slowMeanQuality, 4);
    assert.equal(poor.effectiveMinCoverage, 1);
    assert.equal(poor.penalty, 0.1);
    const mild = computeDualProcessStats([...fast(8, 2), ...slow(5, 4)], 0.9, now);
    assert.ok(mild.effectiveMinCoverage > 0.9 && mild.effectiveMinCoverage <= 1);
    assert.ok(mild.penalty > 0 && mild.penalty <= 0.1);
    assert.equal(computeDualProcessStats([...fast(8, 4), ...slow(5, 1)], 0.9, now).effectiveMinCoverage, 0.9, '快通道好于慢通道时不能自动降低阈值');
});
test('双过程学习器：过期、非法与超量观察会被裁剪', () => {
    const old = computeDualProcessStats([{ path: 'fast', quality: 1, at: now - 15 * 86400000 }], 0.9, now);
    assert.equal(old.fastSamples, 0);
    const invalid = normalizeDualProcessObservations([
        null,
        { path: 'other', quality: 1, at: now },
        { path: 'fast', quality: 99, at: now },
        { path: 'slow', quality: 'bad', at: now },
        { path: 'fast', quality: 2, at: now + 10 },
    ], now);
    assert.deepEqual(invalid, [
        { path: 'fast', quality: 5, at: now },
        { path: 'slow', quality: 3, at: now },
        { path: 'fast', quality: 2, at: now + 10 },
    ]);
    const over = appendDualProcessObservations([], Array.from({ length: DUAL_PROCESS_MAX_OBSERVATIONS + 20 }, (_, index) => ({
        path: 'fast' as const,
        quality: 3,
        at: now - 100 + index,
    })), now);
    assert.equal(over.length, DUAL_PROCESS_MAX_OBSERVATIONS);
    assert.equal(over[0]!.at, now - 100 + 20);
});
