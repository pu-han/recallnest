import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('repair check 报告坏行，fix 隔离坏行并保留有效记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-repair-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '第一条有效记忆' });
        await svc.save({ scope: 'global', kind: 'fact', content: '第二条有效记忆' });
        svc.flushSync();
        appendFileSync(join(dir, 'global.jsonl'), '{"broken":\n', 'utf8');
        const check = svc.repairStore({ mode: 'check' });
        assert.equal(check.totalBad, 1);
        assert.equal(check.fixed, false);
        const fix = svc.repairStore({ mode: 'fix' });
        assert.equal(fix.totalBad, 1);
        assert.equal(fix.fixed, true);
        const globalReport = fix.scopes.find((scope) => scope.file.endsWith('global.jsonl'));
        assert.ok(globalReport?.rewritten);
        assert.ok(globalReport?.backupFile !== undefined && existsSync(globalReport.backupFile));
        const lines = readFileSync(join(dir, 'global.jsonl'), 'utf8').split('\n').filter((line) => line.trim() !== '');
        assert.equal(lines.length, 2);
        for (const line of lines) assert.doesNotThrow(() => JSON.parse(line));
        const reloaded = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
        const records = await reloaded.list({ scope: 'global' });
        assert.equal(records.length, 2);
        assert.equal(reloaded.repairStore({ mode: 'check' }).totalBad, 0);
        reloaded.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('repair 校验 ledger 链并给出条数', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-repair-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
    try {
        await svc.save({ scope: 'global', kind: 'note', content: 'ledger 校验用' });
        svc.flushSync();
        const report = svc.repairStore({ mode: 'check' });
        assert.equal(report.ledger.ok, true);
        assert.ok(report.ledger.entries >= 1);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
