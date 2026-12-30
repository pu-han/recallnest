import { performance } from 'node:perf_hooks'
import { BruteAnnIndex } from '../../source/memory-local/src/ann/brute.ts'
import { HnswLiteIndex } from '../../source/memory-local/src/ann/hnsw-lite.ts'
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const dims = Math.max(16, Math.floor(Number(flag('--dims', '1024'))))
const queries = Math.max(1, Math.floor(Number(flag('--queries', '20'))))
const topK = Math.max(1, Math.floor(Number(flag('--topk', '10'))))
const sizes = flag('--sizes', '500,1000,2000,4000,8000').split(',').map((item) => Math.max(100, Math.floor(Number(item)))).filter((value) => Number.isFinite(value))
function mulberry32(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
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
function percentile(sorted, p) {
  if (sorted.length === 0) return 0
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))]
}
function stats(latencies) {
  const sorted = [...latencies].sort((a, b) => a - b)
  return { p50: Number(percentile(sorted, 50).toFixed(2)), p95: Number(percentile(sorted, 95).toFixed(2)) }
}
const rows = []
for (const size of sizes) {
  const rng = mulberry32(42)
  const items = []
  for (let i = 0; i < size; i += 1) items.push({ id: `v${i}`, vector: normalizedVector(rng) })
  const queryVectors = []
  for (let i = 0; i < queries; i += 1) queryVectors.push(normalizedVector(rng))
  const brute = new BruteAnnIndex(dims)
  let started = performance.now()
  brute.build(items)
  const bruteBuild = performance.now() - started
  const bruteLat = []
  const bruteTop = []
  for (const query of queryVectors) {
    const t = performance.now()
    const hits = brute.search(query, topK)
    bruteLat.push(performance.now() - t)
    bruteTop.push(hits.map((hit) => hit.id))
  }
  const hnsw = new HnswLiteIndex({ dims, M: 24, efConstruction: 200, efSearch: 128, seed: 42 })
  started = performance.now()
  hnsw.build(items)
  const hnswBuild = performance.now() - started
  const hnswLat = []
  let overlap = 0
  for (let index = 0; index < queryVectors.length; index += 1) {
    const t = performance.now()
    const hits = hnsw.search(queryVectors[index], topK)
    hnswLat.push(performance.now() - t)
    const expected = new Set(bruteTop[index])
    overlap += hits.filter((hit) => expected.has(hit.id)).length
  }
  const bruteStats = stats(bruteLat)
  const hnswStats = stats(hnswLat)
  rows.push({
    size,
    dims,
    queries,
    topK,
    brute: { buildMs: Number(bruteBuild.toFixed(1)), ...bruteStats },
    hnswLite: { buildMs: Number(hnswBuild.toFixed(1)), ...hnswStats },
    recall: Number((overlap / Math.max(1, queries * topK)).toFixed(4)),
    speedupP50: Number((bruteStats.p50 / Math.max(0.01, hnswStats.p50)).toFixed(2)),
  })
}
console.log(`| 向量数 | 暴力建索引 ms | 暴力查 p50/p95 ms | HNSW-lite 构建 ms | HNSW-lite 查 p50/p95 ms | 查提速(p50) | 前${topK}召回 |`)
console.log('| --- | --- | --- | --- | --- | --- | --- |')
for (const row of rows) {
  console.log(`| ${row.size}×${row.dims} | ${row.brute.buildMs} | ${row.brute.p50}/${row.brute.p95} | ${row.hnswLite.buildMs} | ${row.hnswLite.p50}/${row.hnswLite.p95} | ${row.speedupP50}× | ${(row.recall * 100).toFixed(1)}% |`)
}
if (args.includes('--json')) console.log(JSON.stringify(rows))
