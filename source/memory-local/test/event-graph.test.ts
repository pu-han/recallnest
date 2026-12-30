import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildEventGraph, causalDescendants, queryEventTimeline, queryEventTimelinePage } from '../src/cognitive/event-graph.ts';
import { LocalMemoryService } from '../src/index.ts';
test('事件图谱：Episode/Event/Fact、因果边、有效期与时间线查询', () => {
    const graph = buildEventGraph([
        { id: 'a', content: '发布失败', kind: 'fact', episodeId: 'ep-1', eventAt: 1000, createdAt: 1000, validFrom: 1000, validUntil: 5000 },
        { id: 'b', content: '回滚发布', kind: 'fact', episodeId: 'ep-1', eventAt: 2000, createdAt: 1000, causes: ['a'] },
        { id: 'c', content: '值班通知', kind: 'fact', episodeId: 'ep-2', createdAt: 3000 },
    ]);
    assert.equal(graph.facts.length, 3);
    assert.equal(graph.episodes.length, 2);
    assert.equal(graph.episodes[0]?.eventIds.length, 2);
    assert.deepEqual(graph.causalEdges, [{ from: 'a', to: 'b' }]);
    assert.deepEqual(causalDescendants(graph, 'a').map((fact) => fact.id), ['b']);
    assert.deepEqual(queryEventTimeline(graph, { episodeId: 'ep-1' }).map((fact) => fact.id), ['a', 'b']);
    assert.deepEqual(queryEventTimeline(graph, { at: 2000 }).map((fact) => fact.id), ['a', 'b', 'c']);
    assert.deepEqual(queryEventTimeline(graph, { at: 6000 }).map((fact) => fact.id), ['b', 'c']);
    assert.deepEqual(queryEventTimeline(graph, { causesOf: 'a' }).map((fact) => fact.id), ['b']);
    assert.deepEqual(queryEventTimeline(graph, { from: 1500, to: 2500 }).map((fact) => fact.id), ['b']);
    assert.deepEqual(queryEventTimeline(graph, { limit: 1 }).map((fact) => fact.id), ['a']);
    const page = queryEventTimelinePage(graph, { limit: 1, offset: 1 });
    assert.deepEqual(page.facts.map((fact) => fact.id), ['b']);
    assert.equal(page.total, 3);
    assert.equal(page.offset, 1);
    assert.equal(page.limit, 1);
    assert.equal(page.hasMore, true);
    assert.equal(queryEventTimelinePage(graph, { limit: 1, offset: 2 }).hasMore, false);
});
test('事件图谱：supersedes/derivedFrom 自动成为因果边，缺省 episodeId 自动分组', () => {
    const graph = buildEventGraph([
        { id: 'old', content: '旧规则', kind: 'fact', scope: 'global', createdAt: 1000 },
        { id: 'fresh', content: '新规则', kind: 'fact', scope: 'global', createdAt: 2000, supersedes: 'old' },
        { id: 'derived', content: '派生规则', kind: 'fact', scope: 'global', createdAt: 3000, derivedFrom: ['old'] },
    ]);
    assert.ok(graph.causalEdges.some((edge) => edge.from === 'old' && edge.to === 'fresh'), 'supersedes 建因果边');
    assert.ok(graph.causalEdges.some((edge) => edge.from === 'old' && edge.to === 'derived'), 'derivedFrom 建因果边');
    const auto = graph.episodes.filter((episode) => episode.id.startsWith('auto:global:'));
    assert.equal(auto.length, 1, '缺省 episodeId 按 scope+日期自动分组');
    assert.equal(auto[0]?.factIds.length, 3);
});
test('事件图谱：save 支持 episodeId/eventAt/causes/validFrom/validUntil，检索按有效期与情景/因果补召回', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-eventgraph-'));
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const a = await svc.save({ scope: 'global', kind: 'fact', content: '星图项目使用 redis 缓存', episodeId: 'ep-1', eventAt: 1000 });
        const b = await svc.save({ scope: 'global', kind: 'fact', content: '值班负责人陈默 联系方式见值班表', episodeId: 'ep-1', eventAt: 2000 });
        const c = await svc.save({ scope: 'global', kind: 'fact', content: '完全无关的天气记录', episodeId: 'ep-2' });
        const d = await svc.save({ scope: 'global', kind: 'fact', content: '发布失败后的回滚动作', causes: [a.id], eventAt: 3000 });
        const hits = await svc.search({ text: 'redis 缓存', scopes: ['global'], topK: 5 });
        const ids = hits.map((hit) => hit.record.id);
        assert.ok(ids.includes(a.id), '词法真命中保留');
        assert.ok(ids.includes(b.id), '同一 episode 的记忆被补召回');
        assert.ok(ids.includes(d.id), '因果后继被补召回');
        assert.equal(ids.includes(c.id), false, '无关 episode 不补召回');
        const graph = svc.eventGraph();
        assert.ok(graph.episodes.some((episode) => episode.id === 'ep-1' && episode.factIds.length === 2));
        const timeline = svc.eventTimeline({ episodeId: 'ep-1' });
        assert.deepEqual(timeline.map((fact) => fact.id), [a.id, b.id]);
        const now = Date.now();
        const future = await svc.save({ scope: 'global', kind: 'fact', content: '未来才生效的规则', validFrom: now + 5000 });
        const expired = await svc.save({ scope: 'global', kind: 'fact', content: '已经过期的规则', validUntil: now + 1000 });
        const before = await svc.search({ text: '未来才生效', scopes: ['global'], topK: 5, asOf: now + 1000 });
        assert.equal(before.some((hit) => hit.record.id === future.id), false, 'validFrom 之前不可见');
        const active = await svc.search({ text: '未来才生效', scopes: ['global'], topK: 5, asOf: now + 6000 });
        assert.equal(active.some((hit) => hit.record.id === future.id), true, '有效期内可见');
        const expiredAfter = await svc.search({ text: '已经过期', scopes: ['global'], topK: 5, asOf: now + 2000 });
        assert.equal(expiredAfter.some((hit) => hit.record.id === expired.id), false, 'validUntil 之后不可见');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('时序图：同一 episode 的补召回按距种子事件的时间远近降权', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-eventgraph-time-'));
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const seed = await svc.save({ scope: 'global', kind: 'fact', content: 'zephyr 触发事件', episodeId: 'ep-time', eventAt: 1000 });
        const near = await svc.save({ scope: 'global', kind: 'fact', content: '紧邻动作 alpha', episodeId: 'ep-time', eventAt: 2000 });
        const far = await svc.save({ scope: 'global', kind: 'fact', content: '远期动作 omega', episodeId: 'ep-time', eventAt: 90000 });
        const hits = await svc.search({ text: 'zephyr', scopes: ['global'], topK: 5 });
        const ids = hits.map((hit) => hit.record.id);
        assert.ok(ids.includes(seed.id));
        assert.ok(ids.includes(near.id), '同 episode 的邻近动作应被补召回');
        assert.ok(ids.includes(far.id), '同 episode 的远期动作也应保留为候选');
        assert.ok(ids.indexOf(near.id) < ids.indexOf(far.id), '时间更近的动作应排在远期动作之前');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('事件图谱缓存：重复读取复用，access-touch 不失效，事件字段变化才重建', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-eventgraph-cache-'));
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const seed = await svc.save({ scope: 'global', kind: 'fact', content: 'cache seed 触发事件', episodeId: 'ep-cache', eventAt: 1000 });
        const first = svc.eventGraph();
        assert.strictEqual(svc.eventGraph(), first, '无变更时应复用同一份事件图');
        await svc.search({ text: 'cache seed', scopes: ['global'], topK: 5 });
        assert.strictEqual(svc.eventGraph(), first, '只更新访问计数/强度不应让事件图缓存失效');
        const next = await svc.save({ scope: 'global', kind: 'fact', content: 'cache seed 后续动作', episodeId: 'ep-cache', eventAt: 2000 });
        const rebuilt = svc.eventGraph();
        assert.notStrictEqual(rebuilt, first, '事件字段变化后必须重建');
        assert.ok(rebuilt.facts.some((fact) => fact.id === seed.id) && rebuilt.facts.some((fact) => fact.id === next.id));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('事件图持久化快照：重启后复用；未刷盘的脏状态不读旧快照，flush 后补写', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-eventgraph-persist-'));
    const config = {
        storeDir: dir, scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    };
    try {
        const svc = new LocalMemoryService(config);
        const seed = await svc.save({ scope: 'global', kind: 'fact', content: 'persist seed', episodeId: 'ep-persist', eventAt: 1000 });
        svc.store.flush();
        const first = svc.eventGraph();
        assert.ok(first.facts.some((fact) => fact.id === seed.id));
        svc.flushSync();
        const cacheFile = join(dir, 'event-graph-cache.json');
        const snapshot = JSON.parse(readFileSync(cacheFile, 'utf8'));
        snapshot.graph.facts[0].content = '来自磁盘快照';
        writeFileSync(cacheFile, JSON.stringify(snapshot), 'utf8');
        const svc2 = new LocalMemoryService(config);
        const loaded = svc2.eventGraph();
        assert.equal(loaded.facts[0]?.content, '来自磁盘快照', '干净状态下必须优先复用磁盘快照');
        const next = await svc2.save({ scope: 'global', kind: 'fact', content: 'persist next', episodeId: 'ep-persist', eventAt: 2000 });
        const beforeFlush = svc2.eventGraph();
        assert.ok(beforeFlush.facts.some((fact) => fact.id === next.id), '脏状态不能拿旧快照顶替当前内存记录');
        assert.notEqual(beforeFlush.facts[0]?.content, '来自磁盘快照');
        svc2.store.flush();
        const afterFlush = svc2.eventGraph();
        assert.strictEqual(afterFlush, beforeFlush, 'flush 不应改变同一份内存图，只补写快照');
        const persisted = JSON.parse(readFileSync(cacheFile, 'utf8'));
        assert.ok(persisted.graph.facts.some((fact: { id: string }) => fact.id === next.id), 'flush 后缓存文件必须同步到新图');
        svc2.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('事件图可见视图：与 list 使用相同的会话可见性与生命周期过滤', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-eventgraph-view-'));
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    const agent = { session: { header: { id: 's1', cwd: 'D:/w' } } };
    try {
        const globalRecord = await svc.save({ scope: 'global', kind: 'fact', content: '全局可见事件', eventAt: 1000 });
        await svc.save({ scope: 'project:D:/w', kind: 'fact', content: '项目隐藏事件', eventAt: 2000 });
        svc.setSessionVisibility('s1', { level: 'absolute', scopes: [{ scope: 'global' }] });
        const view = svc.eventGraphView({
            scopes: ['global', 'project:D:/w'],
            agent,
            includeExpired: true,
            includeSuperseded: true,
            includeDormant: true,
        });
        assert.equal(view.total, 1);
        assert.equal(view.visible, 1);
        assert.deepEqual(view.graph.facts.map((fact) => fact.content), ['全局可见事件']);
        await svc.requestBlock(agent, { id: globalRecord.id, level: 'session', reason: '测试降噪' });
        const blockedView = svc.eventGraphView({
            scopes: ['global', 'project:D:/w'],
            agent,
            includeExpired: true,
            includeSuperseded: true,
            includeDormant: true,
        });
        assert.equal(blockedView.total, 0, '会话级 block 必须从可见事件图中移除');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
