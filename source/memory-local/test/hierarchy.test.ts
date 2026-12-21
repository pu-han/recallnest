import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planDailySummaries, planGlobalSummaries, planTopicSummaries } from '../src/cognitive/hierarchy.ts';
import { LocalMemoryService } from '../src/index.ts';
const DAY = 86400000;
test('hierarchy：同 scope 同日 episodic ≥3 条才出日摘要', () => {
    const now = Date.UTC(2026, 11, 14, 12);
    const records = [
        { id: 'a', scope: 'project:x', kind: 'note', content: '部署脚本要先用 verify:all 自检，再回滚缓存。', createdAt: now, importance: 0.7 },
        { id: 'b', scope: 'project:x', kind: 'note', content: '部署脚本要先用 verify:all 自检，再回滚缓存。', createdAt: now - 1000 },
        { id: 'c', scope: 'project:x', kind: 'note', content: '审计链写入前先确认 ledger 连续，避免断链。', createdAt: now - 2000 },
        { id: 'd', scope: 'project:x', kind: 'fact', content: '事实记录不进入日摘要。', createdAt: now - 3000 },
    ];
    const plans = planDailySummaries(records, { now, minEpisodes: 3, maxChars: 200 });
    assert.equal(plans.length, 1);
    assert.equal(plans[0]!.scope, 'project:x');
    assert.ok(plans[0]!.content.startsWith('2026-12-14 · '));
    assert.ok(plans[0]!.content.includes('verify:all'));
    assert.equal(plans[0]!.sourceIds.length, 3, '事实记录不参与');
    assert.ok(plans[0]!.content.length <= 200);
});
test('hierarchy：跨天同实体 ≥2 天才出主题摘要', () => {
    const daily = [
        { scope: 'project:x', kind: 'note' as const, content: '2026-12-13 · 用 llama-server 跑 bge-m3 嵌入', tags: ['daily'], importance: 0.7, sourceIds: [] },
        { scope: 'project:x', kind: 'note' as const, content: '2026-12-14 · llama-server 的端口是 8078', tags: ['daily'], importance: 0.8, sourceIds: [] },
    ];
    const topics = planTopicSummaries(daily, { minDays: 2, maxChars: 200 });
    assert.ok(topics.length >= 1);
    assert.ok(topics[0]!.content.startsWith('主题 · '));
    assert.ok(topics[0]!.content.includes('覆盖 2 天'));
    assert.ok(planTopicSummaries(daily.slice(0, 1), { minDays: 2 }).length === 0);
});
test('hierarchy：重放运行生成日摘要并把来源标 part_of，二次运行幂等', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hierarchy-'));
    try {
        const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } }, cognitive: { hierarchy: { enabled: true, minEpisodesPerDay: 3 } } } as never);
        const ids: string[] = [];
        for (const content of ['部署脚本先跑 verify:all 自检', '回滚缓存需要先清空旧分片', '审计链写入前确认 ledger 连续'])
            ids.push((await svc.save({ scope: 'global', kind: 'note', content } as never)).id);
        const first = await svc.runReplayPass({ force: true });
        assert.ok(first.hierarchized.length >= 1, '应生成日摘要');
        const daily = (await svc.list({ scopes: ['global'], limit: 100 })).filter((record) => (record.tags ?? []).includes('daily'));
        assert.equal(daily.length, 1);
        const links = svc.links.edges().filter(([from]) => from === daily[0]!.id);
        assert.equal(links.length, 3, '三条来源都应有 part_of 边');
        const second = await svc.runReplayPass({ force: true });
        assert.equal(second.hierarchized.length, 0, '同一批内容不应重复生成');
        svc.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('hierarchy：日摘要继承成员的敏感标签（防止 secret 内容被摘要成明文）', () => {
    const now = Date.UTC(2026, 11, 14, 12);
    const records = [
        { id: 'a', scope: 'global', kind: 'note', content: '生产库口令是 hunter2，测试时别外传。', createdAt: now, tags: ['secret'] },
        { id: 'b', scope: 'global', kind: 'note', content: '生产库口令是 hunter2，测试时别外传。', createdAt: now - 1000, tags: ['secret'] },
        { id: 'c', scope: 'global', kind: 'note', content: '审计链写入前先确认 ledger 连续。', createdAt: now - 2000, tags: ['ops'] },
    ];
    const plans = planDailySummaries(records, { now, minEpisodes: 2, maxChars: 200, sensitiveTags: ['secret'] });
    assert.equal(plans.length, 1);
    assert.ok(plans[0]!.tags.includes('daily'), '仍标记为日摘要');
    assert.ok(plans[0]!.tags.includes('secret'), '敏感标签必须继承，否则落盘时不会被加密');
});

