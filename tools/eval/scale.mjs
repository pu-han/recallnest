#!/usr/bin/env node
/**
 * 规模/性能基准：合成记录写入临时 JSONL，测 LocalMemoryService 的载入、检索延迟与内存；
 * 另做 JSONL vs SQLite（node:sqlite 可用时）的载入/点查微基准。纯本地、向量关闭。
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { LocalMemoryService } from '../../source/memory-local/src/index.ts'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const recordsCount = Math.max(100, Math.floor(Number(flag('--records', '2000'))))
const queriesCount = Math.max(1, Math.floor(Number(flag('--queries', '20'))))
const topK = Math.max(1, Math.floor(Number(flag('--k', '5'))))
const baselineMode = args.includes('--baseline')
const noGraph = args.includes('--no-graph') || baselineMode
const noActivation = args.includes('--no-activation') || baselineMode
const noPpr = args.includes('--no-ppr')
function percentile(sorted, p) {
  if (sorted.length === 0)
    return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index]
}
function makeCorpus(count) {
  const now = Date.now()
  const lines = []
  for (let i = 0; i < count; i += 1) {
    const project = `项目${i % 200}`
    const topic = `主题${i % 50}`
    const keyword = `关键词${i % 10}`
    const content = `${project} 的 ${topic}：负责人在 ${keyword} 场景下部署与回滚流程说明（第 ${i} 条）。`
    const record = {
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      scope: 'global', kind: 'fact', content,
      tags: [`项目${i % 200}`, `主题${i % 50}`, `关键词${i % 10}`],
      source: { origin: 'explicit' }, createdAt: now - (i % 30) * 86400000,
      updatedAt: now - (i % 30) * 86400000, lastAccessedAt: now - (i % 10) * 86400000,
      accessCount: i % 7, importance: 0.4 + (i % 5) * 0.1,
    }
    lines.push(JSON.stringify(record))
  }
  return { lines, sample: (i) => `${`项目${i % 200}`} ${`主题${i % 50}`} ${`关键词${i % 10}`}` }
}
const corpus = makeCorpus(recordsCount)
const dir = mkdtempSync(join(tmpdir(), 'dsh-scale-'))
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'global.jsonl'), `${corpus.lines.join('\n')}\n`, 'utf8')
let report = { records: recordsCount, queries: queriesCount, topK, mode: baselineMode ? 'baseline' : (noGraph ? 'no-graph' : noActivation ? 'no-activation' : 'default') }
const serviceConfig = {
  storeDir: dir, scopes: { global: true },
  retrieval: {
    vector: { enabled: false },
    ...(noGraph || noPpr ? { graphExpansion: { enabled: false } } : {}),
    ...(noActivation ? { activationField: false } : {}),
  },
  cognitive: { arbiter: { enabled: false } },
  ...(noGraph ? { inject: { graph: { enabled: false } } } : {}),
}
try {
  const heapBefore = process.memoryUsage().heapUsed
  const t0 = performance.now()
  const svc = new LocalMemoryService(serviceConfig)
  await svc.list({ scope: 'global', limit: recordsCount })
  const loadMs = performance.now() - t0
  const q0 = performance.now()
  await svc.search({ text: corpus.sample(0), scopes: ['global'], topK })
  const coldMs = performance.now() - q0
  const latencies = []
  for (let i = 0; i < queriesCount; i += 1) {
    const index = (i * 97 + 13) % recordsCount
    const started = performance.now()
    await svc.search({ text: corpus.sample(index), scopes: ['global'], topK })
    latencies.push(performance.now() - started)
  }
  const sorted = [...latencies].sort((a, b) => a - b)
  const heapAfter = process.memoryUsage().heapUsed
  const rss = process.memoryUsage().rss
  report = {
    ...report,
    loadMs: Number(loadMs.toFixed(1)),
    coldQueryMs: Number(coldMs.toFixed(1)),
    queryP50Ms: Number(percentile(sorted, 50).toFixed(1)),
    queryP95Ms: Number(percentile(sorted, 95).toFixed(1)),
    queryP99Ms: Number(percentile(sorted, 99).toFixed(1)),
    maxQueryMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
    heapUsedMB: Number(((heapAfter - heapBefore) / 1048576).toFixed(1)),
    rssMB: Number((rss / 1048576).toFixed(1)),
    jsonlBytes: corpus.lines.join('\n').length,
  }
  svc.flushSync()
  if (args.includes('--warm-index')) {
    const warmStart = performance.now()
    const reopened = new LocalMemoryService(serviceConfig)
    await reopened.list({ scope: 'global', limit: recordsCount })
    report.warmLoadMs = Number((performance.now() - warmStart).toFixed(1))
    const warmQuery = performance.now()
    await reopened.search({ text: corpus.sample(0), scopes: ['global'], topK })
    report.warmFirstQueryMs = Number((performance.now() - warmQuery).toFixed(1))
    reopened.flushSync()
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
let sqlite = null
try {
  const sqliteModule = await import('node:sqlite')
  const DatabaseSync = sqliteModule?.DatabaseSync
  if (typeof DatabaseSync === 'function') {
    const dbDir = mkdtempSync(join(tmpdir(), 'dsh-scale-sqlite-'))
    try {
      const db = new DatabaseSync(join(dbDir, 'memory.sqlite'))
      db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; CREATE TABLE records (id TEXT PRIMARY KEY, scope TEXT, kind TEXT, content TEXT, tags TEXT, importance REAL, createdAt INTEGER);')
      const insertStart = performance.now()
      db.exec('BEGIN')
      const insert = db.prepare('INSERT INTO records VALUES (?, ?, ?, ?, ?, ?, ?)')
      for (let i = 0; i < recordsCount; i += 1) {
        const project = `项目${i % 200}`
        const topic = `主题${i % 50}`
        const keyword = `关键词${i % 10}`
        insert.run(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, 'global', 'fact',
          `${project} 的 ${topic}：负责人在 ${keyword} 场景下部署与回滚流程说明（第 ${i} 条）。`,
          JSON.stringify([project, topic, keyword]), 0.6, Date.now() - i * 1000)
      }
      db.exec('COMMIT')
      const insertMs = performance.now() - insertStart
      const readStart = performance.now()
      db.prepare('SELECT * FROM records').all()
      const readAllMs = performance.now() - readStart
      const pointStart = performance.now()
      const point = db.prepare('SELECT * FROM records WHERE id = ?')
      for (let i = 0; i < 100; i += 1)
        point.get(`00000000-0000-4000-8000-${String((i * 97) % recordsCount).padStart(12, '0')}`)
      const point100Ms = performance.now() - pointStart
      db.close()
      sqlite = {
        insertMs: Number(insertMs.toFixed(1)),
        readAllMs: Number(readAllMs.toFixed(1)),
        point100Ms: Number(point100Ms.toFixed(1)),
      }
    } finally {
      rmSync(dbDir, { recursive: true, force: true })
    }
  }
} catch {
  sqlite = null
}
report.sqlite = sqlite
console.log(`| 规模基准项（${baselineMode ? '关图/激活场' : noGraph ? '仅关图' : noActivation ? '仅关激活场' : '默认'}） | 结果 |`)
console.log('| --- | --- |')
console.log(`| 记录数 / 查询数 | ${recordsCount} / ${queriesCount} |`)
if (report.warmLoadMs !== undefined)
  console.log(`| 持久化索引后二次载入 / 首查 | ${report.warmLoadMs} ms / ${report.warmFirstQueryMs} ms |`)
console.log(`| 载入耗时 | ${report.loadMs} ms |`)
console.log(`| 首查冷启动 | ${report.coldQueryMs} ms |`)
console.log(`| 热查延迟 p50 / p95 / p99 | ${report.queryP50Ms} / ${report.queryP95Ms} / ${report.queryP99Ms} ms |`)
console.log(`| 堆增量 / RSS | ${report.heapUsedMB} MB / ${report.rssMB} MB |`)
console.log(`| JSONL 体积 | ${(report.jsonlBytes / 1024).toFixed(1)} KiB |`)
if (sqlite !== null)
  console.log(`| SQLite 对照 | 写入 ${sqlite.insertMs} ms · 全表读 ${sqlite.readAllMs} ms · 100 次点查 ${sqlite.point100Ms} ms |`)
else
  console.log('| SQLite 对照 | node:sqlite 不可用，跳过 |')
process.exit(0)
