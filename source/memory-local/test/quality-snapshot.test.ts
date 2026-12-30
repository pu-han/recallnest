import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

test('质量快照：按回放样本计算 Recall/nDCG 并给出综合分', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-quality-snapshot-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '部署流程要求先跑全量测试再发布' });
        await svc.save({ scope: 'global', kind: 'fact', content: '数据库迁移前必须做一次冷备份' });
        const snapshot = await svc.qualitySnapshot({ limit: 2 });
        assert.ok(snapshot !== undefined);
        assert.ok((snapshot?.sampled ?? 0) >= 2, '硬风格至少采到两条样本');
        assert.ok((snapshot?.recallAt5 ?? 0) > 0 && (snapshot?.recallAt5 ?? 0) <= 1);
        assert.ok((snapshot?.ndcgAt10 ?? 0) >= 0 && (snapshot?.ndcgAt10 ?? 0) <= 1);
        assert.ok((snapshot?.mrr ?? 0) > 0 && (snapshot?.mrr ?? 0) <= 1);
        assert.ok(Math.abs((snapshot?.score ?? 0) - ((snapshot?.recallAt5 ?? 0) * 0.5 + (snapshot?.ndcgAt10 ?? 0) * 0.5)) < 1e-9);
        assert.equal(typeof snapshot?.latencyMs, 'number');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
