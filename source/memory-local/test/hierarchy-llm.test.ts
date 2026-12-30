import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

function makeService(dir: string) {
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, bm25: { enabled: false }, fusion: { enabled: false } },
        cognitive: { arbiter: { enabled: false }, hierarchy: { minEpisodesPerDay: 2, minDaysPerTopic: 2, minTopicsPerGlobal: 2 } },
    });
    return svc;
}

async function seed(svc: LocalMemoryService) {
    await svc.save({ scope: 'global', kind: 'note', content: '部署灰度先放 5% 流量观察 30 分钟。' });
    await svc.save({ scope: 'global', kind: 'note', content: '部署脚本放在 scripts/deploy.sh。' });
    await svc.save({ scope: 'global', kind: 'note', content: '回滚步骤写入 docs/rollback.md。' });
}

test('分层摘要：LLM 可用时用云端摘要替换规则摘要', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-hierarchy-llm-'));
    const svc = makeService(dir);
    try {
        await seed(svc);
        let calls = 0;
        svc.setLlmInvoke(async () => {
            calls += 1;
            return 'LLM 摘要：灰度 5% 观察 30 分钟，脚本 scripts/deploy.sh，回滚 docs/rollback.md。';
        });
        const result = await svc.consolidateHierarchy('global');
        assert.ok(result.daily >= 1, '应生成日摘要');
        assert.ok(calls >= 1, '应调用 LLM');
        const summaries = svc.store.peek('global')!.records.values();
        const daily = [...summaries].find((record) => (record.tags ?? []).includes('daily'));
        assert.ok(daily !== undefined);
        assert.match(daily!.content, /灰度 5% 观察 30 分钟/);
        assert.ok(daily!.hierarchyKey?.startsWith('daily:global:'));
        assert.ok((daily!.consolidatedFrom ?? []).length >= 2, '摘要应记录来源记忆');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('分层摘要：LLM 失败时回退规则摘要，仍生成日摘要', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-hierarchy-llm-fallback-'));
    const svc = makeService(dir);
    try {
        await seed(svc);
        svc.setLlmInvoke(async () => {
            throw new Error('llm down');
        });
        const result = await svc.consolidateHierarchy('global');
        assert.ok(result.daily >= 1, 'LLM 失败仍应生成规则摘要');
        const records = [...svc.store.peek('global')!.records.values()];
        const daily = records.find((record) => (record.tags ?? []).includes('daily'));
        assert.ok(daily !== undefined);
        assert.match(daily!.content, /\d{4}-\d{2}-\d{2} · /, '应使用规则摘要的「日期 · 内容」格式');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('分层摘要：关闭 hierarchy.llm 时不调用 LLM', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-hierarchy-llm-off-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, bm25: { enabled: false }, fusion: { enabled: false } },
        cognitive: { arbiter: { enabled: false }, hierarchy: { llm: false, minEpisodesPerDay: 2 } },
    });
    try {
        await seed(svc);
        let calls = 0;
        svc.setLlmInvoke(async () => {
            calls += 1;
            return '不该被用到的摘要';
        });
        const result = await svc.consolidateHierarchy('global');
        assert.ok(result.daily >= 1);
        assert.equal(calls, 0);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
