import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
function rec(i: number, content: string) {
    return { id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, scope: 'global', kind: 'fact', content, tags: [], source: { origin: 'explicit' }, createdAt: 1700000000000 + i, updatedAt: 1700000000000 + i, lastAccessedAt: 1700000000000 + i, accessCount: 0, importance: 0.5 };
}
test('快照信任：文件被外部改动后会回退到 hash 对账而不是读旧快照', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'snapshot-trust-'));
    try {
        const lines = Array.from({ length: 600 }, (_, i) => JSON.stringify(rec(i, `结论 ${i}：缓存 与 回滚`)));
        writeFileSync(join(dir, 'global.jsonl'), lines.join('\n') + '\n', 'utf8');
        const svc1 = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } } as never);
        await svc1.search({ text: '缓存', topK: 3 } as never);
        svc1.flushSync();
        assert.ok(existsSync(join(dir, 'global.lex.json.gz')));
        assert.ok(existsSync(join(dir, 'global.entity.json.gz')));
        const changed = lines.slice();
        changed[0] = JSON.stringify(rec(0, '外部改动：唯一标记 zzunique 缓存'));
        writeFileSync(join(dir, 'global.jsonl'), changed.join('\n') + '\n', 'utf8');
        const svc2 = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } } as never);
        const hits = await svc2.search({ text: 'zzunique', topK: 3 } as never);
        assert.equal(hits.length >= 1, true, '外部改动必须被 hash 对账发现');
        const old = await svc2.search({ text: '结论 0', topK: 3 } as never);
        assert.ok(old.every((hit) => !String(hit.record.content).includes('结论 0：')));
        svc2.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('快照信任：未改动时重启直接复用快照', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'snapshot-reuse-'));
    try {
        const lines = Array.from({ length: 600 }, (_, i) => JSON.stringify(rec(i, `部署 ${i}：回滚 脚本`)));
        writeFileSync(join(dir, 'global.jsonl'), lines.join('\n') + '\n', 'utf8');
        const svc1 = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } } as never);
        await svc1.search({ text: '部署', topK: 3 } as never);
        svc1.flushSync();
        const svc2 = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } } as never);
        const hits = await svc2.search({ text: '部署', topK: 3 } as never);
        assert.ok(hits.length > 0);
        svc2.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
