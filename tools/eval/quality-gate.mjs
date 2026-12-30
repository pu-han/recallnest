#!/usr/bin/env node
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LocalMemoryService } from '../../source/memory-local/src/index.ts'
import { buildHardReplaySamples, evaluateReplay } from '../../source/memory-local/src/eval/real-replay.ts'
import { buildSyntheticCorpus } from './corpus.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCOPE = 'project:/quality-gate'
const NEGATIVES = ['量子香蕉星际贸易规则', '蓝鲸的银行卡余额是多少', '火星上如何种土豆', '明天的天气会怎样']
const args = process.argv.slice(2)
const flag = (name, fallback) => {
    const i = args.indexOf(name)
    return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback
}
const baselinePath = flag('--baseline', join(HERE, 'quality-baseline.json'))
const limit = Math.max(1, Math.min(30, Number(flag('--limit', '10')) || 10))
const writeBaseline = args.includes('--write-baseline')

const now = Date.now()
const corpus = buildSyntheticCorpus()
const records = corpus.records.map((record, index) => ({
    id: record.id,
    scope: SCOPE,
    kind: record.kind ?? 'fact',
    content: record.content,
    tags: Array.isArray(record.tags) ? record.tags : [],
    importance: record.importance ?? 0.5,
    createdAt: now - (index + 1) * 60000,
    updatedAt: now - (index + 1) * 60000,
    lastAccessedAt: now - (index + 1) * 60000,
    accessCount: 1,
}))
const storeDir = mkdtempSync(join(tmpdir(), 'dsh-quality-gate-'))
const svc = new LocalMemoryService({
    storeDir,
    scopes: { global: true, project: true },
    retrieval: { vector: { enabled: false, autoBootstrap: 'off', autoInstall: { dir: join(storeDir, 'vector') } } },
    cognitive: { arbiter: { enabled: false } },
    analysis: { auto: false, autoAdjudicate: false },
})
svc.setProjectScope(SCOPE)
svc.discoverScopes()
const scopeStore = svc.store.scope(SCOPE)
for (const record of records)
    scopeStore.insert(record)

const samples = buildHardReplaySamples(records, { limit, now, styles: ['window', 'chars', 'common2', 'question', 'synonym'] })
for (let i = 0; i < NEGATIVES.length; i++)
    samples.push({ id: `neg-${i + 1}`, scope: SCOPE, query: NEGATIVES[i], scopes: [SCOPE], negative: true })

const latencies = []
const report = await evaluateReplay(async (text, scopes) => {
    const startedAt = Date.now()
    const hits = await svc.search({ text, scopes, topK: 5, touch: false, rewrite: false, rerank: false })
    latencies.push(Date.now() - startedAt)
    return hits.map((hit) => ({ id: hit.record.id, score: hit.score }))
}, samples)

const sorted = [...latencies].sort((a, b) => a - b)
const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))] ?? 0
const current = {
    recallAt5: report.recallAt5,
    ndcgAt10: report.ndcgAt10,
    mrr: report.mrr,
    falsePositiveRate: report.negative ? report.negative.falsePositiveRate : 0,
    p50Ms: pct(0.5),
    p95Ms: pct(0.95),
}
svc.flushSync()
rmSync(svc.cfg.storeDir, { recursive: true, force: true })

const fmt = (value) => typeof value === 'number' ? value.toFixed(4) : String(value)
console.log('## 检索质量门禁（合成语料 · 真实检索路径 · 无向量服务）')
console.log('')
console.log('| 指标 | 当前值 |')
console.log('| --- | --- |')
console.log(`| 样本 | ${report.sampled} 题 + ${report.negative ? report.negative.sampled : 0} 条负例 |`)
console.log(`| Recall@5 | ${(current.recallAt5 * 100).toFixed(1)}% |`)
console.log(`| nDCG@10 | ${fmt(current.ndcgAt10)} |`)
console.log(`| MRR | ${fmt(current.mrr)} |`)
console.log(`| 负例误命中率 | ${(current.falsePositiveRate * 100).toFixed(1)}% |`)
console.log(`| 延迟 p50 / p95 | ${current.p50Ms}ms / ${current.p95Ms}ms |`)

if (writeBaseline) {
    mkdirSync(dirname(baselinePath), { recursive: true })
    writeFileSync(baselinePath, `${JSON.stringify({
        name: 'quality-gate',
        generatedAt: new Date().toISOString(),
        tolerance: { quality: 0.03, latencyFactor: 3, latencyFloorMs: 50 },
        metrics: current,
    }, null, 2)}\n`)
    console.log(`\n[quality-gate] 基线已写入：${baselinePath}`)
    process.exit(0)
}

if (!existsSync(baselinePath)) {
    console.error(`\n[quality-gate] 缺少基线文件：${baselinePath}（用 --write-baseline 生成）`)
    process.exit(1)
}
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
const tolerance = baseline.tolerance ?? { quality: 0.03, latencyFactor: 3, latencyFloorMs: 50 }
const base = baseline.metrics ?? {}
const failures = []
const checkMin = (name, key) => {
    if (typeof base[key] !== 'number')
        return
    if (current[key] < base[key] - tolerance.quality)
        failures.push(`${name} 当前 ${fmt(current[key])}，下限 ${fmt(base[key] - tolerance.quality)}`)
}
const checkMax = (name, key, limitValue) => {
    if (typeof base[key] !== 'number' || typeof limitValue !== 'number')
        return
    if (current[key] > limitValue)
        failures.push(`${name} 当前 ${fmt(current[key])}，上限 ${fmt(limitValue)}`)
}
checkMin('Recall@5', 'recallAt5')
checkMin('nDCG@10', 'ndcgAt10')
checkMin('MRR', 'mrr')
checkMax('负例误命中率', 'falsePositiveRate', base.falsePositiveRate !== undefined ? base.falsePositiveRate + tolerance.quality : undefined)
checkMax('延迟 p50', 'p50Ms', base.p50Ms * tolerance.latencyFactor + tolerance.latencyFloorMs)
checkMax('延迟 p95', 'p95Ms', base.p95Ms * tolerance.latencyFactor + tolerance.latencyFloorMs)
if (failures.length > 0) {
    console.error('\n[quality-gate] 门禁失败：')
    for (const line of failures)
        console.error(`- ${line}`)
    process.exit(1)
}
console.log('\n[quality-gate] 门禁通过')
