import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CORE_TUNING_FILE, CORE_TUNABLE_SPECS, TUNE_REGISTRY, getAtPath, getTunableSpec, validateTunableValue } from '../src/tunables.ts';
import { defaultInjectSettings, normalizeInjectSettings } from '../src/inject-settings.ts';
import { LocalMemoryService, resolveConfig } from '../src/index.ts';

function primitiveLeaves(value: unknown, prefix = ''): string[] {
    if (value === null || typeof value !== 'object')
        return prefix === '' ? [] : [prefix];
    if (Array.isArray(value))
        return [];
    const out: string[] = [];
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
        const path = prefix === '' ? key : `${prefix}.${key}`;
        out.push(...primitiveLeaves(child, path));
    }
    return out;
}

test('统一可调注册表：inject 所有数值/布尔/枚举叶子都有 spec，core 路径都能在配置中取值', () => {
    const paths = TUNE_REGISTRY.map((spec) => spec.path);
    assert.equal(new Set(paths).size, paths.length, '路径不能重复');
    const leaves = primitiveLeaves(defaultInjectSettings);
    const excluded = new Set(['llm.provider', 'llm.model']);
    for (const path of leaves) {
        if (excluded.has(path))
            continue;
        const spec = getTunableSpec(path);
        assert.ok(spec, `inject 叶子缺少 spec: ${path}`);
        const value = getAtPath(defaultInjectSettings, path);
        assert.equal(spec.kind, typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number' : 'enum');
    }
    const cfg = resolveConfig({ storeDir: '/tmp/tunables-test' });
    for (const spec of CORE_TUNABLE_SPECS) {
        const value = getAtPath(cfg, spec.path.slice(5));
        assert.notEqual(value, undefined, `core spec 路径在解析配置中不存在: ${spec.path}`);
        assert.equal(spec.kind, typeof value === 'boolean' ? 'boolean' : typeof value === 'number' ? 'number' : 'enum');
    }
});

test('统一可调注册表：数值夹紧/取整、布尔严格、枚举白名单', () => {
    const topK = getTunableSpec('recall.topK')!;
    assert.equal(validateTunableValue(topK, 999), 20);
    assert.equal(validateTunableValue(topK, 0), 1);
    assert.equal(validateTunableValue(topK, '3'), undefined);
    assert.equal(validateTunableValue(getTunableSpec('recall.enabled')!, false), false);
    assert.equal(validateTunableValue(getTunableSpec('recall.enabled')!, 'false'), undefined);
    assert.equal(validateTunableValue(getTunableSpec('extract.scope')!, 'global'), 'global');
    assert.equal(validateTunableValue(getTunableSpec('extract.scope')!, 'weird'), undefined);
    assert.equal(getTunableSpec('llm.mode')?.aiTunable, true);
    assert.equal(getTunableSpec('selfTune.enabled')?.aiTunable, true);
    assert.equal(getTunableSpec('llm.provider')?.aiTunable, true);
    assert.equal(validateTunableValue(getTunableSpec('llm.provider')!, '  third  '), 'third');
    assert.equal(validateTunableValue(getTunableSpec('llm.provider')!, ''), undefined);
    assert.deepEqual(validateTunableValue(getTunableSpec('autoRecall.tags')!, [' 发布 ', '发布', 'deploy']), ['发布', 'deploy']);
    assert.equal(validateTunableValue(getTunableSpec('autoRecall.tags')!, '发布'), undefined);
    assert.equal(normalizeInjectSettings({ extract: { scope: 'weird' } }).extract.scope, 'project');
});

test('统一可调注册表：服务可设置 inject/core，core 覆盖持久化并在重启后恢复', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-tunables-service-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        assert.equal(svc.setTunableValue('recall.topK', 9).ok, true);
        assert.equal(svc.injectSettings().recall.topK, 9);
        const invalid = svc.setTunableValue('recall.enabled', 'no');
        assert.equal(invalid.ok, false);
        assert.equal(!invalid.ok ? invalid.reason : '', 'invalid_value');
        assert.equal(svc.setTunableValue('unknown.path', 1).ok, false);
        const core = svc.setTunableValue('core.shaping.floor', 0.4);
        assert.equal(core.ok, true);
        assert.equal(svc.tunableValues()['core.shaping.floor'], 0.4);
        assert.equal(svc.setTunableValue('core.cognitive.conflictInvalidation', 'aggressive').ok, true);
        assert.equal(svc.setTunableValue('core.shaping.floor', 'bad').ok, false);
        const persisted = JSON.parse(readFileSync(join(dir, CORE_TUNING_FILE), 'utf8')) as {
            values: Record<string, unknown>;
        };
        assert.equal(persisted.values['core.shaping.floor'], 0.4);
    }
    finally {
        svc.flushSync();
    }
    try {
        const restored = new LocalMemoryService({
            storeDir: dir,
            scopes: { global: true },
            retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
            cognitive: { arbiter: { enabled: false } },
        });
        try {
            assert.equal(restored.cfg.shaping.floor, 0.4);
            assert.equal(restored.cfg.cognitive.conflictInvalidation, 'aggressive');
        }
        finally {
            restored.flushSync();
        }
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
