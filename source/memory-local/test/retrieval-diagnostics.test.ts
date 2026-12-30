import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('无向量后端时诊断如实报告 lexical 模式', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-diag-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
    try {
        await svc.save({ scope: 'global', kind: 'note', content: '部署脚本在 scripts/deploy.sh' });
        await svc.search({ text: '部署脚本', scopes: ['global'] });
        const diag = svc.retrievalDiagnostics();
        assert.equal(diag.vectorEnabled, false);
        assert.equal(diag.mode, 'lexical');
        assert.equal(diag.warming, false);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
