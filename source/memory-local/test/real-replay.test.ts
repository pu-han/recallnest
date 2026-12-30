import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { buildReplaySamples, evaluateReplay, buildHardReplaySamples, metricsOf, summarizeByStyle } from '../src/eval/real-replay.ts';
test('真实回放评估：自命中率与 MRR 可度量', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-replay-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const contents = [
            '部署脚本位于 scripts/deploy.sh，发布前先跑冒烟',
            'NX741J 刷机走 9008 端口，abl_unlock.elf 解锁 BL',
            'Kali 容器中文环境需要 locale-gen zh_CN.UTF-8',
            '档案库按图书馆式编号，01_刷机 / 02_系统',
            '内核 kABI 限制导致第三方模块必须同版本编译',
        ];
        for (const content of contents)
            await svc.save({ scope: 'global', kind: 'fact', content });
        const records = (await svc.list({ scope: 'global' })) as Array<{ id: string; scope: string; content: string }>;
        const samples = buildReplaySamples(records as never, 5);
        assert.equal(samples.length, 5);
        const report = await evaluateReplay(async (text, scopes) => (await svc.search({ text, scopes })).map((hit) => ({ id: hit.record.id })), samples);
        assert.equal(report.sampled, 5);
        assert.ok(report.recallAt5 >= 4 / 5);
        assert.ok(report.mrr > 0.5);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('评估支持等价命中判定（近重复视为命中）', async () => {
    const samples = [{ id: 'a', scope: 'global', query: '部署脚本' }];
    const report = await evaluateReplay(async () => [{ id: 'a2' }], samples, { equivalent: (expected, got) => expected === 'a' && got === 'a2' });
    assert.equal(report.recallAt5, 1);
    assert.equal(report.recallAt1, 1);
});
test('硬回放样本：同一记录派生多种风格，跨作用域样本带全部作用域', () => {
    const records = [
        { id: 'a', scope: 'project:x', content: '发布流程要求先跑全量测试再发布，并在发布后把结果写回评审记录' },
        { id: 'b', scope: 'global', content: '数据库迁移前必须做一次冷备份，备份文件放到离线存储归档' },
        { id: 'c', scope: 'project:y', content: '发布流程要求先跑全量测试再发布，并在发布后把结果写回评审记录' },
    ];
    const samples = buildHardReplaySamples(records as never, { limit: 3, now: Date.now() });
    const styles = new Set(samples.map((sample) => sample.style));
    assert.ok(styles.has('easy') && styles.has('window') && styles.has('chars') && styles.has('common2') && styles.has('cross'));
    const easy = new Map(samples.filter((sample) => sample.style === 'easy').map((sample) => [sample.id, sample.query]));
    for (const sample of samples.filter((item) => item.style === 'cross')) {
        assert.equal(sample.query, easy.get(sample.id), '跨作用域样本用同一条查询');
        assert.deepEqual(sample.scopes, ['project:x', 'global', 'project:y']);
    }
    for (const sample of samples.filter((item) => item.style === 'chars'))
        assert.equal(/[A-Za-z0-9]/.test(sample.query), false, 'chars 风格只保留汉字');
    for (const sample of samples.filter((item) => item.style === 'window')) {
        assert.ok(sample.query.length >= 2);
        assert.notEqual(sample.query, easy.get(sample.id));
    }
});
test('指标聚合：nDCG@10 只计前 10 名，按风格分组', () => {
    const cases = [
        { id: 'a', scope: 'global', rank: 0, hitAt1: true, hitAt5: true, hitAt10: true, topIds: ['a'], style: 'easy' as const },
        { id: 'b', scope: 'global', rank: 12, hitAt1: false, hitAt5: false, hitAt10: false, topIds: [], style: 'common2' as const },
    ];
    const metrics = metricsOf(cases);
    assert.equal(metrics.sampled, 2);
    assert.equal(metrics.recallAt1, 0.5);
    assert.equal(metrics.recallAt5, 0.5);
    assert.equal(metrics.ndcgAt10, 0.5);
    assert.ok(Math.abs(metrics.mrr - (1 + 1 / 13) / 2) < 1e-9);
    const byStyle = summarizeByStyle(cases);
    assert.equal(byStyle.easy?.sampled, 1);
    assert.equal(byStyle.common2?.recallAt5, 0);
    assert.equal(byStyle.common2?.ndcgAt10, 0);
});
test('自然语言采样：同义改写、问句、拒答、时点样本', async () => {
    const now = 1_700_000_000_000;
    const records = [
        { id: 'm1', scope: 'global', kind: 'procedure', content: '部署脚本安装后先跑测试再发布', tags: ['发布', '部署'], createdAt: now - 1000, updatedAt: now - 1000 },
        { id: 'm2', scope: 'global', kind: 'fact', content: '缓存服务用 Redis 做持久化', tags: ['缓存'], createdAt: now - 2000, updatedAt: now - 2000 },
        { id: 'm3', scope: 'global', kind: 'fact', content: '已经过期的规则', tags: [], createdAt: now - 9000, updatedAt: now - 9000, validFrom: now - 9000, validUntil: now - 500 },
    ];
    const samples = buildHardReplaySamples(records as never, { limit: 2, now, styles: ['easy', 'synonym', 'question', 'asof', 'negative'] });
    const synonym = samples.filter((sample) => sample.style === 'synonym');
    assert.ok(synonym.length >= 1, '应有同义改写样本');
    assert.ok(synonym.every((sample) => sample.query !== (records.find((record) => record.id === sample.id)?.content ?? '').slice(0, 60)));
    const question = samples.filter((sample) => sample.style === 'question');
    assert.ok(question.some((sample) => sample.query.includes('怎么做')), '问句按记忆类型生成');
    const asof = samples.filter((sample) => sample.style === 'asof');
    assert.equal(asof.length, 1);
    assert.equal(asof[0]?.id, 'm3');
    assert.equal(asof[0]?.asOf, now - 501);
    const negatives = samples.filter((sample) => sample.negative === true);
    assert.ok(negatives.length >= 1, '拒答样本');
    const report = await evaluateReplay(async (_text, _scopes, sample) => sample.negative === true ? [{ id: 'x', score: 0.9 }] : [{ id: sample.id }], samples);
    assert.ok(report.negative !== undefined);
    assert.equal(report.negative?.hits, report.negative?.sampled);
    assert.equal(report.negative?.falsePositiveRate, 1);
    assert.equal(report.cases.filter((item) => item.negative !== true && item.hitAt1).length, samples.length - negatives.length, '非负样本全命中');
});
