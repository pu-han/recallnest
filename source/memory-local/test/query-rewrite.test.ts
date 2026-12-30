import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

function open(dir: string): LocalMemoryService {
    return new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
}

test('LLM 查询改写：弱结果时按改写查询重跑并合并，rewrite:false 可关闭', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-query-rewrite-'));
    const svc = open(dir);
    try {
        const saved = await svc.save({ scope: 'global', kind: 'fact', content: 'Kali 容器里配置了 firefox-esr 浏览器' });
        const prompts: string[] = [];
        svc.setLlmInvoke(async ({ prompt }) => {
            prompts.push(prompt);
            return JSON.stringify({ queries: ['firefox-esr 浏览器'] });
        });
        const hits = await svc.search({ text: '那个网页工具怎么装的', scope: 'global', topK: 5 });
        assert.equal(prompts.length, 1, '弱结果应触发一次查询改写');
        assert.match(prompts[0] ?? '', /那个网页工具怎么装的/);
        assert.ok(hits.some((hit) => hit.record.id === saved.id), '改写后的查询应找回记录');
        const without = await svc.search({ text: '那个网页工具怎么装的', scope: 'global', topK: 5, rewrite: false } as never);
        assert.equal(without.some((hit) => hit.record.id === saved.id), false, 'rewrite:false 不应改写');
        const easy = await svc.search({ text: 'firefox-esr 浏览器', scope: 'global', topK: 5 });
        assert.equal(prompts.length, 1, '命中良好时不需要改写');
        assert.ok(easy.some((hit) => hit.record.id === saved.id));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('LLM 查询改写：返回非法内容时忽略，不影响原始结果', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-query-rewrite-bad-'));
    const svc = open(dir);
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '数据库备份只保留最近十四天' });
        svc.setLlmInvoke(async () => '这不是 JSON');
        const hits = await svc.search({ text: '完全不相关的查询词', scope: 'global', topK: 5 });
        assert.equal(Array.isArray(hits), true);
        const strong = await svc.search({ text: '数据库备份 十四天', scope: 'global', topK: 5 });
        assert.ok(strong.length >= 1);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
