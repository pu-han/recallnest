#!/usr/bin/env node
/**
 * DSH 记忆检索离线评测器：合成记忆集 + 16 组开关矩阵 + 可选 LoCoMo 子集。
 * 非 check 模式退出码恒 0；--check 要求真实嵌入并对比基线，回退或降级时非 0。
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  DEFAULT_CONFIG,
  buildJson,
  buildMarkdown,
  contentHash,
  loadEmbeddings,
  loadLocomo,
  makeReport,
  fusionStatus,
  prepareIndex,
  repoRoot,
  runMatrix,
  sha256,
} from './lib.mjs'
import { SYNTHETIC_NOW, buildSyntheticCorpus } from './corpus.mjs'

const USAGE = `DSH 记忆检索离线评测器

用法: node tools/eval/run.mjs [选项]

选项:
  --mode <auto|live|synthetic>  嵌入模式。auto=探测 127.0.0.1:8078，失败退回合成（默认 auto）
  --endpoint <url>              嵌入服务地址（默认 $DSH_EVAL_EMBED_ENDPOINT 或 127.0.0.1:8078/v1/embeddings）
  --model <name>                嵌入模型名（默认 bge-m3）
  --dims <n>                    嵌入维度（live 默认 1024，synthetic 默认 256）
  --seed <n>                    合成集随机种子（默认 42；同 seed 必得同语料）
  --k <n>                       评测深度 = topK（默认 5）
  --lexical <both|classic|fusion>
                                词法通道对照。both=经典 + BM25/RRF（默认），classic=只跑经典
  --no-public                   不跑 LoCoMo 公开子集（不联网）
  --public-conv <n>             LoCoMo 用第几个 conversation（默认 0）
  --public-queries <n>          LoCoMo 最多取多少条问题（默认 120）
  --out <dir>                   输出目录（默认 tools/eval/out）
  --quiet                       不把 Markdown 打到 stdout
  --check                       真实嵌入基线门禁（live 才有效；回退退出非 0）
  --baseline <file>             基线文件（默认 tools/eval/vector-baseline.json）
  --help                        显示本帮助
`

/** 需要记录 hash 的源码文件（报告里用来对齐「这次跑的是哪版实现」）。 */
const TRACKED_MODULES = [
  'source/memory-local/src/scoring.ts',
  'source/memory-local/src/scope.ts',
  'source/memory-local/src/retrieval/eval.ts',
  'source/memory-local/src/retrieval/adapt.ts',
  'source/memory-local/src/retrieval/expand.ts',
  'source/memory-local/src/retrieval/rank.ts',
  'source/memory-local/src/retrieval/retention.ts',
  'source/memory-local/src/retrieval/bm25.ts',
  'source/memory-local/src/retrieval/fusion.ts',
  'source/memory-local/src/cognitive/temporal.ts',
  'source/memory-local/src/index.ts',
  'tools/eval/corpus.mjs',
  'tools/eval/lib.mjs',
  'tools/eval/run.mjs',
]

function parseArgs(argv) {
  const args = {
    mode: 'auto',
    endpoint: undefined,
    model: 'bge-m3',
    dims: undefined,
    seed: 42,
    k: 5,
    lexical: 'both',
    public: true,
    publicConv: 0,
    publicQueries: 120,
    outDir: join(repoRoot, 'tools/eval/out'),
    quiet: false,
    check: false,
    baselinePath: join(repoRoot, 'tools/eval/vector-baseline.json'),
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => {
      const value = argv[++i]
      if (value === undefined) throw new Error(`参数 ${arg} 缺少取值`)
      return value
    }
    switch (arg) {
      case '--mode': args.mode = next(); break
      case '--endpoint': args.endpoint = next(); break
      case '--model': args.model = next(); break
      case '--dims': args.dims = Number(next()); break
      case '--seed': args.seed = Number(next()); break
      case '--k': args.k = Number(next()); break
      case '--lexical': args.lexical = next(); break
      case '--no-public': args.public = false; break
      case '--public-conv': args.publicConv = Number(next()); break
      case '--public-queries': args.publicQueries = Number(next()); break
      case '--out': args.outDir = next(); break
      case '--quiet': args.quiet = true; break
      case '--check': args.check = true; break
      case '--baseline': args.baselinePath = next(); break
      case '--help': case '-h': args.help = true; break
      default: throw new Error(`未知参数：${arg}`)
    }
  }
  if (!['auto', 'live', 'synthetic'].includes(args.mode)) throw new Error(`--mode 只支持 auto/live/synthetic，收到 ${args.mode}`)
  if (!(args.seed >= 0)) throw new Error('--seed 必须是非负数')
  if (!(args.k > 0 && Number.isFinite(args.k))) throw new Error('--k 必须是正数')
  if (!(args.publicQueries > 0)) throw new Error('--public-queries 必须是正数')
  if (!['both', 'classic', 'fusion'].includes(args.lexical)) throw new Error(`--lexical 只支持 both/classic/fusion，收到 ${args.lexical}`)
  return args
}

