import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('作用域隔离：显式 scope 只在该作用域检索，无命中返回空且不跨域回退', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-scope-isolation-'));
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true, project: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const alpha = 'project:/w/alpha';
        const beta = 'project:/w/beta';
        await svc.save({ scope: alpha, kind: 'fact', content: '阿尔法专属词 蓝鲸部署记录' });
        const betaRecord = await svc.save({ scope: beta, kind: 'fact', content: '贝塔专属词 极光回滚记录' });
        const hit = await svc.search({ text: '贝塔专属词 极光回滚记录', scopes: [beta], topK: 5 });
        assert.equal(hit.length, 1);
        assert.equal(hit[0]!.record.id, betaRecord.id);
        const viaScope = await svc.search({ text: '贝塔专属词 极光回滚记录', scope: alpha, topK: 5 });
        assert.ok(viaScope.every((hit) => hit.record.scope === alpha), '显式 scope 下返回的记录必须都属于 alpha');
        assert.equal(viaScope.some((hit) => hit.record.id === betaRecord.id), false, '不得泄漏 beta 的记录');
        const viaScopes = await svc.search({ text: '贝塔专属词 极光回滚记录', scopes: [alpha], topK: 5 });
        assert.ok(viaScopes.every((hit) => hit.record.scope === alpha), 'scopes:[alpha] 不得跨到 beta');
        assert.equal(viaScopes.some((hit) => hit.record.id === betaRecord.id), false);
        const reversed = await svc.search({ text: '阿尔法专属词 蓝鲸部署记录', scope: beta, topK: 5 });
        assert.ok(reversed.every((hit) => hit.record.scope === beta));
        assert.equal(reversed.some((hit) => hit.record.scope === alpha), false);
        const alphaHit = await svc.search({ text: '阿尔法专属词 蓝鲸部署记录', scope: alpha, topK: 5 });
        assert.equal(alphaHit.length, 1);
        assert.equal(alphaHit[0]!.record.scope, alpha);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
