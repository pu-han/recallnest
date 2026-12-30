import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseFact, planAbstractions } from '../src/cognitive/abstract.ts';
import { LocalMemoryService } from '../src/index.ts';
test('事实解析：主语 / 属性 / 值', () => {
    assert.deepEqual(parseFact('NX741J 的 BL 解锁走 9008'), { subject: 'NX741J', attribute: 'BL 解锁', value: '9008' });
    assert.deepEqual(parseFact('部署脚本: scripts/deploy.sh'), { subject: '部署脚本', attribute: '', value: 'scripts/deploy.sh' });
    assert.equal(parseFact('这是一段没有结构的普通描述文本，包含很多词'), undefined);
});
test('同一主语的多个值会抽象成一条语义记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-abstract-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } }, cognitive: { conflict: { enabled: false }, merge: { enabled: false }, arbiter: { enabled: false } } } as never);
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: 'NX741J 的 BL 解锁走 9008' });
        await svc.save({ scope: 'global', kind: 'fact', content: 'NX741J 的 BL 解锁走 9000' });
        await svc.save({ scope: 'global', kind: 'fact', content: 'NX741J 的指纹在屏下' });
        const result = await svc.abstractMemories('global');
        assert.equal(result.plans.length, 1);
        const plan = result.plans[0]!;
        assert.equal(plan.subject, 'NX741J');
        assert.deepEqual(plan.values.sort(), ['9000', '9008']);
        assert.equal(result.created.length, 1);
        const record = svc.getByIds([result.created[0]!])[0]!;
        assert.ok(record.tags?.includes('abstracted'));
        assert.ok(record.content.includes('9000') && record.content.includes('9008'));
        const links = svc.linksOf(record.id);
        assert.equal(links.length, plan.sourceIds.length);
        assert.ok(links.every((link) => link.relation === 'part_of'));
        const again = await svc.abstractMemories('global');
        assert.equal(again.created.length, 0, '抽象必须幂等');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('睡眠重放按日节流，force 时执行抽象与巩固', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-replay-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } }, cognitive: { conflict: { enabled: false }, merge: { enabled: false }, arbiter: { enabled: false } } } as never);
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: 'NX741J 的 BL 解锁走 9008' });
        await svc.save({ scope: 'global', kind: 'fact', content: 'NX741J 的 BL 解锁走 9000' });
        const first = await svc.runReplayPass({ force: true, now: 1000 });
        assert.equal(first.ran, true);
        assert.equal(first.abstracted.length, 1);
        assert.ok(first.nextAt > 1000);
        const second = await svc.runReplayPass({ now: 2000 });
        assert.equal(second.ran, false, '一天内不重复重放');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
