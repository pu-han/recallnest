import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
import { memoryEventsTool, memoryExportTool, memoryImportTool, memoryRestoreTool } from '../src/index.ts';
import { renderEventsResult, renderExportResult, renderImportResult, renderRestoreResult } from '../src/render.ts';
const dirs: string[] = [];
afterEach(() => {
    for (const dir of dirs.splice(0))
        rmSync(dir, { recursive: true, force: true });
});
const exec = { agent: { session: { id: 's1', header: { cwd: '/workspace' } } } };
const allowGlobal = () => (request: { scope: string }) => request.scope === 'global'
    ? { allowed: true, requestable: false }
    : { allowed: false, reason: 'SCOPE_NOT_IN_RANGE', requestable: true };

test('memory_events：只返回当前会话可读的时序/事件图，并尊重 episode 过滤', async () => {
    const records = [
        { id: 'e1', scope: 'global', kind: 'fact', content: '发布失败', tags: [], importance: 0.5, createdAt: 1000, updatedAt: 1000, eventAt: 1000, episodeId: 'ep-1', causes: [] },
        { id: 'e2', scope: 'global', kind: 'fact', content: '回滚到上一版', tags: [], importance: 0.5, createdAt: 2000, updatedAt: 2000, eventAt: 2000, episodeId: 'ep-1', causes: ['e1'] },
        { id: 'e3', scope: 'project:secret', kind: 'fact', content: '隐藏事件', tags: [], importance: 0.5, createdAt: 3000, updatedAt: 3000, eventAt: 3000, episodeId: 'ep-1', causes: [] },
    ];
    const service = {
        list: async () => records,
        visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: 'global' }], source: 'explicit' as const }),
        accessEvaluator: () => allowGlobal(),
        isRecordBlocked: () => false,
    };
    const tool = memoryEventsTool({ getService: () => service as never });
    const timeline = await tool.execute({ scopes: ['global', 'project:secret'], episodeId: 'ep-1', description: '查事件' }, exec);
    assert.deepEqual(timeline.facts.map((fact) => fact.id), ['e1', 'e2']);
    assert.equal(timeline.totalFacts, 3);
    assert.equal(timeline.visibleFacts, 2);
    assert.ok(!renderEventsResult(timeline).includes('隐藏事件'));
    assert.match(renderEventsResult(timeline), /事件时间线/);
    const graph = await tool.execute({ action: 'graph', scopes: ['global', 'project:secret'], description: '查事件图' }, exec);
    assert.equal(graph.action, 'graph');
    assert.equal(graph.episodes?.length, 1);
    assert.equal(graph.causalEdges?.length, 1);
    assert.ok(graph.causalEdges?.some((edge) => edge.from === 'e1' && edge.to === 'e2'));
    const pageOne = await tool.execute({ scopes: ['global', 'project:secret'], episodeId: 'ep-1', limit: 1, offset: 0, description: '查事件' }, exec);
    assert.deepEqual(pageOne.facts.map((fact) => fact.id), ['e1']);
    assert.equal(pageOne.totalMatched, 2);
    assert.equal(pageOne.hasMore, true);
    assert.equal(pageOne.nextOffset, 1);
    assert.match(renderEventsResult(pageOne), /下一页 offset=1/);
    const pageTwo = await tool.execute({ scopes: ['global', 'project:secret'], episodeId: 'ep-1', limit: 1, offset: 1, description: '查事件' }, exec);
    assert.deepEqual(pageTwo.facts.map((fact) => fact.id), ['e2']);
    assert.equal(pageTwo.hasMore, false);
    const graphPage = await tool.execute({ action: 'graph', scopes: ['global', 'project:secret'], limit: 1, offset: 1, description: '查事件图' }, exec);
    assert.deepEqual(graphPage.facts.map((fact) => fact.id), ['e2']);
    assert.equal(graphPage.totalMatched, 2);
    assert.equal(graphPage.hasMore, false);
});
test('memory_events：优先使用服务层可见事件图，不再调用 100k list', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-events-view-'));
    dirs.push(dir);
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    const viewAgent = { session: { header: { id: 's1', cwd: 'D:/w' } } };
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '服务层可见事件', eventAt: 1000 });
        await svc.save({ scope: 'project:D:/w', kind: 'fact', content: '服务层隐藏事件', eventAt: 2000 });
        svc.setSessionVisibility('s1', { level: 'absolute', scopes: [{ scope: 'global' }] });
        (svc as unknown as { list: () => Promise<never> }).list = async () => {
            throw new Error('memory_events must use eventGraphView instead of list');
        };
        const tool = memoryEventsTool({ getService: () => svc as never });
        const result = await tool.execute({
            scopes: ['global', 'project:D:/w'],
            description: '查事件',
        }, { agent: viewAgent });
        assert.equal(result.facts.length, 1);
        assert.equal(result.facts[0]?.content, '服务层可见事件');
        assert.equal(result.totalFacts, 1);
        assert.equal(result.visibleFacts, 1);
        svc.flushSync();
    }
    catch (error) {
        svc.flushSync();
        throw error;
    }
});
test('memory_restore：validity 撤销失效、forgotten 恢复软删，并要求写权限', async () => {
    const record = { id: 'abcdef12-3456-7890-abcd-ef1234567890', scope: 'global', kind: 'fact', content: '待恢复' };
    const validity: string[] = [];
    const forgotten: Array<{ id: string; force?: boolean }> = [];
    const service = {
        getByIds: (ids: string[]) => [record].filter((item) => ids.some((id) => item.id.startsWith(id))),
        visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: 'global' }], source: 'explicit' as const }),
        accessEvaluator: () => (request: { action: string }) => request.action === 'write' ? { allowed: true, requestable: false } : { allowed: true, requestable: false },
        restoreValidity: (id: string) => {
            validity.push(id);
            return { restored: true };
        },
        restoreRecord: (id: string, opts?: { force?: boolean }) => {
            forgotten.push({ id, ...(opts?.force === true ? { force: true } : {}) });
            return { restored: true };
        },
    };
    const tool = memoryRestoreTool({ getService: () => service as never });
    assert.deepEqual(await tool.execute({ id: 'abcdef12', description: '恢复失效' }, exec), { id: record.id, mode: 'validity', restored: true });
    assert.deepEqual(validity, [record.id]);
    await tool.execute({ id: 'abcdef12', mode: 'forgotten', force: true, description: '恢复软删' }, exec);
    assert.deepEqual(forgotten, [{ id: record.id, force: true }]);
    assert.match(renderRestoreResult({ id: record.id, mode: 'validity', restored: true }), /已撤销自动失效/);
    const readOnly = { ...service, accessEvaluator: () => () => ({ allowed: false, reason: 'WRITE_DISABLED', requestable: true }) };
    await assert.rejects(
        memoryRestoreTool({ getService: () => readOnly as never }).execute({ id: 'abcdef12', description: '恢复失效' }, exec),
        (error: { code?: string }) => error.code === 'SCOPE_READ_ONLY',
    );
});
test('memory_export / memory_import：文件往返、可见性过滤、导入确认与写权限', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-transfer-'));
    dirs.push(dir);
    const file = join(dir, 'memory.json');
    const imported: unknown[] = [];
    const service = {
        list: async () => [
            { id: 'g1', scope: 'global', kind: 'fact', content: '公开事实', tags: ['公开'], importance: 0.7, createdAt: 10, updatedAt: 20, triggers: ['公开'] },
            { id: 'p1', scope: 'project:secret', kind: 'fact', content: '隐藏事实', tags: [], importance: 0.5, createdAt: 10, updatedAt: 20 },
        ],
        importRecords: async (input: unknown) => {
            imported.push(input);
            return { imported: 1, skipped: 0, rejected: 0, errors: [] };
        },
        visibilityPolicy: () => ({ level: 'normal' as const, scopes: [{ scope: 'global' }], source: 'explicit' as const }),
        accessEvaluator: () => allowGlobal(),
        isRecordBlocked: () => false,
    };
    const exportTool = memoryExportTool({ getService: () => service as never });
    const exported = await exportTool.execute({ path: file, scope: 'global', description: '导出记忆' }, exec);
    assert.equal(exported.records, 1);
    assert.equal(exported.withheld, 1);
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).records.map((record: { content: string }) => record.content), ['公开事实']);
    assert.match(renderExportResult(exported), /已导出 1 条/);
    await assert.rejects(
        exportTool.execute({ path: file, scope: 'global', description: '再次导出' }, exec),
        (error: { code?: string }) => error.code === 'EXPORT_EXISTS',
    );
    await exportTool.execute({ path: file, scope: 'global', overwrite: true, description: '覆盖导出' }, exec);
    writeFileSync(join(dir, 'import.json'), JSON.stringify({
        version: 2,
        records: [
            { scope: 'global', kind: 'fact', content: '公开事实' },
            { scope: 'project:secret', kind: 'fact', content: '隐藏事实' },
            { content: '没有 scope 的记录' },
        ],
    }), 'utf8');
    const importFile = join(dir, 'import.json');
    const importTool = memoryImportTool({ getService: () => service as never });
    const preview = await importTool.execute({ path: importFile, description: '导入记忆' }, exec);
    assert.equal(preview.dryRun, true);
    assert.equal(preview.total, 3);
    assert.equal(preview.planned, 1);
    assert.equal(preview.blocked, 1);
    assert.equal(preview.invalid, 1);
    assert.equal(imported.length, 0);
    assert.match(renderImportResult(preview), /导入预览/);
    const confirmed = await importTool.execute({ path: importFile, confirm: true, description: '确认导入' }, exec);
    assert.equal(confirmed.dryRun, false);
    assert.equal(confirmed.imported, 1);
    assert.equal(imported.length, 1);
    const payload = imported[0] as { records: Array<{ scope: string; content: string }> };
    assert.deepEqual(payload.records.map((record) => [record.scope, record.content]), [['global', '公开事实']]);
});
