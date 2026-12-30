import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FUSION_WEIGHTS, emptyStats, updateStats, weightsFromStats } from '../src/retrieval/fusion-learner.ts';
test('没有反馈时权重保持中性', () => {
    const weights = weightsFromStats(emptyStats());
    assert.deepEqual(weights, DEFAULT_FUSION_WEIGHTS);
});
test('被使用的记录若在某通道前 5 名，该通道权重上升；总是缺席则下降', () => {
    const stats = emptyStats();
    const ranks = new Map([['a', { lexical: 1, vector: 40 }], ['b', { lexical: 2 }]]);
    let next = stats;
    for (let i = 0; i < 20; i += 1)
        next = updateStats(next, ranks, ['a', 'b']);
    const weights = weightsFromStats(next);
    assert.ok(weights.lexical > 1, `lexical 应上升，实际 ${weights.lexical}`);
    assert.ok(weights.vector < 0.6, `vector 应下降，实际 ${weights.vector}`);
    assert.equal(weights.graph, 1);
    assert.equal(weights.samples, 60);
});
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('检索后 trackUse 会累积通道反馈并落盘', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-fusion-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const record = await svc.save({ scope: 'global', kind: 'fact', content: '部署脚本在 scripts/deploy.sh' });
        await svc.search({ text: '部署脚本', scopes: ['global'] });
        svc.getByIds([record.id], { trackUse: true });
        assert.ok(svc.fusionWeights().samples > 0);
        assert.ok(existsSync(join(dir, 'fusion-weights.json')));
        const weights = svc.fusionWeights();
        assert.ok(weights.lexical >= 1, `lexical 权重应在 [1,1.5]，实际 ${weights.lexical}`);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
