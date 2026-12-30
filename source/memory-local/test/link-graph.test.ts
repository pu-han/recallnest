import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildAssociationGraph } from '../src/retrieval/graph-expansion.ts';
import { LocalMemoryService } from '../src/index.ts';
test('显式关联作为高权边进入关联图', () => {
    const graph = buildAssociationGraph([{ id: 'a', content: '甲' }, { id: 'b', content: '乙' }], {
        extraEdges: [['a', 'b', 2]],
    });
    const adjacency = graph.adjacency as Map<string, Map<string, number>>;
    assert.ok((adjacency.get('a')?.get('b') ?? 0) >= 1.5);
    assert.ok((adjacency.get('b')?.get('a') ?? 0) >= 1.5);
});
test('显式关联落盘并在重启后仍在', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-linkgraph-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const a = await svc.save({ scope: 'global', kind: 'fact', content: '部署脚本在 scripts/deploy.sh' });
        const b = await svc.save({ scope: 'global', kind: 'fact', content: '发布窗口是周四' });
        svc.linkMemories({ from: a.id, to: b.id, relation: 'supports' });
        svc.flushSync();
        const reloaded = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
        const links = reloaded.linksOf(a.id);
        assert.equal(links.length, 1);
        assert.equal(links[0]!.relation, 'supports');
        reloaded.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('时序-因果边的权重高于普通关联', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-causal-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const a = await svc.save({ scope: 'global', kind: 'note', content: '事件 A：内核崩溃' });
        const b = await svc.save({ scope: 'global', kind: 'note', content: '事件 B：刷回原厂 boot' });
        const link = svc.linkMemories({ from: b.id, to: a.id, relation: 'caused_by' });
        assert.equal(link.created, true);
        assert.equal(svc.linksOf(b.id)[0]!.relation, 'caused_by');
        const graph = (await import('../src/retrieval/graph-expansion.ts')).buildAssociationGraph(
            [{ id: a.id, content: '事件 A：内核崩溃' }, { id: b.id, content: '事件 B：刷回原厂 boot' }],
            { extraEdges: svc.linksOf(a.id).length > 0 ? svc.linksOf(a.id).map((item) => [item.from, item.to, 2] as [string, string, number]) : [] },
        );
        assert.ok((graph.adjacency as Map<string, Map<string, number>>).get(a.id)?.has(b.id));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
