import { noteError } from '../src/errors.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { buildAssociationGraph, personalizedPageRank, pickGraphExpansion, queryEntitySeeds, graphWeightFactor, canonicalEntityKey, detectCommunities, ENTITY_EDGE_PRIORITY, adaptiveExpansionBudget, } from '../src/retrieval/graph-expansion.ts';
function tempDir(prefix: string): string {
    return mkdtempSync(join(tmpdir(), prefix));
}
test('建图：共享实体连边，无关记录不连，谱系边生效', () => {
    const graph = buildAssociationGraph([
        { id: 'b', content: '/srv/app 的 nginx 配置在 /etc/nginx/sites-enabled' },
        { id: 'a', content: '用 pm2 管理 /srv/app 服务' },
        { id: 'c', content: '完全无关的一条记忆：周末去买菜' },
        { id: 'd', content: '另一条带 /srv/app 但补充了数据库的信息', supersedes: 'x' },
    ]);
    assert.ok(graph.adjacency.get('a')?.has('b'), 'a-b 应有实体边');
    assert.ok(graph.adjacency.get('a')?.has('d'), 'a-d 应有实体边');
    assert.equal(graph.adjacency.get('c')?.size ?? 0, 0, '无关记录不应连边');
    assert.ok(graph.nodes.includes('a'));
    assert.ok(graph.stats.edges >= 2, `至少两条边，实际 ${graph.stats.edges}`);
});
test('建图：输入顺序无关（确定性）', () => {
    const records = [
        { id: 'a', content: '用 pm2 管理 /srv/app 服务' },
        { id: 'b', content: '/srv/app 的 nginx 配置' },
        { id: 'c', content: 'port 8080 的调试记录' },
    ];
    const forward = buildAssociationGraph(records);
    const reversed = buildAssociationGraph([...records].reverse());
    const dump = (g: ReturnType<typeof buildAssociationGraph>): string => g.nodes.map((n) => `${n}:${[...(g.adjacency.get(n) ?? new Map()).entries()].map(([k, v]) => `${k}=${v.toFixed(6)}`).sort().join(',')}`).join('|');
    assert.equal(dump(forward), dump(reversed));
});
test('PPR：种子节点分数最高，且同一输入结果逐位相同', () => {
    const graph = buildAssociationGraph([
        { id: 'a', content: '用 pm2 管理 /srv/app 服务' },
        { id: 'b', content: '/srv/app 的 nginx 配置' },
        { id: 'c', content: '/srv/app 的数据库连接串在这里' },
        { id: 'd', content: '无关内容：今天天气不错' },
    ]);
    const ppr1 = personalizedPageRank(graph, [['a', 1]]);
    const ppr2 = personalizedPageRank(graph, [['a', 1]]);
    assert.deepEqual([...ppr1.entries()], [...ppr2.entries()], '确定性');
    assert.ok((ppr1.get('a') ?? 0) >= (ppr1.get('b') ?? 0), '种子分数应最高');
    assert.ok((ppr1.get('b') ?? 0) > 0, '通过共享实体应扩散到 b');
    assert.equal(ppr1.get('d') ?? 0, 0, '不连通节点不应有分数');
});
test('PPR：空种子返回空结果；非法种子被忽略', () => {
    const graph = buildAssociationGraph([{ id: 'a', content: 'x' }]);
    assert.equal(personalizedPageRank(graph, []).size, 0);
    assert.equal(personalizedPageRank(graph, [['missing', 1]]).size, 0);
    const ok = personalizedPageRank(graph, [['a', Number.NaN], ['a', 1]]);
    assert.deepEqual([...ok.keys()], ['a']);
});
test('pickGraphExpansion：排除已有候选、按相对分门槛与上限挑选', () => {
    const ppr = new Map([
        ['a', 1],
        ['b', 0.6],
        ['c', 0.4],
        ['d', 0.01],
        ['e', 0.5],
    ]);
    const picked = pickGraphExpansion({ ppr, avoid: new Set(['a']), limit: 2, minRelative: 0.3 });
    assert.deepEqual(picked.map((hit) => hit.id), ['b', 'e'], '排除 a、按分数降序、最多 2 条');
    assert.equal(picked[0]!.relative, 0.6, '相对分以全图最高 PPR 分为分母（含被排除的种子）');
    const none = pickGraphExpansion({ ppr: new Map(), avoid: new Set() });
    assert.deepEqual(none, []);
});
test('集成：实体桥接的第二条记忆被图增强补召回，关闭后不召回', async () => {
    const dir = tempDir('dsh-memory-graph-');
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: {
            graphExpansion: { enabled: true, minRecords: 2, seedCount: 4, limit: 4, minRelative: 0.02 },
        },
    });
    try {
        const a = await svc.save({ content: '用 pm2 管理 /srv/app 服务', scope: 'global', kind: 'note' });
        const b = await svc.save({ content: '/srv/app 的 nginx 配置在 /etc/nginx/sites-enabled', scope: 'global', kind: 'note' });
        const hits = await svc.search({ text: 'pm2', topK: 5 });
        const ids = hits.map((hit) => hit.record.id);
        assert.ok(ids.includes(a.id), '字面命中必须召回');
        assert.ok(ids.includes(b.id), `实体桥接记忆应被补召回（实际 ${JSON.stringify(ids)}）`);
        const bHit = hits.find((hit) => hit.record.id === b.id)!;
        assert.equal(bHit.graphExpanded, true, '图增强补召回的结果应带 graphExpanded 标记');
        const aHit = hits.find((hit) => hit.record.id === a.id)!;
        assert.equal(aHit.graphExpanded, undefined, '词法真命中不应被标记成图增强');
        const plainDir = tempDir('dsh-memory-graph-off-');
        const plain = new LocalMemoryService({
            storeDir: plainDir,
            scopes: { global: true, project: true },
            retrieval: { graphExpansion: { enabled: false } },
        });
        try {
            await plain.save({ content: '用 pm2 管理 /srv/app 服务', scope: 'global', kind: 'note' });
            await plain.save({ content: '/srv/app 的 nginx 配置在 /etc/nginx/sites-enabled', scope: 'global', kind: 'note' });
            const plainHits = await plain.search({ text: 'pm2', topK: 5 });
            assert.deepEqual(plainHits.map((hit) => hit.record.id).length, 1, '关闭图增强后只应召回字面命中');
        }
        finally {
            try {
                plain.flushSync();
            }
            catch (error) { noteError("source/memory-local/test/graph-expansion.test.ts", error); }
            rmSync(plainDir, { recursive: true, force: true });
        }
    }
    finally {
        try {
            svc.flushSync();
        }
        catch (error) { noteError("source/memory-local/test/graph-expansion.test.ts", error); }
        rmSync(dir, { recursive: true, force: true });
    }
});
test('queryEntitySeeds：查询里的实体直接映射成种子（不依赖词法命中）', () => {
    const graph = buildAssociationGraph([
        { id: 'a', content: '用 pm2 管理 /srv/app 服务' },
        { id: 'b', content: '/srv/app 的 nginx 配置在 /etc/nginx/sites-enabled' },
        { id: 'c', content: '无关内容：周末去买菜' },
    ]);
    const seeds = queryEntitySeeds('想知道 /srv/app 的部署方式', graph);
    const ids = seeds.map(([id]) => id);
    assert.ok(ids.includes('a') && ids.includes('b'), `共享实体应同时命中两条（实际 ${JSON.stringify(ids)}）`);
    assert.ok(!ids.includes('c'), '无关记录不应成为种子');
    assert.deepEqual(queryEntitySeeds('/srv/app', graph), queryEntitySeeds('/srv/app', graph));
    assert.deepEqual(queryEntitySeeds('今天天气不错', graph), []);
    assert.deepEqual(queryEntitySeeds('', graph), []);
});
test('graphWeightFactor：代码型查询降权、自然语言提权、有界', () => {
    const code = graphWeightFactor({ codeSignal: 1, naturalSignal: 0 });
    const natural = graphWeightFactor({ codeSignal: 0, naturalSignal: 1 });
    const neutral = graphWeightFactor({ codeSignal: 0, naturalSignal: 0 });
    assert.ok(code < neutral, `代码型应低于中性（${code} < ${neutral}）`);
    assert.ok(natural > neutral, `自然语言应高于中性（${natural} > ${neutral}）`);
    assert.ok(code >= 0.5 && natural <= 1.05, '系数保持在 0.5–1.05');
    assert.equal(graphWeightFactor({}), neutral);
});
test('0.72.0：面板关闭图增强后不再多跳补召回（settings 实时生效）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-graph-toggle-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { graphExpansion: { enabled: true, minRecords: 2 } } });
    try {
        const a = await svc.save({ scope: 'global', kind: 'note', content: '用 pm2 管理 /srv/app 服务' });
        const b = await svc.save({ scope: 'global', kind: 'note', content: '/srv/app 的 nginx 配置在 /etc/nginx/sites-enabled' });
        const before = await svc.search({ text: 'pm2', topK: 5 });
        assert.ok(before.some((hit) => hit.record.id === b.id), '默认开启时多跳应补召回 B');
        svc.updateInjectSettings({ graph: { enabled: false } });
        const after = await svc.search({ text: 'pm2', topK: 5 });
        assert.ok(after.some((hit) => hit.record.id === a.id), '词法真命中仍保留');
        assert.ok(!after.some((hit) => hit.record.id === b.id), '关闭后不应再补召回 B');
        svc.updateInjectSettings({ graph: { enabled: true } });
        const again = await svc.search({ text: 'pm2', topK: 5 });
        assert.ok(again.some((hit) => hit.record.id === b.id), '重新开启后恢复多跳');
        svc.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('0.76.0：实体消歧 —— 路径/标签的不同写法落到同一个图节点并合并边', () => {
    assert.equal(canonicalEntityKey({ type: 'path', normalized: '/srv//app/' }), canonicalEntityKey({ type: 'path', normalized: '/srv/app' }));
    assert.equal(canonicalEntityKey({ type: 'path', normalized: '\\srv\\app' }), canonicalEntityKey({ type: 'path', normalized: '/srv/app' }));
    assert.equal(canonicalEntityKey({ type: 'tag', normalized: 'Deploy' }), canonicalEntityKey({ type: 'tag', normalized: 'deploy' }));
    assert.equal(canonicalEntityKey({ type: 'version', normalized: 'V1.2.3' }), canonicalEntityKey({ type: 'version', normalized: '1.2.3' }));
    const graph = buildAssociationGraph([
        { id: 'a', content: '/srv//app 部署服务', tags: ['Deploy'] },
        { id: 'b', content: '\\srv\\app 的 nginx 配置', tags: ['deploy'] },
        { id: 'c', content: '无关内容：周末买菜' },
    ]);
    assert.deepEqual([...graph.entityDf.keys()].sort(), ['path:/srv/app', 'tag:deploy'], '不同写法应合并成两个实体');
    assert.equal(graph.entityDf.get('path:/srv/app'), 2);
    assert.equal(graph.entityDf.get('tag:deploy'), 2);
    const seeds = queryEntitySeeds('/srv/app 怎么部署', graph).map(([id]) => id);
    assert.ok(seeds.includes('a') && seeds.includes('b'), `查询实体种子应覆盖两种写法（实际 ${JSON.stringify(seeds)}）`);
    assert.ok(!seeds.includes('c'));
});
test('0.82.0：具体实体（path/url/version）的边权高于泛标签（tag）', () => {
    const graph = buildAssociationGraph([
        { id: 'p1', content: '部署在 /srv/shared 目录的服务' },
        { id: 'p2', content: '/srv/shared 的 nginx 配置' },
        { id: 't1', content: '发布流程记录', tags: ['发布'] },
        { id: 't2', content: '发布回滚方案', tags: ['发布'] },
    ]);
    const pathEdge = graph.adjacency.get('p1')?.get('p2') ?? 0;
    const tagEdge = graph.adjacency.get('t1')?.get('t2') ?? 0;
    assert.ok(pathEdge > 0 && tagEdge > 0);
    assert.ok(pathEdge > tagEdge, `path 边应高于 tag 边（${pathEdge} vs ${tagEdge}）`);
    assert.ok(ENTITY_EDGE_PRIORITY.path > ENTITY_EDGE_PRIORITY.tag);
});
test('0.82.0：detectCommunities —— 断开的两团归为两个社区，链式相连归为一个', () => {
    const pairs = buildAssociationGraph([
        { id: 'a1', content: '/srv/x 部署' },
        { id: 'a2', content: '/srv/x 配置' },
        { id: 'b1', content: '/srv/y 部署' },
        { id: 'b2', content: '/srv/y 配置' },
    ]);
    const labels = detectCommunities(pairs);
    assert.notEqual(labels.get('a1'), labels.get('b1'), '两个断开主题应是不同社区');
    assert.equal(labels.get('a1'), labels.get('a2'));
    assert.equal(labels.get('b1'), labels.get('b2'));
    assert.deepEqual(detectCommunities(pairs), labels);
    const bridged = buildAssociationGraph([
        { id: 'a1', content: '/srv/x 部署' },
        { id: 'a2', content: '/srv/x 配置，同时引用 /srv/y' },
        { id: 'b1', content: '/srv/y 部署' },
        { id: 'b2', content: '/srv/y 配置' },
    ]);
    const bridgedLabels = detectCommunities(bridged);
    assert.equal(new Set(bridgedLabels.values()).size, 1, '桥接后应合并成一个社区');
});
test('0.82.0：pickGraphExpansion 社区上限 —— 单一社区不刷屏，多社区都能进入', () => {
    const ppr = new Map([
        ['a1', 0.9], ['a2', 0.8], ['a3', 0.7], ['a4', 0.6],
        ['b1', 0.5], ['b2', 0.4],
    ]);
    const labels = new Map([
        ['a1', 'A'], ['a2', 'A'], ['a3', 'A'], ['a4', 'A'],
        ['b1', 'B'], ['b2', 'B'],
    ]);
    const picks = pickGraphExpansion({ ppr, limit: 8, minRelative: 0, community: { labels, maxPerCommunity: 2 } });
    const ids = picks.map((hit) => hit.id);
    assert.deepEqual(ids.sort(), ['a1', 'a2', 'b1', 'b2'], `每个社区至多 2 条（实际 ${JSON.stringify(ids)}）`);
    const all = pickGraphExpansion({ ppr, limit: 8, minRelative: 0 });
    assert.equal(all.length, 6);
});
test('0.86.0：自适应预算 —— 小库最多补 3 条、门槛提高；大库保持默认', () => {
    const base = { minRecords: 6, deficit: 0, limit: 8, seedCount: 6, minRelative: 0.08 };
    const small = adaptiveExpansionBudget({ ...base, recordCount: 12 });
    assert.equal(small.smallGraph, true);
    assert.ok(small.limit <= 3, `小库补召回上限应 ≤3（实际 ${small.limit}）`);
    assert.ok(small.seedCount <= 4, '小库种子应 ≤4');
    assert.ok(small.minRelative > base.minRelative, '小库门槛应更高');
    const large = adaptiveExpansionBudget({ ...base, recordCount: 120 });
    assert.equal(large.smallGraph, false);
    assert.equal(large.limit, 2, '无缺口时最多补 2 条（防稀释）');
    assert.equal(large.seedCount, 6);
    assert.equal(large.minRelative, base.minRelative);
    const deficitSmall = adaptiveExpansionBudget({ ...base, recordCount: 12, deficit: 3 });
    assert.ok(deficitSmall.limit <= 3);
    assert.ok(deficitSmall.seedCount >= 4);
    const deficitLarge = adaptiveExpansionBudget({ ...base, recordCount: 120, deficit: 3 });
    assert.ok(deficitLarge.limit > large.limit, '大库 deficit 时上限放宽（8→12）');
});
test('图增强：minRecords 按全库规模判断，局部桥接邻域小也能补召回', async () => {
    const dir = tempDir('dsh-graph-min-records-');
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        cognitive: { arbiter: { enabled: false } },
        retrieval: {
            vector: { enabled: false },
            graphExpansion: { enabled: true, minRecords: 4, seedCount: 6, limit: 6, minRelative: 0.02 },
        },
    });
    try {
        const a = await svc.save({ content: '用 pm2 管理 /srv/app 服务', scope: 'global', kind: 'note' });
        const b = await svc.save({ content: '/srv/app 的 nginx 配置在 /etc/nginx/sites-enabled', scope: 'global', kind: 'note' });
        for (let i = 0; i < 4; i += 1)
            await svc.save({ content: `无关记录 ${i}：周末去公园`, scope: 'global', kind: 'note' });
        const hits = await svc.search({ text: 'pm2', topK: 5 });
        assert.ok(hits.some((hit) => hit.record.id === a.id), '字面命中必须召回');
        const bridged = hits.find((hit) => hit.record.id === b.id);
        assert.ok(bridged, '全库达到 minRecords 时，局部两节点桥接也应触发图增强');
        assert.equal(bridged.graphExpanded, true);
    }
    finally {
        try { svc.flushSync(); } catch (error) { noteError("source/memory-local/test/graph-expansion.test.ts", error); }
        rmSync(dir, { recursive: true, force: true });
    }
});
