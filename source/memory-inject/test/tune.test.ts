import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildTunePatch, buildTunePrompt, rollbackTuneChanges, runTune, tuneDue } from '../src/tune.ts';
import { defaultInjectSettings, normalizeInjectSettings } from '../../memory-local/src/inject-settings.ts';
import { LocalMemoryService } from '../../memory-local/src/index.ts';

test('LLM 自动调参：默认开启并按边界归一化配置', () => {
    assert.equal(defaultInjectSettings.selfTune.enabled, true);
    assert.equal(defaultInjectSettings.selfTune.intervalHours, 24);
    assert.equal(defaultInjectSettings.selfTune.maxChanges, 5);
    const normalized = normalizeInjectSettings({
        selfTune: { enabled: true, intervalHours: 999, maxChanges: 99 },
    });
    assert.equal(normalized.selfTune.enabled, true);
    assert.equal('model' in normalized.selfTune, false);
    assert.equal(normalized.selfTune.intervalHours, 168);
    assert.equal(normalized.selfTune.maxChanges, 10);
    assert.equal(tuneDue(0, 1, 1000), true);
    assert.equal(tuneDue(1000, 1, 1000 + 3600000 - 1), false, '间隔内防抖');
    assert.equal(tuneDue(1000, 1, 1000 + 3600000), true, '到点后允许下一次');
});

