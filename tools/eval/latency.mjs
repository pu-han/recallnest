#!/usr/bin/env node
/**
 * 向量/真实 LLM 延迟基准：嵌入、chat 调用与本地 ANN 构建/查询延迟。
 * 不可用端点自动 SKIP，不阻塞 CI。
 */
import { performance } from 'node:perf_hooks'
import { BruteAnnIndex } from '../../source/memory-local/src/ann/brute.ts'
import { HnswLiteIndex } from '../../source/memory-local/src/ann/hnsw-lite.ts'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const embedEndpoint = flag('--embed-endpoint', process.env.DSH_EVAL_EMBED_ENDPOINT ?? 'http://127.0.0.1:8078/v1/embeddings')
const embedModel = flag('--embed-model', process.env.DSH_EVAL_EMBED_MODEL ?? 'bge-m3')
const llmEndpoint = flag('--llm-endpoint', process.env.DSH_EVAL_LLM_ENDPOINT ?? '')
const llmModel = flag('--llm-model', process.env.DSH_EVAL_LLM_MODEL ?? '')
const llmKey = process.env.DSH_EVAL_LLM_API_KEY ?? ''
const queryCount = Math.max(1, Math.floor(Number(flag('--queries', '5'))))
const vectorCount = Math.max(100, Math.floor(Number(flag('--vectors', '2000'))))
const dims = Math.max(16, Math.floor(Number(flag('--dims', '1024'))))
function percentile(sorted, p) {
  if (sorted.length === 0) return 0
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))]
}
function stats(latencies) {
  const sorted = [...latencies].sort((a, b) => a - b)
  return {
    p50: Number(percentile(sorted, 50).toFixed(1)),
    p95: Number(percentile(sorted, 95).toFixed(1)),
    max: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
  }
}
const report = { embed: null, chat: null, ann: null }
try {
  const latencies = []
  let dim = 0
  for (let i = 0; i < queryCount; i += 1) {
    const started = performance.now()
    const response = await fetch(embedEndpoint, {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: embedModel, input: [`延迟测试查询 ${i}`] }),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const json = await response.json()
    const vec = json?.data?.[0]?.embedding
    if (!Array.isArray(vec) || vec.length === 0) throw new Error('空 embedding')
    dim = vec.length
    latencies.push(performance.now() - started)
  }
  report.embed = { endpoint: embedEndpoint, model: embedModel, dim, queries: queryCount, ...stats(latencies) }
} catch (error) {
  report.embed = { skipped: true, reason: String(error?.message ?? error).slice(0, 120) }
}
if (llmEndpoint !== '' && llmModel !== '') {
  try {
    const latencies = []
    for (let i = 0; i < 2; i += 1) {
      const started = performance.now()
      const response = await fetch(llmEndpoint, {
        method: 'POST', signal: AbortSignal.timeout(60000),
        headers: { 'content-type': 'application/json', ...(llmKey !== '' ? { authorization: `Bearer ${llmKey}` } : {}) },
        body: JSON.stringify({ model: llmModel, messages: [{ role: 'user', content: '只回复 OK' }], max_tokens: 4, temperature: 0 }),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      await response.json()
      latencies.push(performance.now() - started)
    }
    report.chat = { model: llmModel, calls: 2, ...stats(latencies) }
  } catch (error) {
    report.chat = { skipped: true, reason: String(error?.message ?? error).slice(0, 120) }
  }
} else {
  report.chat = { skipped: true, reason: '未配置 DSH_EVAL_LLM_ENDPOINT / DSH_EVAL_LLM_MODEL' }
}
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function normalizedVector(rng) {
  const vec = new Float32Array(dims)
  let norm = 0
  for (let i = 0; i < dims; i += 1) {
    const value = rng() * 2 - 1
    vec[i] = value
    norm += value * value
  }
  const scale = 1 / Math.max(1e-6, Math.sqrt(norm))
  for (let i = 0; i < dims; i += 1) vec[i] *= scale
  return vec
}
const rng = mulberry32(42)
const items = []
for (let i = 0; i < vectorCount; i += 1) items.push({ id: `v${i}`, vector: normalizedVector(rng) })
const queries = []
for (let i = 0; i < queryCount; i += 1) queries.push(normalizedVector(rng))
const brute = new BruteAnnIndex(dims)
let started = performance.now()
brute.build(items)
const bruteBuild = performance.now() - started
const bruteLat = []
for (const query of queries) {
  const t = performance.now()
  brute.search(query, 5)
  bruteLat.push(performance.now() - t)
}
const hnsw = new HnswLiteIndex({ dims, M: 24, efConstruction: 200, efSearch: 128, seed: 42 })
started = performance.now()
hnsw.build(items)
const hnswBuild = performance.now() - started
const hnswLat = []
for (const query of queries) {
  const t = performance.now()
  hnsw.search(query, 5)
  hnswLat.push(performance.now() - t)
}
report.ann = {
  vectors: vectorCount, dims, queries: queryCount,
  brute: { buildMs: Number(bruteBuild.toFixed(1)), ...stats(bruteLat) },
  hnswLite: { buildMs: Number(hnswBuild.toFixed(1)), ...stats(hnswLat) },
}
console.log('| 延迟基准项 | 结果 |')
console.log('| --- | --- |')
if (report.embed.skipped)
  console.log(`| 查询嵌入 | SKIP（${report.embed.reason}） |`)
else
  console.log(`| 查询嵌入（${report.embed.model} ${report.embed.dim} 维 ×${report.embed.queries}） | p50 ${report.embed.p50} ms / p95 ${report.embed.p95} ms / max ${report.embed.max} ms |`)
if (report.chat.skipped)
  console.log(`| 真实 LLM 调用 | SKIP（${report.chat.reason}） |`)
else
  console.log(`| 真实 LLM 调用（${report.chat.model} ×${report.chat.calls}） | p50 ${report.chat.p50} ms / p95 ${report.chat.p95} ms |`)
console.log(`| 向量暴力扫描（${vectorCount}×${dims}） | 建索引 ${report.ann.brute.buildMs} ms · 查询 p50 ${report.ann.brute.p50} ms / p95 ${report.ann.brute.p95} ms |`)
console.log(`| HNSW-lite（${vectorCount}×${dims}） | 构建 ${report.ann.hnswLite.buildMs} ms · 查询 p50 ${report.ann.hnswLite.p50} ms / p95 ${report.ann.hnswLite.p95} ms |`)
if (args.includes('--json')) console.log(JSON.stringify(report))
process.exit(0)
