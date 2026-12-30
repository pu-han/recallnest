import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { LocalMemoryService } from '../source/memory-local/src/index.ts'
import { buildHardReplaySamples, evaluateReplay, summarizeByStyle } from '../source/memory-local/src/eval/real-replay.ts'
import { isRecordVisible } from '../source/memory-local/src/cognitive/lifecycle.ts'
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const store = flag('--store', join(homedir(), '.dsh-memory'))
const limit = Number(flag('--queries', '40'))
const writePath = flag('--write', undefined)
const baselinePath = flag('--baseline', undefined)
const tolerance = Number(flag('--tolerance', '0.02'))
const styles = flag('--styles', 'easy,window,chars,common2,cross,synonym,question,asof,negative')
  .split(',')
  .map((item) => item.trim())
  .filter((item) => item !== '')
if (!existsSync(store)) {
  console.error(`记忆库不存在：${store}`)
  process.exit(2)
}
const svc = new LocalMemoryService({
  storeDir: store,
  scopes: { global: true, project: true },
  retrieval: {
    vector: {
      enabled: true,
      endpoint: flag('--endpoint', 'http://127.0.0.1:8078/v1/embeddings'),
      provider: 'local',
      autoInstall: { dir: flag('--vector-dir', join(homedir(), '.dsh', 'memory-vector')) },
      spawn: { enabled: false },
    },
  },
})
svc.discoverScopes()
const records = []
for (const scopeStore of svc.store.allScopes()) {
  for (const record of scopeStore.records.values())
    records.push(record)
}
const now = Date.now()
const byId = new Map(records.map((record) => [record.id, record]))
const retired = new Set(records.map((record) => record.supersedes).filter((id) => typeof id === 'string' && id !== ''))
const samples = buildHardReplaySamples(records, { limit, now, styles }).filter((sample) => {
  if (sample.negative === true)
    return true
  const record = byId.get(sample.id)
  if (record === undefined || retired.has(sample.id))
    return false
  if (sample.style === 'asof')
    return true
  return isRecordVisible(record, { now })
})
const relationSamples = []
try {
  const graph = svc.analysisGraph()
  const labelOf = new Map((graph?.nodes ?? []).map((node) => [node.id, node.label]))
  const seenTargets = new Set()
  for (const relation of svc.analysisRelations({ limit: 500 })) {
    if (relationSamples.length >= 20)
      break
    const left = labelOf.get(relation.sourceEntityId) ?? String(relation.sourceEntityId).split(':').slice(1).join(':')
    const right = labelOf.get(relation.targetEntityId) ?? String(relation.targetEntityId).split(':').slice(1).join(':')
    if (left === undefined || right === undefined)
      continue
    const memoryIds = Array.isArray(relation.sourceMemoryIds) ? relation.sourceMemoryIds : []
    const targetId = memoryIds.find((id) => {
      const record = byId.get(id)
      if (record === undefined || retired.has(id) || !isRecordVisible(record, { now }))
        return false
      const content = String(record.content ?? '').toLowerCase()
      return content.includes(String(left).toLowerCase()) && content.includes(String(right).toLowerCase())
    })
    if (targetId === undefined || seenTargets.has(targetId))
      continue
    seenTargets.add(targetId)
    const record = byId.get(targetId)
    relationSamples.push({ id: targetId, scope: record.scope, query: `${left} ${right} 有什么关系`, style: 'relation' })
  }
} catch { /* 没有分析产物时跳过关系查询样本 */ }
samples.push(...relationSamples)
const startedAt = Date.now()
const report = await evaluateReplay(async (text, scopes, sample) => (await svc.search({
  text,
  scopes,
  topK: 10,
  touch: false,
  ...(sample.asOf !== undefined ? { asOf: sample.asOf } : {}),
})).map((hit) => ({ id: hit.record.id, score: hit.score })), samples)
const byStyle = summarizeByStyle(report.cases)
const easy = byStyle.easy ?? { sampled: 0, recallAt1: 0, recallAt5: 0, recallAt10: 0, mrr: 0, ndcgAt10: 0 }
const hardStyles = Object.keys(byStyle).filter((style) => style !== 'easy')
const hardScore = hardStyles.length === 0
  ? 0
  : Number((hardStyles.reduce((sum, style) => sum + 0.5 * byStyle[style].recallAt5 + 0.5 * byStyle[style].ndcgAt10, 0) / hardStyles.length).toFixed(4))
