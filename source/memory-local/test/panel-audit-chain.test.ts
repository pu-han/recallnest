import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
function newService(dir: string) {
    return new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
}
test('面板审计链：追加后校验通过，篡改任意一行即失败', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit-'));
    const svc = newService(dir);
    try {
        svc.recordPanelAction('panel:create', { id: 'a' });
        svc.recordPanelAction('panel:update', { id: 'a' });
        svc.recordPanelAction('panel:delete', { id: 'a' });
        const report = svc.verifyPanelAudit();
        assert.equal(report.ok, true);
        assert.equal(report.entries, 3);
        assert.equal(report.legacy, 0);
        const file = join(dir, 'panel-audit.jsonl');
        const lines = readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '');
        const second = JSON.parse(lines[1]!);
        second.action = 'panel:tampered';
        lines[1] = JSON.stringify(second);
        writeFileSync(file, `${lines.join('\n')}\n`, 'utf8');
        const tampered = svc.verifyPanelAudit();
        assert.equal(tampered.ok, false);
        assert.ok((tampered.error ?? '').includes('hash'));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('旧格式审计文件会被轮转保留，链从新文件重新开始', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit-legacy-'));
    try {
        writeFileSync(join(dir, 'panel-audit.jsonl'), `${JSON.stringify({ at: 1, action: 'panel:old', detail: {} })}\n`, 'utf8');
        const svc = newService(dir);
        svc.recordPanelAction('panel:create', { id: 'b' });
        assert.equal(existsSync(join(dir, 'panel-audit.jsonl.legacy')), true);
        const report = svc.verifyPanelAudit();
        assert.equal(report.ok, true);
        assert.equal(report.entries, 1);
        assert.equal(report.legacy, 0);
        svc.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('并发追加仍保持链连续（两个服务实例）', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit-mp-'));
    const a = newService(dir);
    const b = newService(dir);
    try {
        for (let i = 0; i < 10; i += 1) {
            a.recordPanelAction('panel:create', { i });
            b.recordPanelAction('panel:update', { i });
        }
        const report = a.verifyPanelAudit();
        assert.equal(report.ok, true);
        assert.equal(report.entries, 20);
        a.flushSync();
        b.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
