import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { LocalMemoryService } from '../src/index.ts';
function open(dir: string) {
    return new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
}
test('另一个进程（实例）写入后，本实例在一个刷新窗口内能看到', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-mp-'));
    const a = open(dir);
    const b = open(dir);
    try {
        await a.save({ scope: 'global', kind: 'note', content: '进程 A 写入的记忆' });
        a.flushSync();
        await delay(1200);
        const hits = await b.search({ text: '进程 A 写入', scopes: ['global'] });
        assert.equal(hits.length, 1);
        assert.equal(hits[0]!.record.content, '进程 A 写入的记忆');
    }
    finally {
        a.flushSync();
        b.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('本实例未刷新缓存时写入，不会覆盖另一实例的记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-mp2-'));
    const a = open(dir);
    const b = open(dir);
    try {
        await a.save({ scope: 'global', kind: 'note', content: '先写的一条' });
        a.flushSync();
        await delay(1200);
        await b.save({ scope: 'global', kind: 'note', content: '后写的一条' });
        b.flushSync();
        await delay(1200);
        const records = await a.list({ scope: 'global' });
        const contents = records.map((record) => record.content).sort();
        assert.deepEqual(contents, ['先写的一条', '后写的一条'].sort());
    }
    finally {
        a.flushSync();
        b.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
