import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { analyzeQuery } from '../src/retrieval/query-understanding.ts';
import { MemoryLinksStore } from '../src/links.ts';
test('作用域文件读失败时 flush 中止，不覆盖已有记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit1-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '第一条不能丢' });
        await svc.save({ scope: 'global', kind: 'fact', content: '第二条不能丢' });
        svc.flushSync();
        const file = join(dir, 'global.jsonl');
        chmodSync(file, 0o000);
        await svc.save({ scope: 'global', kind: 'fact', content: '读失败期间新增' });
        svc.flushSync();
        chmodSync(file, 0o600);
        svc.flushSync();
        const lines = readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '');
        assert.equal(lines.length, 3, '读失败不能把已有记录清空');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('同内容重复保存时合并标签，不丢新标签', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit2-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const first = await svc.save({ scope: 'global', kind: 'note', content: '保存契约探针' });
        const second = await svc.save({ scope: 'global', kind: 'note', content: '保存契约探针', tags: ['important'] });
        assert.equal(second.id, first.id);
        assert.ok(second.tags?.includes('important'), '重复保存要合并标签');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('repair 按作用域过滤时能命中 project 文件', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit3-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        await svc.save({ scope: 'project:demo', kind: 'note', content: '项目作用域探针' });
        svc.flushSync();
        const all = svc.repairStore({ mode: 'check' });
        assert.ok(all.scopes.some((scope) => scope.scope === 'project:demo'), '全库巡检要能认出 project 作用域');
        const scoped = svc.repairStore({ mode: 'check', scope: 'project:demo' });
        assert.equal(scoped.scopes.length, 1, '按作用域过滤必须命中');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('绝对路径实体完整抽取（不能少一段）', () => {
    const analysis = analyzeQuery('看 /data/data/com.termux/files 下');
    assert.ok(analysis.entities.includes('/data/data/com.termux/files'), `实际实体：${analysis.entities.join(', ')}`);
});
test('冲突边不进入图增强（负权被忽略）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-audit4-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const a = await svc.save({ scope: 'global', kind: 'note', content: '甲说 A' });
        const b = await svc.save({ scope: 'global', kind: 'note', content: '乙说 B' });
        svc.linkMemories({ from: a.id, to: b.id, relation: 'contradicts' });
        assert.deepEqual(new MemoryLinksStore(dir).edges(), []);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('首次运行没有 fusion-weights.json 时不产生错误统计', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-fusion-empty-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const weights = svc.fusionWeights();
        assert.equal(weights.lexical, 1);
        assert.equal(weights.vector, 1);
        assert.equal(weights.graph, 1);
        assert.equal(svc.errorStats().ops.some((entry) => entry.op.includes('fusion-load')), false, '缺文件不是错误');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
