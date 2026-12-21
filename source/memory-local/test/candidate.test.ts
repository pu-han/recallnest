import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
function open(dir: string): LocalMemoryService {
    return new LocalMemoryService({
        cognitive: { arbiter: { enabled: false } },
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
    });
}
test('候选记忆：默认不参与检索与列表，批准后可见，拒绝后删除', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-candidate-'));
    const svc = open(dir);
    try {
        const cand = await svc.save({ scope: 'global', kind: 'fact', content: '候选记忆：部署窗口是周五下午', candidate: true }) as any;
        assert.equal(cand.candidate, true);
        assert.equal((await svc.list({ scope: 'global' })).some((r) => r.id === cand.id), false, '候选默认不进 list');
        assert.equal((await svc.search({ text: '部署窗口', topK: 5 })).some((h) => h.record.id === cand.id), false, '候选默认不进 search');
        assert.equal(svc.candidateRecords().some((r) => r.id === cand.id), true, '候选有独立列表');
        const approved = svc.approveCandidate(cand.id) as any;
        assert.equal(approved?.candidate, undefined);
        assert.equal((await svc.list({ scope: 'global' })).some((r) => r.id === cand.id), true, '批准后进入 list');
        assert.ok((await svc.search({ text: '部署窗口', topK: 5 })).some((h) => h.record.id === cand.id), '批准后可以检索');
        const cand2 = await svc.save({ scope: 'global', kind: 'fact', content: '候选记忆二：监听端口 9999', candidate: true });
        assert.equal(svc.rejectCandidate(cand2.id).removed, 1);
        assert.equal((await svc.list({ scope: 'global' })).some((r) => r.id === cand2.id), false, '拒绝后不在 list');
        const formal = await svc.save({ scope: 'global', kind: 'fact', content: '正式事实：每周一发布' });
        const dup = await svc.save({ scope: 'global', kind: 'fact', content: '正式事实：每周一发布', candidate: true });
        assert.equal(dup.id, formal.id, '候选与已有正式记忆重复时复用原记录');
        assert.equal((await svc.list({ scope: 'global' })).some((r) => r.id === formal.id), true, '正式记忆不会被候选标志藏起来');
        const ledger = readFileSync(join(dir, 'ledger.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { event: string; id: string });
        assert.ok(ledger.some((entry) => entry.event === 'save' && entry.id === cand.id), '批准候选写入账本');
        assert.ok(ledger.some((entry) => entry.event === 'forget' && entry.id === cand2.id), '拒绝候选写入账本');
        svc.flushSync();
        const reopened = open(dir);
        try {
            const again = await reopened.list({ scope: 'global' });
            assert.ok(again.some((r) => r.id === cand.id), '批准后的记忆落盘');
            assert.ok(!again.some((r) => r.id === cand2.id), '拒绝的候选不落盘');
        }
        finally {
            reopened.flushSync();
        }
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('候选记忆：不计入健康度与自省统计', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-candidate-stats-'));
    const svc = open(dir);
    try {
        await svc.save({ scope: 'global', kind: 'fact', content: '正式记忆：发布窗口是周五' });
        await svc.save({ scope: 'global', kind: 'fact', content: '候选记忆：发布窗口是周六', candidate: true });
        assert.equal(svc.candidateRecords().length, 1);
        assert.equal(svc.healthReport().total, 1, '健康度只统计正式记忆');
        const insight = svc.insightReport();
        assert.equal(insight.totals.records, 1, '自省报告只统计正式记忆');
        assert.equal(insight.signals.find((signal) => signal.key === 'lowUtility')?.count, 1, '低价值未用只统计正式记忆');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
