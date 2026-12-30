import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { parseTimeWindow } from '../src/retrieval/time-window.ts';

const NOW = new Date(2027, 0, 1, 12, 0, 0).getTime();
const DAY = 86400000;

test('时间解析：相对时间词转成本地时间窗', () => {
    const today = parseTimeWindow('今天的部署记录', NOW);
    assert.equal(today?.from, new Date(2027, 0, 1).getTime());
    assert.equal(today?.to, new Date(2027, 0, 2).getTime());
    const yesterday = parseTimeWindow('昨天做了什么', NOW);
    assert.equal(yesterday?.from, new Date(2026, 11, 31).getTime());
    assert.equal(yesterday?.to, new Date(2027, 0, 1).getTime());
    const lastWeek = parseTimeWindow('上周的升级', NOW);
    assert.equal(lastWeek?.from, new Date(2026, 11, 21).getTime());
    assert.equal(lastWeek?.to, new Date(2026, 11, 28).getTime());
    const lastMonth = parseTimeWindow('上个月有什么改动', NOW);
    assert.equal(lastMonth?.from, new Date(2026, 11, 1).getTime());
    assert.equal(lastMonth?.to, new Date(2027, 0, 1).getTime());
    const lastYear = parseTimeWindow('去年的事件', NOW);
    assert.equal(lastYear?.from, new Date(2026, 0, 1).getTime());
    assert.equal(lastYear?.to, new Date(2027, 0, 1).getTime());
    const recent = parseTimeWindow('最近 3 天的记录', NOW);
    assert.equal(recent?.from, new Date(2026, 11, 30).getTime());
    assert.equal(recent?.to, new Date(2027, 0, 2).getTime());
    const english = parseTimeWindow('what happened yesterday', NOW);
    assert.equal(english?.from, new Date(2026, 11, 31).getTime());
});

test('时间解析：具体日期与无时间词', () => {
    const iso = parseTimeWindow('2026-12-30 的升级', NOW);
    assert.equal(iso?.from, new Date(2026, 11, 30).getTime());
    const cn = parseTimeWindow('2026年12月30日 发生了什么', NOW);
    assert.equal(cn?.from, new Date(2026, 11, 30).getTime());
    const monthDay = parseTimeWindow('12月30日的记录', NOW);
    assert.equal(monthDay?.from, new Date(2026, 11, 30).getTime());
    assert.equal(parseTimeWindow('怎么备份记忆库', NOW), undefined);
    assert.equal(parseTimeWindow('最近的项目进展', NOW), undefined);
    assert.equal(parseTimeWindow('', NOW), undefined);
});

function makeService(dir: string) {
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, bm25: { enabled: false }, fusion: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    return svc;
}

test('时间路由：带时间词的查询按时间窗过滤，窗外记录不参与', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-time-route-'));
    const svc = makeService(dir);
    try {
        const now = Date.now();
        const todayStart = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate()).getTime();
        const a = await svc.save({ scope: 'global', kind: 'note', content: '昨天部署记录 服务器端口 8080' });
        const b = await svc.save({ scope: 'global', kind: 'note', content: '昨天部署记录 服务器端口 9090' });
        const store = svc.store.peek('global')!;
        store.records.get(a.id)!.createdAt = todayStart - 10 * DAY;
        store.records.get(b.id)!.createdAt = todayStart - 3600000;
        const diagnostics: Record<string, unknown> = {};
        const hits = await svc.search({ text: '昨天的部署记录 服务器端口', scope: 'global', topK: 5, explain: true, diagnostics, touch: false } as never);
        assert.equal(hits.length, 1, '只应命中昨天的记录');
        assert.equal(hits[0]!.record.id, b.id);
        assert.equal(diagnostics.timeWindow, '昨天');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('时间路由：时间窗内没有记录时回退到不按时间过滤', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-time-route-fallback-'));
    const svc = makeService(dir);
    try {
        await svc.save({ scope: 'global', kind: 'note', content: '昨天部署记录 服务器端口 8080' });
        await svc.save({ scope: 'global', kind: 'note', content: '昨天部署记录 服务器端口 9090' });
        const hits = await svc.search({ text: '昨天的部署记录 服务器端口', scope: 'global', topK: 5, touch: false });
        assert.equal(hits.length, 2, '窗内无记录时不应把结果清空');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('关系直查：问两个实体的关系时，直接命中确认关系的来源记忆', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-relation-route-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, bm25: { enabled: false }, fusion: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
        analysis: { autoAdjudicate: true, autoConfirmThreshold: 0.1, autoIgnoreBelow: 0.0 },
    });
    try {
        const a = await svc.save({ scope: 'global', kind: 'fact', content: '项目使用 PostgreSQL 数据库存储' });
        const b = await svc.save({ scope: 'global', kind: 'fact', content: '项目已迁移到 Neo4j 数据库' });
        const c = await svc.save({ scope: 'global', kind: 'fact', content: '构建端口是 8080，使用 npm 构建' });
        const d = await svc.save({ scope: 'global', kind: 'fact', content: '构建端口是 9090，使用 npm 构建' });
        const store = svc.store.peek('global')!;
        store.appendVector(a.id, Float32Array.from([1, 0, 0]));
        store.appendVector(b.id, Float32Array.from([0.9, 0.1, 0]));
        store.appendVector(c.id, Float32Array.from([0, 1, 0]));
        store.appendVector(d.id, Float32Array.from([0, 0.9, 0.1]));
        await svc.analysisRun({ mode: 'full' });
        for (let i = 0; i < 400; i++) {
            const task = svc.analysisLatestTask();
            if (task !== null && task.status !== 'running' && task.status !== 'queued')
                break;
            await new Promise((resolve) => setTimeout(resolve, 20));
        }
        const relations = svc.analysisRelations({ status: 'confirmed' });
        assert.ok(relations.length >= 1, '应有已确认关系');
        assert.ok(relations.some((relation) => relation.sourceMemoryIds.length > 0), '关系应带来源记忆');
        const diagnostics: Record<string, unknown> = {};
        const hits = await svc.search({ text: '端口 8080 和 npm 是什么关系', scope: 'global', topK: 5, explain: true, diagnostics, touch: false, rerank: false } as never);
        assert.ok(hits.length >= 1, '关系问句应至少命中来源记忆');
        assert.ok(typeof diagnostics.relationDirect === 'number' && diagnostics.relationDirect >= 1, `应走关系直查：${JSON.stringify(diagnostics)}`);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
