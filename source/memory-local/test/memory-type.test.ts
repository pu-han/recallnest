import { test } from 'node:test';
import assert from 'node:assert/strict';
import { difficultyDelta, inferMemoryType, parseMemoryType, stabilityMultiplier, typeOf, type MemoryType } from '../src/cognitive/memory-type.ts';
const infer = (input: { kind?: string; tags?: readonly string[]; profile?: { type?: string } | null }): MemoryType => inferMemoryType(input);
test('memory type：kind/tags 推断表', () => {
    assert.equal(infer({ kind: 'procedure' }), 'procedural');
    assert.equal(infer({ kind: 'preference' }), 'preference');
    assert.equal(infer({ kind: 'fact' }), 'semantic');
    assert.equal(infer({ kind: 'note' }), 'episodic');
    assert.equal(infer({ kind: 'state' }), 'episodic');
    assert.equal(infer({ kind: 'profile', profile: { type: 'preference' } }), 'preference');
    assert.equal(infer({ kind: 'fact', tags: ['abstracted'] }), 'semantic');
    assert.equal(infer({ kind: 'note', tags: ['daily'] }), 'episodic');
    assert.equal(infer({ kind: 'unknown' }), 'semantic');
});
test('memory type：显式字段优先，非法值回退推断', () => {
    assert.equal(typeOf({ kind: 'note', memoryType: 'procedural' }), 'procedural');
    assert.equal(typeOf({ kind: 'note', memoryType: 'bogus' }), 'episodic');
    assert.equal(parseMemoryType('bogus'), undefined);
});
test('memory type：不同型的稳定性倍数与难度增量方向正确', () => {
    assert.ok(stabilityMultiplier('preference') > stabilityMultiplier('semantic'));
    assert.ok(stabilityMultiplier('semantic') > stabilityMultiplier('episodic'));
    assert.ok(difficultyDelta('episodic') > difficultyDelta('semantic'));
    assert.equal(stabilityMultiplier('semantic'), 1);
});
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { stabilityOf } from '../src/retrieval/retention.ts';
test('memory type：写入持久化，旧记录不强制回填', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'memory-type-store-'));
    try {
        const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } } as never);
        const typed = await svc.save({ scope: 'global', kind: 'note', content: '显式类型记录', memoryType: 'preference' } as never);
        const plain = await svc.save({ scope: 'global', kind: 'note', content: '旧记录没有类型' } as never);
        assert.equal((typed as { memoryType?: string }).memoryType, 'preference');
        assert.equal((plain as { memoryType?: string }).memoryType, undefined);
        svc.flushSync();
        const reopened = new LocalMemoryService({ storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } } } as never);
        assert.equal((reopened.getByIds([typed.id])[0] as { memoryType?: string }).memoryType, 'preference');
        reopened.flushSync();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('memory type：显式类型的保持度按类型缩放', () => {
    const base = { content: '同样的内容', kind: 'note', accessCount: 0 };
    const preference = stabilityOf({ ...base, memoryType: 'preference' });
    const episodic = stabilityOf({ ...base, memoryType: 'episodic' });
    assert.ok(preference > episodic * 2, 'preference 的稳定性应显著高于 episodic');
});
