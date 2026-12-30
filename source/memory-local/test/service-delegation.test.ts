import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const CORDIS_STUB = 'data:text/javascript,' + encodeURIComponent(`
export class Service {
  constructor(ctx, name) { this.ctx = ctx; this.name = name }
}
`);
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === '@deepseek-ai/cordis')
            return { url: CORDIS_STUB, shortCircuit: true };
        return nextResolve(specifier, context);
    },
});
const { CordisMemoryService } = await import('../src/apply.ts');
const { LocalMemoryService } = await import('../src/index.ts');
test('CordisMemoryService 暴露面板所需的审计方法', () => {
    for (const name of ['attachInjectAudit', 'detachInjectAudit', 'injectAudit', 'injectAuditPage', 'injectAuditStats']) {
        assert.equal(typeof (CordisMemoryService.prototype as unknown as Record<string, unknown>)[name], 'function', `ctx.get('memory').${name} 必须存在，否则面板审计不可用`);
    }
});
test('CordisMemoryService 暴露面板语义检索入口', () => {
    const proto = CordisMemoryService.prototype as unknown as Record<string, unknown>;
    assert.equal(typeof proto.searchForPanel, 'function', 'ctx.get(\'memory\').searchForPanel 必须存在');
    assert.equal(typeof proto.search, 'function', '通用检索入口仍然保留');
});
test('CordisMemoryService 暴露归档 / 屏蔽接口', () => {
    const proto = CordisMemoryService.prototype as unknown as Record<string, unknown>;
    for (const name of [
        'archiveScope', 'restoreScope', 'archivedProjectScopes',
        'blocksFor', 'listBlocks', 'sessionBlocks', 'workspaceBlocks',
        'isScopeBlocked', 'isRecordBlocked', 'unblock', 'clearBlocks', 'requestBlock',
    ]) {
        assert.equal(typeof proto[name], 'function', `ctx.get('memory').${name} 必须存在，否则面板的归档 / 屏蔽功能静默失效`);
    }
});
test('CordisMemoryService 暴露记忆钩子接口', () => {
    const proto = CordisMemoryService.prototype as unknown as Record<string, unknown>;
    for (const name of [
        'hookSettings', 'updateHookSettings', 'listHooks', 'getHook', 'saveHook',
        'deleteHook', 'approveHook', 'hookPendingApproval', 'requestHookApproval',
        'runHooks', 'runHookTrial', 'parseForInject',
    ]) {
        assert.equal(typeof proto[name], 'function', `ctx.get('memory').${name} 必须存在，否则记忆钩子静默失效`);
    }
});
test('CordisMemoryService 转发核心记忆块方法', () => {
    const proto = CordisMemoryService.prototype as unknown as Record<string, unknown>;
    for (const name of ['coreBlocks', 'coreGet', 'coreHistory', 'coreSet', 'coreClear']) {
        assert.equal(typeof proto[name], 'function', `ctx.get('memory').${name} 必须存在，否则 memory_core 不可用`);
    }
});
test('CordisMemoryService 转发面板调用的 provider 方法', () => {
    const proto = CordisMemoryService.prototype as unknown as Record<string, unknown>;
    for (const name of ['setEmbeddingProvider', 'selfCheck']) {
        assert.equal(typeof proto[name], 'function', `ctx.get('memory').${name} 必须存在`);
    }
});
test('包装实例自动委托未显式转发的方法（从根上消灭漏转发）', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-delegation-proxy-'));
    const ctx = { effect() { }, get() { return undefined; }, inject() { }, on() { } };
    const svc = new CordisMemoryService(ctx as never, { storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } });
    try {
        const view = svc as unknown as Record<string, unknown>;
        assert.equal(typeof view.supersededIds, 'function', '未显式转发的方法必须自动委托');
        assert.equal(typeof view.coreSet, 'function');
        view.coreSet({ slot: 'goal', content: '委托测试' });
        assert.equal((view.coreGet as (slot: string) => {
            content?: string;
        } | undefined)('goal')?.content, '委托测试');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('CordisMemoryService: LLM 模型选择默认当前模型，指定第三方 provider 后能力快照标记 selected', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-delegation-llm-'));
    const llm = {
        stream: async function* () { },
        listProviders: () => [{ id: 'host', name: 'Host' }, { id: 'third', name: 'Third' }],
    };
    const ctx = {
        effect() { },
        on() { },
        inject() { },
        get(name: string) {
            if (name === 'llm')
                return llm;
            if (name === 'agents')
                return { currentInitiator: () => ({ model: { current: () => ({ provider: 'host', model: 'current-model' }) } }) };
            if (name === 'agentDefaultModel')
                return { currentSelection: () => ({ provider: 'host', model: 'default-model' }) };
            return undefined;
        },
    };
    const svc = new CordisMemoryService(ctx as never, {
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
    });
    try {
        const base = svc.capabilities();
        assert.equal(base.llm.available, true);
        assert.equal(base.llm.provider, 'host');
        assert.equal(base.llm.model, 'current-model');
        assert.equal(base.llm.source, 'current');
        assert.equal(base.llm.enabled, true);
        svc.updateInjectSettings({
            extract: { enabled: true },
            llm: { mode: 'selected', provider: 'third', model: 'model-x' },
        });
        const selected = svc.capabilities();
        assert.equal(selected.mode, 'llm-only');
        assert.equal(selected.llm.source, 'selected');
        assert.equal(selected.llm.provider, 'third');
        assert.equal(selected.llm.model, 'model-x');
        assert.equal(selected.features.extract?.available, true);
        svc.updateInjectSettings({ llm: { mode: 'selected', provider: 'missing', model: 'm' } });
        const missing = svc.capabilities();
        assert.equal(missing.llm.available, false);
        assert.equal(missing.llm.reason, 'provider-unavailable');
        assert.equal(missing.llm.source, 'selected');
        assert.equal(missing.mode, 'minimal');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('CordisMemoryService: llmCatalog 列出 provider/model、当前模型与有效路由', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-delegation-catalog-'));
    const ctx = {
        effect() { },
        on() { },
        inject() { },
        get(name: string) {
            if (name === 'llm') {
                return {
                    stream: async function* () { },
                    listProviders: () => [
                        { id: 'host', name: 'Host', apiKey: 'provider-secret' },
                        { id: 'third', name: 'Third', apiKey: 'provider-secret' },
                    ],
                    listModels: async (provider: string) => provider === 'host'
                        ? [{ id: 'm1', name: 'M1', apiKey: 'model-secret' }]
                        : [{ id: 'm2', name: 'M2', description: 'third-party', apiKey: 'model-secret' }],
                };
            }
            if (name === 'agents')
                return { currentInitiator: () => ({ model: { current: () => ({ provider: 'host', model: 'm1' }) } }) };
            if (name === 'agentDefaultModel')
                return { currentSelection: () => ({ provider: 'host', model: 'm1' }) };
            return undefined;
        },
    };
    const svc = new CordisMemoryService(ctx as never, {
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
    });
    try {
        svc.updateInjectSettings({ llm: { mode: 'selected', provider: 'third', model: 'm2' } });
        const catalog = await svc.llmCatalog();
        assert.equal(catalog.available, true);
        assert.deepEqual(catalog.providers, [{ id: 'host', name: 'Host' }, { id: 'third', name: 'Third' }]);
        assert.deepEqual(catalog.models.host, [{ id: 'm1', name: 'M1' }]);
        assert.deepEqual(catalog.models.third, [{ id: 'm2', name: 'M2', description: 'third-party' }]);
        assert.deepEqual(catalog.current, { provider: 'host', model: 'm1' });
        assert.deepEqual(catalog.active, { provider: 'third', model: 'm2', source: 'selected' });
        assert.deepEqual(catalog.selection, { mode: 'selected', provider: 'third', model: 'm2' });
        assert.deepEqual(catalog.errors, []);
        assert.equal(JSON.stringify(catalog).includes('secret'), false, '目录接口不能泄露凭据字段');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('CordisMemoryService: 指定模型不在宿主目录时能力快照降级为 model-unavailable', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-delegation-model-check-'));
    const ctx = {
        effect() { },
        on() { },
        inject() { },
        get(name: string) {
            if (name === 'llm') {
                return {
                    stream: async function* () { },
                    listProviders: () => [{ id: 'third', name: 'Third' }],
                    listModels: async (provider: string) => provider === 'third' ? [{ id: 'm2', name: 'M2' }] : [],
                };
            }
            if (name === 'agents')
                return { currentInitiator: () => ({ model: { current: () => ({ provider: 'host', model: 'm1' }) } }) };
            if (name === 'agentDefaultModel')
                return { currentSelection: () => ({ provider: 'host', model: 'm1' }) };
            return undefined;
        },
    };
    const svc = new CordisMemoryService(ctx as never, {
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
    });
    try {
        svc.updateInjectSettings({
            extract: { enabled: true },
            llm: { mode: 'selected', provider: 'third', model: 'missing' },
        });
        await new Promise((resolve) => setTimeout(resolve, 20));
        const bad = svc.capabilities();
        assert.equal(bad.llm.available, false);
        assert.equal(bad.llm.reason, 'model-unavailable');
        assert.equal(bad.mode, 'minimal');
        assert.equal(bad.features.extract?.available, false);
        assert.equal(bad.features.extract?.reason, 'model-unavailable');
        svc.updateInjectSettings({ llm: { mode: 'selected', provider: 'third', model: 'm2' } });
        await new Promise((resolve) => setTimeout(resolve, 20));
        const good = svc.capabilities();
        assert.equal(good.llm.available, true);
        assert.equal(good.llm.reason, undefined);
        assert.equal(good.llm.source, 'selected');
        assert.equal(good.llm.model, 'm2');
        assert.equal(good.mode, 'llm-only');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('CordisMemoryService: 指定模型不可用时重排不调用宿主 LLM', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-delegation-rerank-guard-'));
    let streamCalls = 0;
    const candidateIds: string[] = [];
    const ctx = {
        effect() { },
        on() { },
        inject() { },
        get(name: string) {
            if (name === 'llm') {
                return {
                    stream: async function* () {
                        streamCalls += 1;
                        yield {
                            type: 'text-delta',
                            text: JSON.stringify(candidateIds.map((id, index) => [id, index === 0 ? 0 : 1])),
                        };
                    },
                    listProviders: () => [{ id: 'host', name: 'Host' }, { id: 'third', name: 'Third' }],
                    listModels: async (provider: string) => provider === 'host' ? [{ id: 'm1', name: 'M1' }] : [],
                };
            }
            if (name === 'agents')
                return { currentInitiator: () => ({ model: { current: () => ({ provider: 'host', model: 'm1' }) } }) };
            if (name === 'agentDefaultModel')
                return { currentSelection: () => ({ provider: 'host', model: 'm1' }) };
            return undefined;
        },
    };
    const svc = new CordisMemoryService(ctx as never, {
        storeDir: dir,
        scopes: { global: true },
        retrieval: {
            vector: { enabled: false, autoBootstrap: 'off' },
            dualProcess: { enabled: false },
            llm: { enabled: true, rerankGate: false },
        },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const first = await svc.save({ scope: 'global', kind: 'fact', content: 'alpha beta one' });
        const second = await svc.save({ scope: 'global', kind: 'fact', content: 'alpha beta two' });
        candidateIds.push(first.id, second.id);
        const hits = await svc.search({ text: 'alpha', scopes: ['global'], topK: 5, explain: true });
        assert.ok(streamCalls > 0, '当前模型可用时重排会访问宿主 LLM');
        assert.equal(hits[0]?.trace?.reranked, true, '重排应读取宿主 text 文本块');
        svc.updateInjectSettings({ llm: { mode: 'selected', provider: 'third', model: 'missing' } });
        await new Promise((resolve) => setTimeout(resolve, 20));
        const before = streamCalls;
        const blocked = await svc.search({ text: 'beta', scopes: ['global'], topK: 5, explain: true });
        assert.equal(streamCalls, before, '指定模型不可用时不得调用宿主 LLM');
        assert.notEqual(blocked[0]?.trace?.reranked, true, '跳过重排时不得标记已重排');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('契约：工具 / 面板调用的服务方法必须在包装层显式转发', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = join(import.meta.dirname, '..', '..', '..');
    const sources = [
        'source/tool-memory/src/index.ts',
        'source/memory-panel/lib/index.js',
        'source/memory-inject/src/apply.ts',
    ];
    const called = new Set<string>();
    for (const file of sources) {
        let text = '';
        try {
            text = readFileSync(join(root, file), 'utf8');
        }
        catch {
            continue;
        }
        for (const match of text.matchAll(/(?:service|memory)\.([a-zA-Z][a-zA-Z0-9_]*)\s*\(/g))
            called.add(match[1]!);
    }
    const provider = LocalMemoryService.prototype as unknown as Record<string, unknown>;
    const wrapper = CordisMemoryService.prototype as unknown as Record<string, unknown>;
    const missing: string[] = [];
    for (const name of called) {
        if (typeof provider[name] !== 'function')
            continue;
        if (typeof wrapper[name] !== 'function')
            missing.push(name);
    }
    assert.deepEqual(missing, [], `以下服务方法被工具/面板调用，但包装层没有显式转发：${missing.join(', ')}`);
});
