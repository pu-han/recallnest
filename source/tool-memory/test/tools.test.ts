import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GET_FIELDS, memoryGetTool, memoryInsightTool, type SearchResult, memoryListTool, memorySaveTool, memorySearchTool, memoryStatusTool, resolveGetFields, summarize, } from '../src/index.ts';
import { DEDUPE_NOTE, renderGetResult, renderHooksResult, renderListResult, renderSearchResult, renderStatusResult } from '../src/render.ts';
const LONG = '长'.repeat(300);
const record = {
    id: 'abcdef12-3456-7890-abcd-ef1234567890',
    scope: 'global',
    kind: 'fact',
    content: LONG,
    tags: ['pnpm', 'toolchain'],
    importance: 0.8,
    createdAt: 1700000000000,
    updatedAt: 1700086400000,
    expiredAt: 1800000000000,
    supersedes: '12345678-aaaa-bbbb-cccc-ddddeeeeffff',
    triggers: ['npm', 'publish'],
};
const bare = {
    id: '00000000-1111-2222-3333-444444444444',
    scope: 'session:s1',
    kind: 'note',
    content: '只有基本字段的一条',
    tags: [],
    importance: 0.2,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
};
const PROJECT_SCOPE = 'project:D:/w';
const service = {
    save: async () => ({ id: record.id, scope: record.scope }),
    search: async () => [{ record, score: 0.812 }],
    forget: async () => ({ removed: 0, ids: [] }),
    list: async () => [],
    getByIds: (ids: string[]) => [record, bare].filter((r) => ids.some((id) => r.id === id || r.id.startsWith(id))),
};
const label = (scope: string): string => (scope === 'global' ? '全局' : scope);
test('memory_search 只返回印象：id/作用域/类型/标签/摘要，不带正文', async () => {
    const tool = memorySearchTool({ getService: () => service });
    const result = await tool.execute({ query: 'pnpm' });
    const hit = result.records[0]!;
    assert.equal('content' in hit, false, '搜索结果不能带正文');
    assert.equal(hit.id, record.id);
    assert.equal(hit.kind, 'fact');
    assert.deepEqual(hit.tags, ['pnpm', 'toolchain']);
    assert.equal(hit.summary, summarize(LONG), '摘要默认 160 字 + 省略号');
    assert.equal(hit.summary.length, 161);
    assert.ok(hit.summary.endsWith('…'));
});
test('memory_search 的 summaryChars 可调，且有上下界', async () => {
    const tool = memorySearchTool({ getService: () => service });
    assert.equal((await tool.execute({ query: 'pnpm', summaryChars: 20 })).records[0]!.summary, `${'长'.repeat(20)}…`);
    assert.equal((await tool.execute({ query: 'pnpm', summaryChars: 1 })).records[0]!.summary, `${'长'.repeat(20)}…`);
});
test('memory_search explain: 返回路径与激活场分解，默认不返回', async () => {
    const activation = {
        score: 0.9, relevance: 0.8, retention: 0.7, utility: 0.2,
        importance: 0.5, confidence: 0.9, association: 0.1, contextBoost: 1.1,
    };
    const trace = {
        lexical: { score: 0.8, ratio: 0.9 },
        vector: { score: 0.7 },
        graphExpanded: true,
        recallScore: 0.75,
        rank: 1,
        rankBeforeRerank: 2,
        scoreBeforeRerank: 0.6,
        reranked: true,
    };
    const explained = {
        ...service,
        capabilities: () => ({
            schemaVersion: 1,
            revision: 3,
            generatedAt: 1700000000000,
            mode: 'local',
            label: '纯本地',
            vector: { enabled: true, configured: true, healthy: true, available: true, reason: 'ok' },
            llm: { enabled: false, available: false, reason: 'llm-unavailable', source: 'none' },
            features: { rerank: { enabled: false, available: false, requires: 'llm' } },
            reasons: [],
            issues: [],
        }),
        search: async (input: unknown) => {
            const diagnostics = (input as { diagnostics?: Record<string, unknown> }).diagnostics;
            if (diagnostics !== undefined) {
                Object.assign(diagnostics, {
                    latencyMs: 1.23,
                    fastPath: true,
                    vectorUsed: true,
                    candidateCount: 5,
                    rankedCount: 5,
                    belowFloorDropped: 1,
                    dedupeMerged: 1,
                    returned: 0,
                    rerank: 'http',
                });
            }
            return [{ record, score: 0.9, fastPath: true, graphExpanded: true, activation, trace }];
        },
    };
    const tool = memorySearchTool({ getService: () => explained });
    const result = await tool.execute({ query: 'pnpm', explain: true });
    assert.deepEqual(result.records[0]!.explain, { ...trace, fastPath: true, graphExpanded: true, activation });
    assert.deepEqual(result.diagnostics, {
        latencyMs: 1.23,
        fastPath: true,
        vectorUsed: true,
        candidateCount: 5,
        rankedCount: 5,
        belowFloorDropped: 1,
        dedupeMerged: 1,
        returned: 1,
        rerank: 'http',
    });
    assert.equal(result.capabilities?.mode, 'local');
    const text = renderSearchResult(result, label);
    assert.match(text, /双过程快通道/);
    assert.match(text, /词法 0\.80（覆盖 90%）/);
    assert.match(text, /向量 0\.70/);
    assert.match(text, /名次 2→1/);
    assert.match(text, /检索诊断：耗时 1\.2ms/);
    assert.match(text, /低分淘汰 1/);
    assert.match(text, /激活分解/);
    assert.match(text, /能力：纯本地（local） · 向量 可用 · LLM 关闭/);
    const plain = await memorySearchTool({ getService: () => service }).execute({ query: 'pnpm' });
    assert.equal(plain.records[0]!.explain, undefined);
});
test('memory_status：返回能力快照并按模式/降级原因渲染', async () => {
    const snapshot = {
        schemaVersion: 1 as const,
        revision: 9,
        generatedAt: 1700000000000,
        mode: 'minimal' as const,
        label: '底线',
        vector: { enabled: false, configured: false, healthy: false, available: false, reason: 'vector-disabled' },
        llm: { enabled: true, available: false, provider: 'host', model: 'm', source: 'current' as const, reason: 'llm-circuit-open' },
        features: {
            vectorSearch: { enabled: false, available: false, requires: 'vector' as const },
            extract: { enabled: true, available: false, requires: 'llm' as const, reason: 'llm-circuit-open' },
        },
        reasons: ['vector-disabled', 'llm-circuit-open'],
        issues: [{ code: 'llm-unavailable', severity: 'warn' as const, message: 'LLM 不可用' }],
        cause: 'test',
    };
    const tool = memoryStatusTool({ getService: () => ({ capabilities: () => snapshot } as never) });
    const result = await tool.execute({ description: '查看能力' });
    assert.equal(result.mode, 'minimal');
    assert.equal(result.vector.reason, 'vector-disabled');
    assert.equal(result.features.extract?.reason, 'llm-circuit-open');
    const text = renderStatusResult(result);
    assert.match(text, /记忆能力：底线（minimal） · revision 9/);
    assert.match(text, /向量：关闭/);
    assert.match(text, /LLM：不可用（LLM 熔断中） · host\/m · 当前模型/);
    assert.match(text, /LLM 自动抽取=不可用（LLM 熔断中）/);
    assert.match(text, /回退原因：向量已关闭、LLM 熔断中/);
    assert.match(text, /问题：warn:llm-unavailable=LLM 不可用/);
    const unsupported = memoryStatusTool({ getService: () => ({}) as never });
    await assert.rejects(() => unsupported.execute({ description: '查看能力' }), /能力快照/);
});
test('memory_status：预算 / 分析 / 后台时间按本地时区渲染', () => {
    const ts = 1700000000000;
    const date = new Date(ts);
    const pad = (value: number): string => String(value).padStart(2, '0');
    const local = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    const snapshot = {
        schemaVersion: 1 as const,
        revision: 1,
        generatedAt: ts,
        mode: 'full' as const,
        label: '全开',
        vector: { enabled: true, configured: true, healthy: true, available: true, model: 'bge-m3', dims: 1024 },
        llm: { enabled: true, available: true, provider: 'p', model: 'm', source: 'current' as const },
        features: {},
        reasons: [],
        issues: [],
        usage: {
            llm: { budgetTokens: 200000, usedToday: 12 },
            analysis: { engine: '2', lastAnalyzedAt: ts, mode: 'incremental', relations: 3, confirmed: 2, suggested: 0, ignored: 1, conflictsPending: 0, clusters: 4, paths: 5 },
            background: {
                extract: { dayKey: '2026-12-30', count: 1, maxPerDay: 20 },
                selfTune: { lastAt: ts, intervalHours: 24 },
            },
        },
    };
    const text = renderStatusResult(snapshot);
    assert.match(text, /LLM 预算：今日 12\/200000 tokens/);
    assert.ok(text.includes(`最近 ${local}`), '分析时间应为本地时间');
    assert.ok(text.includes(`调参 ${local}`), '后台时间应为本地时间');
    const utc = new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
    if (local !== utc)
        assert.ok(!text.includes(utc), '不应显示 UTC 时间');
    assert.match(text, /分析：3 条关系（确认 2 \/ 推荐 0 \/ 忽略 1） · 待裁决冲突 0 · 4 簇 \/ 5 路径/);
});
test('memory_get：attachments 字段返回附件元数据并渲染', async () => {
    const withAttachment = {
        ...bare,
        attachments: [{
            id: 'a'.repeat(64),
            sha256: 'a'.repeat(64),
            mime: 'image/png',
            bytes: 2048,
            name: 'cat.png',
            caption: '猫的照片',
        }],
    };
    const svc2 = {
        ...service,
        getByIds: (ids: string[]) => [withAttachment].filter((r) => ids.some((id) => r.id === id || r.id.startsWith(id))),
    };
    const tool = memoryGetTool({ getService: () => svc2 as never });
    const result = await tool.execute({ ids: [withAttachment.id], fields: ['content', 'attachments'] });
    assert.deepEqual(result.fields, ['content', 'attachments']);
    assert.equal(result.records[0]!.attachments?.[0]?.caption, '猫的照片');
    const text = renderGetResult(result, (scope: string) => scope);
    assert.match(text, /附件 #1 image\/png 2KB cat\.png（猫的照片）/);
});
test('memory_insight evaluate：按扩容样本调用重排对照', async () => {
    const calls: unknown[] = [];
    const tool = memoryInsightTool({
        getService: () => ({
            insightReport: () => ({}),
            rerankComparison: async (options: unknown) => {
                calls.push(options);
                return {
                    sampled: 16,
                    off: { recallAt5: 0.8, recallAt10: 0.9, ndcgAt10: 0.7, mrr: 0.65, latencyMs: 100, score: 0.75 },
                    on: { recallAt5: 0.8, recallAt10: 0.9, ndcgAt10: 0.72, mrr: 0.68, latencyMs: 900, score: 0.76 },
                    deltaScore: 0.01,
                };
            },
        }) as never,
    });
    const out = (await tool.execute({ action: 'evaluate' }, {} as never)) as Record<string, unknown>;
    assert.deepEqual(calls, [{ limit: 5 }]);
    assert.equal(out.evaluated, true);
    assert.equal(out.sampled, 16);
});
test('memory_get 默认字段与原行为一致：content + scope + kind + tags', async () => {
    const tool = memoryGetTool({ getService: () => service });
    const result = await tool.execute({ ids: [record.id] });
    assert.deepEqual(result.fields, ['content', 'scope', 'kind', 'tags']);
    assert.deepEqual(Object.keys(result.records[0]!).sort(), ['content', 'id', 'kind', 'scope', 'tags']);
    assert.equal(result.records[0]!.content, LONG);
});
test('memory_get 可按需只取摘要 / 标签 / 重要度', async () => {
    const tool = memoryGetTool({ getService: () => service });
    const result = await tool.execute({ ids: [record.id.slice(0, 8)], fields: ['summary', 'tags', 'importance'], summaryChars: 24 });
    assert.deepEqual(result.fields, ['summary', 'tags', 'importance']);
    assert.deepEqual(result.records[0], {
        id: record.id,
        summary: `${'长'.repeat(24)}…`,
        tags: ['pnpm', 'toolchain'],
        importance: 0.8,
    });
});
test('memory_get 元数据字段：时间 / 过期 / 触发词 / 修正链', async () => {
    const tool = memoryGetTool({ getService: () => service });
    const fields = ['createdAt', 'updatedAt', 'expiresAt', 'triggers', 'supersedes'] as const;
    const result = await tool.execute({ ids: [record.id], fields: [...fields] });
    assert.deepEqual(result.records[0], {
        id: record.id,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        expiresAt: record.expiredAt,
        triggers: ['npm', 'publish'],
        supersedes: record.supersedes,
    });
    const minimal = await tool.execute({ ids: [bare.id], fields: [...fields] });
    assert.deepEqual(minimal.records[0], { id: bare.id, createdAt: bare.createdAt, updatedAt: bare.updatedAt });
    assert.equal('expiresAt' in minimal.records[0]!, false);
    assert.equal('triggers' in minimal.records[0]!, false);
    assert.equal('supersedes' in minimal.records[0]!, false);
});
test('memory_get fields 接受逗号分隔字符串，未知字段/空列表明确报错', async () => {
    const tool = memoryGetTool({ getService: () => service });
    const parsed = await tool.execute({ ids: [record.id], fields: 'summary, tags' });
    assert.deepEqual(parsed.fields, ['summary', 'tags']);
    assert.deepEqual(resolveGetFields(undefined), ['content', 'scope', 'kind', 'tags']);
    assert.deepEqual(resolveGetFields([...GET_FIELDS]), [...GET_FIELDS]);
    assert.throws(() => resolveGetFields(['nope']), /unknown field/i);
    assert.throws(() => resolveGetFields([]), /不能为空/);
    assert.throws(() => resolveGetFields([123]), /unknown field/i);
});
test('memory_get 找不到的 id 进 missing', async () => {
    const tool = memoryGetTool({ getService: () => service });
    const result = await tool.execute({ ids: ['deadbeef'] });
    assert.equal(result.records.length, 0);
    assert.deepEqual(result.missing, ['deadbeef']);
});
test('memory_get：失效时间字段可见，quality 透传给 provider', async () => {
    let seen: { trackUse?: boolean; quality?: number } | undefined;
    const svc = {
        ...service,
        getByIds: (_ids: string[], opts?: { trackUse?: boolean; quality?: number }) => {
            seen = opts;
            return [{ ...record, validFrom: 1000, validUntil: 2000 }];
        },
    };
    const tool = memoryGetTool({ getService: () => svc });
    const result = await tool.execute({ ids: [record.id], fields: ['validFrom', 'validUntil'], quality: 4 });
    assert.deepEqual(result.records[0], { id: record.id, validFrom: 1000, validUntil: 2000 });
    assert.equal(seen?.trackUse, true);
    assert.equal(seen?.quality, 4);
});
test('memory_get：只为可见记录记使用，范围外记录不更新', async () => {
    const allowed = { ...record, id: 'allowed-1', scope: PROJECT_SCOPE };
    const hidden = { ...record, id: 'hidden-1', scope: 'other-scope' };
    const calls: Array<{ ids: string[]; opts?: { trackUse?: boolean; quality?: number } }> = [];
    const svc = {
        ...service,
        getByIds: (ids: string[], opts?: { trackUse?: boolean; quality?: number }) => {
            calls.push({ ids: [...ids], ...(opts !== undefined ? { opts } : {}) });
            return [allowed, hidden].filter((item) => ids.some((id) => item.id === id || item.id.startsWith(id)));
        },
        visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: PROJECT_SCOPE }], source: 'explicit' as const }),
        accessEvaluator: () => (request: { scope: string }) => request.scope === 'other-scope'
            ? { allowed: false, reason: 'SCOPE_NOT_IN_RANGE', requestable: false }
            : { allowed: true, requestable: false },
    };
    const tool = memoryGetTool({ getService: () => svc });
    const result = await tool.execute({ ids: [allowed.id, hidden.id], fields: ['content'], description: '查两条记忆' }, { agent: { session: { id: 's1' } } });
    assert.deepEqual(result.records.map((item) => item.id), [allowed.id]);
    assert.equal(calls[0]?.opts?.trackUse ?? false, false, '初次读取不得先记使用');
    const tracked = calls.filter((call) => call.opts?.trackUse === true);
    assert.equal(tracked.length, 1, '只记一次使用');
    assert.deepEqual(tracked[0]!.ids, [allowed.id], '范围外记录不更新');
});
test('0.94.0：图增强补召回在工具输出里标记「联想」', () => {
    const value: SearchResult = {
        records: [
            { id: 'aaaaaaa1', score: 0.5, scope: 'global', kind: 'fact', tags: [], updatedAt: 1, summary: '直接命中' },
            { id: 'bbbbbbb2', score: 0.4, scope: 'global', kind: 'fact', tags: [], updatedAt: 1, summary: '多跳联想', graphExpanded: true },
        ],
    };
    const text = renderSearchResult(value, label);
    const lines = text.split('\n');
    assert.ok(!lines[0]!.includes('联想'), '直接命中不标记');
    assert.ok(lines[1]!.includes('联想'), '联想结果要标记');
});
test('renderSearchResult：一行一条，含分数/短 id/标签/摘要，不含全文', () => {
    const text = renderSearchResult({
        records: [{
                id: record.id,
                score: 0.812,
                scope: 'global',
                kind: 'fact',
                tags: ['pnpm'],
                updatedAt: record.updatedAt,
                summary: '短摘要',
            }],
    }, label);
    assert.equal(text, '[0.812] abcdef12 (全局/fact · pnpm) 短摘要');
    assert.equal(renderSearchResult({ records: [] }, label), '没有找到相关记忆。');
});
test('renderGetResult：默认正文 + 基本元数据；只取字段时不输出正文行', () => {
    const full = renderGetResult({
        records: [{ id: record.id, content: LONG, scope: 'global', kind: 'fact', tags: ['pnpm', 'toolchain'] }],
        fields: ['content', 'scope', 'kind', 'tags'],
        missing: [],
    }, label);
    assert.equal(full, `[${record.id}] (全局/fact · 标签 pnpm, toolchain)\n${LONG}`);
    const summary = renderGetResult({
        records: [{ id: record.id, summary: '短摘要', tags: ['pnpm'] }],
        fields: ['summary', 'tags'],
        missing: [],
    }, label);
    assert.equal(summary, `[${record.id}] (标签 pnpm)\n摘要：短摘要`);
    const onlyTags = renderGetResult({ records: [{ id: record.id, tags: ['pnpm'] }], fields: ['tags'], missing: [] }, label);
    assert.equal(onlyTags, `[${record.id}] (标签 pnpm)`);
    const missing = renderGetResult({ records: [], fields: ['content'], missing: ['deadbeef'] }, label);
    assert.equal(missing, '未找到：deadbeef');
    assert.equal(renderGetResult({ records: [], fields: ['content'], missing: [] }, label), '没有找到记忆。');
});
test('上下文去重:memory_search 第二次只回 id,内容更新后重新给摘要', async () => {
    const seen = new Map<string, number>();
    const dedup = {
        seen: (records: ReadonlyArray<{
            id: string;
            updatedAt: number;
        }>) => new Set(records.filter((r) => seen.get(r.id) === r.updatedAt).map((r) => r.id)),
        markSummary: (records: ReadonlyArray<{
            id: string;
            updatedAt: number;
        }>) => { for (const r of records)
            seen.set(r.id, r.updatedAt); },
        markContent: (records: ReadonlyArray<{
            id: string;
            updatedAt: number;
        }>) => { for (const r of records)
            seen.set(r.id, r.updatedAt); },
    };
    const tool = memorySearchTool({ getService: () => service, contextDedup: () => dedup });
    const first = await tool.execute({ query: 'pnpm' });
    assert.equal(first.records[0]!.deduped, undefined, '第一次带摘要');
    assert.equal(renderSearchResult(first, label), '[0.812] abcdef12 (全局/fact · pnpm, toolchain) ' + summarize(LONG));
    const second = await tool.execute({ query: 'pnpm' });
    assert.equal(second.records[0]!.deduped, true, '同版本第二次命中只回 id');
    assert.equal(second.records[0]!.summary, '');
    assert.equal(renderSearchResult(second, label), `abcdef12\n\n${DEDUPE_NOTE}`);
    const updated = { ...record, updatedAt: record.updatedAt + 1, content: '更新后的内容' };
    const updatedService = { ...service, search: async () => [{ record: updated, score: 0.7 }] };
    const bumped = memorySearchTool({ getService: () => updatedService, contextDedup: () => dedup });
    const third = await bumped.execute({ query: 'pnpm' });
    assert.equal(third.records[0]!.deduped, undefined, '版本变了 → 摘要要重新给');
    assert.equal(third.records[0]!.summary, '更新后的内容');
    const fourth = await bumped.execute({ query: 'pnpm' });
    assert.equal(fourth.records[0]!.deduped, true, '新版本第二次命中再次省略');
});
test('上下文去重:memory_list 返回过的正文第二次只回 id', async () => {
    const seen = new Map<string, number>();
    const dedup = {
        seen: (records: ReadonlyArray<{
            id: string;
            updatedAt: number;
        }>) => new Set(records.filter((r) => seen.get(r.id) === r.updatedAt).map((r) => r.id)),
        markSummary: (records: ReadonlyArray<{
            id: string;
            updatedAt: number;
        }>) => { for (const r of records)
            seen.set(r.id, r.updatedAt); },
        markContent: (records: ReadonlyArray<{
            id: string;
            updatedAt: number;
        }>) => { for (const r of records)
            seen.set(r.id, r.updatedAt); },
    };
    const listService = { ...service, list: async () => [{ ...record, content: '列表里的正文' }] };
    const tool = memoryListTool({ getService: () => listService, contextDedup: () => dedup });
    const first = await tool.execute({});
    assert.equal(first.records[0]!.deduped, undefined);
    assert.ok(renderListResult(first, label).includes('列表里的正文'));
    const second = await tool.execute({});
    assert.equal(second.records[0]!.deduped, true);
    assert.equal(second.records[0]!.content, '');
    assert.equal(renderListResult(second, label), `abcdef12\n\n${DEDUPE_NOTE}`);
});
test('memory_list fields=full_time：给出精确到秒的完整时间戳且渲染出来 (0.37.0)', async () => {
    const ts = {
        ...record,
        createdAt: Date.UTC(2026, 0, 2, 3, 4, 5, 678),
        updatedAt: Date.UTC(2026, 5, 6, 7, 8, 9, 123),
        expiresAt: Date.UTC(2027, 0, 1, 0, 0, 0, 0),
    };
    const listService = { ...service, list: async () => [ts] };
    const tool = memoryListTool({ getService: () => listService });
    const plain = await tool.execute({});
    assert.equal(plain.records[0]!.fullTime, undefined);
    assert.ok(!renderListResult(plain, label).includes('创建 '));
    const full = await tool.execute({ fields: ['full_time'] });
    assert.deepEqual(full.records[0]!.fullTime, {
        createdAt: '2026-01-02T03:04:05Z',
        updatedAt: '2026-06-06T07:08:09Z',
        expiresAt: '2027-01-01T00:00:00Z',
    });
    const text = renderListResult(full, label);
    assert.ok(text.includes('创建 2026-01-02T03:04:05Z'), '渲染含创建时间到秒');
    assert.ok(text.includes('更新 2026-06-06T07:08:09Z'));
    assert.ok(text.includes('过期 2027-01-01T00:00:00Z'));
});
test('memory_search 范围外命中默认只给索引,不弹审批;requestApproval=true 才逐条允许', async () => {
    const outside = {
        id: 'outside-1',
        scope: 'other-project',
        kind: 'fact',
        content: '范围外 A',
        tags: [],
        importance: 0.5,
        createdAt: 1,
        updatedAt: 1,
    };
    const outside2 = { ...outside, id: 'outside-2', content: '范围外 B' };
    const scoped = {
        ...service,
        search: async () => [
            { record: { ...record, scope: PROJECT_SCOPE }, score: 0.9 },
            { record: outside, score: 0.8 },
            { record: outside2, score: 0.7 },
        ],
        visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: PROJECT_SCOPE }], source: 'explicit' as const }),
    };
    let asked = 0;
    const quietService = {
        ...scoped,
        requestOutOfScope: async () => {
            asked += 1;
            return { outcome: 'allowed-once' as const };
        },
    };
    const tool = memorySearchTool({ getService: () => quietService });
    const result = await tool.execute({ query: 'x', description: '查范围外的发布规则' }, { agent: { session: { id: 's1' } } });
    assert.equal(asked, 0, '默认不弹审批');
    assert.deepEqual(result.records.map((r) => r.id), ['abcdef12-3456-7890-abcd-ef1234567890'], '范围内结果照常');
    assert.deepEqual(result.outOfScope?.scopes.map((entry) => [entry.scope, entry.records, entry.requestable]), [
        ['other-project', 2, true],
    ], '范围外按作用域聚合条数');
    assert.ok(result.outOfScope?.scopes.every((entry) => typeof entry.description === 'string' && entry.description.length > 0), '每个作用域都带用途描述');
    assert.equal('records' in (result.outOfScope ?? {}), false, '范围外清单不再带条目索引');
    assert.deepEqual(result.withheld, { count: 2, reason: 'out-of-scope' }, '普通限制下未审批的范围外命中 = out-of-scope');
    const text = renderSearchResult(result, label);
    assert.match(text, /范围外命中（只列作用域与用途，不含条目内容）：1 个作用域 \/ 2 条/);
    assert.match(text, /- other-project（2 条）：自定义作用域/);
    assert.match(text, /requestApproval=true/);
    assert.doesNotMatch(text, /范围外 A|范围外 B/, '范围外条目的摘要不进上下文');
    assert.doesNotMatch(text, /本次没有弹审批/, '清单已经把话说清,不再重复 withheld 说明');
    let payload: string[] = [];
    const partialService = {
        ...scoped,
        requestOutOfScope: async (_agent: unknown, input: {
            items: Array<{
                id: string;
            }>;
        }) => {
            payload = input.items.map((item) => item.id);
            return { outcome: 'allowed-once' as const, allowedIds: ['outside-1'] };
        },
    };
    const approvalTool = memorySearchTool({ getService: () => partialService });
    const approved = await approvalTool.execute({ query: 'x', description: '查范围外的发布规则', requestApproval: true }, { agent: { session: { id: 's1' } } });
    assert.deepEqual(payload.sort(), ['outside-1', 'outside-2'], '审批载荷带上全部范围外命中');
    assert.deepEqual(approved.records.map((r) => r.id).sort(), ['abcdef12-3456-7890-abcd-ef1234567890', 'outside-1']);
    assert.deepEqual(approved.withheld, { count: 1, reason: 'partial' });
    assert.deepEqual(approved.outOfScope?.scopes.map((entry) => [entry.scope, entry.records]), [['other-project', 1]], '没被允许的那条仍以作用域清单给出');
    assert.match(renderSearchResult(approved, label), /只允许了其余条目/);
});
test('memory_search 范围外清单:用途取自作用域目录,不可申请的作用域如实标注', async () => {
    const outside = {
        id: 'outside-1',
        scope: 'handbook',
        kind: 'fact',
        content: '范围外 A',
        tags: [],
        importance: 0.5,
        createdAt: 1,
        updatedAt: 1,
    };
    const entry = {
        scope: 'handbook',
        description: '团队约定与发布流程',
        origin: 'custom' as const,
        inScope: false,
        readable: false,
        writable: false,
        canRequestRead: false,
        canRequestWrite: false,
        accessStatus: 'restricted' as const,
        updatedAt: 1,
    };
    const tool = memorySearchTool({
        getService: () => ({
            ...service,
            search: async () => [{ record: outside, score: 0.8 }],
            visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: PROJECT_SCOPE }], source: 'explicit' as const }),
            accessEvaluator: () => (request: {
                action: string;
                scope: string;
            }) => (request.scope === 'handbook'
                ? { allowed: false, reason: 'READ_DISABLED', requestable: false }
                : { allowed: true, requestable: false }),
            scopeCatalog: () => [entry],
        }),
    });
    const result = await tool.execute({ query: 'x', description: '查团队约定' }, { agent: { session: { id: 's1' } } });
    assert.deepEqual(result.outOfScope?.scopes, [{
            scope: 'handbook',
            records: 1,
            description: '团队约定与发布流程',
            requestable: false,
        }], '用途来自 scope-meta(目录),可申请性来自授权判定');
    assert.match(renderSearchResult(result, label), /- handbook（1 条 · 不可申请）：团队约定与发布流程/);
});
test('memory_search 范围外索引:绝对限制不出现,拒绝/超时后索引用审批结局', async () => {
    const outside = {
        id: 'outside-1',
        scope: 'other-project',
        kind: 'fact',
        content: '范围外 A',
        tags: [],
        importance: 0.5,
        createdAt: 1,
        updatedAt: 1,
    };
    const exec = { agent: { session: { id: 's1' } } };
    const scoped = {
        ...service,
        search: async () => [{ record: outside, score: 0.8 }],
        visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: PROJECT_SCOPE }], source: 'explicit' as const }),
    };
    const absoluteTool = memorySearchTool({
        getService: () => ({
            ...scoped,
            visibilityPolicy: () => ({ level: 'absolute' as const, scopes: [{ scope: PROJECT_SCOPE }], source: 'explicit' as const }),
        }),
    });
    const denied = await absoluteTool.execute({ query: 'x' }, exec);
    assert.equal(denied.outOfScope, undefined, 'absolute 下没有索引(没有审批路径)');
    assert.deepEqual(denied.withheld, { count: 1, reason: 'absolute' });
    let asked = 0;
    const rejectedTool = memorySearchTool({
        getService: () => ({
            ...scoped,
            requestOutOfScope: async () => {
                asked += 1;
                return 'rejected' as const;
            },
        }),
    });
    const rejected = await rejectedTool.execute({ query: 'x', description: '查范围外', requestApproval: true }, exec);
    assert.equal(asked, 1, '显式要求时发起审批');
    assert.equal(rejected.records.length, 0);
    assert.deepEqual(rejected.withheld, { count: 1, reason: 'rejected' });
    assert.deepEqual(rejected.outOfScope?.scopes.map((entry) => [entry.scope, entry.records]), [['other-project', 1]], '拒绝后清单仍在,模型能再判断');
});
test('renderListResult:去重条目只给 id,提示用 memory_get 取全文', () => {
    const text = renderListResult({
        records: [
            { id: record.id, scope: 'global', kind: 'fact', updatedAt: 1, content: '正文一' },
            { id: bare.id, scope: 'session:s1', kind: 'note', updatedAt: 2, content: '', deduped: true },
        ],
    }, label);
    assert.ok(text.includes(`(全局/fact) 正文一`));
    assert.ok(text.includes('00000000'), '去重条目只显示短 id');
    assert.ok(!text.includes('只有基本字段的一条'));
    assert.ok(text.endsWith(DEDUPE_NOTE));
});
test('被可见域挡住时渲染真实原因:拒绝/超时/无法审批;绝对限制不出现 withheld', () => {
    const rejected = renderSearchResult({ records: [], withheld: { count: 3, reason: 'rejected' } }, label);
    assert.match(rejected, /没有找到可见范围内的相关记忆/);
    assert.match(rejected, /另有 3 条记忆/);
    assert.match(rejected, /用户拒绝了本次访问/);
    assert.match(rejected, /调整「记忆范围」/);
    const timeout = renderGetResult({ records: [], fields: ['content'], missing: ['deadbeef'], withheld: { count: 1, reason: 'timeout' } }, label);
    assert.match(timeout, /未找到：deadbeef/);
    assert.match(timeout, /5 分钟内没有得到答复/);
    assert.match(timeout, /按拒绝处理/);
    const unavailable = renderSearchResult({ records: [], withheld: { count: 2, reason: 'unavailable' } }, label);
    assert.match(unavailable, /无法发起审批/);
    const mixed = renderSearchResult({
        records: [{
                id: record.id,
                score: 0.5,
                scope: 'global',
                kind: 'fact',
                tags: [],
                updatedAt: record.updatedAt,
                summary: '短摘要',
            }],
        withheld: { count: 1, reason: 'rejected' },
    }, label);
    assert.match(mixed, /\[0\.500\] abcdef12 \(全局\/fact\) 短摘要/);
    assert.match(mixed, /用户拒绝了本次访问/);
});
test('renderSearchResult:去重 ID 单独成块,与带摘要条目之间空一行', () => {
    const text = renderSearchResult({
        records: [
            { id: 'aaaaaaaa-1111', score: 0.9, scope: 'global', kind: 'fact', tags: [], updatedAt: 1, summary: '摘要 A' },
            { id: 'bbbbbbbb-2222', score: 0.8, scope: 'global', kind: 'fact', tags: [], updatedAt: 1, summary: '', deduped: true },
            { id: 'cccccccc-3333', score: 0.7, scope: 'global', kind: 'fact', tags: [], updatedAt: 1, summary: '摘要 C' },
        ],
    }, label);
    assert.equal(text, `[0.900] aaaaaaaa (全局/fact) 摘要 A\n[0.700] cccccccc (全局/fact) 摘要 C\n\nbbbbbbbb\n\n${DEDUPE_NOTE}`, '裸 ID 与含摘要条目之间必须空一行,否则看起来像上一条的续行');
});
test('普通限制:memory_* 缺少 description 拒绝执行,提供后随审批载荷传给面板', async () => {
    const outside = {
        id: 'outside-1',
        scope: 'other-project',
        kind: 'fact',
        content: '范围外 A',
        tags: [],
        importance: 0.5,
        createdAt: 1,
        updatedAt: 1,
    };
    const scoped = {
        ...service,
        search: async () => [{ record: outside, score: 0.8 }],
        visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: PROJECT_SCOPE }], source: 'explicit' as const }),
    };
    let asked: {
        description?: string;
    } | undefined;
    const spy = {
        ...scoped,
        requestOutOfScope: async (_agent: unknown, input: {
            description?: string;
        }) => {
            asked = input;
            return 'allowed-once' as const;
        },
    };
    const exec = { agent: { session: { id: 's1' } } };
    const tool = memorySearchTool({ getService: () => spy });
    await assert.rejects(() => tool.execute({ query: 'x' }, exec), (error: {
        code?: string;
    }) => error.code === 'DESCRIPTION_REQUIRED', '普通限制下缺 description 直接拒绝,不发起审批');
    const result = await tool.execute({ query: 'x', description: '  查发布流程的坑  ', requestApproval: true }, exec);
    assert.equal(result.records.length, 1);
    assert.equal(asked?.description, '查发布流程的坑', 'description 折叠空白后随审批载荷传给面板');
});
test('普通限制+范围外命中:默认不发审批,description 校验不受新流程影响', async () => {
    const outside = {
        id: 'outside-1',
        scope: 'other-project',
        kind: 'fact',
        content: '范围外 A',
        tags: [],
        importance: 0.5,
        createdAt: 1,
        updatedAt: 1,
    };
    const scoped = {
        ...service,
        search: async () => [{ record: outside, score: 0.8 }],
        visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: PROJECT_SCOPE }], source: 'explicit' as const }),
    };
    let asked: {
        description?: string;
    } | undefined;
    const spy = {
        ...scoped,
        requestOutOfScope: async (_agent: unknown, input: {
            description?: string;
        }) => {
            asked = input;
            return 'allowed-once' as const;
        },
    };
    const exec = { agent: { session: { id: 's1' } } };
    const tool = memorySearchTool({ getService: () => spy });
    await assert.rejects(() => tool.execute({ query: 'x' }, exec), (error: {
        code?: string;
    }) => error.code === 'DESCRIPTION_REQUIRED', '普通限制下缺 description 直接拒绝(即使这次根本不会弹审批)');
    const result = await tool.execute({ query: 'x', description: '查发布流程的坑' }, exec);
    assert.equal(asked, undefined, '默认不发审批');
    assert.deepEqual(result.withheld, { count: 1, reason: 'out-of-scope' });
    assert.equal(result.outOfScope?.scopes[0]?.scope, 'other-project');
});
test('普通限制:绝对限制 / 无限制下不要求 description', async () => {
    const exec = { agent: { session: { id: 's1' } } };
    for (const level of ['absolute', 'none'] as const) {
        const tool = memorySearchTool({
            getService: () => ({
                ...service,
                visibilityPolicy: () => ({ level, scopes: [{ scope: 'global' }], source: 'explicit' as const }),
            }),
        });
        const result = await tool.execute({ query: 'pnpm' }, exec);
        assert.equal(result.records.length, 1, `${level}: 不传 description 也能执行`);
    }
});
test('renderHooksResult:试跑按时机分开展示并回显脚本真实输出 (0.38.0)', () => {
    const hook = {
        id: 'hook-12345678', name: '规范校验', phase: 'before-save' as const,
        code: 'function verify(){}', enabled: true, scopes: [], kinds: [],
        createdBy: 'user', createdAt: 1, updatedAt: 1, runCount: 0, errorCount: 0, rejectCount: 0,
    };
    const text = renderHooksResult({
        action: 'run', hooks: [hook],
        outcomes: [{ hook: { id: hook.id, name: hook.name, phase: 'before-save' }, ok: true, raw: { ok: true, note: 'via log' }, durationMs: 2 }],
    }, label);
    assert.ok(text.includes('保存前校验'), '带时机标签');
    assert.ok(text.includes('允许保存'), '校验器显示允许/拒绝，而不是笼统的通过');
    assert.ok(text.includes('脚本真实输出：'), '回显真实输出');
    assert.ok(text.includes('"note":"via log"'), '真实输出含脚本原始字段');
    const parseText = renderHooksResult({
        action: 'run', hooks: [{ ...hook, phase: 'before-inject' as const }],
        outcomes: [{ hook: { id: hook.id, name: hook.name, phase: 'before-inject' }, ok: true, drop: true, content: '概括句', durationMs: 1 }],
    }, label);
    assert.ok(parseText.includes('注入前解析'));
    assert.ok(parseText.includes('整条丢弃'));
    assert.ok(parseText.includes('改写后正文：概括句'));
});
test('memory_save.supersedes 的参数说明要求完整 id，并禁止 8 位短 id', () => {
    const tool = memorySaveTool({ getService: () => service });
    const params = tool.parameters as Record<string, {
        description?: string;
    }>;
    const text = params.supersedes?.description ?? '';
    assert.ok(text.length > 0, 'supersedes 必须有参数说明');
    assert.ok(text.includes('完整 id'), '必须写明要传完整 id');
    assert.ok(text.includes('8 位短 id'), '必须明确禁止 8 位短 id');
    assert.ok(text.includes('memory_get'), '必须给出拿完整 id 的办法（memory_get）');
    assert.ok(text.includes('36 位 UUID'), '必须给出完整 id 的形状');
    assert.ok(text.includes('必须显式带 scope'), '必须写明 supersedes 时 scope 不能省略');
    assert.ok(text.includes('写权限'), '必须写明目标作用域要有写权限');
});
test('memory_search 显式 scope 无命中时不重试、不跨作用域检索', async () => {
    const calls: unknown[] = [];
    const spy = {
        ...service,
        search: async (query: unknown) => {
            calls.push(query);
            return [];
        },
    };
    const tool = memorySearchTool({ getService: () => spy });
    const result = await tool.execute({ query: '完全不存在的内容', scope: PROJECT_SCOPE });
    assert.equal(calls.length, 1, '只调用一次 search，不自动重试');
    const call = calls[0] as { scope?: string; scopes?: unknown };
    assert.equal(call.scope, PROJECT_SCOPE);
    assert.equal(call.scopes, undefined, '不得偷偷传入全作用域列表');
    assert.deepEqual(result.records, []);
});
