import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyStructuredOutput, readLlmText } from '../src/llm-output.ts';

const base = {
    provider: 'p',
    model: 'm',
    system: 's',
    messages: [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'hi' }] }],
    maxTokens: 10,
};

test('readLlmText：兼容 text/textDelta，finish error 与异常都归为 llm_failed', async () => {
    const ok = await readLlmText({
        ...base,
        stream: () => (async function* () {
            yield { type: 'text-delta', text: 'A' };
            yield { type: 'text-delta', textDelta: 'B' };
            yield { type: 'finish' };
        })(),
    });
    assert.deepEqual(ok, { ok: true, text: 'AB' });
    const finishError = await readLlmText({
        ...base,
        stream: () => (async function* () {
            yield { type: 'text-delta', text: 'x' };
            yield { type: 'finish', reason: { kind: 'error' } };
        })(),
    });
    assert.equal(finishError.ok, false);
    assert.equal(finishError.reasonCode, 'llm_failed');
    assert.equal(finishError.text, 'x');
    const thrown = await readLlmText({
        ...base,
        stream: () => (async function* () { throw new Error('boom'); })(),
    });
    assert.equal(thrown.reasonCode, 'llm_failed');
});

test('readLlmText：超时与输出上限使用独立原因码', async () => {
    const keepAlive = setTimeout(() => { }, 100);
    let timedOut;
    try {
        timedOut = await readLlmText({
            ...base,
            timeoutMs: 20,
            stream: (options) => (async function* () {
                await new Promise<void>((_, reject) => {
                    if (options.signal.aborted) {
                        reject(new Error('aborted'));
                        return;
                    }
                    options.signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
                });
            })(),
        });
    }
    finally {
        clearTimeout(keepAlive);
    }
    assert.equal(timedOut.ok, false);
    assert.equal(timedOut.reasonCode, 'timeout');
    const tooLarge = await readLlmText({
        ...base,
        maxChars: 5,
        stream: () => (async function* () {
            yield { type: 'text-delta', text: '123456' };
        })(),
    });
    assert.equal(tooLarge.ok, false);
    assert.equal(tooLarge.reasonCode, 'output_too_large');
    assert.equal(tooLarge.text.length, 5);
});

test('classifyStructuredOutput：空、非法 JSON 与合法容器分类', () => {
    assert.equal(classifyStructuredOutput('', 'array').status, 'empty');
    assert.equal(classifyStructuredOutput('不是 JSON', 'array').status, 'invalid');
    assert.deepEqual(classifyStructuredOutput('[]', 'array'), { status: 'valid', count: 0 });
    assert.deepEqual(classifyStructuredOutput('```json\n[{"a":1}]\n```', 'array'), { status: 'valid', count: 1 });
    assert.equal(classifyStructuredOutput('{"changes":[]}', 'object').status, 'valid');
    assert.equal(classifyStructuredOutput('[]', 'object').status, 'invalid');
});
