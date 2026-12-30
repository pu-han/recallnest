import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MemoryStore } from '../src/store.ts';
const dirs: string[] = [];
function freshDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-mem-multi-'));
    dirs.push(dir);
    return dir;
}
process.on('exit', () => {
    for (const d of dirs.splice(0))
        rmSync(d, { recursive: true, force: true });
});
function saveContent(store: MemoryStore, scope: string, content: string): string {
    const { record } = store.save({ scope, kind: 'note', content } as Parameters<MemoryStore['save']>[0], { importance: 0.5, source: { origin: 'explicit' as const } });
    return record.id;
}
function jsonlPath(dir: string, _scope: string): string {
    return join(dir, 'global.jsonl');
}
test('two instances interleaved writes keep every record (issue #3 repro)', () => {
    const dir = freshDir();
    const a = new MemoryStore(dir);
    const b = new MemoryStore(dir);
    for (let i = 0; i < 24; i++)
        saveContent(a, 'global', `A 的第 ${i} 条记忆`);
    a.flush();
    assert.equal(readFileSync(jsonlPath(dir, 'global'), 'utf8').trim().split('\n').length, 24);
    for (let i = 0; i < 12; i++)
        saveContent(b, 'global', `B 的第 ${i} 条记忆`);
    b.flush();
    const lines = readFileSync(jsonlPath(dir, 'global'), 'utf8').trim().split('\n');
    assert.equal(lines.length, 36, '两侧的写入都必须还在磁盘上');
    const reopened = new MemoryStore(dir, { refreshTtlMs: 0 });
    reopened.loadAll(['global']);
    assert.equal(reopened.scope('global').records.size, 36);
});
test('a flush does not resurrect records another instance deleted', () => {
    const dir = freshDir();
    const a = new MemoryStore(dir);
    const idA = saveContent(a, 'global', 'A 要删的记忆');
    saveContent(a, 'global', 'A 要留的记忆');
    a.flush();
    const b = new MemoryStore(dir, { refreshTtlMs: 1 });
    assert.equal(b.scope('global').records.size, 2, 'B 应看到 A 写过的两条');
    b.scope('global').remove(idA);
    b.flush();
    const reopened = new MemoryStore(dir, { refreshTtlMs: 0 });
    reopened.loadAll(['global']);
    assert.equal(reopened.scope('global').records.size, 1, '被删的那条不能被 A 的旧快照带回来');
    assert.equal([...reopened.scope('global').records.values()][0]!.content, 'A 要留的记忆');
});
test('read path notices records another instance just wrote', async () => {
    const dir = freshDir();
    const a = new MemoryStore(dir, { refreshTtlMs: 1 });
    saveContent(a, 'global', 'A 早期的一条');
    a.flush();
    assert.equal(a.scope('global').records.size, 1, 'precondition');
    const b = new MemoryStore(dir, { refreshTtlMs: 0 });
    saveContent(b, 'global', 'B 后写的一条');
    b.flush();
    await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(a.scope('global').records.size, 2, 'A 不重启也要看见 B 写的记录');
    saveContent(a, 'global', 'A 又写的一条');
    a.flush();
    const reopened = new MemoryStore(dir, { refreshTtlMs: 0 });
    reopened.loadAll(['global']);
    assert.equal(reopened.scope('global').records.size, 3);
});
test('four real child processes writing one scope lose nothing', () => {
    const dir = freshDir();
    const here = dirname(fileURLToPath(import.meta.url));
    const storeUrl = pathToFileURL(join(here, '..', 'src', 'store.ts')).href;
    const writer = join(dir, 'writer.mjs');
    writeFileSync(writer, `import { MemoryStore } from ${JSON.stringify(storeUrl)}\n` +
        `const [, , dir, tag, count] = process.argv\n` +
        `const store = new MemoryStore(dir)\n` +
        `for (let i = 0; i < Number(count); i++) {\n` +
        `  store.save({ scope: 'global', kind: 'note', content: tag + ' 的第 ' + i + ' 条' }, { importance: 0.5, source: { origin: 'explicit' } })\n` +
        `}\n` +
        `store.close()\n` +
        `process.exit(0)\n`, 'utf8');
    const children = 4;
    const perChild = 20;
    const runs = Array.from({ length: children }, (_, i) => spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', writer, dir, `child${i}`, String(perChild)], { encoding: 'utf8', timeout: 60000 }));
    for (const [i, run] of runs.entries()) {
        assert.equal(run.status, 0, `child ${i} failed: ${run.stderr}`);
    }
    const reopened = new MemoryStore(dir, { refreshTtlMs: 0 });
    reopened.loadAll(['global']);
    assert.equal(reopened.scope('global').records.size, children * perChild, '真并发下一条都不许丢');
    const leftovers = readdirSync(dir).filter((f) => f.endsWith('.lock') || f.endsWith('.tmp'));
    assert.deepEqual(leftovers, [], 'flush 完不该留锁文件或 tmp');
    assert.equal(existsSync(join(dir, 'global.jsonl.tmp')), false);
});
