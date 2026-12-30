import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nZkAAAAASUVORK5CYII=';
const PNG_BYTES = Buffer.from(PNG_BASE64, 'base64');
const PNG_SHA = createHash('sha256').update(PNG_BYTES).digest('hex');

function makeService(dir: string) {
    return new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
        analysis: { auto: false, autoAdjudicate: false },
    });
}

test('多模态附件：dataUrl 保存落盘、元数据入记录、caption 可检索', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-attach-'));
    const svc = makeService(dir);
    try {
        const saved = await svc.save({
            scope: 'global',
            kind: 'fact',
            content: '猫的照片和疫苗记录',
            attachments: [{
                dataUrl: `data:image/png;base64,${PNG_BASE64}`,
                name: 'cat.png',
                caption: '绝育证明与疫苗记录照片',
            }],
        } as never);
        const attachments = (saved as { attachments?: Array<{ sha256: string; mime: string; bytes: number; name?: string; caption?: string }> }).attachments;
        assert.equal(attachments?.length, 1);
        assert.equal(attachments?.[0]?.sha256, PNG_SHA);
        assert.equal(attachments?.[0]?.mime, 'image/png');
        assert.equal(attachments?.[0]?.bytes, PNG_BYTES.length);
        assert.equal(attachments?.[0]?.caption, '绝育证明与疫苗记录照片');
        const blob = join(dir, 'attachments', `${PNG_SHA}.png`);
        assert.ok(existsSync(blob), '附件文件应落盘到 attachments/<sha>.png');
        assert.deepEqual(readFileSync(blob), PNG_BYTES);
        const hits = await svc.search({ text: '绝育证明', scopes: ['global'], topK: 3 });
        assert.ok(hits.some((hit) => hit.record.id === saved.id), 'caption 应进入词法检索');
        const found = svc.readAttachment(PNG_SHA);
        assert.equal(found?.mime, 'image/png');
        assert.deepEqual(Buffer.from(found?.bytes ?? []), PNG_BYTES);
        assert.equal(svc.readAttachment('not-a-sha'), undefined);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('多模态附件：本地文件路径保存、同图去重、非法类型拒绝', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-attach-path-'));
    const svc = makeService(dir);
    try {
        const file = join(dir, 'local.png');
        writeFileSync(file, PNG_BYTES);
        const saved = await svc.save({
            scope: 'global',
            kind: 'note',
            content: '从本地路径添加的图片',
            attachments: [{ path: file, caption: '本地图片' }],
        } as never);
        const attachments = (saved as { attachments?: Array<{ sha256: string }> }).attachments;
        assert.equal(attachments?.[0]?.sha256, PNG_SHA);
        assert.equal(svc.readAttachment(PNG_SHA)?.name, `${PNG_SHA}.png`);
        await assert.rejects(() => svc.save({
            scope: 'global',
            kind: 'note',
            content: '不支持的附件',
            attachments: [{ dataUrl: `data:text/plain;base64,${Buffer.from('hello').toString('base64')}` }],
        } as never), /只支持图片/);
        await assert.rejects(() => svc.save({
            scope: 'global',
            kind: 'note',
            content: '缺少附件内容',
            attachments: [{ caption: '空' }],
        } as never), /path 或 dataUrl/);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('多模态附件：无引用文件由维护回收', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-attach-gc-'));
    const svc = makeService(dir);
    try {
        const saved = await svc.save({
            scope: 'global',
            kind: 'note',
            content: '将被删除的图片记录',
            attachments: [{ dataUrl: `data:image/png;base64,${PNG_BASE64}`, caption: '待清理' }],
        } as never);
        const blob = join(dir, 'attachments', `${PNG_SHA}.png`);
        assert.ok(existsSync(blob));
        svc.store.scope('global').remove(saved.id);
        const report = svc.runHousekeeping();
        assert.equal(report.attachmentsRemoved, 1, '无引用附件应被回收');
        assert.equal(existsSync(blob), false);
        const kept = await svc.save({
            scope: 'global',
            kind: 'note',
            content: '保留的图片记录',
            attachments: [{ dataUrl: `data:image/png;base64,${PNG_BASE64}` }],
        } as never);
        assert.ok(kept.id);
        const again = svc.runHousekeeping();
        assert.equal(again.attachmentsRemoved, 0);
        assert.ok(existsSync(blob), '仍被记录引用的附件不能删');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
