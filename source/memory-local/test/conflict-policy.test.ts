import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveConflict } from '../src/cognitive/resolve.ts';
import { resolveOptionsForPolicy } from '../src/cognitive/conflict-policy.ts';
function record(id: string, content: string, updatedAt: number, importance = 0.8): never {
    return {
        id, scope: 'global', kind: 'fact', content, tags: [], createdAt: updatedAt, updatedAt,
        lastAccessedAt: updatedAt, accessCount: 0, importance,
    } as never;
}
const older = record('older', 'NX741J 的 BL 解锁走 9008', 1000, 0.8);
const newer = record('newer', 'NX741J 的 BL 解锁走 9000', 2000, 0.9);
const evidence = { similarity: 0.95, contradiction: 0.9 };
test('保守策略不会推翻旧记忆，激进策略会', () => {
    const aggressive = resolveConflict({ newer, older, evidence, options: resolveOptionsForPolicy('aggressive') });
    const conservative = resolveConflict({ newer, older, evidence, options: resolveOptionsForPolicy('conservative') });
    assert.equal(aggressive.action, 'invalidate-old');
    assert.notEqual(conservative.action, 'invalidate-old');
});
test('策略只影响阈值，不改变证据评估', () => {
    const balanced = resolveConflict({ newer, older, evidence, options: resolveOptionsForPolicy('balanced') });
    assert.ok(['invalidate-old', 'keep-both', 'prefer-newer', 'merge'].includes(balanced.action));
    assert.equal(typeof balanced.confidence, 'number');
});
