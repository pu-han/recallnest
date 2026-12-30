import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('面板写操作留痕且可按时间读取', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-audit-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        svc.recordPanelAction('panel:create', { scope: 'global', id: 'a1' });
        svc.recordPanelAction('panel:delete', { id: 'a1' });
        const entries = svc.panelAudit(10);
        assert.equal(entries.length, 2);
        assert.deepEqual(entries.map((entry) => entry.action), ['panel:create', 'panel:delete']);
        assert.equal(entries[0]!.detail.id, 'a1');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
