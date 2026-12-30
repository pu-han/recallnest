import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluateSurprise, goalRelevanceScore, predictionErrorFromSimilarity } from '../src/cognitive/surprise-gate.ts';
import { LocalMemoryService } from '../src/index.ts';
test('惊奇门控：加权分与阈值判定，低预测误差被过滤', () => {
    const novel = evaluateSurprise({ predictionError: 1, goalRelevance: 0, evidenceStrength: 0.5 });
    assert.equal(novel.score, 0.6);
    assert.equal(novel.write, true);
    const duplicate = evaluateSurprise({ predictionError: 0.05, goalRelevance: 0.2, evidenceStrength: 0.9 });
    assert.equal(duplicate.write, false, '已知内容的低预测误差不应写入');
    assert.equal(duplicate.reasonCode, 'below_threshold');
    const goalBoosted = evaluateSurprise({ predictionError: 0.3, goalRelevance: 1, evidenceStrength: 0.5 });
    assert.ok(goalBoosted.score > evaluateSurprise({ predictionError: 0.3, goalRelevance: 0, evidenceStrength: 0.5 }).score);
    assert.ok(Math.abs(predictionErrorFromSimilarity(0.9) - 0.1) < 1e-9);
    assert.equal(predictionErrorFromSimilarity(1.5), 0);
});
test('惊奇门控：目标相关性按中文二元组/英文词重叠计算', () => {
    assert.equal(goalRelevanceScore('内容', undefined), 0);
    assert.ok(goalRelevanceScore('周五晚上部署上线', '部署窗口') > 0);
    assert.equal(goalRelevanceScore('库存盘点完成', '部署窗口'), 0);
    assert.ok(goalRelevanceScore('使用 redis 缓存', 'redis 部署') > 0);
});
test('记忆记录持久化 confidence / evidence / trust / encoding', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-surprise-meta-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const saved = await svc.save({
            scope: 'global', kind: 'fact', content: '重要结论：按钮要能点。',
            confidence: 0.7, evidence: '用户原话', trust: 'inferred',
            encoding: { surprise: 0.8, predictionError: 0.9, goalRelevance: 0.3, evidenceStrength: 0.8, threshold: 0.35 },
        });
        assert.equal(saved.confidence, 0.7);
        assert.equal(saved.evidence, '用户原话');
        assert.equal(saved.trust, 'inferred');
        assert.equal(saved.encoding.surprise, 0.8);
        const listed = await svc.list({ scope: 'global' });
        const record = listed.find((item) => item.id === saved.id);
        assert.equal(record?.confidence, 0.7);
        assert.equal(record?.evidence, '用户原话');
        assert.equal(record?.encoding?.predictionError, 0.9);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
