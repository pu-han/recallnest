import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
const DIMS = 4;
function vectorOf(value: number): Float32Array {
    const v = new Float32Array(DIMS);
    v[0] = value;
    v[1] = 1 - value;
    v[2] = 0.5;
    v[3] = 0.25;
    let norm = 0;
    for (const x of v) norm += x * x;
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < DIMS; i += 1) v[i] = v[i]! / norm;
    return v;
}
test('ANN 索引构建后会落盘，重启可加载', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-annsvc-'));
    const config = {
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, dims: DIMS, ann: { enabled: true, prefer: 'hnswlite', minSize: 1 } } },
    } as never;
    const svc = new LocalMemoryService(config);
    try {
        const saved = await svc.save({ scope: 'global', kind: 'note', content: '向量测试记录' });
        const store = svc.store.scope('global');
        store.appendVector(saved.id, vectorOf(0.9));
        store.records.get(saved.id)!.content;
        await (svc as unknown as { maintainAnnIndexes(): Promise<void> }).maintainAnnIndexes();
        assert.ok(store.vectors.size >= 1);
        const annFile = join(dir, 'global.ann.json');
        assert.ok(existsSync(annFile), 'ANN 快照必须落盘');
        const snapshot = JSON.parse(readFileSync(annFile, 'utf8')) as {
            vectors?: unknown[];
        };
        assert.ok(Array.isArray(snapshot.vectors) && typeof snapshot.vectors[0] === 'string', 'ANN 向量以紧凑字符串落盘');
        svc.flushSync();
        const reopened = new LocalMemoryService(config);
        const loaded = (reopened as unknown as { loadPersistedAnn(scope: string, store: unknown): unknown }).loadPersistedAnn('global', reopened.store.scope('global'));
        assert.ok(loaded !== undefined, '重启后应能从磁盘恢复 ANN');
        const hits = (loaded as { search(vector: Float32Array, k: number): Array<{ id: string }> }).search(vectorOf(0.9), 1);
        assert.equal(hits[0]?.id, saved.id, '恢复后的 ANN 仍能命中最近向量');
        reopened.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('ANN 快照支持 int8 压缩并保持近邻命中', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-ann-int8-'));
    const config = {
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, dims: DIMS, compression: 'int8', ann: { enabled: true, prefer: 'hnswlite', minSize: 1 } } },
    } as never;
    const svc = new LocalMemoryService(config);
    try {
        const saved = await svc.save({ scope: 'global', kind: 'note', content: '压缩 ANN 记录' });
        svc.store.scope('global').appendVector(saved.id, vectorOf(0.9));
        await (svc as unknown as { maintainAnnIndexes(): Promise<void> }).maintainAnnIndexes();
        const annFile = join(dir, 'global.ann.json');
        const snapshot = JSON.parse(readFileSync(annFile, 'utf8')) as {
            vectors?: unknown[];
        };
        assert.ok(Array.isArray(snapshot.vectors) && snapshot.vectors.every((item) => typeof item === 'string'));
        assert.ok((snapshot.vectors[0] as string).startsWith('q1:'), 'int8 开启时 ANN 向量使用 q1 编码');
        svc.flushSync();
        const reopened = new LocalMemoryService(config);
        const loaded = (reopened as unknown as { loadPersistedAnn(scope: string, store: unknown): unknown }).loadPersistedAnn('global', reopened.store.scope('global'));
        assert.ok(loaded !== undefined);
        const hits = (loaded as { search(vector: Float32Array, k: number): Array<{ id: string }> }).search(vectorOf(0.9), 1);
        assert.equal(hits[0]?.id, saved.id);
        reopened.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('新增向量走增量插入，不重建整图', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-anninc-'));
    const config = {
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, dims: DIMS, ann: { enabled: true, prefer: 'hnswlite', minSize: 1 } } },
    } as never;
    const svc = new LocalMemoryService(config);
    try {
        const a = await svc.save({ scope: 'global', kind: 'note', content: '第一条向量记忆' });
        const b = await svc.save({ scope: 'global', kind: 'note', content: '第二条向量记忆' });
        const store = svc.store.scope('global');
        store.appendVector(a.id, vectorOf(0.9));
        store.appendVector(b.id, vectorOf(0.1));
        await (svc as unknown as { maintainAnnIndexes(): Promise<void> }).maintainAnnIndexes();
        const c = await svc.save({ scope: 'global', kind: 'note', content: '第三条向量记忆' });
        store.appendVector(c.id, vectorOf(0.5));
        await (svc as unknown as { maintainAnnIndexes(): Promise<void> }).maintainAnnIndexes();
        const ann = (svc as unknown as { annIndexes: Map<string, { size: number; ids: Set<string> }> }).annIndexes.get('global');
        assert.ok(ann !== undefined);
        assert.equal(ann!.size, 3);
        assert.ok(ann!.ids.has(c.id), '新增记录必须被增量插入索引');
        const hits = ann!.index.search(vectorOf(0.5), 1);
        assert.equal(hits[0]?.id, c.id);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
