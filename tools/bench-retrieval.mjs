#!/usr/bin/env node
/**
 * RecallNest 检索基准：在临时库生成合成语料，测 loadMs / firstQueryMs / hotQueryP50/P95。
 * 用法：node --experimental-strip-types tools/bench-retrieval.mjs [--n 10000] [--k 5] [--queries 20] [--json]
 * 退出码：0 成功；1 运行环境/运行失败；2 参数错误。
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'

const STRIP_TYPES_FLAG = '--experimental-strip-types'
const USAGE = `用法：node ${STRIP_TYPES_FLAG} tools/bench-retrieval.mjs [--n 10000] [--k 5] [--queries 20] [--json]`

if (!process.execArgv.includes(STRIP_TYPES_FLAG)) {
  console.error(`缺少 ${STRIP_TYPES_FLAG}：本脚本要直接 import 源码里的 .ts 文件。`)
  console.error(`请改用：node ${STRIP_TYPES_FLAG} tools/bench-retrieval.mjs --n 2000 --queries 5`)
  process.exit(1)
}

const nodeMajor = Number.parseInt(process.versions.node.split('.')[0], 10)
if (!Number.isFinite(nodeMajor) || nodeMajor < 22) {
  console.error(`需要 Node >= 22，当前为 ${process.versions.node}`)
  process.exit(1)
}

function fail(message) {
  console.error(message)
  console.error(USAGE)
  process.exit(2)
}

function parsePositiveInt(name, raw) {
  if (raw === undefined) fail(`${name} 缺少取值`)
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) fail(`${name} 必须是正整数，收到：${raw}`)
  return value
}

function parseArgs(argv) {
  const options = { n: 10000, k: 5, queries: 20, json: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--json') {
      options.json = true
      continue
    }
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE)
      process.exit(0)
    }
    if (arg === '--n') {
      options.n = parsePositiveInt('--n', argv[++i])
      continue
    }
    if (arg === '--k') {
      options.k = parsePositiveInt('--k', argv[++i])
      continue
    }
    if (arg === '--queries') {
      options.queries = parsePositiveInt('--queries', argv[++i])
      continue
    }
    fail(`未知参数：${arg}`)
  }
  return options
}

const { n, k, queries, json } = parseArgs(process.argv.slice(2))

/** mulberry32：小而快的可复现 PRNG。 */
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

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)]
}

/** Fisher-Yates 洗牌（不修改入参）。 */
function shuffle(rng, list) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = out[i]
    out[i] = out[j]
    out[j] = tmp
  }
  return out
}

/** 生成 UUID v4 形状的确定性 id，保持与真实记忆记录同形。 */
function uuidFrom(rng) {
  const hex = '0123456789abcdef'
  let out = ''
  for (let i = 0; i < 36; i += 1) {
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      out += '-'
    } else if (i === 14) {
      out += '4'
    } else if (i === 19) {
      out += '89ab'[Math.floor(rng() * 4)]
    } else {
      out += hex[Math.floor(rng() * 16)]
    }
  }
  return out
}

