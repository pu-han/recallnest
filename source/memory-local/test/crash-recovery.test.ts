import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
const CHILD = `
import { LocalMemoryService } from ${JSON.stringify(resolve(import.meta.dirname, '../src/index.ts'))};
const dir = process.env.MEM_DIR;
const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } });
for (let i = 0; i < 40; i += 1) {
  await svc.save({ scope: 'global', kind: 'fact', content: '崩溃前写入的第 ' + i + ' 条记忆内容' });
  if (i % 5 === 0) svc.flushSync();
}
svc.flushSync();
process.kill(process.pid, 'SIGKILL');
`;
test('进程被 SIGKILL 后，落盘文件仍逐行可解析', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-crash-'));
    try {
        const result = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', CHILD], { encoding: 'utf8', env: { ...process.env, MEM_DIR: dir } });
        assert.notEqual(result.status, 0, '子进程应被信号杀死');
        const file = join(dir, 'global.jsonl');
        assert.ok(existsSync(file), '至少已经 flush 过的数据必须存在');
        const lines = readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '');
        assert.ok(lines.length > 0);
        for (const line of lines) {
            const parsed = JSON.parse(line) as { id?: string; content?: string };
            assert.equal(typeof parsed.id, 'string');
            assert.equal(typeof parsed.content, 'string');
        }
        for (const name of readdirSync(dir)) {
            if (!name.endsWith('.jsonl')) continue;
            for (const line of readFileSync(join(dir, name), 'utf8').split('\n')) {
                if (line.trim() === '') continue;
                assert.doesNotThrow(() => JSON.parse(line), `${name} 存在坏行`);
            }
        }
        const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } });
        const repaired = svc.repairStore({ mode: 'check' });
        assert.equal(repaired.totalBad, 0);
        svc.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
