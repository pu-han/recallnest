import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('钉住的记录不会被 per-scope 容量淘汰', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-pin-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } }, limits: { maxRecordsPerScope: 2 }, cognitive: { merge: { enabled: false }, conflict: { enabled: false }, consolidation: { enabled: false } } } as never);
    try {
        const a = await svc.save({ scope: 'global', kind: 'note', content: '最弱的一条记忆' });
        await svc.save({ scope: 'global', kind: 'note', content: '普通记忆一' });
        await svc.save({ scope: 'global', kind: 'note', content: '普通记忆二' });
        svc.pinRecord(a.id, true);
        svc.runHousekeeping({});
        const remaining = [...svc.store.scope('global').records.values()];
        assert.ok(remaining.some((record) => record.id === a.id), '钉住的记录必须保留');
        assert.equal(remaining.length, 2);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('全局容量上限会淘汰未钉住的最弱记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-cap-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } }, limits: { maxRecordsTotal: 3, maxRecordsPerScope: 100 }, cognitive: { merge: { enabled: false }, conflict: { enabled: false }, consolidation: { enabled: false } } } as never);
    try {
        const pinned = await svc.save({ scope: 'global', kind: 'note', content: '钉住的长期约定' });
        svc.pinRecord(pinned.id, true);
        for (let i = 0; i < 5; i += 1)
            await svc.save({ scope: 'global', kind: 'note', content: `第 ${i} 条关于"模块${i}"的独立部署说明"`, importance: 0.2 });
        svc.runHousekeeping({});
        const remaining = [...svc.store.scope('global').records.values()];
        assert.equal(remaining.length, 4, '钉住记录不占淘汰名额：3 条未钉住 + 1 条钉住');
        assert.ok(remaining.some((record) => record.id === pinned.id));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