const TOPICS = [
  { tag: 'deploy', words: ['部署', 'release', '回滚', 'rollback', '灰度', 'canary'] },
  { tag: 'database', words: ['数据库', 'database', '迁移', 'migration', '索引', 'transaction'] },
  { tag: 'embedding', words: ['嵌入', 'embedding', '向量', 'vector', '模型', 'dims'] },
  { tag: 'cache', words: ['缓存', 'cache', '命中率', 'LRU', '失效', 'invalidate'] },
  { tag: 'testing', words: ['测试', 'test', '基线', 'baseline', '回归', 'coverage'] },
  { tag: 'android', words: ['Android', 'Termux', 'arm64', 'aarch64', '设备', 'battery'] },
  { tag: 'build', words: ['构建', 'build', '打包', 'bundle', '产物', 'artifact'] },
  { tag: 'retrieval', words: ['检索', 'retrieval', '召回', 'recall', '排序', 'threshold'] },
  { tag: 'memory', words: ['记忆', 'memory', '作用域', 'scope', '注入', 'inject'] },
  { tag: 'network', words: ['网络', 'network', '超时', 'timeout', '重试', 'proxy'] },
  { tag: 'security', words: ['安全', 'secret', '凭据', 'token', '审批', 'permission'] },
  { tag: 'panel', words: ['面板', 'panel', '界面', '刷新', 'refresh', '状态'] },
  { tag: 'search', words: ['搜索', 'search', '倒排', 'inverted', '分词', 'tokenize'] },
  { tag: 'storage', words: ['存储', 'storage', 'JSONL', '快照', 'snapshot', '压缩'] },
  { tag: 'graph', words: ['图扩展', 'graph', '关联', 'edge', '社区', 'community'] },
  { tag: 'runtime', words: ['运行时', 'runtime', '进程', 'process', '内存', 'memory'] },
]

const KINDS = ['fact', 'note', 'procedure', 'decision', 'state', 'preference', 'rule']

const TEMPLATES = [
  (topic, id, rng) => `${pick(rng, topic.words)} 相关记录 #${id}：${pick(rng, topic.words)} 与 ${pick(rng, topic.words)} 的配置已确认，重点是 ${pick(rng, topic.words)}。`,
  (topic, id, rng) => `关于 ${pick(rng, topic.words)} 的经验 #${id}：${pick(rng, topic.words)} 失败通常因为 ${pick(rng, topic.words)}，排查时先看 ${pick(rng, topic.words)}。`,
  (topic, id, rng) => `项目 ${topic.tag}/${id} 结论：${pick(rng, topic.words)} 下 ${pick(rng, topic.words)} 与 ${pick(rng, topic.words)} 的关系已确认。`,
  (topic, id, rng) => `踩坑 #${id}：${pick(rng, topic.words)} 的 ${pick(rng, topic.words)} 会互相影响，${pick(rng, topic.words)} 需要复核。`,
  (topic, id, rng) => `流程 #${id}：先做 ${pick(rng, topic.words)}，再检查 ${pick(rng, topic.words)}，最后记录 ${pick(rng, topic.words)} 的结果。`,
  (topic, id, rng) => `结论 #${id}（${topic.tag}）：${pick(rng, topic.words)} 的阈值取 ${Math.round(rng() * 90 + 5)}%，${pick(rng, topic.words)} 保持默认。`,
]

const DAY_MS = 24 * 60 * 60 * 1000

function makeCorpus(count) {
  const rng = mulberry32(0x5eed2024)
  const now = Date.now()
  const records = []
  const lines = new Array(count)
  for (let i = 0; i < count; i += 1) {
    const topic = TOPICS[i % TOPICS.length]
    const id = uuidFrom(rng)
    const createdAt = now - Math.floor(rng() * 180) * DAY_MS - Math.floor(rng() * DAY_MS)
    const updatedAt = createdAt + Math.floor(rng() * (now - createdAt))
    const lastAccessedAt = updatedAt + Math.floor(rng() * (now - updatedAt))
    const record = {
      id,
      scope: 'global',
      kind: KINDS[i % KINDS.length],
      content: pick(rng, TEMPLATES)(topic, i, rng),
      tags: [topic.tag, `bench-${i % 8}`],
      source: 'bench-retrieval',
      createdAt,
      updatedAt,
      lastAccessedAt,
      accessCount: Math.floor(rng() * 40),
      importance: Number((0.05 + rng() * 0.94).toFixed(2)),
    }
    records.push(record)
    lines[i] = JSON.stringify(record)
  }
  return { records, text: `${lines.join('\n')}\n` }
}

/** 从语料主题出发生成查询，不保证唯一命中，避免测成点查。 */
function makeQueries(count) {
  const rng = mulberry32(0xc0ffee)
  const out = []
  for (let i = 0; i < count; i += 1) {
    const topic = TOPICS[Math.floor(rng() * TOPICS.length)]
    const words = shuffle(rng, topic.words).slice(0, 3)
    out.push(words.join(' '))
  }
  return out
}