test('LLM 自动调参：支持数值/布尔/枚举/核心超参，拒绝禁止项、坏类型与无变化', () => {
    const values: Record<string, number | boolean | string | string[]> = {
        'recall.topK': 5,
        'recall.tokenBudget': 500,
        'recall.enabled': true,
        'digest.tokenBudget': 800,
        'graph.weight': 0.8,
        'extract.maxPerDay': 20,
        'rules.tokenBudget': 4000,
        'replay.enabled': false,
        'core.shaping.floor': 0.2,
        'core.cognitive.conflictInvalidation': 'balanced',
        'core.cognitive.arbiterEnabled': true,
        'forbidden.scope': 'project',
        'llm.mode': 'current',
        'selfTune.enabled': false,
        'selfTune.maxChanges': 5,
    };
    const raw = '```json\n{"changes":[' +
        '{"path":"recall.topK","value":999,"reason":"多召回"},' +
        '{"path":"unknown.path","value":1},' +
        '{"path":"recall.topK","value":3,"reason":"重复"},' +
        '{"path":"digest.tokenBudget","value":"800"},' +
        '{"path":"rules.tokenBudget","value":4000,"reason":"不变"},' +
        '{"path":"graph.weight","value":2.345,"reason":"加权"},' +
        '{"path":"extract.maxPerDay","value":0,"reason":"降成本"},' +
        '{"path":"recall.enabled","value":false,"reason":"降噪"},' +
        '{"path":"replay.enabled","value":true,"reason":"开启回放"},' +
        '{"path":"core.shaping.floor","value":0.4,"reason":"核心超参"},' +
        '{"path":"core.cognitive.conflictInvalidation","value":"aggressive","reason":"冲突策略"},' +
        '{"path":"core.cognitive.arbiterEnabled","value":false,"reason":"仲裁开关"},' +
        '{"path":"selfTune.enabled","value":true,"reason":"递归"},' +
        '{"path":"selfTune.maxChanges","value":9,"reason":"递归"},' +
        '{"path":"extract.scope","value":"global","reason":"落点"},' +
        '{"path":"llm.mode","value":"selected","reason":"路由"}' +
        '],"summary":"按命中率调参"}\n```';
    const result = buildTunePatch(values, raw, 20, { llm: true, vector: false });
    assert.equal(result.ok, true);
    assert.equal(result.summary, '按命中率调参');
    assert.equal(result.changes.length, 10);
    const byPath = new Map(result.changes.map((change) => [change.path, change]));
    assert.deepEqual(byPath.get('recall.topK'), { path: 'recall.topK', from: 5, to: 20, reason: '多召回', scope: 'inject' });
    assert.deepEqual(byPath.get('graph.weight'), { path: 'graph.weight', from: 0.8, to: 1.5, reason: '加权', scope: 'inject' });
    assert.deepEqual(byPath.get('extract.maxPerDay'), { path: 'extract.maxPerDay', from: 20, to: 1, reason: '降成本', scope: 'inject' });
    assert.deepEqual(byPath.get('recall.enabled'), { path: 'recall.enabled', from: true, to: false, reason: '降噪', scope: 'inject' });
    assert.deepEqual(byPath.get('replay.enabled'), { path: 'replay.enabled', from: false, to: true, reason: '开启回放', scope: 'inject' });
    assert.deepEqual(byPath.get('core.shaping.floor'), { path: 'core.shaping.floor', from: 0.2, to: 0.4, reason: '核心超参', scope: 'core' });
    assert.deepEqual(byPath.get('core.cognitive.conflictInvalidation'), { path: 'core.cognitive.conflictInvalidation', from: 'balanced', to: 'aggressive', reason: '冲突策略', scope: 'core' });
    assert.deepEqual(byPath.get('core.cognitive.arbiterEnabled'), { path: 'core.cognitive.arbiterEnabled', from: true, to: false, reason: '仲裁开关', scope: 'core' });
    assert.deepEqual(byPath.get('selfTune.enabled'), { path: 'selfTune.enabled', from: false, to: true, reason: '递归', scope: 'inject' });
    assert.deepEqual(byPath.get('selfTune.maxChanges'), { path: 'selfTune.maxChanges', from: 5, to: 9, reason: '递归', scope: 'inject' });
    assert.equal(byPath.has('extract.scope'), false);
    assert.equal(byPath.has('llm.mode'), false);
    assert.equal(result.rejected, 6);
    const unlocked = buildTunePatch(
        { ...values, 'llm.provider': '', 'llm.model': '', 'extract.scope': 'project', 'autoRecall.tags': [] as string[] },
        '{"changes":[{"path":"extract.scope","value":"global"},{"path":"llm.mode","value":"selected"},{"path":"llm.provider","value":"third"},{"path":"llm.model","value":"model-x"},{"path":"autoRecall.tags","value":[" 发布 ","发布","deploy"]}]}',
        10,
        { llm: true, vector: false },
    );
    assert.equal(unlocked.ok, true);
    assert.equal(unlocked.changes.length, 5);
    assert.equal(unlocked.rejected, 0);
    assert.equal(buildTunePatch(values, '不是 JSON', 3).ok, false);
    assert.equal(buildTunePatch(values, '[1,2]', 3).ok, false);
    assert.equal(buildTunePatch(values, '{"changes":[]}', 3).changes.length, 0);
    const limited = buildTunePatch(values, '{"changes":[{"path":"recall.topK","value":9},{"path":"graph.weight","value":1.1}]}', 1);
    assert.equal(limited.changes.length, 1);
    assert.equal(limited.rejected, 1);
    const unavailable = buildTunePatch(values, '{"changes":[{"path":"replay.enabled","value":true}]}', 5, { llm: false, vector: false });
    assert.equal(unavailable.changes.length, 0);
    assert.equal(unavailable.rejected, 1);
});

test('LLM 自动调参：prompt 列出全部可调类型与边界，不列禁止项', () => {
    const prompt = buildTunePrompt({ maxChanges: 4, values: { 'recall.topK': 5 } });
    assert.match(prompt, /recall\.topK: 1\.\.20/);
    assert.match(prompt, /replay\.enabled: true\|false/);
    assert.match(prompt, /core\.cognitive\.conflictInvalidation: aggressive\|balanced\|conservative/);
    assert.match(prompt, /core\.shaping\.floor: 0\.\.1/);
    assert.match(prompt, /本次最多调整 4 项/);
    assert.match(prompt, /selfTune\.enabled/);
    assert.match(prompt, /llm\.mode/);
    assert.match(prompt, /extract\.scope/);
    assert.match(prompt, /llm\.provider: 非空字符串/);
    assert.match(prompt, /autoRecall\.tags: 字符串数组/);
});

