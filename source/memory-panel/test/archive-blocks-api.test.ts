import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handleRequest } from '../lib/index.js';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
const ROUTE = '/memory/api';
const LOOPBACK = { host: '127.0.0.1:19387' };
function ctxWith(service, extra = {}) {
    return {
        get: (name) => (name === 'memory' ? service : extra[name]),
        logger: { warn() { } },
        ...extra,
    };
}
function fakeRes() {
    const out = { status: null, headers: null, body: null };
    return {
        out,
        writeHead(status, headers) { out.status = status; out.headers = headers; },
        end(text) { try {
            out.body = JSON.parse(text);
        }
        catch {
            out.body = text;
        } },
    };
}
function get(url) {
    return { url, method: 'GET', headers: LOOPBACK };
}
function post(url, body) {
    return {
        url,
        method: 'POST',
        headers: LOOPBACK,
        async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(body)); },
    };
}
function makeService(dir) {
    return new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
}
async function call(svc, req) {
    const res = fakeRes();
    await handleRequest(ctxWith(svc), ROUTE, req, res);
    return { status: res.out.status, body: res.out.body };
}
test('面板 /archive：项目作用域归档 → 出现在清单里 → 解除后消失', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-archive-'));
    const svc = makeService(dir);
    try {
        svc.setProjectScope('project:D:/proj');
        const saved = await svc.save({ scope: 'project:D:/proj', kind: 'note', content: '项目里的一条记忆' });
        const archived = await call(svc, post(`${ROUTE}/archive`, { scope: 'project:D:/proj' }));
        assert.equal(archived.status, 200);
        assert.equal(archived.body.ok, true);
        const listed = await call(svc, get(`${ROUTE}/archive`));
        assert.equal(listed.status, 200);
        const rows = listed.body.value.project;
        assert.equal(rows.length, 1);
        assert.match(rows[0].scope, /^project:/);
        assert.equal(rows[0].label.startsWith('project:'), true);
        assert.equal(typeof rows[0].archivedAt, 'number');
        const hits = await svc.search({ text: '项目里的一条记忆', scopes: ['project:D:/proj'] });
        assert.deepEqual(hits, []);
        const restored = await call(svc, post(`${ROUTE}/archive`, { scope: 'project:D:/proj', restore: true }));
        assert.equal(restored.status, 200);
        assert.equal(restored.body.value.restored, true);
        const again = await call(svc, get(`${ROUTE}/archive`));
        assert.deepEqual(again.body.value.project, []);
        const back = await svc.getByIds([saved.id]);
        assert.equal(back.length, 1, '解除归档后记忆原样回来');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('面板 /archive：global / 自定义作用域不可归档，如实报 SCOPE_NOT_ARCHIVABLE', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-archive-'));
    const svc = makeService(dir);
    try {
        for (const scope of ['global', 'handbook']) {
            const res = await call(svc, post(`${ROUTE}/archive`, { scope }));
            assert.equal(res.body.ok, false);
            assert.equal(res.body.error.code, 'SCOPE_NOT_ARCHIVABLE');
        }
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('面板 /archive：scope 为空 → 400', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-archive-'));
    const svc = makeService(dir);
    try {
        const res = await call(svc, post(`${ROUTE}/archive`, { scope: '   ' }));
        assert.equal(res.body.ok, false);
        assert.equal(res.body.error.code, 'SCOPE_INVALID');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('面板 /blocks：屏蔽后 /session-records 折叠它，解除后复原（/status 不再带 blocked）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-blocks-'));
    const svc = makeService(dir);
    try {
        svc.setProjectScope('project:D:/proj');
        const saved = await svc.save({ scope: 'project:D:/proj', kind: 'note', content: '会被屏蔽的一条' });
        const blocked = await call(svc, post(`${ROUTE}/blocks`, {
            level: 'workspace',
            workspace: 'project:D:/proj',
            scope: 'project:D:/proj',
        }));
        assert.equal(blocked.status, 200);
        assert.equal(blocked.body.value.outcome, 'blocked');
        const status = await call(svc, get(`${ROUTE}/status`));
        const row = status.body.value.scopes.find((s) => String(s.scope).startsWith('project:'));
        assert.equal(row.blocked, undefined);
        assert.equal(row.blockedLevel, undefined);
        const other = { session: { header: { id: 'other', cwd: 'D:/proj' } } };
        assert.equal(svc.isRecordBlocked(other, { id: saved.id, scope: saved.scope }), true);
        const hidden = await call(svc, get(`${ROUTE}/session-records?session=other`));
        assert.equal(hidden.status, 200);
        assert.equal(hidden.body.value.blockedCount, 1, '折叠开关要能显示被藏了几条');
        assert.equal(hidden.body.value.records.length, 0, '屏蔽的记录默认不列');
        const scopeRow = hidden.body.value.scopes.find((s) => String(s.scope).startsWith('project:'));
        assert.equal(scopeRow.blocked, true);
        assert.equal(scopeRow.blockedLevel, 'workspace');
        const shown = await call(svc, get(`${ROUTE}/session-records?session=other&blocked=1`));
        assert.equal(shown.body.value.records.length, 1);
        assert.equal(shown.body.value.records[0].blocked, true);
        assert.equal(shown.body.value.records[0].blockedLevel, 'workspace');
        assert.equal(typeof shown.body.value.records[0].blockedId, 'string', '带上屏蔽 id，解除时可精确删那一条');
        const listed = await call(svc, get(`${ROUTE}/blocks?workspace=project:D:/proj`));
        assert.equal(listed.body.value.workspace.length, 1);
        assert.equal(listed.body.value.workspace[0].scope, 'project:D:\\proj');
        const restored = await call(svc, post(`${ROUTE}/blocks`, {
            level: 'workspace',
            workspace: 'project:D:/proj',
            scope: 'project:D:/proj',
            restore: true,
        }));
        assert.equal(restored.body.value.removed.length, 1);
        assert.equal(svc.isRecordBlocked(other, { id: saved.id, scope: saved.scope }), false);
        const after = await call(svc, get(`${ROUTE}/session-records?session=other`));
        assert.equal(after.body.value.blockedCount, 0);
        assert.equal(after.body.value.records.length, 1, '解除后立刻回到列表里');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('面板 /blocks：会话级解除按会话 id 精确匹配，不动工作区那一份', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-blocks-'));
    const svc = makeService(dir);
    try {
        svc.setProjectScope('project:D:/proj');
        await svc.save({ scope: 'project:D:/proj', kind: 'note', content: '一条记忆' });
        const agent = { session: { header: { id: 's1', cwd: 'D:/proj' } } };
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once' });
        const blocked = await svc.requestBlock(agent, { scope: 'project:D:/proj', level: 'session', tool: 'test' });
        assert.equal(blocked.outcome, 'blocked');
        const session = await call(svc, get(`${ROUTE}/blocks?session=s1`));
        assert.equal(session.body.value.session.length, 1);
        const wrong = await call(svc, post(`${ROUTE}/blocks`, {
            level: 'workspace',
            workspace: 'project:D:/proj',
            scope: 'project:D:/proj',
            restore: true,
        }));
        assert.equal(wrong.body.value.removed.length, 0);
        const right = await call(svc, post(`${ROUTE}/blocks`, {
            level: 'session',
            session: 's1',
            scope: 'project:D:/proj',
            restore: true,
        }));
        assert.equal(right.body.value.removed.length, 1);
        assert.equal(svc.isScopeBlocked(agent, 'project:D:/proj'), false);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('面板 /blocks：缺 session / workspace → 400', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-blocks-'));
    const svc = makeService(dir);
    try {
        const res = await call(svc, post(`${ROUTE}/blocks`, { level: 'session', session: '' }));
        assert.equal(res.body.ok, false);
        assert.equal(res.body.error.code, 'SESSION_REQUIRED');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