test('hierarchy：主题摘要继承敏感标签并携带日摘要下标', () => {
    const daily = [
        { scope: 'global', kind: 'note' as const, content: '2026-12-13 · 用 llama-server 跑 bge-m3 嵌入', tags: ['daily', 'secret'], importance: 0.7, sourceIds: ['a'] },
        { scope: 'global', kind: 'note' as const, content: '2026-12-14 · llama-server 的端口是 8078', tags: ['daily'], importance: 0.8, sourceIds: ['b'] },
    ];
    const topics = planTopicSummaries(daily, { minDays: 2, maxChars: 200, sensitiveTags: ['secret'] });
    assert.ok(topics.length >= 1);
    assert.ok(topics[0]!.tags.includes('secret'), '任一成员敏感则主题摘要敏感');
    assert.deepEqual(topics[0]!.sourceIndexes, [0, 1], '主题摘要必须指向它的日摘要来源');
});
test('hierarchy：主题之上再生成全局摘要，保留主题下标与敏感标签', () => {
    const topics = [
        { scope: 'global', kind: 'fact' as const, content: '主题 · llama-server：覆盖 2 天 —— 本地嵌入', tags: ['topic', 'consolidated'], importance: 0.8, sourceIds: [] },
        { scope: 'global', kind: 'fact' as const, content: '主题 · bge-m3：覆盖 2 天 —— 1024 维', tags: ['topic', 'consolidated', 'secret'], importance: 0.7, sourceIds: [] },
    ];
    const globals = planGlobalSummaries(topics, { minTopics: 2, maxChars: 200, sensitiveTags: ['secret'] });
    assert.equal(globals.length, 1);
    assert.ok(globals[0]!.content.startsWith('全局 · 覆盖 2 个主题'));
    assert.deepEqual(globals[0]!.sourceIndexes, [0, 1]);
    assert.ok(globals[0]!.tags.includes('global'));
    assert.ok(globals[0]!.tags.includes('secret'), '全局摘要继承下级敏感标签');
    assert.equal(planGlobalSummaries(topics.slice(0, 1), { minTopics: 2 }).length, 0);
});
test('hierarchy：重放生成日→主题→全局三层并可追溯 part_of', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hierarchy-global-'));
    try {
        const svc = new LocalMemoryService({
            storeDir: dir,
            scopes: { global: true },
            retrieval: { vector: { enabled: false } },
            cognitive: {
                arbiter: { enabled: false },
                hierarchy: { enabled: true, minEpisodesPerDay: 2, minDaysPerTopic: 2, minTopicsPerGlobal: 2 },
            },
        } as never);
        const day1 = Date.now() - 2 * DAY;
        const day2 = Date.now() - DAY;
        for (const [content, validFrom] of [
            ['llama-server 用 bge-m3 生成嵌入，pm2 负责进程管理', day1],
            ['bge-m3 端口 8078，pm2 守护 llama-server', day1],
            ['llama-server 重启后加载 bge-m3', day2],
            ['pm2 管理 bge-m3 与 llama-server', day2],
        ] as const)
            await svc.save({ scope: 'global', kind: 'note', content, validFrom } as never);
        await svc.runReplayPass({ force: true });
        const records = await svc.list({ scopes: ['global'], limit: 100 });
        const daily = records.filter((record) => (record.tags ?? []).includes('daily'));
        const topics = records.filter((record) => (record.tags ?? []).includes('topic'));
        const globals = records.filter((record) => (record.tags ?? []).includes('global'));
        assert.equal(daily.length, 2);
        assert.ok(topics.length >= 2);
        assert.equal(globals.length, 1);
        const links = svc.links.edges().filter(([from]) => from === globals[0]!.id);
        assert.ok(links.length >= 2, '全局摘要应通过 part_of 指向主题摘要');
        svc.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
