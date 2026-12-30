import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryLedger, verifyLedger } from '../src/ledger.ts';
test('两个 Ledger 实例交替写入时 seq 不冲突、链可校验', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-ledger-'));
    try {
        const a = new MemoryLedger(dir);
        const b = new MemoryLedger(dir);
        for (let i = 0; i < 5; i += 1) {
            a.append('save', `a-${i}`);
            b.append('save', `b-${i}`);
        }
        const rows = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').split('\n').filter((line) => line.trim() !== '');
        const seqs = rows.map((line) => (JSON.parse(line) as { seq: number }).seq);
        assert.deepEqual(seqs, Array.from({ length: seqs.length }, (_, index) => index + 1));
        assert.equal(verifyLedger(join(dir, 'ledger.jsonl')).ok, true);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
