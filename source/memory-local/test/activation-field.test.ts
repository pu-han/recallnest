import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { activationFieldSelect, activationScore } from '../src/cognitive/activation-field.ts';
import { LocalMemoryService } from '../src/index.ts';
test('激活场：各因子按定义乘进总分，置信度/联想/目标/时间/上下文/退役都生效', () => {
    const base = activationScore({ relevance: 0.8, importance: 0.5, retention: 0.5, utility: 0.5 });
    const expected = 0.8 * (1 - 0.5 * 0.5) * (1 + 0.3 * 0.5) * (1 - 0.4 * 0.5);
    assert.equal(base.score.toFixed(6), expected.toFixed(6));
    assert.equal(base.confidence, 1);
    const boosted = activationScore({
        relevance: 0.8, importance: 0.5, retention: 0.5, utility: 0.5,
        confidence: 0.6, association: 0.5, goal: 1, temporal: 1.2, contextBoost: 1.1,
    });
    const expectedBoosted = 0.8 * 0.75 * 1.15 * 0.8 * (1 - 0.15 * 0.4) * (1 + 0.08 * 0.5) * (1 + 0.05 * 1) * 1.2 * 1.1;
    assert.equal(boosted.score.toFixed(6), expectedBoosted.toFixed(6));
    const retired = activationScore({ relevance: 0.8, importance: 0.5, retention: 0.5, utility: 0.5, superseded: true });
    assert.equal(retired.supersededFactor, 0.3);
    assert.ok(retired.score < base.score);
});
test('激活场：侧抑制让近似候选让位给互补候选', () => {
    const items = [
        { id: 'dupA', relevance: 0.9 },
        { id: 'dupB', relevance: 0.88 },
        { id: 'other', relevance: 0.6 },
    ];
    const input = (item: { relevance: number }) => ({
        relevance: item.relevance, importance: 0.5, retention: 0.5, utility: 0.5,
    });
    const strong = activationFieldSelect(items, {
        input,
        similarity: (a, b) => (a.id === 'other' || b.id === 'other' ? 0 : 1),
        limit: 2,
    });
    assert.deepEqual(strong.map((pick) => pick.item.id), ['dupA', 'other']);
    assert.equal(strong[1].suppressedBy, 0);
    const weak = activationFieldSelect(items, {
        input,
        similarity: (a, b) => (a.id === 'other' || b.id === 'other' ? 0 : 0.2),
        limit: 2,
    });
    assert.deepEqual(weak.map((pick) => pick.item.id), ['dupA', 'dupB']);
    const none = activationFieldSelect(items, {
        input,
        similarity: () => 1,
        limit: 2,
        weights: { interference: 0 },
    });
    assert.deepEqual(none.map((pick) => pick.item.id), ['dupA', 'dupB']);
    assert.deepEqual(activationFieldSelect(items, { input, similarity: () => 0, limit: 0 }), []);
});
test('激活场：search 命中带可解释分解，近似候选被侧抑制', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-activation-search-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: 'alpha 部署窗口 周五 值班人甲' });
        await svc.save({ scope: 'global', kind: 'fact', content: 'alpha 部署窗口 周五 值班人乙' });
        await svc.save({ scope: 'global', kind: 'fact', content: 'alpha 回滚方案 负责人丙' });
        const hits = await svc.search({ text: 'alpha', scopes: ['global'], topK: 3 });
        assert.equal(hits.length, 3);
        const withActivation = hits.filter((hit) => hit.activation !== undefined);
        assert.equal(withActivation.length, 3);
        const breakdown = withActivation[0].activation;
        assert.equal(typeof breakdown.score, 'number');
        assert.equal(typeof breakdown.relevance, 'number');
        assert.equal(typeof breakdown.retentionFactor, 'number');
        assert.equal(typeof breakdown.importanceFactor, 'number');
        assert.equal(typeof breakdown.contextBoost, 'number');
        assert.ok(hits.every((hit) => Number.isFinite(hit.score)));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
