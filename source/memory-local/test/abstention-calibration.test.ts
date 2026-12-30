import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';

function makeService(dir: string, abstention: { minLexRatio?: number; minVector?: number } = {}) {
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: {
            vector: { enabled: false, autoBootstrap: 'off' },
            bm25: { enabled: false },
            fusion: { enabled: false },
            abstention,
        },
        cognitive: { arbiter: { enabled: false } },
    });
    return svc;
}

const ROWS = [
    '部署灰度先放 5% 流量观察 30 分钟，错误率低于 0.1% 再全量发布。',
    '部署脚本放在 scripts/deploy.sh，回滚步骤写在 docs/rollback.md。',
    '数据库连接池上限是 20，高峰期经常等到超时。',
];

async function seed(svc: LocalMemoryService) {
    for (const content of ROWS)
        await svc.save({ scope: 'global', kind: 'fact', content });
}

test('LLM 判分校准：基线阈值误拒正常样本时，自动校准到更优阈值并写回可调参数', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-calibrate-'));
    const svc = makeService(dir, { minLexRatio: 0.95, minVector: 0.95 });
    try {
        await seed(svc);
        let calls = 0;
        svc.setLlmInvoke(async ({ prompt }) => {
            calls += 1;
            const irrelevant = /量子香蕉|蓝鲸|火星|天气/.test(prompt);
            return JSON.stringify({ relevant: irrelevant ? 0 : 1 });
        });
        const report = await svc.calibrateAbstention({ limit: 2 });
        assert.ok(report.samples >= 4, `样本数应足够：${report.samples}`);
        assert.equal(report.llmJudged, report.samples, '应由 LLM 判定相关性');
        assert.ok(calls >= report.samples);
        assert.ok(report.chosen !== null);
        assert.equal(report.applied, true, '基线误拒正常样本时应自动应用更优阈值');
        assert.equal(svc.cfg.abstention.minLexRatio, report.chosen!.minLexRatio);
        assert.equal(svc.cfg.abstention.minVector, report.chosen!.minVector);
        assert.ok(report.chosen!.minVector < 0.95, '校准应把过高的向量门槛降下来');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('LLM 判分校准：没有 LLM 时退回目标命中判定，不报错', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-calibrate-no-llm-'));
    const svc = makeService(dir);
    try {
        await seed(svc);
        const report = await svc.calibrateAbstention({ limit: 2 });
        assert.ok(report.samples >= 1);
        assert.equal(report.llmJudged, 0, '没有 LLM 时不计入 LLM 判分');
        assert.ok(report.chosen !== null);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
