import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEDGER_ANCHOR_FILE_NAME, LEDGER_FILE_NAME, MemoryLedger, verifyLedger } from '../src/ledger.ts';
test('账本锚点：删除尾部后无锚点校验通过，带锚点校验必须报截断', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ledger-anchor-'));
    try {
        const ledger = new MemoryLedger(dir);
        ledger.append('save', 'a');
        ledger.append('save', 'b');
        ledger.append('save', 'c');
        const file = join(dir, LEDGER_FILE_NAME);
        const anchor = join(dir, LEDGER_ANCHOR_FILE_NAME);
        assert.equal(verifyLedger(file, anchor).ok, true);
        const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
        writeFileSync(file, `${lines.slice(0, 2).join('\n')}\n`, 'utf8');
        assert.equal(verifyLedger(file).ok, true, '无锚点时截断无法发现（现状）');
        const checked = verifyLedger(file, anchor);
        assert.equal(checked.ok, false);
        assert.match(checked.error ?? '', /截断/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
