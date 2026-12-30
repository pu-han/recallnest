import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('外部 OpenAI 兼容嵌入：面板状态可达，模型标签用实际配置名', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'external-status-'));
    const dims = 8;
    const server = createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
            const parsed = JSON.parse(body || '{}') as { input?: unknown };
            const inputs = Array.isArray(parsed.input) ? parsed.input : [parsed.input];
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ data: inputs.map((_, i) => ({ index: i, embedding: Array.from({ length: dims }, () => 0.1) })) }));
        });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as { port: number };
    try {
        const svc = new LocalMemoryService({
            storeDir: dir,
            scopes: { global: true },
            retrieval: {
                vector: {
                    enabled: true,
                    provider: 'openai',
                    endpoint: `http://127.0.0.1:${address.port}/v1/embeddings`,
                    model: 'Qwen3-Embedding-0.6B',
                    dims,
                    pooling: 'last',
                    autoBootstrap: 'off',
                },
            },
        } as never);
        const status = await svc.embedServerStatus();
        assert.equal(status.mode, 'external');
        assert.equal(status.reachable, true, '外部端点应探测为可达');
        assert.equal(status.model, 'Qwen3-Embedding-0.6B');
        assert.equal(status.modelLabel, 'Qwen3-Embedding-0.6B', '不能用本地预设的 8B 标签');
        svc.flushSync();
    }
    finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        rmSync(dir, { recursive: true, force: true });
    }
});
