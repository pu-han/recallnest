import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
const lines = (file: string): number => readFileSync(file, 'utf8').split('\n').filter(Boolean).length;
test('追加落盘：新增只追加；更新追加版本；垃圾行超过一倍后整写压实', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'store-append-'));
    const file = join(dir, 'global.jsonl');
    try {
        const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } } as never);
        await svc.save({ scope: 'global', kind: 'fact', content: '第一条 追加 记录' } as never);
        await svc.save({ scope: 'global', kind: 'fact', content: '第二条 追加 记录' } as never);
        svc.store.flush();
        assert.equal(lines(file), 2, '新增记录只追加');
        const scopeStore = svc.store.scope('global');
        const first = [...scopeStore.records.values()][0]!;
        for (let i = 0; i < 7; i += 1) {
            scopeStore.insert({ ...first, content: `第一条 追加 记录 v${i}`, updatedAt: Date.now() + i });
            svc.store.flush();
        }
        const ids = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).id as string);
        assert.equal(lines(file), 2, '垃圾行到阈值后整写压实');
        assert.equal(new Set(ids).size, ids.length, '压实后不应有重复 id');
        assert.equal(ids.length, 2);
        const reopened = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } } as never);
        const hits = await reopened.search({ text: '第一条 追加 记录', topK: 3 } as never);
        assert.ok(hits.some((hit) => String(hit.record.content).includes('v6')), 'last-wins 应读到最新版本');
        reopened.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
