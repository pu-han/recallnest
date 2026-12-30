import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

function makeService(dir: string) {
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: {
            vector: { enabled: false, autoBootstrap: 'off' },
            llm: { enabled: true, rerankGate: false, queryRewrite: false, rerankTimeoutMs: 300, rerankCooldownMs: 600000 },
        },
        cognitive: { arbiter: { enabled: false } },
    });
    return svc;
}

test('重排超时回退：LLM 超过 rerankTimeoutMs 就放弃重排并返回原排序', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-rerank-speed-'));
    const svc = makeService(dir);
    try {
        await svc.save({ scope: 'global', kind: 'note', content: 'alpha 记忆 高重要度' });
        await svc.save({ scope: 'global', kind: 'note', content: 'alpha 记忆 低重要度' });
        let calls = 0;
        svc.setLlmInvoke(async ({ signal }) => {
            calls += 1;
            return await new Promise<string>((_, reject) => {
                signal.addEventListener('abort', () => reject(new Error('timeout')));
            });
        });
        const diagnostics: Record<string, unknown> = {};
        const startedAt = Date.now();
        const hits = await svc.search({ text: 'alpha 记忆', scope: 'global', topK: 5, explain: true, diagnostics } as never);
        const elapsed = Date.now() - startedAt;
        assert.equal(hits.length, 2);
        assert.equal(calls, 1, '只调用一次 LLM');
        assert.ok(elapsed < 2000, `超时后应快速返回：${elapsed}ms`);
        assert.match(String(diagnostics.rerankReason ?? ''), /invoke-error/);
        assert.equal(diagnostics.rerank, 'none');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('重排冷却：失败后冷却期内不再调用 LLM，诊断给出 llm-cooldown', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-rerank-cooldown-'));
    const svc = makeService(dir);
    try {
        await svc.save({ scope: 'global', kind: 'note', content: 'beta 记忆 第一条' });
        await svc.save({ scope: 'global', kind: 'note', content: 'beta 记忆 第二条' });
        let calls = 0;
        svc.setLlmInvoke(async ({ signal }) => {
            calls += 1;
            return await new Promise<string>((_, reject) => {
                signal.addEventListener('abort', () => reject(new Error('timeout')));
            });
        });
        const first: Record<string, unknown> = {};
        await svc.search({ text: 'beta 记忆', scope: 'global', topK: 5, explain: true, diagnostics: first } as never);
        assert.equal(calls, 1);
        const second: Record<string, unknown> = {};
        const hits = await svc.search({ text: 'beta 记忆', scope: 'global', topK: 5, explain: true, diagnostics: second } as never);
        assert.equal(hits.length, 2);
        assert.equal(calls, 1, '冷却期内不应再次调用 LLM');
        assert.equal(second.rerankReason, 'llm-cooldown');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
