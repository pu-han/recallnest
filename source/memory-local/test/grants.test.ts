import { noteError } from '../src/errors.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { SessionGrantsStore } from '../src/grants.ts';
import { ScopeMetaStore } from '../src/scope-meta.ts';
import { memoryScopesTool } from '../../tool-memory/src/index.ts';
function makeService(): {
    svc: LocalMemoryService;
    dir: string;
    done(): void;
} {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-grants-'));
    const svc = new LocalMemoryService({ storeDir: dir });
    return {
        svc,
        dir,
        done: () => {
            try {
                svc.flushSync();
            }
            catch (error) { noteError("source/memory-local/test/grants.test.ts", error); }
            rmSync(dir, { recursive: true, force: true });
        },
    };
}
const agent = (id = 's1', extra: Record<string, unknown> = {}) => ({
    session: { header: { id, cwd: 'D:/w', ...extra } },
});
async function seedScope(svc: LocalMemoryService): Promise<void> {
    await svc.save({
        scope: 'handbook',
        content: '本作用域用于团队约定',
        kind: 'fact',
        scopeDescription: '团队约定与流程',
        agent: agent(),
        visibilityApproved: true,
    } as never);
}
test('正常限制：申请只读 → 落盘会话 grant；写仍需单独授权', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        let asked = 0;
        svc.requestOutOfScope = async () => {
            asked += 1;
            return { outcome: 'allowed-once' };
        };
        const result = await svc.requestScopeGrants(agent(), {
            requests: [{ scope: 'handbook', permissions: ['read'] }],
            reason: '需要团队约定',
        });
        assert.deepEqual(result.results, [{ scope: 'handbook', permission: 'read', status: 'granted' }]);
        assert.equal(asked, 1);
        assert.equal(result.grants.length, 1);
        const grants = svc.grantList(agent());
        assert.equal(grants.length, 1);
        assert.deepEqual(grants[0]!.permissions, ['read']);
        const read = svc.authorize(agent(), { scope: 'handbook', action: 'read' });
        assert.equal(read.allowed, true);
        assert.equal(read.source, 'grant');
        const catalog = svc.scopeCatalog(agent()).find((item) => item.scope === 'handbook')!;
        assert.equal(catalog.inScope, false);
        assert.equal(catalog.readable, true);
        assert.equal(catalog.writable, false);
        assert.equal(catalog.canRequestRead, false);
        assert.equal(catalog.accessStatus, 'read-only');
        const write = svc.authorize(agent(), { scope: 'handbook', action: 'write' });
        assert.equal(write.allowed, false);
        assert.equal(write.requestable, true, '写权限可以单独申请');
        svc.requestScopeGrants = svc.requestScopeGrants.bind(svc);
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once', allowedIds: ['grant:handbook:write'] });
        const writeResult = await svc.requestScopeGrants(agent(), {
            requests: [{ scope: 'handbook', permissions: ['write'] }],
            reason: '需要写入',
        });
        assert.deepEqual(writeResult.results, [{ scope: 'handbook', permission: 'write', status: 'granted' }]);
        assert.equal(svc.authorize(agent(), { scope: 'handbook', action: 'write' }).allowed, true);
        assert.equal(svc.grantList(agent()).length, 1, '同作用域合并成一条 grant');
    }
    finally {
        done();
    }
});
test('absolute：申请不弹审批，直接 not-requestable', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        svc.setSessionVisibility('s1', { level: 'absolute', scopes: [{ scope: 'global' }] });
        let asked = 0;
        svc.requestOutOfScope = async () => {
            asked += 1;
            return { outcome: 'allowed-once' };
        };
        const result = await svc.requestScopeGrants(agent(), {
            requests: [{ scope: 'handbook', permissions: ['read', 'write'] }],
        });
        assert.deepEqual(result.results, [
            { scope: 'handbook', permission: 'read', status: 'not-requestable', reason: 'ABSOLUTE_ISOLATION' },
            { scope: 'handbook', permission: 'write', status: 'not-requestable', reason: 'ABSOLUTE_ISOLATION' },
        ]);
        assert.equal(asked, 0);
        assert.equal(svc.grantList(agent()).length, 0);
    }
    finally {
        done();
    }
});
test('已允许 / 已有授权不会重复弹审批', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        svc.setSessionVisibility('s1', { level: 'normal', scopes: [{ scope: 'global' }, { scope: 'handbook' }] });
        let asked = 0;
        svc.requestOutOfScope = async () => {
            asked += 1;
            return { outcome: 'allowed-once' };
        };
        const allowed = await svc.requestScopeGrants(agent(), { requests: [{ scope: 'handbook', permissions: ['read'] }] });
        assert.deepEqual(allowed.results, [{ scope: 'handbook', permission: 'read', status: 'already-allowed' }]);
        assert.equal(asked, 0);
        svc.setSessionVisibility('s1', { level: 'normal', scopes: [{ scope: 'global' }] });
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once' });
        await svc.requestScopeGrants(agent(), { requests: [{ scope: 'handbook', permissions: ['read'] }] });
        assert.equal(svc.grantList(agent()).length, 1);
        const again = await svc.requestScopeGrants(agent(), { requests: [{ scope: 'handbook', permissions: ['read'] }] });
        assert.deepEqual(again.results, [{ scope: 'handbook', permission: 'read', status: 'already-granted' }]);
    }
    finally {
        done();
    }
});
test('用户拒绝：不写 grant，状态是 denied', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        svc.requestOutOfScope = async () => ({ outcome: 'rejected' });
        const result = await svc.requestScopeGrants(agent(), { requests: [{ scope: 'handbook', permissions: ['read'] }] });
        assert.deepEqual(result.results, [{ scope: 'handbook', permission: 'read', status: 'denied' }]);
        assert.equal(svc.grantList(agent()).length, 0);
    }
    finally {
        done();
    }
});
test('子 Agent 沿 parentSession 链继承父会话的 grant', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once' });
        await svc.requestScopeGrants(agent('parent'), { requests: [{ scope: 'handbook', permissions: ['read'] }] });
        svc.setSessionLookup((id) => (id === 'child'
            ? { header: { id: 'child', parentSession: 'parent', origin: 'subagent' } }
            : undefined));
        const child = agent('child', { parentSession: 'parent', origin: 'subagent' });
        assert.equal(svc.grantList(child).length, 1);
        assert.equal(svc.authorize(child, { scope: 'handbook', action: 'read' }).allowed, true);
    }
    finally {
        done();
    }
});
test('作用域重建（generation 变化）后旧 grant 失效', async () => {
    const { svc, dir, done } = makeService();
    try {
        await seedScope(svc);
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once' });
        await svc.requestScopeGrants(agent(), { requests: [{ scope: 'handbook', permissions: ['read'] }] });
        assert.equal(svc.grantList(agent()).length, 1);
        const meta = new ScopeMetaStore({ root: dir });
        const before = meta.get('handbook')!;
        meta.remove('handbook');
        meta.put('handbook', { description: before.description, createdBy: 'user' });
        assert.notEqual(meta.get('handbook')!.generation, before.generation);
        assert.equal(svc.grantList(agent()).length, 0, '代次不匹配的 grant 不再生效');
        assert.equal(svc.authorize(agent(), { scope: 'handbook', action: 'read' }).allowed, false);
    }
    finally {
        done();
    }
});
test('撤销 grant 后读权限立即失效', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once' });
        const result = await svc.requestScopeGrants(agent(), { requests: [{ scope: 'handbook', permissions: ['read'] }] });
        const grantId = result.grants[0]!.id;
        assert.equal(svc.revokeGrant('s1', grantId), true);
        assert.equal(svc.grantList(agent()).length, 0);
        assert.equal(svc.authorize(agent(), { scope: 'handbook', action: 'read' }).allowed, false);
    }
    finally {
        done();
    }
});
test('工具端到端：memory_scopes request 走审批并写入 grant', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        let mode: string | undefined;
        svc.requestOutOfScope = async (_agent, input) => {
            mode = input.mode;
            return { outcome: 'allowed-once' };
        };
        const tool = memoryScopesTool({ getService: () => svc as never });
        const result = await tool.execute({
            action: 'request',
            scopes: ['handbook'],
            reason: '需要团队约定',
            description: '申请手册',
        } as never, { agent: agent() });
        assert.equal(mode, 'grant');
        assert.deepEqual((result as {
            results: unknown;
        }).results, [
            { scope: 'handbook', permission: 'read', status: 'granted' },
        ]);
        assert.equal(svc.authorize(agent(), { scope: 'handbook', action: 'read' }).allowed, true);
    }
    finally {
        done();
    }
});
test('审批审计：requested / approved / granted / revoked，且不写正文', async () => {
    const { svc, dir, done } = makeService();
    try {
        await seedScope(svc);
        const pendingRequest = svc.requestScopeGrants(agent(), {
            requests: [{ scope: 'handbook', permissions: ['read'] }],
            reason: '需要团队约定',
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
        const pending = svc.pendingVisibilityApprovals('s1');
        assert.equal(pending.length, 1);
        assert.equal(pending[0]!.mode, 'grant');
        assert.equal(svc.answerVisibilityApproval(pending[0]!.id, 'allowed-once', ['grant:handbook:read']), true);
        const result = await pendingRequest;
        const grantId = result.grants[0]!.id;
        assert.equal(svc.revokeGrant('s1', grantId), true);
        const events = svc.approvalAuditList(50);
        assert.ok(events.some((event) => event.event === 'requested' && event.mode === 'grant'));
        assert.ok(events.some((event) => event.event === 'approved'));
        assert.ok(events.some((event) => event.event === 'granted' && event.scopes?.[0] === 'handbook'));
        assert.ok(events.some((event) => event.event === 'revoked' && event.id === grantId));
        const raw = readFileSync(join(dir, 'approvals.jsonl'), 'utf8');
        assert.equal(raw.includes('本作用域用于团队约定'), false, '审计不落记忆正文');
    }
    finally {
        done();
    }
});
test('面板：sessionGrants 返回自身 + 继承授权，撤销后注入撤销通知', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once' });
        const result = await svc.requestScopeGrants(agent('s1'), {
            requests: [{ scope: 'handbook', permissions: ['read'] }],
            reason: '需要团队约定',
        });
        const grantId = result.grants[0]!.id;
        const own = svc.sessionGrants('s1');
        assert.equal(own.length, 1);
        assert.equal(own[0]!.sessionId, 's1');
        assert.deepEqual(own[0]!.permissions, ['read']);
        svc.setSessionLookup((id) => (id === 'child'
            ? { header: { id: 'child', parentSession: 's1', origin: 'subagent' } }
            : undefined));
        const inherited = svc.sessionGrants('child');
        assert.equal(inherited.length, 1);
        assert.equal(inherited[0]!.sessionId, 's1');
        const grantedNotice = svc.takePermissionNotice(agent('s1'));
        assert.deepEqual(grantedNotice?.changes, [{ event: 'granted', scope: 'handbook', permissions: ['read'], by: 'agent' }]);
        assert.equal(grantedNotice?.grants.length, 1);
        assert.equal(svc.takePermissionNotice(agent('s1')), undefined);
        assert.equal(svc.revokeGrant('s1', grantId), true);
        const revokedNotice = svc.takePermissionNotice(agent('s1'));
        assert.deepEqual(revokedNotice?.changes, [{ event: 'revoked', scope: 'handbook', permissions: ['read'], by: 'user' }]);
        assert.equal(revokedNotice?.grants.length, 0);
        assert.equal(svc.sessionGrants('s1').length, 0);
    }
    finally {
        done();
    }
});
test('子 Agent 也能收到父会话的权限变更通知', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once' });
        svc.setSessionLookup((id) => (id === 'child'
            ? { header: { id: 'child', parentSession: 's1', origin: 'subagent' } }
            : undefined));
        await svc.requestScopeGrants(agent('s1'), {
            requests: [{ scope: 'handbook', permissions: ['read'] }],
            reason: '需要团队约定',
        });
        const child = agent('child', { parentSession: 's1', origin: 'subagent' });
        const notice = svc.takePermissionNotice(child);
        assert.equal(notice?.changes[0]?.event, 'granted');
        assert.equal(notice?.grants.length, 1, '子会话看到的是继承后的有效授权');
        assert.equal(svc.takePermissionNotice(agent('s1')), undefined, '通知被取走一次');
    }
    finally {
        done();
    }
});
test('0.26.0：展示前缀 custom:<名字> 归一，不再写幽灵 grant', async () => {
    const { svc, done } = makeService();
    try {
        await seedScope(svc);
        svc.requestOutOfScope = async () => ({ outcome: 'allowed-once' });
        const viaService = await svc.requestScopeGrants(agent(), {
            requests: [{ scope: 'custom:handbook', permissions: ['read'] }],
            reason: '展示名直接粘进来',
        });
        assert.deepEqual(viaService.results, [{ scope: 'handbook', permission: 'read', status: 'granted' }]);
        assert.equal(viaService.grants[0]!.scope, 'handbook', '落盘的是裸键');
        assert.equal(svc.authorize(agent(), { scope: 'handbook', action: 'read' }).allowed, true);
        const tool = memoryScopesTool({ getService: () => svc as never });
        const viaTool = await tool.execute({
            action: 'request',
            scopes: ['custom:handbook', 'handbook'],
            reason: '再申请一次',
            description: '归一路径',
        } as never, { agent: agent() });
        assert.deepEqual((viaTool as {
            results: unknown;
        }).results, [
            { scope: 'handbook', permission: 'read', status: 'already-granted' },
        ]);
        assert.equal(svc.grantList(agent()).length, 1, '还是同一条 grant');
    }
    finally {
        done();
    }
});
test('0.26.0：旧 grants 文件里的 custom: 前缀在读取时折回真实键', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-grants-legacy-'));
    try {
        mkdirSync(join(dir, 'grants'), { recursive: true });
        writeFileSync(join(dir, 'grants', 's1.json'), `${JSON.stringify({
            version: 1,
            sessionId: 's1',
            grants: [{
                    id: 'g-legacy',
                    scope: 'custom:handbook',
                    permissions: ['read'],
                    duration: 'session',
                    sessionId: 's1',
                    grantedBy: 'user',
                    grantedAt: Date.now(),
                }],
        }, null, 2)}\n`, 'utf8');
        const svc = new LocalMemoryService({ storeDir: dir });
        assert.deepEqual(svc.grantList(agent()).map((grant) => grant.scope), ['handbook']);
        assert.equal(svc.authorize(agent(), { scope: 'handbook', action: 'read' }).allowed, true, '旧授权重新生效');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('0.26.0：grant 落盘前拒绝形态非法的键', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-grants-guard-'));
    try {
        const store = new SessionGrantsStore({ root: dir });
        assert.throws(() => store.add('s1', { scope: 'foo:bar', permissions: ['read'] }), /malformed/);
        assert.throws(() => store.add('s1', { scope: 'custom:  ', permissions: ['read'] }), /malformed/, '空名字不算合法键');
        assert.equal(store.add('s1', { scope: 'custom:handbook', permissions: ['read'] }).scope, 'handbook');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
