import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('同内容先写 global，再写 project：project 不重复落盘，返回 global 记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-xscope-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
    try {
        const original = await svc.save({ scope: 'global', kind: 'fact', content: '手机是 nubia Z60 Ultra' });
        const second = await svc.save({ scope: 'project:demo', kind: 'fact', content: '手机是  nubia   Z60 Ultra' });
        assert.equal(second.id, original.id);
        assert.equal(second.scope, 'global');
        assert.equal((await svc.list({ scope: 'project:demo' })).length, 0);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('两个 project 作用域同内容：都落盘，但后者标记 duplicateOf', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-xscope-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
    try {
        const first = await svc.save({ scope: 'project:a', kind: 'note', content: '部署脚本在 scripts/deploy.sh' });
        const second = await svc.save({ scope: 'project:b', kind: 'note', content: '部署脚本在 scripts/deploy.sh' });
        assert.notEqual(second.id, first.id);
        assert.equal(second.scope, 'project:b');
        assert.equal((second as { duplicateOf?: string }).duplicateOf, first.id);
        assert.equal((await svc.list({ scope: 'project:b' })).length, 1);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('不同 kind 的同内容不做跨作用域判重', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-xscope-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '同样的正文' });
        const other = await svc.save({ scope: 'project:c', kind: 'note', content: '同样的正文' });
        assert.equal(other.scope, 'project:c');
        assert.equal((other as { duplicateOf?: string }).duplicateOf, undefined);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
