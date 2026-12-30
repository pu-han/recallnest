import { test } from 'node:test';
import assert from 'node:assert/strict';
import { noteError, errorStats, resetErrorStats } from '../src/errors.ts';
test('noteError 计数并按 op 聚合', () => {
    resetErrorStats();
    noteError('op-a', new Error('boom'));
    noteError('op-a', 'plain');
    noteError('op-b', new Error('other'));
    const snapshot = errorStats();
    assert.equal(snapshot.total, 3);
    const byOp = new Map(snapshot.ops.map((item) => [item.op, item]));
    assert.equal(byOp.get('op-a')?.count, 2);
    assert.match(byOp.get('op-a')?.lastMessage ?? '', /plain/);
    assert.equal(byOp.get('op-b')?.count, 1);
    resetErrorStats();
});
test('noteError 永不抛，包含不可序列化对象', () => {
    resetErrorStats();
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    assert.doesNotThrow(() => noteError('op-circular', circular));
    assert.equal(errorStats().total, 1);
    resetErrorStats();
});
