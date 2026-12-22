import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGuardedLlmStream } from '../src/llm-stream.ts';

test('guarded LLM stream：熔断打开时直接拒绝，不调用宿主 stream', async () => {
    let calls = 0;
    const stream = createGuardedLlmStream(
        () => ({ llmCallAllowed: () => false, noteLlmOutcome: () => { } }),
        () => ({ stream: () => { calls += 1; return (async function* () { })(); } }),
    );
    await assert.rejects(async () => {
        for await (const _ of stream({ provider: 'p', model: 'm' })) { /* consume */ }
    }, /llm_circuit_open/);
    assert.equal(calls, 0);
});

test('guarded LLM stream：成功与异常分别回写成功/失败结果', async () => {
    const outcomes: Array<{ provider: string; model: string; ok: boolean }> = [];
    const memory = {
        llmCallAllowed: () => true,
        noteLlmOutcome: (provider: string, model: string, ok: boolean) => { outcomes.push({ provider, model, ok }); },
    };
    const success = createGuardedLlmStream(
        () => memory,
        () => ({ stream: () => (async function* () { yield { type: 'text-delta', textDelta: 'ok' }; })() }),
    );
    const chunks: unknown[] = [];
    for await (const chunk of success({ provider: 'p', model: 'm' }))
        chunks.push(chunk);
    assert.equal(chunks.length, 1);
    assert.deepEqual(outcomes, [{ provider: 'p', model: 'm', ok: true }]);

    const failing = createGuardedLlmStream(
        () => memory,
        () => ({ stream: () => (async function* () { throw new Error('boom'); })() }),
    );
    await assert.rejects(async () => {
        for await (const _ of failing({ provider: 'p', model: 'm2' })) { /* consume */ }
    }, /boom/);
    assert.deepEqual(outcomes.at(-1), { provider: 'p', model: 'm2', ok: false });
});
