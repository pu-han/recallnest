import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService, type MemoryLocalConfig } from '../src/index.ts';
import { hybridWeights, queryProfile } from '../src/retrieval/expand.ts';

const SCOPE = 'project:/retrieval-p0';

function tempDir() {
    return mkdtempSync(join(tmpdir(), 'dsh-retrieval-p0-'));
}

test('queryProfile:英文自然句偏向量，代码/路径查询仍偏词法', () => {
    const natural = hybridWeights(queryProfile('When did Caroline go to the LGBTQ support group?'));
    assert.ok(natural.lexical < 0.45, `英文自然句应偏向量:${natural.lexical}`);
    assert.ok(natural.vector > natural.lexical);
    const code = hybridWeights(queryProfile('src/retrieval/adapt.ts'));
    assert.ok(code.lexical > 0.75, `路径查询应偏词法:${code.lexical}`);
    const camel = hybridWeights(queryProfile('fetchUserById'));
    assert.ok(camel.lexical > 0.6, `camelCase 查询应偏词法:${camel.lexical}`);
});

test('重排歧义门控：明确第一时跳过 LLM；关闭门控才调用', async () => {
    const dir = tempDir();
    const baseRetrieval = { vector: { enabled: false }, bm25: { enabled: false }, fusion: { enabled: false } };
    const blocked = new LocalMemoryService({
        storeDir: join(dir, 'blocked'),
        scopes: { global: true, project: true },
        retrieval: { ...baseRetrieval, llm: { rerankGate: true, rerankGateTop: 0.01, rerankGateGap: 0 } },
        cognitive: { arbiter: { enabled: false } },
        analysis: { auto: false, autoAdjudicate: false },
    } as MemoryLocalConfig);
    blocked.setProjectScope(SCOPE);
    await createRecords(blocked);
    const calls = { blocked: 0, open: 0 };
    blocked.setLlmInvoke(async ({ prompt }) => {
        calls.blocked += 1;
        return fakeRerankJson(prompt);
    });
    try {
        const off = await blocked.search({ text: '部署端口 8080 生产环境', scopes: [SCOPE], topK: 5, rerank: false, rewrite: false });
        const gated = await blocked.search({ text: '部署端口 8080 生产环境', scopes: [SCOPE], topK: 5, rewrite: false });
        assert.equal(calls.blocked, 0, '门控命中时不应调用 LLM');
        assert.deepEqual(gated.map((h) => h.record.id), off.map((h) => h.record.id));
    }
    finally {
        blocked.flushSync();
    }
    const open = new LocalMemoryService({
        storeDir: join(dir, 'open'),
        scopes: { global: true, project: true },
        retrieval: { ...baseRetrieval, llm: { rerankGate: false } },
        cognitive: { arbiter: { enabled: false } },
        analysis: { auto: false, autoAdjudicate: false },
    } as MemoryLocalConfig);
    open.setProjectScope(SCOPE);
    await createRecords(open);
    open.setLlmInvoke(async ({ prompt }) => {
        calls.open += 1;
        return fakeRerankJson(prompt);
    });
    try {
        const off = await open.search({ text: '部署端口 8080 生产环境', scopes: [SCOPE], topK: 5, rerank: false, rewrite: false });
        const on = await open.search({ text: '部署端口 8080 生产环境', scopes: [SCOPE], topK: 5, rewrite: false });
        assert.ok(calls.open > 0, '关闭门控时调用 LLM 重排');
        assert.deepEqual(new Set(on.map((h) => h.record.id)), new Set(off.map((h) => h.record.id)), '重排不改变 top-K 结果集合');
        assert.notEqual(on[0]?.record.id, off[0]?.record.id, '重排只调整顺序');
    }
    finally {
        open.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('低相关拒答：无实义查询返回空，有实义词/高向量仍命中', async () => {
    const dir = tempDir();
    const server = createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
            let text = '';
            try {
                const parsed = JSON.parse(body) as { input?: string | string[] };
                text = Array.isArray(parsed.input) ? parsed.input.join(' ') : String(parsed.input ?? '');
            }
            catch {
                text = '';
            }
            const vector = new Array<number>(1024).fill(0);
            if (text.includes('量子')) {
                vector[0] = 0.52;
                vector[1] = Math.sqrt(1 - 0.52 * 0.52);
            }
            else if (text.includes('设备')) {
                vector[0] = 0.8;
                vector[1] = 0.6;
            }
            else {
                vector[0] = 1;
            }
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ data: [{ embedding: vector }] }));
        });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr !== null ? addr.port : 0;
    const svc = new LocalMemoryService({
        storeDir: join(dir, 'store'),
        scopes: { global: true, project: true },
        retrieval: { vector: { endpoint: `http://127.0.0.1:${port}/v1/embeddings`, model: 'bge-m3', dims: 1024, timeoutMs: 3000, spawn: { enabled: false } } },
        cognitive: { arbiter: { enabled: false } },
        analysis: { auto: false, autoAdjudicate: false },
    });
    svc.setProjectScope(SCOPE);
    try {
        const rec = await svc.save({ scope: SCOPE, kind: 'fact', content: '部署端口是 8080，生产环境使用' });
        const miss = await svc.search({ text: '量子香蕉规则', scopes: [SCOPE], topK: 5, rerank: false, rewrite: false });
        assert.equal(miss.length, 0, '低词法覆盖且向量相似度不足应拒答');
        const lexical = await svc.search({ text: '部署端口', scopes: [SCOPE], topK: 5 });
        assert.ok(lexical.some((h) => h.record.id === rec.id), '有词法命中照常返回');
        const semantic = await svc.search({ text: '设备', scopes: [SCOPE], topK: 5, rerank: false, rewrite: false });
        assert.ok(semantic.some((h) => h.record.id === rec.id), '无词法但向量足够高时仍返回');
    }
    finally {
        svc.flushSync();
        await new Promise<void>((resolve) => server.close(() => resolve()));
        rmSync(dir, { recursive: true, force: true });
    }
});

async function createRecords(svc: LocalMemoryService): Promise<void> {
    const rows = [
        '部署端口是 8080，生产环境',
        '部署端口是 8081，测试环境',
        '部署脚本使用 npm 发布',
        '端口说明文档已整理',
        '其他无关的记录：天气不错',
        '部署端口 8080 生产环境 核对',
    ];
    for (const content of rows)
        await svc.save({ scope: SCOPE, kind: 'note', content });
}

function fakeRerankJson(prompt: string): string {
    const ids = [...prompt.matchAll(/^\d+\. \[([^\]]+)\]/gm)].map((m) => m[1]!);
    const pairs = ids.map((id, index) => [id, index === 0 ? 0.05 : 0.95 - index * 0.05]);
    return JSON.stringify(pairs);
}
