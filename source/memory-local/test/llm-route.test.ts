import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLlmRoute } from '../src/llm-route.ts';

test('LLM 路由：指定模型优先，缺省回退宿主当前模型，无当前模型则不可用', () => {
    const current = () => ({ provider: 'host', model: 'current-model' });
    assert.deepEqual(
        resolveLlmRoute({ mode: 'selected', provider: 'third-party', model: 'model-x' }, current),
        { provider: 'third-party', model: 'model-x', source: 'selected' },
    );
    assert.deepEqual(
        resolveLlmRoute({ mode: 'current', provider: 'ignored', model: 'ignored' }, current),
        { provider: 'host', model: 'current-model', source: 'current' },
    );
    assert.deepEqual(
        resolveLlmRoute({ mode: 'selected', provider: 'third-party', model: '' }, current),
        { provider: 'host', model: 'current-model', source: 'current' },
    );
    assert.equal(resolveLlmRoute({ mode: 'current', provider: '', model: '' }, () => undefined), undefined);
});
