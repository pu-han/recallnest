import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

function makeService(dir: string): LocalMemoryService {
    return new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off', autoInstall: { dir: join(dir, 'vector') } }, dualProcess: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
}

test('备份不变量：普通读写、模型切换与核心调参都不会自动创建备份', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-backup-invariant-'));
    const svc = makeService(dir);
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '普通写入不应产生备份' });
        await svc.search({ text: '备份', scope: 'global', topK: 5 });
        svc.setTunableValue('core.shaping.floor', 0.4);
        svc.selectVectorModel({
            custom: { url: 'https://example.com/backup-model.gguf', dims: 4, pooling: 'mean' },
        });
        svc.flushSync();
        assert.equal(existsSync(join(dir, 'backups')), false, '自动流程不能创建 backups');
        const created = svc.createBackup();
        assert.ok(created.name.endsWith('.jsonl.gz'));
        assert.ok(existsSync(join(dir, 'backups')));
        assert.equal(svc.listBackups().length, 1);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('备份不变量：模型切换后恢复仍保留记录与派生字段，不把当前向量身份写回旧值', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-backup-invariant-restore-'));
    const svc = makeService(dir);
    try {
        const source = await svc.save({ scope: 'global', kind: 'fact', content: '恢复源记录' });
        const derived = await svc.save({
            scope: 'global',
            kind: 'fact',
            content: '恢复派生记录',
            derivedFrom: [source.id],
        } as never);
        const backup = svc.createBackup();
        const scope = svc.store.scope('global');
        scope.remove(source.id);
        scope.remove(derived.id);
        svc.flushSync();
        const switched = svc.selectVectorModel({
            custom: { url: 'https://example.com/restore-model.gguf', dims: 4, pooling: 'mean' },
        });
        assert.equal(switched.identityChanged, true);
        const restored = svc.restoreBackup(backup.name);
        assert.equal(restored.imported, 2);
        const after = svc.store.scope('global');
        assert.ok(after.records.has(source.id));
        const restoredDerived = after.records.get(derived.id) as {
            derivedFrom?: string[];
        };
        assert.deepEqual(restoredDerived.derivedFrom, [source.id], '恢复不能丢失派生溯源');
        assert.equal(svc.cfg.vector.dims, 4, '恢复备份不能覆盖当前模型身份');
        assert.equal(svc.cfg.vector.pooling, 'mean');
        assert.equal(svc.listBackups().length, 1, '恢复不应额外创建备份');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
