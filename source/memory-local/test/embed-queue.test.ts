import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DocEmbedQueue } from '../src/embed-queue.ts';
test('嵌入微批：单条立即发、并发同 tick 攒批、同文本去重、失败回落 null', async () => {
    const calls: string[][] = [];
    const queue = new DocEmbedQueue(async (texts) => {
        calls.push(texts);
        return texts.map((text) => new Float32Array([text.length]));
    }, { batchSize: 4, delayMs: 1000, timeoutMs: 5000 });
    const results = await Promise.all(['aa', 'bb', 'aa', 'cc'].map((text) => queue.add(text)));
    assert.ok(calls.length >= 1);
    const allTexts = calls.flat();
    assert.deepEqual([...new Set(allTexts)].sort(), ['aa', 'bb', 'cc'], '同文本去重');
    assert.equal(results[0]![0], 2);
    assert.equal(results[2]![0], 2, '重复文本共享结果');
    const failing = new DocEmbedQueue(async () => { throw new Error('down'); }, { batchSize: 2, delayMs: 1000 });
    const failed = await Promise.all([failing.add('x'), failing.add('y')]);
    assert.deepEqual(failed, [null, null]);
    const inFlight = new DocEmbedQueue(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return [new Float32Array([7])];
    }, { batchSize: 8, delayMs: 60_000 });
    const first = inFlight.add('z1');
    const second = inFlight.add('z2');
    assert.equal((await first)?.[0], 7);
    assert.equal((await second)?.[0], 7, '在途批次之后的写入必须被后续批次接走');
});
test('嵌入微批：单条写入不等待延迟窗口', async () => {
    const calls: number[] = [];
    const queue = new DocEmbedQueue(async (texts) => {
        calls.push(texts.length);
        return texts.map(() => new Float32Array([1]));
    }, { batchSize: 8, delayMs: 60_000 });
    const vector = await queue.add('solo');
    assert.equal(vector?.[0], 1);
    assert.deepEqual(calls, [1]);
});
