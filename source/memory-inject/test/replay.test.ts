import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReplayPrompt, parseReplayProposals, runReplay, type ReplayConfig, type ReplaySaveInput } from '../src/replay.ts';
const cfg = (patch: Partial<ReplayConfig> = {}): ReplayConfig => ({
    enabled: true, intervalHours: 24, maxItems: 3, batchSize: 8, ...patch,
});
const records = [
    { id: 'rec-a', content: '发布窗口是周五晚上九点，负责人陈默。', kind: 'fact', importance: 0.7, createdAt: Date.UTC(2026, 11, 18, 8, 0, 0) },
    { id: 'rec-b', content: '发布前要跑全量测试并通知值班人。', kind: 'procedure', importance: 0.8, createdAt: Date.UTC(2026, 11, 18, 9, 0, 0) },
];
test('回放提案解析：白名单 kind、derivedFrom 只能引用给定 id、截断 maxItems', () => {
    const raw = '```json\n[{"content":"合并后的发布流程","kind":"procedure","tags":["发布","发布","x"],"importance":2,"confidence":0.9,"derivedFrom":["rec-a","rec-b","unknown"]},{"content":"","kind":"fact","derivedFrom":["rec-a"]},{"content":"无来源","derivedFrom":["unknown"]},{"content":"第三条","kind":"weird","derivedFrom":["rec-b"]}]\n```';
    const out = parseReplayProposals(raw, ['rec-a', 'rec-b'], 2);
    assert.equal(out.length, 2);
    assert.deepEqual(out[0], {
        content: '合并后的发布流程', kind: 'procedure', tags: ['发布', 'x'], importance: 1, confidence: 0.9,
        derivedFrom: ['rec-a', 'rec-b'],
    });
    assert.equal(out[1].kind, 'fact');
    assert.equal(out[1].importance, 0.5);
    assert.deepEqual(parseReplayProposals('不是 JSON', ['rec-a'], 3), []);
    assert.deepEqual(parseReplayProposals('[{"content":"无来源"}]', ['rec-a'], 3), []);
});
test('回放运行：取 batch → mock 模型流 → 保存为候选（带 derivedFrom/候选标记/审计）', async () => {
    const saves: ReplaySaveInput[] = [];
    const audits: Array<{ outcome: string; reasonCode: string }> = [];
    const result = await runReplay({
        cfg: cfg(),
        records,
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        now: Date.UTC(2026, 11, 19, 8, 0, 0),
        scope: 'global',
        stream: () => (async function* () {
            yield { type: 'text-delta', text: '[{"content":"发布流程：周五晚九点发布，发布前跑全量测试并通知值班人。","kind":"procedure","importance":0.8,"confidence":0.9,"derivedFrom":["rec-a","rec-b"]}]' };
        })(),
        save: async (input) => {
            saves.push(input);
            return { id: `p-${saves.length}` };
        },
        audit: (entry) => audits.push(entry),
    });
    assert.equal(result.status, 'saved');
    assert.equal(result.savedIds.length, 1);
    assert.equal(saves[0]!.candidate, true);
    assert.equal(saves[0]!.scope, 'global');
    assert.deepEqual(saves[0]!.derivedFrom, ['rec-a', 'rec-b']);
    assert.ok(saves[0]!.tags?.includes('replay'));
    assert.equal(saves[0]!.source.origin, 'auto');
    assert.equal(audits.at(-1)?.reasonCode, 'proposals_saved');
    const prompt = buildReplayPrompt(records);
    assert.match(prompt, /\[rec-a\]/);
    assert.match(prompt, /发布窗口/);
    const empty = await runReplay({
        cfg: cfg(), records,
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { yield { type: 'text-delta', text: '[]' }; })(),
        save: async () => ({ id: 'x' }),
    });
    assert.equal(empty.status, 'no_candidates');
});
test('回放运行：非 JSON 输出记 bad_output 并失败', async () => {
    const audits: Array<{ outcome: string; reasonCode: string }> = [];
    const bad = await runReplay({
        cfg: cfg(),
        records,
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { yield { type: 'text-delta', text: '不是 JSON' }; })(),
        save: async () => ({ id: 'x' }),
        audit: (entry) => audits.push(entry),
    });
    assert.equal(bad.status, 'failed');
    assert.equal(bad.reasonCode, 'bad_output');
    assert.equal(audits.at(-1)?.outcome, 'failed');
});
test('回放运行：默认用当前模型、记录不足或没有模型时跳过并审计', async () => {
    const tooFew = await runReplay({ cfg: cfg(), records: records.slice(0, 1) });
    assert.equal(tooFew.status, 'skipped');
    assert.equal(tooFew.reasonCode, 'too_few');
    const noModel = await runReplay({
        cfg: cfg(), records,
        stream: () => (async function* () { yield { type: 'text-delta', text: '[]' }; })(),
        save: async () => ({ id: 'x' }),
    });
    assert.equal(noModel.status, 'skipped');
    assert.equal(noModel.reasonCode, 'no_model');
    let seen = { provider: '', model: '' };
    const withDefault = await runReplay({
        cfg: cfg(), records,
        defaultSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-chat' }),
        stream: (options) => {
            seen = options;
            return (async function* () { yield { type: 'text-delta', text: '[{"content":"合并候选","kind":"fact","derivedFrom":["rec-a"]}]' }; })();
        },
        save: async () => ({ id: 'saved' }),
    });
    assert.equal(withDefault.status, 'saved');
    assert.equal(seen.provider, 'deepseek-official');
    assert.equal(seen.model, 'deepseek-chat');
});
