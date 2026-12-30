import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

const SCOPE = 'project:/backup-conflict';

function tempDir() {
    return mkdtempSync(join(tmpdir(), 'dsh-backup-conflict-'));
}

function service(dir: string, options: { minConfidence?: number; keep?: number; thresholds?: boolean } = {}) {
    if (options.minConfidence !== undefined)
        writeFileSync(join(dir, 'settings.json'), JSON.stringify({ autoAdjudicate: { minConfidence: options.minConfidence } }));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false } },
        cognitive: {
            arbiter: { enabled: false },
            ...(options.thresholds === true
                ? { kernel: { resolve: { highContradiction: 0.5, lowContradiction: 0.45, invalidateThreshold: 0.55 } } }
                : {}),
        },
        analysis: { autoAdjudicate: true },
        ...(options.keep !== undefined ? { backup: { keep: options.keep } } : {}),
    });
    svc.setProjectScope(SCOPE);
    return svc;
}

async function waitTask(svc: LocalMemoryService) {
    for (let i = 0; i < 400; i++) {
        const task = svc.analysisLatestTask();
        if (task !== null && task.status !== 'running' && task.status !== 'queued')
            return task;
        await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error('分析任务超时');
}

test('定时备份：proactiveTick 到点自动创建快照并按保留份数裁剪', async () => {
    const dir = tempDir();
    const svc = service(dir, { keep: 2 });
    try {
        await svc.save({ scope: SCOPE, kind: 'fact', content: '定时备份测试记录' });
        const first = await svc.proactiveTick({ now: 1_000_000, reflectEveryMs: 1e12, proposeEveryMs: 1e12, backupEveryMs: 3_600_000 });
        assert.ok(first.backup !== undefined, '首次 tick 应创建备份');
        assert.equal(svc.listBackups().filter((backup) => backup.name.startsWith('snapshot-')).length, 1);
        const second = await svc.proactiveTick({ now: 1_000_000 + 1000, reflectEveryMs: 1e12, proposeEveryMs: 1e12, backupEveryMs: 3_600_000 });
        assert.equal(second.backup, undefined, '未到间隔不应再建');
        const third = await svc.proactiveTick({ now: 1_000_000 + 3_600_000, reflectEveryMs: 1e12, proposeEveryMs: 1e12, backupEveryMs: 3_600_000 });
        assert.ok(third.backup !== undefined, '到点应再建');
        const fourth = await svc.proactiveTick({ now: 1_000_000 + 7_200_000, reflectEveryMs: 1e12, proposeEveryMs: 1e12, backupEveryMs: 3_600_000 });
        assert.ok(fourth.backup !== undefined, '第三次到点仍应创建');
        assert.equal(svc.listBackups().filter((backup) => backup.name.startsWith('snapshot-')).length, 2, '保留份数应为 2');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('定时备份：关闭备份后 proactiveTick 不创建快照', async () => {
    const dir = tempDir();
    const svc = service(dir);
    try {
        const svcOff = svc;
        await svcOff.save({ scope: SCOPE, kind: 'fact', content: '不备份测试' });
        const keep = (svcOff as unknown as { cfg: { backup: { enabled: boolean } } }).cfg.backup;
        keep.enabled = false;
        const tick = await svcOff.proactiveTick({ now: 1_000_000, reflectEveryMs: 1e12, proposeEveryMs: 1e12, backupEveryMs: 1000 });
        assert.equal(tick.backup, undefined);
        assert.equal(svcOff.listBackups().filter((backup) => backup.name.startsWith('snapshot-')).length, 0);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

async function saveConflictPair(svc: LocalMemoryService, similarity: number) {
    const older = await svc.save({ scope: SCOPE, kind: 'fact', content: '构建端口是 8080，使用 npm 构建' });
    const newer = await svc.save({ scope: SCOPE, kind: 'fact', content: '构建端口是 9090，使用 npm 构建' });
    const store = svc.store.peek(SCOPE)!;
    store.appendVector(older.id, Float32Array.from([1, 0, 0]));
    store.appendVector(newer.id, Float32Array.from([similarity, Math.sqrt(1 - similarity * similarity), 0]));
    const olderRecord = store.records.get(older.id)!;
    olderRecord.updatedAt = Date.now() - 3 * 3600000;
    return { older, newer };
}

test('冲突降噪：向量相似度低于门槛时不产生冲突', async () => {
    const dir = tempDir();
    const svc = service(dir);
    try {
        await saveConflictPair(svc, 0.5);
        await svc.analysisRun({ mode: 'full' });
        const task = await waitTask(svc);
        assert.equal(task.status, 'done', task.error ?? '');
        assert.equal(svc.analysisConflicts({ limit: 20 }).length, 0, '相似度 0.5 不应被当成冲突');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('冲突自动裁决：高相似 update 冲突真正落地，applied 如实为 true', async () => {
    const dir = tempDir();
    const svc = service(dir, { minConfidence: 0.5, thresholds: true });
    try {
        const { older, newer } = await saveConflictPair(svc, 0.9);
        await svc.analysisRun({ mode: 'full' });
        const task = await waitTask(svc);
        assert.equal(task.status, 'done', task.error ?? '');
        const conflicts = svc.analysisConflicts({ limit: 20 });
        assert.equal(conflicts.length, 1);
        assert.equal(conflicts[0]!.resolution.decision, 'invalidate-old');
        assert.equal(conflicts[0]!.resolution.applied, true, 'invalidate-old 应真正应用');
        const store = svc.store.peek(SCOPE)!;
        assert.ok(typeof store.records.get(older.id)!.validUntil === 'number', '旧记录应被写 validUntil');
        assert.equal(store.records.get(newer.id)!.validUntil, undefined);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('冲突自动裁决：LLM 复核否决时不落地，applied 为 false', async () => {
    const dir = tempDir();
    const svc = service(dir, { minConfidence: 0.5, thresholds: true });
    try {
        svc.setLlmInvoke(async () => JSON.stringify({ action: 'keep-both', confidence: 0.9, reason: '两条互补' }));
        await saveConflictPair(svc, 0.9);
        await svc.analysisRun({ mode: 'full' });
        const task = await waitTask(svc);
        assert.equal(task.status, 'done', task.error ?? '');
        const conflicts = svc.analysisConflicts({ limit: 20 });
        assert.equal(conflicts.length, 1);
        assert.equal(conflicts[0]!.resolution.decision, 'keep-both');
        assert.equal(conflicts[0]!.resolution.applied, false);
        const store = svc.store.peek(SCOPE)!;
        for (const record of store.records.values())
            assert.equal(record.validUntil, undefined, 'LLM 否决后不应改动旧记录');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
