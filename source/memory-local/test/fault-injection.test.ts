import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

function tempDir() {
    return mkdtempSync(join(tmpdir(), 'dsh-fault-'));
}

test('故障注入：向量端点不可达时检索回退词法，不抛错', async () => {
    const dir = tempDir();
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: {
            vector: { enabled: true, endpoint: 'http://127.0.0.1:1/v1/embeddings', model: 'test', dims: 4, timeoutMs: 300, spawn: { enabled: false }, autoBootstrap: 'off' },
        },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '发布前先检查 devcred 凭据' });
        const diagnostics: Record<string, unknown> = {};
        const hits = await svc.search({ text: '发布前检查 凭据', scope: 'global', topK: 5, explain: true, diagnostics } as never);
        assert.ok(hits.length >= 1, '向量不可达时仍应由词法召回');
        assert.equal(diagnostics.vectorUsed, false, '向量通道应被跳过');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('故障注入：JSONL 坏行被容错跳过、修复检查能报出并隔离', async () => {
    const dir = tempDir();
    try {
        const seed = new LocalMemoryService({
            storeDir: dir, scopes: { global: true },
            retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
            cognitive: { arbiter: { enabled: false } },
        });
        await seed.save({ scope: 'global', kind: 'fact', content: '完整记录：部署脚本在 scripts/deploy.sh' });
        seed.flushSync();
        appendFileSync(join(dir, 'global.jsonl'), '{"broken": true\n');
        const loaded = new LocalMemoryService({
            storeDir: dir, scopes: { global: true },
            retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
            cognitive: { arbiter: { enabled: false } },
        });
        try {
            const hits = await loaded.search({ text: '部署脚本 deploy.sh', scope: 'global', topK: 5, touch: false });
            assert.ok(hits.length >= 1, '坏行不应影响其它记录读取与检索');
            const check = loaded.repairStore({ mode: 'check' });
            assert.ok(check.totalBad >= 1, '修复检查应报出坏行');
            const fixed = loaded.repairStore({ mode: 'fix' });
            assert.equal(fixed.fixed, true, '坏行应被隔离到 .bad 文件');
            assert.equal(loaded.repairStore({ mode: 'check' }).totalBad, 0, '隔离后不再有坏行');
        }
        finally {
            loaded.flushSync();
        }
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('故障注入：附件文件被外部删除后读取返回空、记录元数据仍完整', async () => {
    const dir = tempDir();
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nZkAAAAASUVORK5CYII=';
        const saved = await svc.save({
            scope: 'global', kind: 'note', content: '带附件的自检记录',
            attachments: [{ dataUrl: `data:image/png;base64,${png}`, name: 'fault.png', caption: '故障注入附件' }],
        } as never);
        const attachments = (saved as unknown as { attachments?: Array<{ sha256: string }> }).attachments;
        assert.ok(Array.isArray(attachments) && attachments.length === 1);
        const sha = attachments![0]!.sha256;
        assert.ok(svc.readAttachment(sha) !== undefined);
        const files = readdirSync(join(dir, 'attachments'));
        assert.ok(files.length >= 1);
        for (const file of files)
            rmSync(join(dir, 'attachments', file));
        assert.equal(svc.readAttachment(sha), undefined, '文件缺失时读取应返回空而不是抛错');
        const current = svc.store.peek('global')!.records.get(saved.id as string) as unknown as { attachments?: unknown[] };
        assert.equal(current.attachments?.length, 1, '记录里的附件元数据应保持完整');
        writeFileSync(join(dir, 'attachments', '.keep'), '');
        const housekeeping = svc.runHousekeeping();
        assert.ok(housekeeping.attachmentsRemoved >= 0, '维护任务在附件缺失时不应抛错');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