const round = (metrics) => ({
  sampled: metrics.sampled,
  recallAt1: Number(metrics.recallAt1.toFixed(4)),
  recallAt5: Number(metrics.recallAt5.toFixed(4)),
  recallAt10: Number(metrics.recallAt10.toFixed(4)),
  mrr: Number(metrics.mrr.toFixed(4)),
  ndcgAt10: Number(metrics.ndcgAt10.toFixed(4)),
})
const summary = {
  store,
  queriedAt: new Date().toISOString(),
  sampled: easy.sampled,
  recallAt1: Number(easy.recallAt1.toFixed(4)),
  recallAt5: Number(easy.recallAt5.toFixed(4)),
  recallAt10: Number(easy.recallAt10.toFixed(4)),
  mrr: Number(easy.mrr.toFixed(4)),
  ndcgAt10: Number(easy.ndcgAt10.toFixed(4)),
  hardScore,
  ...(report.negative !== undefined ? { negative: report.negative } : {}),
  byStyle: Object.fromEntries(Object.entries(byStyle).map(([style, metrics]) => [style, round(metrics)])),
  latencyMs: Date.now() - startedAt,
  cases: report.cases.map((item) => ({
    id: item.id,
    rank: item.rank,
    ...(item.style !== undefined ? { style: item.style } : {}),
    ...(item.negative === true ? { negative: true, falsePositive: item.falsePositive === true, ...(item.topScore !== undefined ? { topScore: item.topScore } : {}) } : {}),
  })),
}
const invalidated = records.filter((record) => typeof record.validUntil === 'number' && record.validUntil <= now).length
const retiredCount = retired.size
console.log(`真实回放评估：${store}`)
console.log(`  库内 ${records.length} 条 · 已退役 ${retiredCount} · 被自动失效(/validUntil) ${invalidated}`)
console.log(`  easy ${summary.sampled} 样本 · Recall@1 ${(summary.recallAt1 * 100).toFixed(1)}% · Recall@5 ${(summary.recallAt5 * 100).toFixed(1)}% · Recall@10 ${(summary.recallAt10 * 100).toFixed(1)}% · nDCG@10 ${summary.ndcgAt10.toFixed(3)} · MRR ${summary.mrr.toFixed(3)}`)
if (hardStyles.length > 0) {
  console.log(`  硬评测 ${hardStyles.join('/')} · hardScore ${hardScore.toFixed(3)}`)
  for (const style of hardStyles) {
    const metrics = summary.byStyle[style]
    console.log(`    ${style.padEnd(9)} n=${metrics.sampled} · R@1 ${(metrics.recallAt1 * 100).toFixed(0)}% · R@5 ${(metrics.recallAt5 * 100).toFixed(0)}% · R@10 ${(metrics.recallAt10 * 100).toFixed(0)}% · nDCG@10 ${metrics.ndcgAt10.toFixed(3)} · MRR ${metrics.mrr.toFixed(3)}`)
  }
}
if (report.negative !== undefined && report.negative.sampled > 0)
  console.log(`  拒答 ${report.negative.sampled} 条 · 误命中 ${report.negative.hits} 条 · 误命中率 ${(report.negative.falsePositiveRate * 100).toFixed(1)}%`)
const misses = report.cases.filter((item) => item.negative !== true && !item.hitAt5)
if (misses.length > 0)
  console.log(`  未命中 ${misses.length} 条：${misses.slice(0, 5).map((item) => `${item.id.slice(0, 8)}${item.style !== undefined ? `@${item.style}` : ''}`).join(', ')}`)
let failed = false
if (writePath !== undefined) {
  mkdirSync(dirname(writePath), { recursive: true })
  writeFileSync(writePath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  console.log(`  基线已写入：${writePath}`)
}
if (baselinePath !== undefined) {
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
  const floor = Number((baseline.recallAt5 - tolerance).toFixed(4))
  const ok = summary.recallAt5 >= floor
  console.log(`  基线 easy Recall@5 ${(baseline.recallAt5 * 100).toFixed(1)}%，当前 ${(summary.recallAt5 * 100).toFixed(1)}%，容忍下限 ${(floor * 100).toFixed(1)}%`)
  if (!ok)
    failed = true
  if (typeof baseline.hardScore === 'number') {
    const hardFloor = Number((baseline.hardScore - tolerance).toFixed(4))
    const hardOk = summary.hardScore >= hardFloor
    console.log(`  基线 hardScore ${baseline.hardScore.toFixed(3)}，当前 ${summary.hardScore.toFixed(3)}，容忍下限 ${hardFloor.toFixed(3)}`)
    if (!hardOk)
      failed = true
  }
}
if (report.cases.length === 0) {
  console.error('  没有可评估样本')
  process.exit(2)
}
if (easy.sampled > 0 && summary.recallAt5 < 0.8)
  failed = true
process.exit(failed ? 1 : 0)
