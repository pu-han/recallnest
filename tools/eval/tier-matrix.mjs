#!/usr/bin/env node
/**
 * 三档能力对照评测矩阵。
 *
 * 同一份合成记忆集分别跑：
 * - minimal：无向量、无 LLM，词法/规则/图路径；
 * - local：合成向量（不联网），LLM 关闭；
 * - full：合成向量 + 确定性 stub LLM 重排（验证 LLM 路径真的被调用）。
 *
 * 使用真实 LocalMemoryService 与产品检索管线，但嵌入是确定性的哈希向量，
 * 以便在没有向量服务、没有 LLM 凭据的机器上也能复现三档边界。
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LocalMemoryService } from '../../source/memory-local/src/index.ts'
import { recallAtK, reciprocalRank } from '../../source/memory-local/src/retrieval/eval.ts'
import { buildSyntheticCorpus } from './corpus.mjs'
import { syntheticEmbed } from '../bench/lib.mjs'

if ((process.env.DSH_MEMORY_AUTO_BOOTSTRAP ?? '').trim() === '')
  process.env.DSH_MEMORY_AUTO_BOOTSTRAP = 'off'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const USAGE = `三档能力对照评测矩阵

用法: node --experimental-strip-types tools/eval/tier-matrix.mjs [选项]

选项:
  --k <n>           topK（默认 5）
  --baseline <file> 基线文件（默认 tools/eval/tier-baseline.json）
  --check           开启门禁：检查模式、零调用边界与质量基线
  --out <file>      把 JSON 报告写入文件
  --quiet           不打印摘要
  --help / -h       显示本帮助
`

function parseArgs(argv) {
  const args = {
    k: 5,
    baselinePath: join(ROOT, 'tools', 'eval', 'tier-baseline.json'),
    check: false,
    out: undefined,
    quiet: false,
    help: false,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => {
      const value = argv[++i]
      if (value === undefined)
        throw new Error(`参数 ${arg} 缺少取值`)
      return value
    }
    switch (arg) {
      case '--k': args.k = Number(next()); break
      case '--baseline': args.baselinePath = resolve(ROOT, next()); break
      case '--check': args.check = true; break
      case '--out': args.out = resolve(ROOT, next()); break
      case '--quiet': args.quiet = true; break
      case '--help': case '-h': args.help = true; break
      default: throw new Error(`未知参数：${arg}`)
    }
  }
  if (!Number.isFinite(args.k) || args.k <= 0)
    throw new Error('--k 必须是正数')
  return args
}

function mean(values) {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length
}

function makeSyntheticEmbedder(dims, counts) {
  let healthy = true
  return {
    kind: 'openai',
    isLocalServer: false,
    identity: { model: 'tier-synthetic', dims, pooling: 'mean' },
    get isHealthy() { return healthy },
    async embed(texts) {
      counts.embedCalls += 1
      return texts.map((text) => syntheticEmbed(text, dims))
    },
    async embedBatch(texts) {
      counts.embedCalls += 1
      return texts.map((text) => syntheticEmbed(text, dims))
    },
    async healthCheck() { healthy = true; return true },
    markUp() { healthy = true },
    markDown() { healthy = false },
  }
}

async function runTier(name, dataset, queries, k, expectedMode) {
  const dir = mkdtempSync(join(tmpdir(), `tier-${name}-`))
  const counts = { embedCalls: 0, llmCalls: 0 }
  const dims = 256
  const vectorEnabled = name !== 'minimal'
  const llmEnabled = name === 'full'
  const svc = new LocalMemoryService({
    storeDir: dir,
    scopes: { global: true },
    retrieval: {
      vector: {
        enabled: vectorEnabled,
        configured: vectorEnabled,
        provider: 'openai',
        endpoint: 'http://127.0.0.1:9/v1/embeddings',
        model: 'tier-synthetic',
        dims,
        pooling: 'mean',
        autoBootstrap: 'off',
        spawn: { enabled: false },
        cache: false,
      },
      llm: { enabled: llmEnabled, timeoutMs: 1500, dailyBudgetTokens: 1000000 },
      dualProcess: { enabled: false },
    },
    cognitive: {
      merge: { enabled: false },
      conflict: { enabled: false },
      consolidation: { enabled: false },
      hierarchy: { enabled: false },
      arbiter: { enabled: false },
    },
  })
  try {
    svc.embed = makeSyntheticEmbedder(dims, counts)
    if (llmEnabled) {
      svc.setLlmCapabilityProvider(() => ({
        available: true,
        provider: 'tier-stub',
        model: 'deterministic-rerank',
        source: 'current',
      }))
      svc.setLlmInvoke(async () => {
        counts.llmCalls += 1
        return '[]'
      })
    }
    const idToGroup = new Map()
    for (const record of dataset.records) {
      const saved = await svc.save({
        scope: 'global',
        kind: record.kind,
        content: record.content,
        tags: record.tags,
        importance: record.importance,
      })
      idToGroup.set(saved.id, record.group)
    }
    const vectorCount = svc.store.peek('global')?.vectors.size ?? 0
    if (vectorEnabled) {
      if (vectorCount !== dataset.records.length)
        throw new Error(`${name}: 记录向量未全部就绪 ${vectorCount}/${dataset.records.length}`)
    }
    else if (vectorCount !== 0) {
      throw new Error(`${name}: 无向量档竟然产生了 ${vectorCount} 条向量`)
    }
    const rows = []
    for (const query of queries) {
      const hits = await svc.search({
        text: query.text,
        scopes: ['global'],
        topK: k,
        touch: false,
      })
      const ranked = hits.map((hit) => idToGroup.get(hit.record.id) ?? hit.record.id)
      rows.push({
        type: query.type,
        recallAtK: recallAtK(ranked, query.labels, k),
        mrr: reciprocalRank(ranked, query.labels, k),
      })
    }
    const byType = {}
    for (const type of [...new Set(rows.map((row) => row.type))]) {
      const subset = rows.filter((row) => row.type === type)
      byType[type] = {
        recallAtK: mean(subset.map((row) => row.recallAtK)),
        mrr: mean(subset.map((row) => row.mrr)),
      }
    }
    const capability = svc.capabilities()
    return {
      name,
      expectedMode,
      capabilityMode: capability.mode,
      capabilityLabel: capability.label,
      records: dataset.records.length,
      queries: queries.length,
      recallAtK: mean(rows.map((row) => row.recallAtK)),
      mrr: mean(rows.map((row) => row.mrr)),
      embedCalls: counts.embedCalls,
      llmCalls: counts.llmCalls,
      vectorCount,
      byType,
    }
  }
  finally {
    svc.flushSync()
    rmSync(dir, { recursive: true, force: true })
  }
}

async function main(argv) {
  const args = parseArgs(argv)
  if (args.help) {
    process.stdout.write(USAGE)
    return 0
  }
  const dataset = buildSyntheticCorpus(42)
  const exactQueries = dataset.records
    .filter((record) => record.id.endsWith('-a-zh') || record.id.endsWith('-b-new'))
    .map((record) => ({
      id: `q-exact-${record.id}`,
      type: 'exact',
      text: record.content,
      labels: [record.group],
    }))
  const queries = [...dataset.queries, ...exactQueries]
  const minimal = await runTier('minimal', dataset, queries, args.k, 'minimal')
  const local = await runTier('local', dataset, queries, args.k, 'local')
  const full = await runTier('full', dataset, queries, args.k, 'full')
  const tiers = { minimal, local, full }
  const failures = []
  for (const tier of [minimal, local, full]) {
    if (tier.capabilityMode !== tier.expectedMode)
      failures.push(`${tier.name}: 能力模式 ${tier.capabilityMode} ≠ ${tier.expectedMode}`)
  }
  if (minimal.embedCalls !== 0 || minimal.vectorCount !== 0)
    failures.push(`minimal 档出现向量调用/向量：embedCalls=${minimal.embedCalls} vectors=${minimal.vectorCount}`)
  if (minimal.llmCalls !== 0)
    failures.push(`minimal 档出现 LLM 调用：${minimal.llmCalls}`)
  if (local.embedCalls === 0)
    failures.push('local 档没有调用嵌入')
  if (local.llmCalls !== 0)
    failures.push(`local 档出现 LLM 调用：${local.llmCalls}`)
  if (full.embedCalls === 0)
    failures.push('full 档没有调用嵌入')
  if (full.llmCalls === 0)
    failures.push('full 档没有调用 LLM')
  let baseline = null
  if (args.check) {
    try {
      baseline = JSON.parse(readFileSync(args.baselinePath, 'utf8'))
    }
    catch (error) {
      failures.push(`基线不可用：${args.baselinePath}（${error?.message ?? error}）`)
    }
  }
  if (baseline !== null) {
    const tolerance = Number.isFinite(baseline.maxLossVsMinimal) ? baseline.maxLossVsMinimal : 0.05
    if (baseline.k !== undefined && baseline.k !== args.k)
      failures.push(`评测深度不匹配：${args.k} ≠ ${baseline.k}`)
    for (const [name, tier] of Object.entries(tiers)) {
      const floor = baseline.tiers?.[name]
      if (floor?.minRecallAtK !== undefined && tier.recallAtK < floor.minRecallAtK)
        failures.push(`${name}: recall@${args.k}=${tier.recallAtK.toFixed(4)} < ${floor.minRecallAtK}`)
      if (floor?.minMrr !== undefined && tier.mrr < floor.minMrr)
        failures.push(`${name}: MRR=${tier.mrr.toFixed(4)} < ${floor.minMrr}`)
    }
    if (local.recallAtK < minimal.recallAtK - tolerance)
      failures.push(`local 相对 minimal 的 recall 损失 ${(minimal.recallAtK - local.recallAtK).toFixed(4)} > ${tolerance}`)
    if (full.recallAtK < minimal.recallAtK - tolerance)
      failures.push(`full 相对 minimal 的 recall 损失 ${(minimal.recallAtK - full.recallAtK).toFixed(4)} > ${tolerance}`)
    if (baseline.minLlmCallsFull !== undefined && full.llmCalls < baseline.minLlmCallsFull)
      failures.push(`full: LLM 调用 ${full.llmCalls} < ${baseline.minLlmCallsFull}`)
  }
  const report = {
    version: 1,
    name: 'tier-matrix-v1',
    k: args.k,
    embedding: { kind: 'synthetic-hash', dims: 256 },
    llm: { mode: 'deterministic-stub', note: '仅验证 LLM 重排调用路径，不评估真实模型质量' },
    records: dataset.records.length,
    queries: queries.length,
    tiers,
    baseline,
    failures,
  }
  if (args.out !== undefined)
    writeFileSync(args.out, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  if (!args.quiet) {
    process.stdout.write(
      `三档能力矩阵：${dataset.records.length} 条记录 / ${queries.length} 条查询 / k=${args.k}\n`
      + `  minimal：mode=${minimal.capabilityMode} recall=${minimal.recallAtK.toFixed(4)} mrr=${minimal.mrr.toFixed(4)} embed=${minimal.embedCalls} llm=${minimal.llmCalls}\n`
      + `  local  ：mode=${local.capabilityMode} recall=${local.recallAtK.toFixed(4)} mrr=${local.mrr.toFixed(4)} embed=${local.embedCalls} llm=${local.llmCalls}\n`
      + `  full   ：mode=${full.capabilityMode} recall=${full.recallAtK.toFixed(4)} mrr=${full.mrr.toFixed(4)} embed=${full.embedCalls} llm=${full.llmCalls}\n`
      + (failures.length > 0 ? `失败：${failures.join('；')}\n` : '三档矩阵门禁通过。\n'),
    )
  }
  if (args.check && failures.length > 0) {
    process.stderr.write(`三档矩阵门禁失败：\n- ${failures.join('\n- ')}\n`)
    return 1
  }
  return 0
}

let exitCode = 0
try {
  exitCode = await main(process.argv.slice(2))
}
catch (error) {
  process.stderr.write(`[tier-matrix] 失败：${error?.stack ?? error}\n`)
  exitCode = 1
}
process.exitCode = exitCode
