import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { verifyLedger } from '../src/ledger.ts';
const LEDGER_PATH = resolve(import.meta.dirname, '../src/ledger.ts');
const CHILD = `
import { MemoryLedger } from ${JSON.stringify(LEDGER_PATH)};
const dir = process.env.MEM_DIR;
const tag = process.env.MEM_TAG;
const ledger = new MemoryLedger(dir);
for (let i = 0; i < 25; i += 1) ledger.append('save', tag + '-' + i);
`;
function runChild(dir: string, tag: string): Promise<number> {
    return new Promise((resolveExit) => {
        const child = spawn(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', CHILD], {
            env: { ...process.env, MEM_DIR: dir, MEM_TAG: tag },
            stdio: 'ignore',
        });
        child.on('exit', (code) => resolveExit(code ?? 1));
    });
}
test('两个真实进程并发写 ledger：seq 连续且链可校验', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-ledger-mp-'));
    try {
        const [a, b] = await Promise.all([runChild(dir, 'a'), runChild(dir, 'b')]);
        assert.equal(a, 0);
        assert.equal(b, 0);
        const rows = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter((line) => line.trim() !== '');
        assert.equal(rows.length, 50);
        const seqs = rows.map((line) => (JSON.parse(line) as { seq: number }).seq);
        assert.deepEqual(seqs, Array.from({ length: 50 }, (_, index) => index + 1));
        assert.equal(verifyLedger(join(dir, 'ledger.jsonl')).ok, true);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
