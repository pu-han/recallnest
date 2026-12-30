import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { memoryTools } from '../src/index.ts';
test('apply registers every memoryTools entry (including memory_get)', () => {
    const names = Object.keys(memoryTools({ getService: () => undefined }));
    assert.ok(names.length > 0, '工具注册表不能为空');
    assert.equal(new Set(names).size, names.length, '工具注册表不能有重复名');
    assert.ok(names.every((name) => name.startsWith('memory_')), '工具名必须使用 memory_ 前缀');
    const here = dirname(fileURLToPath(import.meta.url));
    const apply = readFileSync(join(here, '..', 'src', 'apply.ts'), 'utf8');
    for (const name of names) {
        assert.match(apply, new RegExp(`register\\(tools\\.${name}\\b`), `${name} 必须在 apply.ts 里注册`);
    }
});
test('工具参数只用扁平 schema，不使用嵌套 object', () => {
    const tools = memoryTools({ getService: () => undefined });
    for (const [name, tool] of Object.entries(tools)) {
        const text = JSON.stringify(tool.parameters);
        assert.equal(text.includes('"type":"object"'), false, `${name} 不能使用 object 参数`);
        assert.equal(text.includes('"properties"'), false, `${name} 不能使用 properties 参数`);
    }
});
test('memory_save 渲染带一次目标作用域 key，且不再有冗余的第二行', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const apply = readFileSync(join(here, '..', 'src', 'apply.ts'), 'utf8');
    assert.ok(apply.includes('value.scope'), 'head 要用记录实际保存到的 scope key');
    assert.ok(apply.includes('@ ${value.scope}'), '作用域 key 出现在 @ 后');
    assert.equal(apply.includes('保存到的目标作用域 key：'), false, '不能再有第二行重复 key');
    assert.ok(apply.includes('value.supersedes'), 'supersedes 场景必须额外说明修正关系');
});