/** 记录本次运行用到的源码文件 hash（读不到就 null，不让它中断评测）。 */
function moduleHashes() {
  const rows = {}
  for (const relative of TRACKED_MODULES) {
    try {
      rows[relative] = sha256(readFileSync(join(repoRoot, relative), 'utf8')).slice(0, 12)
    } catch {
      rows[relative] = null
    }
  }
  return rows
}

function metricAt(matrix, key) {
  const parts = key.split('.')
  const lexical = parts.shift()
  const configs = matrix?.matrices?.[lexical]?.configs
  if (!Array.isArray(configs))
    return undefined
  const product = configs.find((entry) => entry?.config?.label === 'all (product default)')
  if (product === undefined)
    return undefined
  let value = product
  for (const part of parts)
    value = value?.[part]
  return typeof value === 'number' ? value : undefined
}

function checkVectorBaseline(report, baselinePath) {
  const failures = []
  let baseline
  try {
    baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
  }
  catch (error) {
    return [`基线不可用：${baselinePath}（${error?.message ?? error}）`]
  }
  const embedding = report.embedding ?? {}
  if (embedding.kind !== 'live')
    failures.push(`需要真实嵌入（live），本次为 ${embedding.kind ?? 'unavailable'}`)
  const expected = baseline.embedding ?? {}
  if (expected.model !== undefined && embedding.model !== expected.model)
    failures.push(`嵌入模型不匹配：${embedding.model ?? '?'} ≠ ${expected.model}`)
  if (expected.dims !== undefined && embedding.dims !== expected.dims)
    failures.push(`嵌入维度不匹配：${embedding.dims ?? '?'} ≠ ${expected.dims}`)
  const tolerance = Number.isFinite(baseline.tolerance) ? baseline.tolerance : 0.02
  for (const [key, spec] of Object.entries(baseline.metrics ?? {})) {
    const actual = metricAt(report.matrix, key)
    if (typeof actual !== 'number') {
      failures.push(`缺少指标 ${key}`)
      continue
    }
    if (typeof spec.min === 'number' && actual < spec.min - tolerance)
      failures.push(`${key} 当前 ${actual}，下限 ${(spec.min - tolerance).toFixed(4)}`)
    if (typeof spec.max === 'number' && actual > spec.max + tolerance)
      failures.push(`${key} 当前 ${actual}，上限 ${(spec.max + tolerance).toFixed(4)}`)
  }
  return failures
}

function timestampSlug(date = new Date()) {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/[:]/g, '')
}

async function evaluateDataset(label, dataset, options, log) {
  const texts = [...dataset.records.map((record) => record.content), ...dataset.queries.map((query) => query.text)]
  const embeddings = await loadEmbeddings(texts, {
    mode: options.mode,
    endpoint: options.endpoint,
    model: options.model,
    dims: options.dims,
    log,
  })
  if (!embeddings.ok) return { status: 'skipped', reason: `嵌入不可用：${embeddings.reason}` }

  const recordCount = dataset.records.length
  const indexVectors = embeddings.vectors.slice(0, recordCount)
  const queryVectors = embeddings.vectors.slice(recordCount)
  const index = prepareIndex(dataset, indexVectors)
  const matrix = runMatrix(dataset, index, queryVectors, { k: options.k, log, lexicalModes: options.lexicalModes })

  return { status: 'ok', embeddings: { kind: embeddings.kind, model: embeddings.model, dims: embeddings.dims, cached: embeddings.cached, note: embeddings.note }, matrix }
}

