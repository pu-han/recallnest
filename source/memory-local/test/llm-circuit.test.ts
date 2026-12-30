import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LlmCircuitBreaker } from '../src/llm-circuit.ts';

test('LLM 熔断器：连续失败达阈值打开，冷却后允许，成功清除', () => {
    const breaker = new LlmCircuitBreaker(3, 1000);
    assert.equal(breaker.allow('host', 'm', 100), true);
    assert.equal(breaker.failure('host', 'm', 100), false);
    assert.equal(breaker.failure('host', 'm', 101), false);
    assert.equal(breaker.failure('host', 'm', 102), true);
    assert.equal(breaker.allow('host', 'm', 103), false);
    assert.deepEqual(breaker.snapshot('host', 'm', 103), { allowed: false, failures: 3, retryAt: 1102 });
    assert.equal(breaker.allow('host', 'm', 1102), true);
    assert.equal(breaker.failure('host', 'other', 103), false, '不同模型互不影响');
    assert.equal(breaker.success('host', 'm'), true);
    assert.equal(breaker.snapshot('host', 'm', 103).failures, 0);
    assert.equal(breaker.success('host', 'm'), false);
});