test('LLM 自动调参：服务统一应用 inject/core，回滚只恢复未被用户改写的项', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-tune-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const values = svc.tunableValues();
        const result = buildTunePatch(values, JSON.stringify({
            changes: [
                { path: 'recall.topK', value: 9, reason: '更多召回' },
                { path: 'recall.enabled', value: false, reason: '降噪' },
                { path: 'core.shaping.floor', value: 0.35, reason: '核心超参' },
            ],
        }), 5, { llm: false, vector: false });
        assert.equal(result.ok, true);
        assert.equal(result.changes.length, 3);
        for (const change of result.changes) {
            const applied = svc.setTunableValue(change.path, change.to);
            assert.equal(applied.ok, true);
        }
        assert.equal(svc.injectSettings().recall.topK, 9);
        assert.equal(svc.injectSettings().recall.enabled, false);
        assert.equal(svc.cfg.shaping.floor, 0.35);
        const rolled = rollbackTuneChanges(svc, result.changes);
        assert.equal(rolled.applied, 3);
        assert.equal(rolled.skipped, 0);
        assert.equal(svc.injectSettings().recall.topK, 5);
        assert.equal(svc.injectSettings().recall.enabled, true);
        assert.equal(svc.cfg.shaping.floor, 0.2);
        svc.setTunableValue('recall.topK', 9);
        const skipped = rollbackTuneChanges(svc, [
            { path: 'recall.topK', from: 5, to: 20, reason: 'x', scope: 'inject' },
        ]);
        assert.equal(skipped.applied, 0);
        assert.equal(skipped.skipped, 1);
        assert.equal(svc.injectSettings().recall.topK, 9, '用户后续手改不能被自动回滚覆盖');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('runTune：真实调用可注入模型流并产出布尔/枚举/核心补丁；无模型/坏输出/流失败分别上报', async () => {
    const values: Record<string, number | boolean | string> = {
        'recall.topK': 5,
        'recall.tokenBudget': 500,
        'digest.tokenBudget': 800,
        'graph.weight': 0.8,
        'extract.maxPerDay': 20,
        'replay.enabled': false,
        'core.shaping.floor': 0.2,
        'core.cognitive.conflictInvalidation': 'balanced',
    };
    let seen = { provider: '', model: '' };
    const ok = await runTune({
        cfg: { maxChanges: 5 },
        values,
        input: { current: values, health: { score: 0.8 }, audit: {}, maxChanges: 5 },
        availability: { llm: true, vector: false },
        defaultSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-chat' }),
        stream: (options) => {
            seen = options;
            return (async function* () {
                yield { type: 'text-delta', text: '{"changes":[{"path":"recall.topK","value":9,"reason":"提高召回"},{"path":"replay.enabled","value":true,"reason":"开启"},{"path":"core.shaping.floor","value":0.5,"reason":"核心"},{"path":"unknown.x","value":1}],"summary":"ok"}' };
            })();
        },
    });
    assert.equal(ok.status, 'proposed');
    assert.equal(seen.provider, 'deepseek-official');
    assert.equal(seen.model, 'deepseek-chat');
    assert.deepEqual(ok.result?.changes.map((change) => change.path), ['recall.topK', 'replay.enabled', 'core.shaping.floor']);
    assert.equal(ok.result?.changes[1]?.to, true);
    assert.equal(ok.result?.changes[2]?.to, 0.5);
    const noChange = await runTune({
        cfg: { maxChanges: 5 }, values, input: {},
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { yield { type: 'text-delta', text: '{"changes":[]}' }; })(),
    });
    assert.equal(noChange.status, 'no_change');
    const badOutput = await runTune({
        cfg: { maxChanges: 5 }, values, input: {},
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { yield { type: 'text-delta', text: '不是 JSON' }; })(),
    });
    assert.equal(badOutput.status, 'failed');
    assert.equal(badOutput.reasonCode, 'bad_output');
    const failed = await runTune({
        cfg: { maxChanges: 5 }, values, input: {},
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { throw new Error('boom'); })(),
    });
    assert.equal(failed.status, 'failed');
    assert.equal(failed.reasonCode, 'tune_failed');
    const noModel = await runTune({
        cfg: { maxChanges: 5 }, values, input: {},
        stream: () => (async function* () { yield { type: 'text-delta', text: '{"changes":[]}' }; })(),
    });
    assert.equal(noModel.status, 'skipped');
    assert.equal(noModel.reasonCode, 'no_model');
    const noStream = await runTune({ cfg: { maxChanges: 5 }, values, input: {} });
    assert.equal(noStream.status, 'skipped');
    assert.equal(noStream.reasonCode, 'llm_unavailable');
});
