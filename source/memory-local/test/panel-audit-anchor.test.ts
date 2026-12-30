import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PanelAuditLog, PANEL_AUDIT_ANCHOR_FILE_NAME } from '../src/panel-audit.ts';
function newLog(dir: string): PanelAuditLog {
    return new PanelAuditLog(dir);
}
test('锚点：正常链 verifyAnchor 通过，锚点文件记录链头', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit-anchor-ok-'));
    try {
        const log = newLog(dir);
        log.append('panel:create', { id: 'a' });
        log.append('panel:update', { id: 'a' });
        assert.deepEqual(log.verifyAnchor(), { ok: true });
        const anchorFile = join(dir, PANEL_AUDIT_ANCHOR_FILE_NAME);
        assert.equal(existsSync(anchorFile), true);
        const anchor = JSON.parse(readFileSync(anchorFile, 'utf8')) as { seq: number; hash: string };
        assert.equal(anchor.seq, 2);
        const entries = log.list(10);
        assert.equal(anchor.hash, entries[entries.length - 1]!.hash);
        assert.equal(log.verify().ok, true);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('锚点：删除尾部后 verifyAnchor 报截断，旧 verify 仍通过', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit-anchor-trunc-'));
    try {
        const log = newLog(dir);
        for (let i = 0; i < 3; i += 1)
            log.append('panel:create', { id: 'a', i });
        const file = join(dir, 'panel-audit.jsonl');
        const lines = readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '');
        writeFileSync(file, `${lines.slice(0, 2).join('\n')}\n`, 'utf8');
        const anchor = log.verifyAnchor();
        assert.equal(anchor.ok, false);
        assert.ok((anchor.error ?? '').includes('截断'));
        assert.equal(log.verify().ok, true);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('锚点：无锚点文件时 ok（兼容旧数据）', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit-anchor-legacy-'));
    try {
        const log = newLog(dir);
        log.append('panel:create', { id: 'a' });
        rmSync(join(dir, PANEL_AUDIT_ANCHOR_FILE_NAME), { force: true });
        assert.deepEqual(log.verifyAnchor(), { ok: true });
        assert.deepEqual(newLog(dir).verifyAnchor(), { ok: true });
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('锚点：锚点文件损坏时 verifyAnchor 失败', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit-anchor-bad-'));
    try {
        const log = newLog(dir);
        log.append('panel:create', { id: 'a' });
        writeFileSync(join(dir, PANEL_AUDIT_ANCHOR_FILE_NAME), '{bad json', 'utf8');
        const result = log.verifyAnchor();
        assert.equal(result.ok, false);
        assert.ok((result.error ?? '').includes('损坏'));
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
