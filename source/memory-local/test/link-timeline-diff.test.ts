import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
function newService(dir: string) {
    return new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } }, cognitive: { merge: { enabled: false }, conflict: { enabled: false }, consolidation: { enabled: false } } } as never);
}
test('linkMemories 建立显式关联且幂等，两端不存在时报错', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-link-'));
    const svc = newService(dir);
    try {
        const a = await svc.save({ scope: 'global', kind: 'fact', content: '部署用 scripts/deploy.sh' });
        const b = await svc.save({ scope: 'global', kind: 'fact', content: '发布窗口是周四' });
        const first = svc.linkMemories({ from: a.id, to: b.id, relation: 'related' });
        assert.equal(first.created, true);
        const again = svc.linkMemories({ from: a.id, to: b.id, relation: 'related' });
        assert.equal(again.created, false);
        assert.equal(again.link.id, first.link.id);
        assert.equal(svc.linksOf(a.id).length, 1);
        assert.throws(() => svc.linkMemories({ from: a.id, to: 'nope', relation: 'related' }), (error: Error & { code?: string }) => error.code === 'LINK_UNKNOWN');
        assert.throws(() => svc.linkMemories({ from: a.id, to: a.id, relation: 'related' }), (error: Error & { code?: string }) => error.code === 'LINK_SELF');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('timeline 按时间倒序返回变更事件并支持范围过滤', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-timeline-'));
    const svc = newService(dir);
    try {
        const now = Date.now();
        await svc.save({ scope: 'global', kind: 'note', content: '第一条时间线记忆' });
        await svc.save({ scope: 'global', kind: 'note', content: '第二条时间线记忆' });
        const events = svc.timeline({ since: now - 60_000, limit: 10 });
        assert.equal(events.length, 2);
        assert.ok(events[0]!.at >= events[1]!.at);
        assert.equal(events[0]!.action, 'created');
        const future = svc.timeline({ since: now + 60_000 });
        assert.equal(future.length, 0);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('diffRecord 返回版本链与各版本内容', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-diff-'));
    const svc = newService(dir);
    try {
        const first = await svc.save({ scope: 'global', kind: 'fact', content: '部署脚本在 scripts/deploy.sh' });
        const second = await svc.save({ scope: 'global', kind: 'fact', content: '部署脚本迁移到 tools/deploy.sh', supersedes: first.id });
        const third = await svc.save({ scope: 'global', kind: 'fact', content: '部署脚本迁移到 tools/deploy.sh 并加了 dry-run', supersedes: second.id });
        const diff = svc.diffRecord(third.id);
        assert.equal(diff.versions.length, 3);
        assert.deepEqual(diff.chain, [first.id, second.id, third.id]);
        assert.equal(diff.versions[0]!.content, '部署脚本在 scripts/deploy.sh');
        assert.equal(diff.versions[2]!.content, '部署脚本迁移到 tools/deploy.sh 并加了 dry-run');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
