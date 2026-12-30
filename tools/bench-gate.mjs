#!/usr/bin/env node
/**
 * CI 性能门禁：小规模检索基准，只拦灾难级回归（阈值故意放宽，避免 CI 抖动误红）。
 */
import { spawnSync } from 'node:child_process'

const N = process.env.BENCH_N ?? '2000'
const QUERIES = process.env.BENCH_QUERIES ?? '5'
const MAX_P95 = Number(process.env.BENCH_MAX_P95_MS ?? 5000)
const MAX_FIRST = Number(process.env.BENCH_MAX_FIRST_MS ?? 20000)
const MAX_LOAD = Number(process.env.BENCH_MAX_LOAD_MS ?? 20000)

const run = spawnSync(process.execPath, [
  '--experimental-strip-types', 'tools/bench-retrieval.mjs',
  '--n', N, '--queries', QUERIES, '--json',
], { encoding: 'utf8' })

if (run.status !== 0) {
  console.error('bench 运行失败：', run.stderr?.slice(-2000) ?? '')
  process.exit(run.status ?? 1)
}
const line = String(run.stdout).split('\n').filter((l) => l.trim().startsWith('{')).pop()
if (line === undefined) {
  console.error('bench 未输出 JSON：', run.stdout?.slice(-1000))
  process.exit(1)
}
const result = JSON.parse(line)
const failures = []
if (!(result.hotQueryP95 <= MAX_P95)) failures.push(`hotQueryP95=${result.hotQueryP95}ms > ${MAX_P95}ms`)
if (!(result.firstQueryMs <= MAX_FIRST)) failures.push(`firstQueryMs=${result.firstQueryMs}ms > ${MAX_FIRST}ms`)
if (!(result.loadMs <= MAX_LOAD)) failures.push(`loadMs=${result.loadMs}ms > ${MAX_LOAD}ms`)
if (failures.length > 0) {
  console.error('性能门禁失败：\n- ' + failures.join('\n- '))
  process.exit(1)
}
console.log(`性能门禁 PASS：n=${result.records} first=${result.firstQueryMs}ms p50=${result.hotQueryP50}ms p95=${result.hotQueryP95}ms`)
