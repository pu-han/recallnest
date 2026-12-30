import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { LocalMemoryService } from '../src/index.ts';

const DIMS = 4;
const VECTORS: Record<string, number[]> = {
    npm: [1, 0.5, 0, 0],
    pnpm: [1, 0, 0.5, 0],
    other: [0, 0, 0, 1],
};

function vectorFor(text: string): number[] {
    if (text.includes('pnpm'))
        return VECTORS.pnpm!;
    if (text.includes('npm'))
        return VECTORS.npm!;
    return VECTORS.other!;
}

function startEmbedServer(): Promise<{ port: number; close: () => Promise<void> }> {
    const server = createServer((req, res) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk) => chunks.push(chunk as Buffer));
        req.on('end', () => {
            let inputs: string[] = [];
            try {
                const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
                    input?: string[] | string;
                };
                inputs = Array.isArray(body.input) ? body.input : [body.input ?? ''];
            }
            catch { /* 解析失败按空输入处理 */ }
            const data = inputs.map((text) => ({ embedding: vectorFor(text) }));
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ data }));
        });
    });
    return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            resolve({
                port: (server.address() as AddressInfo).port,
                close: () => new Promise<void>((done) => server.close(() => done())),
            });
        });
    });
}

test('LLM 冲突仲裁：规则置信度不足时调 LLM，按 verdict 失效旧记录并清冲突标记', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-conflict-llm-'));
    const embed = await startEmbedServer();
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: {
            vector: {
                enabled: true,
                endpoint: `http://127.0.0.1:${embed.port}/v1/embeddings`,
                model: 'test-embed',
                dims: DIMS,
                timeoutMs: 2000,
            },
        },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        assert.equal(svc.setTunableValue('autoAdjudicate.minConfidence', 0.99).ok, true);
        const calls: Array<{ system: string; prompt: string }> = [];
        svc.setLlmInvoke(async ({ system, prompt }) => {
            calls.push({ system, prompt });
            return JSON.stringify({ action: 'invalidate-old', confidence: 1, reason: '旧构建命令已废弃' });
        });
        const older = await svc.save({ scope: 'global', kind: 'fact', content: '项目使用 npm 构建' });
        const newer = await svc.save({ scope: 'global', kind: 'fact', content: '项目使用 pnpm 构建' });
        await new Promise((resolve) => setTimeout(resolve, 80));
        assert.equal(calls.length, 1, '规则不确定时应触发一次 LLM 仲裁');
        assert.match(calls[0]!.prompt, /npm 构建/);
        assert.match(calls[0]!.prompt, /pnpm 构建/);
        const olderRecord = svc.store.scope('global').records.get(older.id) as {
            validUntil?: number;
            conflictWith?: unknown;
        };
        const newerRecord = svc.store.scope('global').records.get(newer.id) as {
            validUntil?: number;
            conflictWith?: unknown;
        };
        assert.equal(typeof olderRecord?.validUntil, 'number', 'LLM 判定失效后旧记录应写 validUntil');
        assert.equal(olderRecord?.conflictWith, undefined, '旧记录的冲突标记应清掉');
        assert.equal(newerRecord?.conflictWith, undefined, '新记录的冲突标记应清掉');
        const actions = svc.panelAudit(20).filter((entry) => entry.action === 'ai-conflict-arbitration');
        assert.equal(actions.length, 1);
        assert.equal(actions[0]!.detail.action, 'invalidate-old');
        assert.equal(actions[0]!.detail.applied, true);
    }
    finally {
        svc.flushSync();
        await embed.close();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('LLM 冲突仲裁：LLM 返回 keep-both 或置信度不足时不改动记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-conflict-llm-skip-'));
    const embed = await startEmbedServer();
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: {
            vector: {
                enabled: true,
                endpoint: `http://127.0.0.1:${embed.port}/v1/embeddings`,
                model: 'test-embed',
                dims: DIMS,
                timeoutMs: 2000,
            },
        },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        assert.equal(svc.setTunableValue('autoAdjudicate.minConfidence', 0.99).ok, true);
        svc.setLlmInvoke(async () => JSON.stringify({ action: 'keep-both', confidence: 0.99, reason: '两者互补' }));
        const older = await svc.save({ scope: 'global', kind: 'fact', content: '项目使用 npm 构建' });
        const newer = await svc.save({ scope: 'global', kind: 'fact', content: '项目使用 pnpm 构建' });
        await new Promise((resolve) => setTimeout(resolve, 80));
        const olderRecord = svc.store.scope('global').records.get(older.id) as { validUntil?: number };
        const newerRecord = svc.store.scope('global').records.get(newer.id) as { validUntil?: number };
        assert.equal(olderRecord?.validUntil, undefined, 'keep-both 不应失效旧记录');
        assert.equal(newerRecord?.validUntil, undefined);
        const actions = svc.panelAudit(20).filter((entry) => entry.action === 'ai-conflict-arbitration');
        assert.equal(actions.length, 0, 'keep-both 不记裁决动作');
    }
    finally {
        svc.flushSync();
        await embed.close();
        rmSync(dir, { recursive: true, force: true });
    }
});
