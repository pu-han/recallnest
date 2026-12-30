import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
const agent = { session: { header: { id: 's-matrix', cwd: 'D:/w' } } };
function newService(dir: string, extra: Record<string, unknown> = {}) {
    return new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true, custom: { enabled: true, max: 10 } }, ...extra } as never);
}
async function withService(run: (svc: LocalMemoryService, dir: string) => Promise<void>, extra: Record<string, unknown> = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-rules-'));
    const svc = newService(dir, extra);
    try {
        await run(svc, dir);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
}
function expectCode(code: string) {
    return (error: Error & { code?: string }) => error.code === code;
}
test('规则 R1：空内容被拒绝', async () => {
    await withService(async (svc) => {
        await assert.rejects(() => svc.save({ scope: 'global', kind: 'note', content: '   ' }), expectCode('CONTENT_EMPTY'));
    });
});
test('规则 R2：超长内容被拒绝', async () => {
    await withService(async (svc) => {
        await assert.rejects(() => svc.save({ scope: 'global', kind: 'note', content: 'x'.repeat(200) }), expectCode('CONTENT_TOO_LONG'));
    }, { limits: { maxRecordChars: 50 } });
});
test('规则 R3：Agent 新建自定义作用域必须提供用途', async () => {
    await withService(async (svc) => {
        await assert.rejects(() => svc.save({ scope: 'handbook', kind: 'note', content: '内容', agent, visibilityApproved: true } as never), expectCode('SCOPE_DESCRIPTION_REQUIRED'));
        const ok = await svc.save({ scope: 'handbook', kind: 'note', content: '内容', scopeDescription: '测试用作用域', agent, visibilityApproved: true } as never);
        assert.equal(ok.scope, 'handbook');
    });
});
test('规则 R4：疑似凭据在 refuse 模式下拒绝写入', async () => {
    await withService(async (svc) => {
        await assert.rejects(() => svc.save({ scope: 'global', kind: 'note', content: 'token: ghp_abcdefghijklmnopqrstuvwxyz0123456789' }), expectCode('SECRET_DETECTED'));
    });
});
test('规则 R5：supersedes 指向不存在的记录被拒绝', async () => {
    await withService(async (svc) => {
        await assert.rejects(() => svc.save({ scope: 'global', kind: 'note', content: '新内容', supersedes: '00000000-0000-4000-8000-000000000000' }), expectCode('SUPERSEDES_UNKNOWN'));
    });
});
test('规则 R6：被修正的旧记录不再参与检索，但可直接取回', async () => {
    await withService(async (svc) => {
        const old = await svc.save({ scope: 'global', kind: 'fact', content: '部署脚本在 scripts/deploy.sh' });
        const next = await svc.save({ scope: 'global', kind: 'fact', content: '部署脚本已迁移到 tools/deploy.sh', supersedes: old.id });
        const hits = await svc.search({ text: '部署脚本', scopes: ['global'] });
        assert.equal(hits.some((hit) => hit.record.id === old.id), false);
        assert.equal(hits.some((hit) => hit.record.id === next.id), true);
        assert.equal(svc.getByIds([old.id]).length, 1);
    });
});
test('规则 R7：归档作用域不参与检索', async () => {
    await withService(async (svc) => {
        await svc.save({ scope: 'project:D:/archived', kind: 'note', content: '归档作用域里的记忆' });
        svc.archiveScope('project:D:/archived', 'user');
        const hits = await svc.search({ text: '归档作用域', scopes: ['project:D:/archived'] });
        assert.equal(hits.length, 0);
    });
});
