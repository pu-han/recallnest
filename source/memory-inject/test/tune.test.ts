import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildTunePatch, buildTunePrompt, inverseTunePatch, runTune, TUNE_SPEC } from '../src/tune.ts';
import { defaultInjectSettings, normalizeInjectSettings } from '../../memory-local/src/inject-settings.ts';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
test('LLM 自动调参：默认关闭并按边界归一化配置', () => {
    assert.equal(defaultInjectSettings.selfTune.enabled, false);
    assert.equal(defaultInjectSettings.selfTune.intervalHours, 24);
    assert.equal(defaultInjectSettings.selfTune.maxChanges, 5);
    const normalized = normalizeInjectSettings({
        selfTune: { enabled: true, intervalHours: 999, maxChanges: 99 },
    });
    assert.equal(normalized.selfTune.enabled, true);
    assert.equal('model' in normalized.selfTune, false);
    assert.equal(normalized.selfTune.intervalHours, 168);
    assert.equal(normalized.selfTune.maxChanges, 10);
});
test('LLM 自动调参：只接受白名单数值，夹紧、去重、限制条数', () => {
    const raw = '```json\n{"changes":[' +
        '{"path":"recall.topK","value":999,"reason":"多召回"},' +
        '{"path":"unknown.path","value":1},' +
        '{"path":"recall.topK","value":3,"reason":"重复"},' +
        '{"path":"digest.tokenBudget","value":"800"},' +
        '{"path":"rules.tokenBudget","value":4000,"reason":"不变"},' +
        '{"path":"graph.weight","value":2.345,"reason":"加权"},' +
        '{"path":"extract.maxPerDay","value":0,"reason":"降成本"}' +
        '],"summary":"按命中率调参"}\n```';
    const settings = {
        recall: { topK: 5, tokenBudget: 500 },
        digest: { tokenBudget: 800 },
        graph: { weight: 0.8 },
        extract: { maxPerDay: 20 },
        rules: { tokenBudget: 4000 },
    };
    const result = buildTunePatch(settings, raw, 3);
    assert.equal(result.ok, true);
    assert.equal(result.summary, '按命中率调参');
    assert.equal(result.changes.length, 3);
    assert.deepEqual(result.changes[0], { path: 'recall.topK', from: 5, to: 20, reason: '多召回' });
    assert.deepEqual(result.changes[1], { path: 'graph.weight', from: 0.8, to: 1.5, reason: '加权' });
    assert.deepEqual(result.changes[2], { path: 'extract.maxPerDay', from: 20, to: 1, reason: '降成本' });
    assert.deepEqual(result.patch, {
        recall: { topK: 20 },
        graph: { weight: 1.5 },
        extract: { maxPerDay: 1 },
    });
    assert.equal(result.rejected, 4);
    assert.equal(buildTunePatch(settings, '不是 JSON', 3).ok, false);
    assert.equal(buildTunePatch(settings, '[1,2]', 3).ok, false);
    assert.equal(buildTunePatch(settings, '{"changes":[]}', 3).changes.length, 0);
});
test('LLM 自动调参：prompt 列出白名单与上限；补丁经 updateInjectSettings 生效', () => {
    const prompt = buildTunePrompt({ maxChanges: 4, current: { recall: { topK: 5 } } });
    assert.match(prompt, /recall\.topK: 1\.\.20/);
    assert.match(prompt, /本次最多调整 4 项/);
    assert.ok(Object.keys(TUNE_SPEC).length >= 15);
    const dir = mkdtempSync(join(tmpdir(), 'dsh-tune-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const settings = svc.injectSettings() as unknown as Record<string, unknown>;
        const result = buildTunePatch(settings, '{"changes":[{"path":"recall.topK","value":9,"reason":"更多召回"},{"path":"extract.minChars","value":5000,"reason":"更谨慎"}]}', 5);
        assert.equal(result.changes.length, 2);
        const next = svc.updateInjectSettings(result.patch);
        assert.equal(next.recall.topK, 9);
        assert.equal(next.extract.minChars, 5000);
        assert.equal(next.extract.maxPerDay, 20, '未改字段保持不变');
        assert.equal(next.recall.tokenBudget, 500);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('LLM 自动调参：回滚补丁把每项恢复到 from 值', () => {
    const patch = inverseTunePatch([
        { path: 'recall.topK', from: 5, to: 20, reason: 'x' },
        { path: 'graph.weight', from: 0.8, to: 1.5, reason: 'y' },
        { path: 'extract.maxPerDay', from: 20, to: 1, reason: 'z' },
    ]);
    assert.deepEqual(patch, {
        recall: { topK: 5 },
        graph: { weight: 0.8 },
        extract: { maxPerDay: 20 },
    });
});

test('runTune：真实调用可注入模型流并产出白名单补丁；无模型/坏输出/流失败分别上报', async () => {
    const settings = {
        recall: { topK: 5, tokenBudget: 500 },
        digest: { tokenBudget: 800 },
        graph: { weight: 0.8 },
        extract: { maxPerDay: 20 },
    };
    let seen = { provider: '', model: '' };
    const ok = await runTune({
        cfg: { maxChanges: 5 }, settings,
        input: { current: { recall: settings.recall }, health: { score: 0.8 }, audit: {}, maxChanges: 5 },
        defaultSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-chat' }),
        stream: (options) => {
            seen = options;
            return (async function* () {
                yield { type: 'text-delta', text: '{"changes":[{"path":"recall.topK","value":9,"reason":"提高召回"},{"path":"unknown.x","value":1}],"summary":"ok"}' };
            })();
        },
    });
    assert.equal(ok.status, 'proposed');
    assert.equal(seen.provider, 'deepseek-official');
    assert.equal(seen.model, 'deepseek-chat');
    assert.deepEqual(ok.result?.patch, { recall: { topK: 9 } });
    const noChange = await runTune({
        cfg: { maxChanges: 5 }, settings, input: {},
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { yield { type: 'text-delta', text: '{"changes":[]}' }; })(),
    });
    assert.equal(noChange.status, 'no_change');
    const badOutput = await runTune({
        cfg: { maxChanges: 5 }, settings, input: {},
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { yield { type: 'text-delta', text: '不是 JSON' }; })(),
    });
    assert.equal(badOutput.status, 'failed');
    assert.equal(badOutput.reasonCode, 'bad_output');
    const failed = await runTune({
        cfg: { maxChanges: 5 }, settings, input: {},
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { throw new Error('boom'); })(),
    });
    assert.equal(failed.status, 'failed');
    assert.equal(failed.reasonCode, 'tune_failed');
    const noModel = await runTune({
        cfg: { maxChanges: 5 }, settings, input: {},
        stream: () => (async function* () { yield { type: 'text-delta', text: '{"changes":[]}' }; })(),
    });
    assert.equal(noModel.status, 'skipped');
    assert.equal(noModel.reasonCode, 'no_model');
    const noStream = await runTune({ cfg: { maxChanges: 5 }, settings, input: {} });
    assert.equal(noStream.status, 'skipped');
    assert.equal(noStream.reasonCode, 'llm_unavailable');
});
