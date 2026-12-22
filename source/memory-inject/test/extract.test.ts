import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildExtractionPrompt, parseExtraction, runExtraction, type ExtractionConfig, type ExtractionDailyState, type ExtractionSaveInput } from '../src/extract.ts';
import { defaultInjectSettings, normalizeInjectSettings } from '../../memory-local/src/inject-settings.ts';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
test('LLM 自动抽取：默认关闭，并按边界归一化配置', () => {
    assert.equal(defaultInjectSettings.extract.enabled, false);
    assert.equal(defaultInjectSettings.extract.maxPerDay, 20);
    assert.equal(defaultInjectSettings.replay.enabled, false);
    assert.equal(defaultInjectSettings.replay.batchSize, 8);
    assert.equal(defaultInjectSettings.induction.enabled, false);
    assert.equal(defaultInjectSettings.induction.minEpisodes, 3);
    const inductionNormalized = normalizeInjectSettings({ induction: { enabled: true, intervalHours: 999, minEpisodes: 99, maxItems: 99 } }).induction;
    assert.equal(inductionNormalized.enabled, true);
    assert.equal(inductionNormalized.intervalHours, 168);
    assert.equal(inductionNormalized.minEpisodes, 10);
    assert.equal(inductionNormalized.maxItems, 5);
    const replayNormalized = normalizeInjectSettings({ replay: { enabled: true, intervalHours: 999, maxItems: 99, batchSize: 1 } }).replay;
    assert.equal(replayNormalized.enabled, true);
    assert.equal(replayNormalized.intervalHours, 168);
    assert.equal(replayNormalized.maxItems, 10);
    assert.equal(replayNormalized.batchSize, 2);
    assert.equal(normalizeInjectSettings({}).extract.enabled, false);
    assert.equal(normalizeInjectSettings({ extract: { enabled: true } }).extract.enabled, true);
    const normalized = normalizeInjectSettings({
        extract: { enabled: true, scope: 'global', maxItems: 99, minChars: 1 },
    });
    assert.equal('model' in normalized.extract, false);
    assert.equal(normalized.extract.scope, 'global');
    assert.equal(normalized.extract.maxItems, 10);
    assert.equal(normalized.extract.minChars, 100);
    assert.equal(normalized.extract.maxPerDay, 20);
    assert.equal(normalizeInjectSettings({ extract: { maxPerDay: 999 } }).extract.maxPerDay, 200);
});
test('LLM 自动抽取：解析 fenced JSON、过滤非法项并截断 maxItems', () => {
    const raw = '```json\n[{"content":"部署在周五","kind":"todo","dueAt":123,"tags":["发布","发布"," x "],"importance":2},{"content":"","kind":"fact"},{"content":"用 pnpm","kind":"weird","importance":"x"},{"content":"第三条","kind":"fact"}]\n```';
    const items = parseExtraction(raw, 2);
    assert.equal(items.length, 2);
    assert.deepEqual(items[0], { content: '部署在周五', kind: 'todo', tags: ['发布', 'x'], importance: 1, dueAt: 123 });
    assert.equal(items[1].kind, 'fact');
    assert.equal(items[1].importance, 0.5);
    assert.deepEqual(parseExtraction('不是 JSON', 3), []);
    assert.deepEqual(parseExtraction('回复[{"content":"甲"}]结尾', 3).map((item) => item.content), ['甲']);
});
test('LLM 自动抽取：prompt 带角色标签', () => {
    const prompt = buildExtractionPrompt([{ role: 'user', text: '记住周五部署' }, { role: 'assistant', text: '好的' }]);
    assert.match(prompt, /用户：记住周五部署/);
    assert.match(prompt, /助手：好的/);
});
test('LLM 自动抽取：非 JSON 输出记 bad_output，合法空数组才是 no_candidates', async () => {
    const audits: Array<{ outcome: string; reasonCode: string }> = [];
    const bad = await runExtraction({
        cfg: cfg(),
        transcript,
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { yield { type: 'text-delta', text: '不是 JSON' }; })(),
        save: async () => ({ id: 'x' }),
        audit: (entry) => audits.push(entry),
    });
    assert.equal(bad.status, 'failed');
    assert.equal(bad.reasonCode, 'bad_output');
    assert.equal(audits.at(-1)?.outcome, 'failed');
    const empty = await runExtraction({
        cfg: cfg(),
        transcript,
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () { yield { type: 'text-delta', text: '[]' }; })(),
        save: async () => ({ id: 'x' }),
        audit: (entry) => audits.push(entry),
    });
    assert.equal(empty.status, 'no_candidates');
    assert.equal(audits.at(-1)?.reasonCode, 'no_candidates');
});
const cfg = (patch: Partial<ExtractionConfig> = {}): ExtractionConfig => ({
    enabled: true, scope: 'project', maxItems: 3, minChars: 10, maxPerDay: 20, ...patch,
});
const transcript = [{ role: 'user', text: '记住：周五晚上部署，偏好中文回复，发布前要跑全量测试。' }];
test('LLM 自动抽取：默认用当前接入模型，保存为候选并记录审计', async () => {
    const saved: ExtractionSaveInput[] = [];
    const audits: Array<{ outcome: string; reasonCode: string }> = [];
    let seen: { provider?: string; model?: string } = {};
    const daily: ExtractionDailyState = { dayKey: '', count: 0 };
    const result = await runExtraction({
        cfg: cfg(),
        transcript,
        workspace: '/w',
        daily,
        now: Date.UTC(2026, 11, 19, 8, 0, 0),
        defaultSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-chat' }),
        stream: (options) => {
            seen = options;
            return (async function* () {
                yield { type: 'text-delta', text: '[{"content":"周五晚上部署","kind":"todo","dueAt":123,"tags":["发布"],"importance":0.8}' };
                yield { type: 'text-delta', text: ',{"content":"偏好中文回复","kind":"preference"}]' };
                yield { type: 'finish' };
            })();
        },
        save: async (input) => {
            saved.push(input);
            return { id: `id-${saved.length}` };
        },
        audit: (entry) => audits.push(entry),
    });
    assert.equal(result.status, 'saved');
    assert.deepEqual(result.savedIds, ['id-1', 'id-2']);
    assert.equal(seen.provider, 'deepseek-official');
    assert.equal(seen.model, 'deepseek-chat');
    assert.equal(saved.length, 2);
    assert.equal(saved[0].candidate, true);
    assert.deepEqual(saved[0].source, { origin: 'auto' });
    assert.equal(saved[0].scope, 'project:/w');
    assert.equal(saved[0].dueAt, 123);
    assert.equal(saved[0].kind, 'todo');
    assert.equal(saved[1].kind, 'preference');
    assert.equal(saved[1].importance, 0.5);
    assert.equal(daily.count, 1);
    assert.equal(daily.dayKey, '2026-12-19');
    assert.deepEqual(audits.at(-1), {
        outcome: 'success', reasonCode: 'candidates_saved', candidates: 2,
        selected: { contentIds: ['id-1', 'id-2'], hintIds: [], count: 2 },
    });
});
test('LLM 自动抽取：始终使用当前 DSH 模型；global 作用域', async () => {
    let seen: { provider?: string; model?: string } = {};
    let scope = '';
    const result = await runExtraction({
        cfg: cfg({ scope: 'global' }),
        transcript,
        workspace: '/w',
        defaultSelection: () => ({ provider: 'deepseek-official', model: 'deepseek-chat' }),
        stream: (options) => {
            seen = options;
            return (async function* () {
                yield { type: 'text-delta', text: '[{"content":"事实一"}]' };
            })();
        },
        save: async (input) => {
            scope = input.scope;
            return { id: 'one' };
        },
    });
    assert.equal(result.status, 'saved');
    assert.equal(seen.provider, 'deepseek-official');
    assert.equal(seen.model, 'deepseek-chat');
    assert.equal(scope, 'global');
});
test('LLM 自动抽取：没有可用模型 / 超过每日上限 / 流失败', async () => {
    let called = 0;
    const noModel = await runExtraction({
        cfg: cfg(),
        transcript,
        stream: () => {
            called += 1;
            return (async function* () {
                yield { type: 'text-delta', text: '[]' };
            })();
        },
        save: async () => ({ id: 'x' }),
    });
    assert.equal(noModel.status, 'skipped');
    assert.equal(noModel.reasonCode, 'no_model');
    const today = new Date().toISOString().slice(0, 10);
    const limited = await runExtraction({
        cfg: cfg({ maxPerDay: 2 }),
        transcript,
        daily: { dayKey: today, count: 2 },
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => {
            called += 1;
            return (async function* () {
                yield { type: 'text-delta', text: '[]' };
            })();
        },
        save: async () => ({ id: 'x' }),
    });
    assert.equal(limited.status, 'skipped');
    assert.equal(limited.reasonCode, 'daily_limit');
    assert.equal(called, 0);
    const failed = await runExtraction({
        cfg: cfg(),
        transcript,
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () {
            throw new Error('boom');
        })(),
        save: async () => ({ id: 'x' }),
    });
    assert.equal(failed.status, 'failed');
    assert.equal(failed.reasonCode, 'extract_failed');
});
test('LLM 自动抽取：惊奇门控过滤已知内容，保留新颖内容并写入证据/置信/编码元数据', async () => {
    const saves: ExtractionSaveInput[] = [];
    const audits: Array<{ outcome: string; reasonCode: string }> = [];
    const result = await runExtraction({
        cfg: cfg({ minChars: 10 }),
        transcript,
        workspace: '/w',
        goalText: '记忆系统可靠性',
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        probe: async ({ content }) => ({ maxSimilarity: content.includes('旧') ? 0.95 : 0.2 }),
        stream: () => (async function* () {
            yield {
                type: 'text-delta',
                text: '[{"content":"旧信息","kind":"fact","confidence":0.9},{"content":"新信息 记忆系统可靠性","kind":"fact","confidence":0.8,"evidence":"用户说的"}]',
            };
        })(),
        save: async (input) => {
            saves.push(input);
            return { id: `id-${saves.length}` };
        },
        audit: (entry) => audits.push(entry),
    });
    assert.equal(result.status, 'saved');
    assert.equal(result.savedIds.length, 1);
    assert.equal(saves.length, 1);
    assert.match(String(saves[0]!.content), /新信息/);
    assert.equal(saves[0]!.confidence, 0.8);
    assert.equal(saves[0]!.evidence, '用户说的');
    assert.equal(saves[0]!.trust, 'inferred');
    assert.equal(typeof saves[0]!.encoding?.surprise, 'number');
    assert.equal(typeof saves[0]!.encoding?.predictionError, 'number');
    assert.equal(typeof saves[0]!.encoding?.goalRelevance, 'number');
    assert.equal(audits.at(-1)?.reasonCode, 'candidates_saved');
});
test('LLM 自动抽取：全部低于惊奇阈值时返回 surprise_gated 审计且不保存', async () => {
    const saves: ExtractionSaveInput[] = [];
    const audits: Array<{ outcome: string; reasonCode: string }> = [];
    const result = await runExtraction({
        cfg: cfg({ minChars: 10 }),
        transcript,
        workspace: '/w',
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        probe: async () => ({ maxSimilarity: 0.98 }),
        stream: () => (async function* () {
            yield { type: 'text-delta', text: '[{"content":"旧信息","kind":"fact","confidence":0.5}]' };
        })(),
        save: async (input) => {
            saves.push(input);
            return { id: 'x' };
        },
        audit: (entry) => audits.push(entry),
    });
    assert.equal(result.status, 'skipped');
    assert.equal(result.reasonCode, 'surprise_gated');
    assert.equal(saves.length, 0);
    assert.equal(audits.at(-1)?.reasonCode, 'surprise_gated');
});

