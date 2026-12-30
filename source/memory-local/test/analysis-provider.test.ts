import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import type { RelationRecord } from '../src/analysis/types.ts';
const SCOPE = 'project:/analysis';
function makeService(dir: string, analysis?: {
    auto?: boolean;
    autoAdjudicate?: boolean;
    autoConfirmThreshold?: number;
}) {
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, ...(analysis !== undefined ? { analysis } : {}) });
    svc.setProjectScope(SCOPE);
    return svc;
}
const waitTask = async (svc: LocalMemoryService) => {
    for (let i = 0; i < 400; i++) {
        const task = svc.analysisLatestTask();
        if (task !== null && task.status !== 'running' && task.status !== 'queued')
            return task;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('分析任务超时');
};
test('智能关系分析：全量分析产出关系/冲突/聚类，确认后进入图谱', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-analysis-provider-'));
    const svc = makeService(dir, { auto: false, autoAdjudicate: false });
    try {
        const a = await svc.save({ scope: SCOPE, kind: 'fact', content: '项目使用 PostgreSQL 数据库存储' });
        const b = await svc.save({ scope: SCOPE, kind: 'fact', content: '项目已迁移到 Neo4j 数据库' });
        const c = await svc.save({ scope: SCOPE, kind: 'fact', content: '构建端口是 8080，使用 npm 构建' });
        const d = await svc.save({ scope: SCOPE, kind: 'fact', content: '构建端口是 9090，使用 npm 构建' });
        const e = await svc.save({ scope: SCOPE, kind: 'fact', content: '设备架构是 arm64，Termux 环境' });
        const store = svc.store.peek(SCOPE)!;
        const vectors: Array<[
            string,
            number[]
        ]> = [
            [a.id, [1, 0, 0]], [b.id, [0.9, 0.1, 0]], [c.id, [0, 1, 0]], [d.id, [0, 0.9, 0.1]], [e.id, [0.8, 0, 0.2]],
        ];
        for (const [id, values] of vectors) {
            const vec = Float32Array.from(values);
            store.appendVector(id, vec);
        }
        const started = await svc.analysisRun({ mode: 'full' });
        assert.equal(started.mode, 'full');
        const task = await waitTask(svc);
        assert.equal(task.status, 'done', task.error ?? '');
        assert.ok(existsSync(join(dir, 'analysis', 'snapshot.json')), '分析快照（聚类/演化/路径）应落盘');
        assert.equal(existsSync(join(dir, 'analysis', 'graph.json')), false, '图谱改为即时构建,不再落盘 graph.json');
        const overview = svc.analysisOverview();
        assert.ok(overview.analyzedMemories >= 5);
        assert.ok(overview.suggested >= 1, '应发现潜在关系');
        assert.ok(overview.conflictsPending >= 1, '应发现冲突');
        const relations = svc.analysisRelations({ status: 'suggested' });
        assert.ok(relations.length >= 1);
        const relation = relations[0]!;
        assert.ok(relation.evidence.length >= 1, '关系必须有依据');
        assert.ok(relation.confidenceScore > 0 && relation.confidenceScore <= 1);
        const confirmed = svc.analysisRelationAction({ id: relation.id, action: 'confirm' });
        assert.equal(confirmed.status, 'confirmed');
        assert.equal(svc.analysisOverview().confirmed >= 1, true);
        const graph = svc.analysisGraph();
        assert.ok(graph.edges.some((edge) => edge.status === 'confirmed'), '确认后的关系应进入图谱');
        const conflicts = svc.analysisConflicts();
        assert.ok(conflicts.length >= 1);
        const resolved = svc.analysisConflictAction({ id: conflicts[0]!.id, action: 'resolved' });
        assert.equal(resolved.status, 'resolved');
        assert.ok(Array.isArray(svc.analysisClusters()));
        assert.ok(Array.isArray(svc.analysisEvolution({ limit: 10 })));
        assert.ok(Array.isArray(svc.analysisPaths({ from: 'tool:postgresql', to: 'tool:neo4j' }).paths));
        assert.ok(svc.analysisHistory({ limit: 5 }).length >= 1);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('智能关系分析：增量只分析新增/变化记忆，手动关系可创建', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-analysis-incr-'));
    const svc = makeService(dir);
    try {
        const a = await svc.save({ scope: SCOPE, kind: 'fact', content: '缓存使用 Redis 实现' });
        svc.store.peek(SCOPE)!.appendVector(a.id, Float32Array.from([1, 0, 0]));
        await svc.analysisRun({ mode: 'full' });
        const first = await waitTask(svc);
        assert.equal(first.status, 'done');
        const b = await svc.save({ scope: SCOPE, kind: 'fact', content: '缓存使用 Redis 集群，构建端口 8080，使用 npm' });
        svc.store.peek(SCOPE)!.appendVector(b.id, Float32Array.from([0.95, 0.05, 0]));
        await svc.analysisRun({ mode: 'incremental' });
        const second = await waitTask(svc);
        assert.equal(second.status, 'done', second.error ?? '');
        assert.ok(second.analyzed >= 1, '增量应至少分析新记忆');
        assert.ok(second.analyzed < second.total + 1);
        const graphNodes = svc.analysisGraph().nodes;
        assert.ok(graphNodes.length >= 2, '图谱至少有 2 个实体');
        const manual = svc.analysisCreateRelation({
            sourceEntityId: graphNodes[0]!.id, targetEntityId: graphNodes[1]!.id, relationshipType: 'manual',
            evidenceText: '用户手动建立', sourceMemoryIds: [a.id],
        });
        assert.equal(manual.status, 'confirmed');
        assert.equal(manual.relationshipType, 'manual');
        assert.ok(svc.analysisGraph().edges.some((edge) => edge.type === 'manual'));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('自动分析：概览请求触发分析，自动确认强关系并自动裁决冲突', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-analysis-auto-'));
    const svc = makeService(dir, { autoAdjudicate: true, autoConfirmThreshold: 0.4 });
    try {
        const a = await svc.save({ scope: SCOPE, kind: 'fact', content: '项目使用 PostgreSQL 数据库存储' });
        const b = await svc.save({ scope: SCOPE, kind: 'fact', content: '项目已迁移到 Neo4j 数据库' });
        const c = await svc.save({ scope: SCOPE, kind: 'fact', content: '构建端口是 8080，使用 npm 构建' });
        const d = await svc.save({ scope: SCOPE, kind: 'fact', content: '构建端口是 9090，使用 npm 构建' });
        const e = await svc.save({ scope: SCOPE, kind: 'fact', content: '设备架构是 arm64，Termux 环境' });
        const store = svc.store.peek(SCOPE)!;
        for (const [id, values] of [
            [a.id, [1, 0, 0]],
            [b.id, [0.9, 0.1, 0]],
            [c.id, [0, 1, 0]],
            [d.id, [0, 0.9, 0.1]],
            [e.id, [0.8, 0, 0.2]],
        ] as Array<[string, number[]]>)
            store.appendVector(id, Float32Array.from(values));
        const initial = svc.analysisOverview();
        assert.notEqual(initial.running, null, '概览请求应自动触发分析');
        const firstTask = await waitTask(svc);
        assert.equal(firstTask.mode, 'full');
        const overview = svc.analysisOverview();
        assert.ok(overview.lastAnalyzedAt !== undefined, '概览请求应自动触发分析');
        assert.equal(overview.analyzedMemories, overview.totalMemories, '全部分析完成');
        assert.ok(overview.confirmed >= 1, '强关系应自动确认');
        assert.equal(overview.suggested, 0, '关系应自动裁决完，不留在推荐队列');
        assert.ok(Array.isArray(svc.analysisClusters()));
        const conflicts = svc.analysisConflicts({ limit: 50 });
        assert.ok(conflicts.length >= 1, '应发现待裁决冲突');
        assert.ok(conflicts.every((item) => item.status === 'resolved' || item.status === 'ignored'), '冲突应自动裁决');
        assert.ok(conflicts.some((item) => item.resolution !== undefined), '自动裁决要留痕');
        assert.ok(svc.analysisGraph().edges.length >= 1, '自动确认的关系应进入图谱');
        const tasks = svc.analysisHistory({ limit: 10 }).length;
        svc.analysisOverview();
        assert.equal(svc.analysisHistory({ limit: 10 }).length, tasks, '没有变化时不重复分析');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('增量分析不覆盖已有的聚类与路径快照', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-analysis-incremental-snapshot-'));
    const svc = makeService(dir, { auto: false, autoAdjudicate: false });
    try {
        const a = await svc.save({ scope: SCOPE, kind: 'fact', content: '部署脚本安装后先跑测试' });
        const b = await svc.save({ scope: SCOPE, kind: 'fact', content: '发布流程要求全量测试' });
        svc.store.peek(SCOPE)!.appendVector(a.id, Float32Array.from([1, 0, 0]));
        svc.store.peek(SCOPE)!.appendVector(b.id, Float32Array.from([0.9, 0.1, 0]));
        await svc.analysisRun({ mode: 'full' });
        const full = await waitTask(svc);
        assert.equal(full.status, 'done');
        const clusters = svc.analysisClusters().length;
        const paths = svc.analysisPaths({ from: 'tool:npm', to: 'tool:redis' }).paths.length;
        await svc.save({ scope: SCOPE, kind: 'fact', content: '缓存使用 Redis 集群' });
        await svc.analysisRun({ mode: 'incremental' });
        const incremental = await waitTask(svc);
        assert.equal(incremental.mode, 'incremental');
        assert.equal(svc.analysisClusters().length, clusters, '增量不应把聚类快照覆盖成退化结果');
        assert.equal(svc.analysisPaths({ from: 'tool:npm', to: 'tool:redis' }).paths.length, paths);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('图谱扩召回：确认的关系把关联记忆带入检索结果', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-analysis-expand-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
        analysis: { auto: false, autoAdjudicate: false },
    });
    svc.setProjectScope(SCOPE);
    try {
        const a = await svc.save({ scope: SCOPE, kind: 'fact', content: 'Termux 环境已经装好' });
        const b = await svc.save({ scope: SCOPE, kind: 'fact', content: '系统内核版本记录' });
        svc.analysisCreateRelation({ sourceEntityId: 'os:termux', targetEntityId: 'os:android', relationshipType: 'entity', evidenceText: '共现', sourceMemoryIds: [a.id, b.id] });
        const hits = await svc.search({ text: 'Termux', scopes: [SCOPE], topK: 5 });
        const bHit = hits.find((hit) => hit.record.id === b.id);
        assert.ok(bHit, '确认关系的关联记忆应被扩召回');
        assert.equal(bHit?.graphExpanded, true);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('增量合并后关系总量封顶 500，手动关系不被裁剪', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-analysis-cap-'));
    const svc = makeService(dir, { auto: false, autoAdjudicate: false });
    try {
        const a = await svc.save({ scope: SCOPE, kind: 'fact', content: '部署脚本安装后先跑测试' });
        const b = await svc.save({ scope: SCOPE, kind: 'fact', content: '发布流程要求全量测试' });
        svc.store.peek(SCOPE)!.appendVector(a.id, Float32Array.from([1, 0, 0]));
        svc.store.peek(SCOPE)!.appendVector(b.id, Float32Array.from([0.9, 0.1, 0]));
        await svc.analysisRun({ mode: 'full' });
        assert.equal((await waitTask(svc)).status, 'done');
        const repo = (svc as unknown as {
            analysisRepo: {
                listRelations(): RelationRecord[];
                saveRelations(rows: RelationRecord[]): void;
            };
        }).analysisRepo;
        const base = repo.listRelations();
        const extra: RelationRecord[] = Array.from({ length: 520 }, (_, index) => ({
            id: `rel-extra-${index}`,
            sourceEntityId: `tool:alpha-${index}`,
            targetEntityId: `tool:beta-${index}`,
            relationshipType: 'entity',
            status: 'confirmed',
            confidenceScore: 0.9,
            strength: 'strong',
            evidence: [],
            sourceMemoryIds: [],
            inferred: false,
            analysisVersion: '1',
            createdAt: 1,
            updatedAt: 1,
            note: 'auto-confirmed',
        }));
        const manual: RelationRecord = { ...extra[0]!, id: 'rel-manual-1', relationshipType: 'manual', note: '手动' };
        repo.saveRelations([...base, ...extra, manual]);
        await svc.save({ scope: SCOPE, kind: 'fact', content: '新增一条记忆' });
        await svc.analysisRun({ mode: 'incremental' });
        const task = await waitTask(svc);
        assert.equal(task.mode, 'incremental');
        const relations = repo.listRelations();
        assert.ok(relations.length <= 500, `增量合并后关系数应不超过 500，实际 ${relations.length}`);
        assert.ok(relations.some((item) => item.id === 'rel-manual-1'), '手动关系不被裁剪');
        assert.ok(relations.some((item) => item.note === 'auto-confirmed'), '自动确认关系按置信度保留');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('分析引擎交给 worker 线程执行，失败时回退内联', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-analysis-worker-'));
    const svc = makeService(dir, { auto: false, autoAdjudicate: false });
    try {
        const a = await svc.save({ scope: SCOPE, kind: 'fact', content: '部署脚本安装后先跑测试' });
        const b = await svc.save({ scope: SCOPE, kind: 'fact', content: '发布流程要求全量测试' });
        svc.store.peek(SCOPE)!.appendVector(a.id, Float32Array.from([1, 0, 0]));
        svc.store.peek(SCOPE)!.appendVector(b.id, Float32Array.from([0.9, 0.1, 0]));
        await svc.analysisRun({ mode: 'full' });
        assert.equal((await waitTask(svc)).status, 'done');
        assert.equal(svc.analysisRunner(), 'worker', '全量分析应交给 worker 线程');
        process.env.RECALLNEST_ANALYSIS_INLINE = '1';
        await svc.save({ scope: SCOPE, kind: 'fact', content: '缓存使用 Redis 集群' });
        await svc.analysisRun({ mode: 'incremental' });
        assert.equal((await waitTask(svc)).status, 'done');
        assert.equal(svc.analysisRunner(), 'inline', 'worker 不可用时回退内联');
    }
    finally {
        delete process.env.RECALLNEST_ANALYSIS_INLINE;
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