async function main(argv) {
  const args = parseArgs(argv)
  if (args.help) {
    process.stdout.write(USAGE)
    return 0
  }
  const log = args.quiet ? () => {} : (message) => process.stderr.write(`${message}\n`)
  const notes = []

  // 词法通道：classic 与 fusion；fusion 模块不存在/导入失败时自动只跑 classic，并写进「局限」。
  const fusionInfo = fusionStatus()
  const lexicalModes = args.lexical === 'classic'
    ? ['classic']
    : args.lexical === 'fusion'
      ? (fusionInfo.available ? ['fusion'] : ['classic'])
      : (fusionInfo.available ? ['classic', 'fusion'] : ['classic'])
  args.lexicalModes = lexicalModes
  if ((args.lexical === 'both' || args.lexical === 'fusion') && !fusionInfo.available) {
    notes.push(`BM25/RRF 对照未接入：${fusionInfo.problem ?? '工作树没有 retrieval/bm25.ts 与 retrieval/fusion.ts'}`)
  }
  if (lexicalModes.includes('fusion')) {
    notes.push('fusion 词法通道复刻的是工作树 0.40-P0 WIP（index.ts 的 BM25 补召回 + RRF 排序加成；bm25.ts/fusion.ts 尚未 merge/定稿），这组数字只作对照，合并后需重跑。')
  }
  notes.push('classic 词法通道复刻 0.35 已提交路径：lexicalScore + 查询长度自适应阈值 + 双通道 hybrid 加权。')

  log(`[eval] 仓库 ${repoRoot}`)
  log(`[eval] 模式 ${args.mode}，seed ${args.seed}，k ${args.k}，词法通道 ${lexicalModes.join('+')}`)

  const dataset = buildSyntheticCorpus(args.seed)
  dataset.now = SYNTHETIC_NOW
  const datasetFingerprint = contentHash([...dataset.records.map((record) => record.content), ...dataset.queries.map((query) => query.text)])
  log(`[eval] 合成集：${dataset.records.length} 条记忆 / ${dataset.queries.length} 条查询（${Object.entries(dataset.meta.byType).map(([type, count]) => `${type}=${count}`).join(' ')}）`)

  const syntheticRun = await evaluateDataset('synthetic', dataset, args, log)
  if (syntheticRun.status !== 'ok') {
    notes.push(`合成集未能评测：${syntheticRun.reason}`)
  } else if (syntheticRun.embeddings.note) {
    notes.push(syntheticRun.embeddings.note)
  }

  let publicDataset = { status: 'skipped', reason: '按 --no-public 跳过' }
  if (args.public) {
    log('[eval] 载入 LoCoMo 公开子集…')
    const locomo = await loadLocomo({
      conversation: args.publicConv,
      maxQueries: args.publicQueries,
      log,
    })
    if (locomo.status !== 'ok') {
      publicDataset = { status: 'skipped', reason: locomo.reason }
      notes.push(`公开集未接入：${locomo.reason}`)
    } else {
      const run = await evaluateDataset('locomo', locomo.dataset, args, log)
      if (run.status !== 'ok') {
        publicDataset = { status: 'skipped', reason: run.reason }
        notes.push(`LoCoMo 子集未能评测：${run.reason}`)
      } else {
        publicDataset = {
          status: 'ok',
          dataset: locomo.dataset,
          embedding: run.embeddings,
          matrix: run.matrix,
        }
        if (run.embeddings.note) notes.push(`LoCoMo 子集：${run.embeddings.note}`)
      }
    }
  }

  notes.push('评测器复刻的是 memory_search 的纯函数检索路径：词法+向量双通道召回 → 强度排序 → floor/dedupe/MMR 整形；不包含 storage 可见性过滤、LLM 重排、Rocchio 查询扩展、ANN（默认关闭或与召回口径无关）。')
  notes.push('合成集是 group 级标注（同一条知识的中/英/同义三条记录视为同一个答案），dedupe 合并重复条目不扣 recall；旧值记录属于独立 group，排到它上面会正常掉分。')
  notes.push('所有配置共用产品默认门槛（topK=5、recallN=30、vector.minScore=0.5、词法门槛 0.1/0.12、REAL_HIT_FLOOR=0.25），只切换 strengthRanking/MMR/dedupe/floor 四个开关。')
  notes.push('LoCoMo 子集是"单会话对话轮次检索"，标注用 evidence dia_id，不是 LoCoMo 官方 QA 准确率口径，不能与任何公开发表的 LoCoMo 分数直接比较。')
  notes.push('本报告只报告本次运行实测数字，不引用、不背书其他项目的基准分数。')
  if (syntheticRun.status === 'ok' && syntheticRun.embeddings.kind === 'synthetic') {
    notes.push('本次嵌入是合成向量（词袋哈希），只能反映词法重合，跨语言/同义改写的数字不代表 bge-m3 的真实表现；基线对比仍然有效，但绝对分数不可外推。')
    notes.push('合成向量模式下 LoCoMo 子集的召回同样只具词法意义。')
  }

  const source = moduleHashes()
  const report = makeReport({
    options: {
      command: `node tools/eval/run.mjs${process.argv.slice(2).map((part) => ` ${part}`).join('')}`,
      mode: args.mode,
      endpoint: args.endpoint ?? process.env.DSH_EVAL_EMBED_ENDPOINT ?? process.env.DSH_BENCH_EMBED_ENDPOINT ?? 'http://127.0.0.1:8078/v1/embeddings',
      model: args.model,
      seed: args.seed,
      k: args.k,
      lexicalModes,
      public: args.public,
      publicConversation: args.publicConv,
      publicQueries: args.publicQueries,
    },
    sourceModules: source,
    dataset: {
      ...dataset.meta,
      contentHash: datasetFingerprint,
      // 报告里不存整份语料（体积/隐私），只存指纹；要复现直接跑脚本。
    },
    embedding: syntheticRun.status === 'ok' ? syntheticRun.embeddings : { kind: 'unavailable', model: args.model, dims: 0, cached: false },
    matrix: syntheticRun.status === 'ok' ? syntheticRun.matrix : { k: args.k, lexicalModes, matrices: {} },
    publicDataset,
    notes,
  })

  // 矩阵里每条查询的明细只在 JSON 里保留，Markdown 不展开（48 条 × 16 组太长）。
  if (!args.quiet) {
    const markdown = buildMarkdown(report)
    mkdirSync(args.outDir, { recursive: true })
    const slug = timestampSlug()
    const jsonPath = join(args.outDir, `eval-${slug}.json`)
    const mdPath = join(args.outDir, `eval-${slug}.md`)
    writeFileSync(jsonPath, buildJson(report))
    writeFileSync(mdPath, markdown)
    writeFileSync(join(args.outDir, 'latest.json'), buildJson(report))
    writeFileSync(join(args.outDir, 'latest.md'), markdown)
    process.stdout.write(markdown)
    log(`[eval] 输出：${jsonPath}`)
    log(`[eval] 输出：${mdPath}`)
  } else {
    mkdirSync(args.outDir, { recursive: true })
    const slug = timestampSlug()
    writeFileSync(join(args.outDir, `eval-${slug}.json`), buildJson(report))
    writeFileSync(join(args.outDir, `eval-${slug}.md`), buildMarkdown(report))
    writeFileSync(join(args.outDir, 'latest.json'), buildJson(report))
    writeFileSync(join(args.outDir, 'latest.md'), buildMarkdown(report))
    log(`[eval] 完成（--quiet，结果写入 ${args.outDir}）`)
  }

  if (args.check) {
    const failures = checkVectorBaseline(report, args.baselinePath)
    if (failures.length > 0) {
      process.stderr.write(`真实向量基线检查失败：\n- ${failures.join('\n- ')}\n`)
      return 1
    }
    process.stdout.write('真实向量基线检查通过（live）。\n')
  }
  return 0
}

// 非 check 模式保留“失败也 exit 0”，避免离线 CI 被降级报告搞红；check 模式失败必须非 0。
let exitCode = 0
try {
  exitCode = await main(process.argv.slice(2))
} catch (error) {
  process.stderr.write(`[eval] 评测失败：${error?.stack ?? error}\n`)
  if (process.argv.includes('--check'))
    exitCode = 1
}
process.exitCode = exitCode
