import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerHooks } from 'node:module';
const CORDIS_STUB = 'data:text/javascript,' + encodeURIComponent(`
export class Service { constructor(ctx, name) { this.ctx = ctx; this.name = name } }
`);
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === '@deepseek-ai/cordis')
            return { url: CORDIS_STUB, shortCircuit: true };
        return nextResolve(specifier, context);
    },
});
const { CordisMemoryService } = await import('../src/apply.ts');

function makeCtx(reply: () => string, prompts: string[], streams: Array<Record<string, unknown>> = []): unknown {
    return {
        effect() { },
        inject() { },
        on() { },
        get(name: string) {
            if (name === 'agentDefaultModel')
                return { currentSelection: () => ({ provider: 'test-provider', model: 'test-model' }) };
            if (name !== 'llm')
                return undefined;
            return {
                resolveModelInfo: async () => ({
                    reasoning: {
                        efforts: [{ id: 'off' }, { id: 'low' }, { id: 'high' }, { id: 'max' }],
                    },
                }),
                stream(options: Record<string, unknown>) {
                    streams.push(options);
                    const messages = options.messages as Array<{ content?: Array<{ text?: string }> }> | undefined;
                    const prompt = messages?.[0]?.content?.[0]?.text ?? '';
                    prompts.push(prompt);
                    const text = reply();
                    return (async function* () {
                        yield { type: 'text-delta', text };
                    })();
                },
            };
        },
    };
}

test('LLM 重排接线：未显式配置 retrieval.llm 时默认启用并走 LLM 重排', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-llm-wiring-'));
    let reply = '[]';
    const prompts: string[] = [];
    const streams: Array<Record<string, unknown>> = [];
    const svc = new CordisMemoryService(makeCtx(() => reply, prompts, streams) as never, {
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, llm: { rerankGate: false } },
        cognitive: { arbiter: { enabled: false } },
    } as never);
    try {
        const high = await svc.save({ scope: 'global', kind: 'note', content: 'alpha 记忆 高重要度' });
        const low = await svc.save({ scope: 'global', kind: 'note', content: 'alpha 记忆 低重要度' });
        reply = JSON.stringify([[low.id, 0], [high.id, 1]]);
        const diagnostics: Record<string, unknown> = {};
        const hits = await svc.search({ text: 'alpha 记忆', scope: 'global', explain: true, diagnostics, topK: 5 } as never);
        assert.ok(prompts.length >= 1, '未配置 retrieval.llm 时应默认接线 LLM');
        assert.equal(diagnostics.rerank, 'llm', '检索应走 LLM 重排');
        assert.ok(hits.length >= 2);
        assert.equal(streams[0]?.reasoningEffort, 'off', '辅助调用应选模型支持的最低推理档');
        const before = prompts.length;
        await svc.search({ text: 'alpha 记忆', scope: 'global', topK: 5, rerank: false, rewrite: false } as never);
        assert.equal(prompts.length, before, 'rerank:false 时不应调用 LLM 重排');
    }
    finally {
        svc.flushSync?.();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('LLM 重排接线：显式关闭 retrieval.llm 时不接线', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-llm-wiring-off-'));
    const prompts: string[] = [];
    const svc = new CordisMemoryService(makeCtx(() => '[]', prompts) as never, {
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, llm: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    } as never);
    try {
        await svc.save({ scope: 'global', kind: 'note', content: 'alpha 记忆 一' });
        await svc.save({ scope: 'global', kind: 'note', content: 'alpha 记忆 二' });
        const diagnostics: Record<string, unknown> = {};
        await svc.search({ text: 'alpha 记忆', scope: 'global', explain: true, diagnostics, topK: 5 } as never);
        assert.equal(prompts.length, 0, '显式关闭时不应调用 LLM');
        assert.notEqual(diagnostics.rerank, 'llm');
    }
    finally {
        svc.flushSync?.();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('LLM 重排接线：宿主 finish error 按失败处理并写入诊断', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-llm-wiring-finish-'));
    const ctx = {
        effect() { },
        inject() { },
        on() { },
        get(name: string) {
            if (name === 'agentDefaultModel')
                return { currentSelection: () => ({ provider: 'test-provider', model: 'test-model' }) };
            if (name !== 'llm')
                return undefined;
            return {
                resolveModelInfo: async () => ({ reasoning: { efforts: [{ id: 'low' }] } }),
                stream() {
                    return (async function* () {
                        yield { type: 'text-delta', index: 0, text: '[[1, 0.9]]' };
                        yield { type: 'finish', reason: { kind: 'error', failure: { message: 'boom' } } };
                    })();
                },
            };
        },
    };
    const svc = new CordisMemoryService(ctx as never, {
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, llm: { rerankGate: false } },
        cognitive: { arbiter: { enabled: false } },
    } as never);
    try {
        await svc.save({ scope: 'global', kind: 'note', content: 'alpha 记忆 高重要度' });
        await svc.save({ scope: 'global', kind: 'note', content: 'alpha 记忆 低重要度' });
        const diagnostics: Record<string, unknown> = {};
        const hits = await svc.search({ text: 'alpha 记忆', scope: 'global', explain: true, diagnostics, topK: 5 } as never);
        assert.equal(diagnostics.rerank, 'none');
        assert.match(String(diagnostics.rerankReason ?? ''), /llm-finish:error/);
        assert.ok(hits.length >= 1);
    }
    finally {
        svc.flushSync?.();
        rmSync(dir, { recursive: true, force: true });
    }
});
