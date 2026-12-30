import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import type { SearchDiagnostics } from '../src/retrieval/search-diagnostics.ts';
const SCOPE = 'project:/w';
function makeService(dir: string, opts: {
    llm?: boolean;
    strengthRanking?: boolean;
} = {}) {
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true, project: true },
        retrieval: {
            ...(opts.strengthRanking === false ? { strengthRanking: false } : {}),
            temporalWeighting: false,
            bm25: { enabled: false },
            fusion: { enabled: false },
            ...(opts.llm ? { llm: { enabled: true, rerankGate: false } } : {}),
        },
    });
    svc.setProjectScope(SCOPE);
    return svc;
}
function pinAccess(svc: LocalMemoryService, now: number) {
    for (const rec of svc.store.peek(SCOPE)!.records.values()) {
        rec.lastAccessedAt = now;
        rec.accessCount = 0;
        rec.updatedAt = now;
        rec.createdAt = now;
    }
}
test('search:每条命中带自己的排序分,而不是所有命中共用最后一个分数', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-search-score-'));
    const svc = makeService(dir, { strengthRanking: false });
    try {
        const low = await svc.save({ scope: SCOPE, kind: 'note', content: 'alpha low', importance: 0.2 });
        const high = await svc.save({ scope: SCOPE, kind: 'note', content: 'alpha high', importance: 0.9 });
        pinAccess(svc, Date.now());
        const hits = await svc.search({ text: 'alpha', scope: SCOPE, topK: 5 });
        assert.equal(hits.length, 2);
        const scores = new Map(hits.map((hit) => [hit.record.id, hit.score]));
        assert.equal(hits[0]!.record.id, high.id, '重要度高的排在前面');
        assert.ok(scores.get(high.id)! > scores.get(low.id)!, `每条命中必须拿到自己的分数(实际 ${JSON.stringify([...scores])})`);
        assert.ok(Math.abs(scores.get(high.id)! - 0.95) < 0.01, `高重要度分数应≈0.95(${scores.get(high.id)})`);
        assert.ok(Math.abs(scores.get(low.id)! - 0.6) < 0.01, `低重要度分数应≈0.60(${scores.get(low.id)})`);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('search explain: 命中带词法贡献与名次 trace，诊断含耗时、候选数与返回数', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-search-explain-'));
    const svc = makeService(dir, { strengthRanking: false });
    try {
        await svc.save({ scope: SCOPE, kind: 'note', content: 'alpha explain trace' });
        const diagnostics: SearchDiagnostics = {};
        const hits = await svc.search({ text: 'alpha', scope: SCOPE, topK: 5, explain: true, diagnostics });
        assert.equal(hits.length, 1);
        const trace = hits[0]?.trace;
        assert.ok(trace, 'explain=true 时命中必须附带 trace');
        assert.ok(trace.lexical, 'trace 必须包含词法贡献');
        assert.ok((trace.lexical.ratio ?? 0) > 0, '词法覆盖必须为正');
        assert.equal(trace.rank, 1);
        assert.equal(trace.rankBeforeRerank, 1);
        assert.equal(typeof diagnostics.latencyMs, 'number');
        assert.ok((diagnostics.candidateCount ?? 0) >= 1);
        assert.equal(diagnostics.returned, 1);
        assert.equal(diagnostics.vectorUsed, false);
        assert.equal(diagnostics.fastPath, false);
        const plain = await svc.search({ text: 'alpha', scope: SCOPE, topK: 5 });
        assert.equal(plain[0]?.trace, undefined, '未请求 explain 时不应带 trace');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('search:重排候选带真实 id,且重排结果能改变顺序', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-search-rerank-'));
    const svc = makeService(dir, { llm: true, strengthRanking: false });
    try {
        const low = await svc.save({ scope: SCOPE, kind: 'note', content: 'alpha low', importance: 0.2 });
        const high = await svc.save({ scope: SCOPE, kind: 'note', content: 'alpha high', importance: 0.9 });
        pinAccess(svc, Date.now());
        let prompt = '';
        svc.setLlmInvoke(async ({ prompt: text }) => {
            prompt = text;
            return JSON.stringify([[high.id, 0], [low.id, 1]]);
        });
        const diagnostics: SearchDiagnostics = {};
        const hits = await svc.search({ text: 'alpha', scope: SCOPE, topK: 5, explain: true, diagnostics });
        assert.ok(prompt.includes(`[${high.id}]`) && prompt.includes(`[${low.id}]`), `候选项要带真实 record id(实际 prompt:${prompt.slice(0, 200)})`);
        assert.ok(!prompt.includes('[undefined]'), '不能把 undefined 当候选 id');
        assert.equal(hits[0]!.record.id, low.id, '重排必须能改变召回顺序');
        assert.ok(hits[0]!.score > hits[1]!.score, '输出顺序与分数顺序一致');
        assert.ok(Math.abs(hits[0]!.score - 0.84) < 0.01, `混合分数应≈0.84(${hits[0]!.score})`);
        assert.equal(hits[0]!.trace?.rankBeforeRerank, 2, '重排前 low 排在第二');
        assert.equal(hits[0]!.trace?.rank, 1, '重排后 low 升到第一');
        assert.equal(hits[0]!.trace?.reranked, true);
        assert.equal(hits[1]!.trace?.rankBeforeRerank, 1);
        assert.equal(diagnostics.rerank, 'llm');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
