import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
const agent = { session: { header: { id: 's1', cwd: 'D:/w' } } };
test('绝对隔离下 timeline 不泄露范围外记录，diff 直接拒绝', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-vis-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true, custom: { enabled: true } }, retrieval: { vector: { enabled: false } } } as never);
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '全局可见的约定', agent } as never);
        await svc.save({ scope: 'secret-zone', kind: 'fact', content: '机密项目 A 的内部代号是 ZETA', scopeDescription: '隔离测试', agent, visibilityApproved: true } as never);
        svc.setSessionVisibility('s1', { level: 'absolute', scopes: [{ scope: 'global' }] });
        const events = svc.timeline({ limit: 50, agent });
        assert.equal(events.some((event) => event.scope === 'secret-zone'), false, 'timeline 不能返回范围外作用域');
        assert.equal(events.some((event) => event.summary.includes('ZETA')), false);
        const secretId = events.length >= 0 ? svc.store.allScopes().find((scope) => scope.scope === 'secret-zone')?.records.values().next().value?.id : undefined;
        assert.ok(secretId);
        assert.throws(() => svc.diffRecord(secretId!, agent), (error: Error & { code?: string }) => error.code === 'VISIBILITY_ABSOLUTE');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