test('LLM 自动抽取：episodeId/eventAt/validFrom/validUntil 解析、非法有效期剔除、未指定时同批共享自动 episode', async () => {
    const saves: ExtractionSaveInput[] = [];
    const result = await runExtraction({
        cfg: cfg({ scope: 'global' }), transcript,
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        stream: () => (async function* () {
            yield {
                type: 'text-delta',
                text: `[{"content":"部署窗口周六十点","kind":"fact","episodeId":"ep-deploy","eventAt":"2026-12-20T10:00:00+08:00","validFrom":"2026-12-20T00:00:00+08:00","validUntil":"2027-01-01T00:00:00+08:00"},{"content":"部署负责人林澈","kind":"fact"},{"content":"无效有效期","kind":"fact","validFrom":2000,"validUntil":1000}]`,
            };
        })(),
        save: async (input) => {
            saves.push(input);
            return { id: `s-${saves.length}` };
        },
    });
    assert.equal(result.status, 'saved');
    assert.equal(saves.length, 3);
    assert.equal(saves[0]?.episodeId, 'ep-deploy');
    assert.equal(saves[0]?.eventAt, Date.parse('2026-12-20T10:00:00+08:00'));
    assert.equal(saves[0]?.validFrom, Date.parse('2026-12-20T00:00:00+08:00'));
    assert.equal(saves[0]?.validUntil, Date.parse('2027-01-01T00:00:00+08:00'));
    assert.match(saves[1]?.episodeId ?? '', /^ext-[0-9a-f]{12}$/);
    assert.equal(saves[1]?.episodeId, saves[2]?.episodeId, '同一次抽取的候选共享默认 episode');
    assert.equal(saves[2]?.validFrom, undefined);
    assert.equal(saves[2]?.validUntil, undefined);
});
test('LLM 自动抽取 → 事件图谱：自动 episode 写入后 eventTimeline 可按 episode 查询', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-extract-event-'));
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        await runExtraction({
            cfg: cfg({ scope: 'global' }), transcript,
            defaultSelection: () => ({ provider: 'p', model: 'm' }),
            stream: () => (async function* () {
                yield {
                    type: 'text-delta',
                    text: '[{"content":"发布事故：redis 超时","kind":"fact","episodeId":"ep-ops","eventAt":1000},{"content":"发布事故：回滚完成","kind":"fact","episodeId":"ep-ops","eventAt":2000}]',
                };
            })(),
            save: (input) => svc.save(input as Parameters<LocalMemoryService['save']>[0]),
        });
        const timeline = svc.eventTimeline({ episodeId: 'ep-ops' });
        assert.equal(timeline.length, 2);
        assert.deepEqual(timeline.map((fact) => fact.content), ['发布事故：redis 超时', '发布事故：回滚完成']);
        assert.ok(svc.eventGraph().episodes.some((episode) => episode.id === 'ep-ops' && episode.factIds.length === 2));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('元认知反哺：全局校准准确率低时，惊奇门控的证据强度降低并更倾向拦截', async () => {
    const run = (sourceReliability?: number) => runExtraction({
        cfg: cfg({ scope: 'global' }),
        transcript: [{ role: 'user', text: '记住：明天发布，发布前要跑全量测试，窗口改到周六。' }],
        ...(sourceReliability !== undefined ? { sourceReliability } : {}),
        defaultSelection: () => ({ provider: 'p', model: 'm' }),
        probe: async () => ({ maxSimilarity: 0.5 }),
        stream: () => (async function* () {
            yield { type: 'text-delta', text: '[{"content":"发布前要跑全量测试","kind":"rule","confidence":0.8}]' };
        })(),
        save: async () => ({ id: 'x' }),
    });
    const baseline = await run();
    assert.equal(baseline.status, 'saved', '未提供校准准确率时证据强度不缩放');
    const lowReliability = await run(0.2);
    assert.equal(lowReliability.status, 'skipped');
    assert.equal(lowReliability.reasonCode, 'surprise_gated');
});
