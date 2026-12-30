import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerHooks } from 'node:module';
const CORDIS_STUB = 'data:text/javascript,' + encodeURIComponent(`export class Service { constructor(ctx, name) { this.ctx = ctx; this.name = name } }`);
const TOOLS_STUB = 'data:text/javascript,' + encodeURIComponent(`export function defineTool(spec) { return spec }`);
const LLM_STUB = 'data:text/javascript,' + encodeURIComponent(`export function createUserMessage(input) { return { role: 'user', content: [{ type: 'text', text: input.text ?? '' }], source: { kind: 'memory' } } }`);
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === '@deepseek-ai/cordis')
            return { url: CORDIS_STUB, shortCircuit: true };
        if (specifier === '@deepseek-ai/dsh-tools')
            return { url: TOOLS_STUB, shortCircuit: true };
        if (specifier === '@deepseek-ai/dsh-llm')
            return { url: LLM_STUB, shortCircuit: true };
        return nextResolve(specifier, context);
    },
});
const { apply } = await import(new URL('../../../packages/recallnest/lib/index.js', import.meta.url).href);
const { memoryTools: builtMemoryTools } = await import(new URL('../../../packages/recallnest/lib/tools/index.js', import.meta.url).href);
const expectedTools = Object.keys(builtMemoryTools({ getService: () => undefined })).sort();
function fakeCtx() {
    const tools = [];
    const routes = [];
    const handlers = new Map();
    const skills = { providers: [], registerProvider(provider) { this.providers.push(provider); } };
    const holder = { memory: undefined };
    const ctx = {
        get(name) {
            if (name === 'memory')
                return holder.memory;
            if (name === 'tools')
                return { register: (tool) => tools.push(tool) };
            if (name === 'webServer')
                return { register: (route) => routes.push(route) };
            if (name === 'skills')
                return skills;
            return undefined;
        },
        get tools() { return { register: (tool) => tools.push(tool) }; },
        get memory() { return holder.memory; },
        inject(_deps, callback) { callback(ctx); },
        effect(fn) { return fn(); },
        plugin(Cls) { holder.memory = new Cls(ctx); },
        on(event, callback) { handlers.set(event, callback); },
        emit() { },
        logger: { warn() { }, info() { } },
    };
    return { ctx, tools, routes, handlers, skills, holder };
}
test('0.109.0：apply 装配四半边：工具、面板路由、注入监听与技能注册', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-assembly-'));
    try {
        const env = fakeCtx();
        apply(env.ctx, { storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } }, inject: { enabled: false } });
        const names = env.tools.map((tool) => tool.name).sort();
        assert.ok(expectedTools.length > 0, '打包后的工具注册表不能为空');
        assert.deepEqual(names, expectedTools, '装配注册的工具必须与动态注册表一致');
        assert.ok(env.holder.memory !== undefined, 'provider 必须注册 memory 服务');
        assert.ok(env.routes.some((route) => route.path === '/memory/api'), '面板路由必须注册');
        assert.ok(env.handlers.size > 0, '注入侧必须挂上 pre-step / event 监听');
        assert.ok(env.skills.providers.length > 0, '随包技能必须注册');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('0.109.0：单半边失败不影响其它半边（part 的隔离语义）', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-assembly-isolation-'));
    try {
        const env = fakeCtx();
        env.ctx.get = (name) => {
            if (name === 'webServer')
                return { register() { throw new Error('webServer 坏了'); } };
            if (name === 'memory')
                return env.holder.memory;
            if (name === 'tools')
                return { register: (tool) => env.tools.push(tool) };
            if (name === 'skills')
                return env.skills;
            return undefined;
        };
        apply(env.ctx, { storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } }, inject: { enabled: false } });
        assert.equal(env.tools.length, expectedTools.length, '面板失败不应影响工具注册');
        assert.ok(env.handlers.size > 0, '面板失败不应影响注入监听');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
