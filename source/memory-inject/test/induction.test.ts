import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildInductionPrompt, parseInductionProposals, runInduction, type InductionConfig, type InductionSaveInput } from '../src/induction.ts';
const cfg = (patch: Partial<InductionConfig> = {}): InductionConfig => ({
    enabled: true, intervalHours: 24, minEpisodes: 3, maxItems: 2, ...patch,
});
const records = [
    { id: 'p-a1', episodeId: 'ep-a', kind: 'procedure', tags: ['部署', '发布'], content: '周五晚部署' },
    { id: 'p-b1', episodeId: 'ep-b', kind: 'procedure', tags: ['部署', '发布'], content: '周五晚部署' },
    { id: 'p-c1', episodeId: 'ep-c', kind: 'procedure', tags: ['部署', '发布'], content: '周五晚部署' },
    { id: 'f-1', episodeId: 'ep-f', kind: 'fact', tags: ['报销'], content: '报销流程' },
];
test('归纳提案解析：kind 白名单、derivedFrom 只能引用给定 id、截断 maxItems', () => {
    const raw = '```json\n[{"content":"部署前先跑全量测试","kind":"rule","tags":["部署","部署","x"],"importance":2,"confidence":0.9,"derivedFrom":["p-a1","p-b1","unknown"]},{"content":"","kind":"fact","derivedFrom":["p-a1"]},{"content":"无来源","derivedFrom":["unknown"]},{"content":"流程","kind":"procedure","derivedFrom":["p-c1"]}]\n```';
    const out = parseInductionProposals(raw, ['p-a1', 'p-b1', 'p-c1'], 2);
    assert.equal(out.length, 2);
    assert.deepEqual(out[0], {
        content: '部署前先跑全量测试', kind: 'rule', tags: ['部署', 'x'], importance: 1, confidence: 0.9,
        derivedFrom: ['p-a1', 'p-b1'],
    });
    assert.equal(out[1].kind, 'procedure');
    assert.deepEqual(parseInductionProposals('不是 JSON', ['p-a1'], 2), []);
});
test('归纳运行：重复 episode 聚类 → mock 模型流 → 候选带 induction 标签与 derivedFrom', async () => {
    const saves: InductionSaveInput[] = [];
    const audits: Array<{ outcome: string; reasonCode: string }> = [];
    const result = await runInduction({
        cfg: cfg(), records, scope: 'global',
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: (options) => {
            assert.match(options.messages[0]!.content[0]!.text, /模式 1/);
            return (async function* () {
                yield { type: 'text-delta', text: '[{"content":"部署类任务：先跑全量测试再发布","kind":"rule","importance":0.8,"confidence":0.85,"derivedFrom":["p-a1","p-b1","p-c1"]}]' };
            })();
        },
        save: async (input) => {
            saves.push(input);
            return { id: `ind-${saves.length}` };
        },
        audit: (entry) => audits.push(entry),
    });
    assert.equal(result.status, 'saved');
    assert.equal(saves.length, 1);
    assert.equal(saves[0]!.candidate, true);
    assert.equal(saves[0]!.scope, 'global');
    assert.deepEqual(saves[0]!.derivedFrom, ['p-a1', 'p-b1', 'p-c1']);
    assert.ok(saves[0]!.tags?.includes('induction'));
    assert.equal(saves[0]!.trust, 'inferred');
    assert.equal(saves[0]!.source.origin, 'auto');
    assert.equal(audits.at(-1)?.reasonCode, 'proposals_saved');
    const prompt = buildInductionPrompt([{ key: 'k', tags: ['部署'], kinds: ['procedure'], episodeIds: ['ep-a'], recordIds: ['p-a1'], support: 3 }], new Map(records.map((record) => [record.id, record])));
    assert.match(prompt, /p-a1/);
});
test('归纳运行：非 JSON 输出记 bad_output 并失败', async () => {
    const audits: Array<{ outcome: string; reasonCode: string }> = [];
    const bad = await runInduction({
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
test('归纳运行：无重复模式 / 无模型时跳过并审计', async () => {
    const noPattern = await runInduction({ cfg: cfg(), records: records.slice(0, 2) });
    assert.equal(noPattern.status, 'skipped');
    assert.equal(noPattern.reasonCode, 'no_pattern');
    const noModel = await runInduction({
        cfg: cfg(), records,
        stream: () => (async function* () { yield { type: 'text-delta', text: '[]' }; })(),
        save: async () => ({ id: 'x' }),
    });
    assert.equal(noModel.status, 'skipped');
    assert.equal(noModel.reasonCode, 'no_model');
    let seen = { provider: '', model: '' };
    const withDefault = await runInduction({
        cfg: cfg(), records,
        defaultSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-chat' }),
        stream: (options) => {
            seen = options;
            return (async function* () { yield { type: 'text-delta', text: '[{"content":"重复模式规则","kind":"rule","derivedFrom":["p-a1"]}]' }; })();
        },
        save: async () => ({ id: 'saved' }),
    });
    assert.equal(withDefault.status, 'saved');
    assert.equal(seen.provider, 'deepseek-official');
    assert.equal(seen.model, 'deepseek-chat');
});
