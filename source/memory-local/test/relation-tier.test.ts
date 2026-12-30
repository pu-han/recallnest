import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

const SCOPE = 'project:/relation-tier';

async function build(svc: LocalMemoryService) {
    const a = await svc.save({ scope: SCOPE, kind: 'fact', content: '项目使用 PostgreSQL 数据库存储' });
    const b = await svc.save({ scope: SCOPE, kind: 'fact', content: '项目已迁移到 Neo4j 数据库' });
    const c = await svc.save({ scope: SCOPE, kind: 'fact', content: '构建端口是 8080，使用 npm 构建' });
    const d = await svc.save({ scope: SCOPE, kind: 'fact', content: '构建端口是 9090，使用 npm 构建' });
    const e = await svc.save({ scope: SCOPE, kind: 'fact', content: '设备架构是 arm64，Termux 环境' });
    const store = svc.store.peek(SCOPE)!;
    store.appendVector(a.id, Float32Array.from([1, 0, 0]));
    store.appendVector(b.id, Float32Array.from([0.9, 0.1, 0]));
    store.appendVector(c.id, Float32Array.from([0, 1, 0]));
    store.appendVector(d.id, Float32Array.from([0, 0.9, 0.1]));
    store.appendVector(e.id, Float32Array.from([0.8, 0, 0.2]));
    await svc.analysisRun({ mode: 'full' });
    for (let i = 0; i < 400; i++) {
        const task = svc.analysisLatestTask();
        if (task !== null && task.status !== 'running' && task.status !== 'queued')
            return task;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('分析任务超时');
}

function makeService(dir: string) {
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
        analysis: { autoAdjudicate: true },
    });
    svc.setProjectScope(SCOPE);
    return svc;
}

test('relation 分级：默认阈值留出待复核档（0.6~0.8），不再全部自动确认/忽略', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-relation-tier-'));
    const svc = makeService(dir);
    try {
        const task = await build(svc);
        assert.equal(task.status, 'done', task.error ?? '');
        const overview = svc.analysisOverview();
        assert.ok(overview.confirmed >= 1, '高分关系应自动确认');
        assert.ok(overview.suggested >= 1, '中间分应留在待复核档');
        assert.ok(svc.analysisRelations({ status: 'suggested' }).length >= 1);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('relation 分级：忽略阈值等于确认阈值（旧调参存盘）时自动拉开复核档', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-relation-tier-degenerate-'));
    writeFileSync(join(dir, 'core-tuning.json'), JSON.stringify({
        version: 1,
        values: { 'core.analysis.autoConfirmThreshold': 0.75, 'core.analysis.autoIgnoreBelow': 0.75 },
    }));
    const svc = makeService(dir);
    try {
        assert.equal(svc.cfg.analysis.autoIgnoreBelow, 0.75, '调参值本身原样读入');
        const task = await build(svc);
        assert.equal(task.status, 'done', task.error ?? '');
        assert.ok(svc.analysisOverview().suggested >= 1, '退化阈值应自动拉开出待复核档');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
