import { noteError } from '../src/errors.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryStore } from '../src/store.ts';
type SaveScope = Parameters<MemoryStore['save']>[0]['scope'];
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
test('flush 写盘失败不抛；增量保留，恢复权限后能补写', { skip: isRoot ? 'root 绕过权限位，无法注入写失败' : false }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-flush-fail-'));
    const scope = 'project:/tmp/dsh-flush-fail' as SaveScope;
    try {
        const warns: string[] = [];
        const store = new MemoryStore(dir, { onWarn: (message) => warns.push(message) });
        store.save({ scope, kind: 'note', content: '写盘失败也要活着' }, { importance: 0.5, source: { origin: 'explicit' } });
        chmodSync(join(dir, 'projects'), 0o555);
        chmodSync(dir, 0o555);
        assert.doesNotThrow(() => store.flush(), 'flush 必须自己兜住写盘错误');
        assert.ok(warns.some((m) => m.includes('flush 失败')), '失败要有 warn，不能静默');
        chmodSync(dir, 0o755);
        chmodSync(join(dir, 'projects'), 0o755);
        store.flush();
        const reloaded = new MemoryStore(dir);
        assert.equal(reloaded.peek(scope)?.records.size, 1, '恢复后增量被补写进磁盘');
        store.close();
        reloaded.close();
    }
    finally {
        try {
            chmodSync(join(dir, 'projects'), 0o755);
        }
        catch (error) { noteError("source/memory-local/test/store-flush-failure.test.ts", error); }
        chmodSync(dir, 0o755);
        rmSync(dir, { recursive: true, force: true });
    }
});
