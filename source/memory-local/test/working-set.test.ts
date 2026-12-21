import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { WORKING_SET_HALF_LIFE_MS, workingSetActivation } from '../src/working-set.ts';
test('工作集：设置 / 读取 / 顺序 / 持久化 / 清空', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-ws-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const a = await svc.save({ scope: 'global', kind: 'note', content: '任务甲：迁移记忆库' });
        const b = await svc.save({ scope: 'global', kind: 'note', content: '任务乙：跑验收' });
        svc.setWorkingSet([b.id, a.id], 's1');
        assert.deepEqual(svc.workingSetIds('s1'), [b.id, a.id]);
        assert.deepEqual(svc.workingSetRecords('s1').map((record) => record.id), [b.id, a.id]);
        svc.flushSync();
        const reopened = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
        assert.deepEqual(reopened.workingSetIds('s1'), [b.id, a.id]);
        assert.equal(reopened.clearWorkingSet('s1'), true);
        assert.deepEqual(reopened.workingSetIds('s1'), []);
        reopened.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('工作集：touch 只刷新传入项，激活按半衰期衰减', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-ws-activation-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const a = await svc.save({ scope: 'global', kind: 'note', content: '工作集甲' });
        const b = await svc.save({ scope: 'global', kind: 'note', content: '工作集乙' });
        const t0 = Date.now();
        svc.setWorkingSet([a.id, b.id], 's1');
        await new Promise((resolve) => setTimeout(resolve, 5));
        svc.touchWorkingSet([b.id], 's1');
        assert.deepEqual(svc.workingSetIds('s1'), [b.id, a.id], '本轮触碰的记忆排前，旧项保留');
        const nowActs = svc.workingSetActivations('s1');
        assert.ok((nowActs[b.id] ?? 0) >= (nowActs[a.id] ?? 0));
        const laterActs = svc.workingSetActivations('s1', Date.now() + WORKING_SET_HALF_LIFE_MS);
        assert.ok((laterActs[b.id] ?? 0) < (nowActs[b.id] ?? 0), '激活随时间衰减');
        assert.ok(Math.abs(workingSetActivation(t0, t0 + WORKING_SET_HALF_LIFE_MS) - 0.5) < 1e-9, '半衰期后剩一半');
        assert.equal(svc.workingSetRecords('s1')[0]?.id, b.id, '工作集记录按激活排序');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('工作集激活会提升带 session 的召回排序', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-ws-priming-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const a = await svc.save({ scope: 'global', kind: 'note', content: '工作集 alpha 发布 窗口 记录甲' });
        const b = await svc.save({ scope: 'global', kind: 'note', content: '工作集 alpha 发布 窗口 记录乙' });
        const base = await svc.search({ text: '发布 窗口', scope: 'global', topK: 5 });
        assert.ok(base.some((hit) => hit.record.id === b.id) && base.some((hit) => hit.record.id === a.id), '两条候选都能被召回');
        const lower = base[base.length - 1]!.record.id;
        svc.setWorkingSet([lower], 's1');
        const primed = await svc.search({ text: '发布 窗口', scope: 'global', topK: 5, sessionId: 's1' });
        assert.equal(primed[0]?.record.id, lower, '工作集激活项获得 priming 后排在首位');
        const noSession = await svc.search({ text: '发布 窗口', scope: 'global', topK: 5 });
        assert.equal(noSession[0]?.record.id, base[0]!.record.id, '没有 session 时不改变原排序');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
