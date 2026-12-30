import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryGetResultIds, memoryGetRequestsContent, toolCallDescription } from '../src/signals.ts';
test('memory_get 的纯文本渲染结果不会被当成 JSON 报错', () => {
    const event = {
        data: {
            message: {
                content: [{ type: 'text', text: '[0.812] abcdef12 (全局/fact) 部署脚本在 scripts/deploy.sh' }],
            },
        },
    };
    assert.deepEqual(memoryGetResultIds(event), []);
});
test('memory_get 的 JSON 结果仍能解析出 records', () => {
    const event = {
        data: {
            message: {
                content: [{ type: 'text', text: JSON.stringify({ records: [{ id: 'aaaa1111' }, { id: 'bbbb2222' }] }) }],
            },
        },
    };
    assert.deepEqual(memoryGetResultIds(event), ['aaaa1111', 'bbbb2222']);
});
test('工具参数解析：坏 JSON 静默返回 undefined / false', () => {
    assert.equal(toolCallDescription('{bad json'), undefined);
    assert.equal(memoryGetRequestsContent('[oops'), false);
    assert.equal(memoryGetRequestsContent('{"fields":["content"]}'), true);
});
import { failureSignal, textTagSignal } from '../src/signals.ts';
test('401/403 只有在真正的 HTTP 状态语义下才分类', () => {
    const port = failureSignal('bash', 'E_BAD', 'listen tcp 127.0.0.1:4010: bind: address already in use');
    assert.equal(port?.errorClass, 'TOOL_FAILED', '端口 4010 不能当成凭据错误');
    const id = failureSignal('bash', 'E_BAD', 'records 14031 not found');
    assert.equal(id?.errorClass, 'TOOL_FAILED', '14031 不能当成权限错误');
    const real = failureSignal('bash', 'E_401', 'HTTP 401 Unauthorized: invalid token');
    assert.equal(real?.errorClass, 'MISSING_CREDENTIAL');
    const forbidden = failureSignal('bash', 'E_403', 'HTTP 403 Forbidden for user');
    assert.equal(forbidden?.errorClass, 'PERMISSION_DENIED');
});
test('中文别名命中时用命中片段而不是头部', () => {
    const filler = `背景铺垫。${'与主题无关的铺垫文字。'.repeat(10)}`;
    const signal = textTagSignal(`${filler}我们这次发布走的是 npm publish。`, { tags: ['release'] });
    assert.ok(signal !== undefined);
    assert.ok(signal!.query.includes('发布'), `查询应包含命中的「发布」：${signal!.query.slice(0, 60)}`);
});
test('memoryGetResultIds：兼容被截断/重排的 JSON 片段，且不误扫正文里的 id', () => {
    const id = 'abcdef12-3456-7890-abcd-ef1234567890';
    const event = (text: string) => ({ data: { message: { role: 'tool', content: [{ type: 'text', text }] } } });
    assert.deepEqual(memoryGetResultIds(event(`{"records":[{"id":"${id}","content":"x"}]}`)), [id]);
    assert.deepEqual(memoryGetResultIds(event(`{"id":"${id}","kind":"fact"}`)), [id], '截断片段仍能取到 id');
    assert.deepEqual(memoryGetResultIds(event(`[${id}] (全局/fact)\n正文`)), [id], '纯文本行格式仍兼容');
    assert.deepEqual(memoryGetResultIds(event(`正文里提到其他记录的 id 不应被当作结果：see ${id}`)), [], '不误扫正文');
    assert.deepEqual(memoryGetResultIds(event('没有 id 的纯文本')), []);
});