const sourcePath = fileURLToPath(new URL('../source/memory-local/src/index.ts', import.meta.url))
if (!existsSync(sourcePath)) {
  console.error(`找不到源码入口：${sourcePath}`)
  process.exit(1)
}
const sourceUrl = pathToFileURL(sourcePath).href
const { LocalMemoryService } = await import(sourceUrl)

/** 最近秩百分位（P50/P95）；空数组返回 0。 */
function percentile(values, p) {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.ceil((p / 100) * sorted.length) - 1
  return sorted[Math.max(0, Math.min(rank, sorted.length - 1))]
}

const round1 = (value) => Math.round(value * 10) / 10

const tempDir = mkdtempSync(join(tmpdir(), 'recallnest-bench-'))
let service = null
let exitCode = 0

try {
  mkdirSync(tempDir, { recursive: true })
  const corpus = makeCorpus(n)
  writeFileSync(join(tempDir, 'global.jsonl'), corpus.text, 'utf8')
  // 预置作用域索引：真实库第一次 flush 时会自动生成它；预置可避免后台 flush
  // 在临时目录里读到 ENOENT 后往 stderr 打一条无害的「已忽略的错误」。
  writeFileSync(
    join(tempDir, 'scopes.index.json'),
    `${JSON.stringify({ schemaVersion: 1, files: { 'global.jsonl': 'global' } }, null, 2)}\n`,
    'utf8',
  )
  const queryTexts = makeQueries(queries)

  const loadStart = performance.now()
  service = new LocalMemoryService({
    storeDir: tempDir,
    scopes: { global: true, project: false, session: false },
    retrieval: { vector: { enabled: false } },
  })
  // 构造器会 peek('global')；这里显式取一次，确认载入完成并拿到记录数。
  const globalStore = service.store.scope('global')
  const loadMs = performance.now() - loadStart

  const records = globalStore.records.size
  if (records !== n) {
    throw new Error(`载入记录数 ${records} 与 --n ${n} 不一致（JSONL 格式或作用域过滤有问题）`)
  }

  let hits = 0
  const hot = []
  let firstQueryMs = 0

  for (let i = 0; i < queryTexts.length; i += 1) {
    const start = performance.now()
    const results = await service.search({ text: queryTexts[i], topK: k, scopes: ['global'] })
    const elapsed = performance.now() - start
    hits += results.length
    if (i === 0) firstQueryMs = elapsed
    else hot.push(elapsed)
  }

  const result = {
    loadMs: round1(loadMs),
    firstQueryMs: round1(firstQueryMs),
    hotQueryP50: round1(percentile(hot, 50)),
    hotQueryP95: round1(percentile(hot, 95)),
    hits,
    records,
  }

  if (json) {
    console.log(JSON.stringify(result))
  } else {
    console.log(`loadMs: ${result.loadMs.toFixed(1)}`)
    console.log(`firstQueryMs: ${result.firstQueryMs.toFixed(1)}`)
    console.log(`hotQueryP50: ${result.hotQueryP50.toFixed(1)}`)
    console.log(`hotQueryP95: ${result.hotQueryP95.toFixed(1)}`)
    console.log(`hits: ${result.hits}`)
    console.log(`records: ${result.records}`)
  }
} catch (error) {
  console.error(`bench-retrieval 失败：${error instanceof Error ? error.stack ?? error.message : String(error)}`)
  exitCode = 1
} finally {
  if (service !== null) {
    try {
      service.flushSync()
    } catch (error) {
      console.error(`flushSync 失败（忽略）：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  try {
    rmSync(tempDir, { recursive: true, force: true })
  } catch (error) {
    console.error(`清理临时目录失败（忽略）：${error instanceof Error ? error.message : String(error)}`)
  }
}

process.exit(exitCode)
