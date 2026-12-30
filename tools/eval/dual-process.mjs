#!/usr/bin/env node
/**
 * 双过程 A/B 门禁：在真实嵌入服务上对比 dualProcess 开启/关闭的服务级召回。
 * 快通道必须真的被触发，且相对全量语义路径不能产生超过容差的 recall/MRR 损失。
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSyntheticCorpus } from './corpus.mjs'
import { LocalMemoryService } from '../../source/memory-local/src/index.ts'
import { recallAtK, reciprocalRank } from '../../source/memory-local/src/retrieval/eval.ts'

if ((process.env.DSH_MEMORY_AUTO_BOOTSTRAP ?? '').trim() === '')
  process.env.DSH_MEMORY_AUTO_BOOTSTRAP = 'off'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const USAGE = `双过程 A/B 门禁

用法: node --experimental-strip-types tools/eval/dual-process.mjs [选项]

选项:
  --endpoint <url>              嵌入服务地址（默认 127.0.0.1:8078/v1/embeddings）
  --model <name>                嵌入模型名（默认 bge-m3）
  --dims <n>                    嵌入维度（默认 1024）
  --k <n>                       topK（默认 5）
  --min-coverage <n>            双过程基础阈值（默认 0.9）
  --baseline <file>             基线文件（默认 tools/eval/dual-process-baseline.json）
  --check                       要求真实嵌入并执行 A/B 门禁；失败退出非 0
  --out <file>                  把本次结果写入 JSON
  --quiet                       不打印摘要
  --help / -h                   显示本帮助
`

function parseArgs(argv) {
  const args = {
    endpoint: 'http://127.0.0.1:8078/v1/embeddings',
    model: 'bge-m3',
    dims: 1024,
    k: 5,
    minCoverage: 0.9,
    baselinePath: join(ROOT, 'tools', 'eval', 'dual-process-baseline.json'),
    check: false,
    out: undefined,
    quiet: false,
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
      case '--endpoint': args.endpoint = next(); break
      case '--model': args.model = next(); break
      case '--dims': args.dims = Number(next()); break
      case '--k': args.k = Number(next()); break
      case '--min-coverage': args.minCoverage = Number(next()); break
      case '--baseline': args.baselinePath = resolve(ROOT, next()); break
      case '--check': args.check = true; break
      case '--out': args.out = resolve(ROOT, next()); break
      case '--quiet': args.quiet = true; break
      case '--help': case '-h': args.help = true; break
      default: throw new Error(`未知参数：${arg}`)
    }
  }
  if (!Number.isFinite(args.dims) || args.dims <= 0) throw new Error('--dims 必须是正数')
  if (!Number.isFinite(args.k) || args.k <= 0) throw new Error('--k 必须是正数')
  if (!Number.isFinite(args.minCoverage) || args.minCoverage < 0.5 || args.minCoverage > 1) throw new Error('--min-coverage 必须在 0.5~1')
  return args
}

function mean(values) {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length
}

async function liveService(endpoint) {
  try {
    const res = await fetch(new URL('../health', endpoint), { signal: AbortSignal.timeout(1500) })
    return res.ok
  }
  catch {
    return false
  }
}

async function main(argv) {
  const args = parseArgs(argv)
  if (args.help) {
    process.stdout.write(USAGE)
    return 0
  }
  if (!(await liveService(args.endpoint))) {
    const message = `未发现运行中的嵌入服务（${args.endpoint}），跳过双过程 A/B`
    if (args.check) {
      process.stderr.write(`${message}；--check 需要 live 服务。\n`)
      return 1
    }
    if (!args.quiet)
      process.stdout.write(`${message}。\n`)
    return 0
  }

  const dataset = buildSyntheticCorpus(42)
  const dir = mkdtempSync(join(tmpdir(), 'dual-process-eval-'))
  const service = new LocalMemoryService({
    storeDir: dir,
    scopes: { global: true },
    retrieval: {
      vector: {
        enabled: true,
        endpoint: args.endpoint,
        model: args.model,
        dims: args.dims,
        autoBootstrap: 'off',
        spawn: { enabled: false },
        cache: false,
      },
      dualProcess: {
        enabled: true,
        minCoverage: args.minCoverage,
        minCandidates: 1,
        adaptive: false,
      },
    },
    cognitive: {
      merge: { enabled: false },
      conflict: { enabled: false },
      consolidation: { enabled: false },
      arbiter: { enabled: false },
      hierarchy: { enabled: false },
    },
  })
  try {
    const idToGroup = new Map()
    for (const record of dataset.records) {
      const saved = await service.save({
        scope: 'global',
        kind: record.kind,
        content: record.content,
        tags: record.tags,
        importance: record.importance,
      })
      idToGroup.set(saved.id, record.group)
    }
    const vectorCount = service.store.peek('global')?.vectors.size ?? 0
    if (vectorCount !== dataset.records.length)
      throw new Error(`记录向量未全部就绪：${vectorCount}/${dataset.records.length}`)

    const exactQueries = dataset.records
      .filter((record) => record.id.endsWith('-a-zh') || record.id.endsWith('-b-new'))
      .map((record) => ({
        id: `q-exact-${record.id}`,
        type: 'exact',
        text: record.content,
        labels: [record.group],
      }))
    const queries = [...dataset.queries, ...exactQueries]

    const run = async (enabled) => {
      service.cfg.dualProcess.enabled = enabled
      const rows = []
      for (const query of queries) {
        const hits = await service.search({
          text: query.text,
          scopes: ['global'],
          topK: args.k,
          touch: false,
        })
        const ranked = hits.map((hit) => idToGroup.get(hit.record.id) ?? hit.record.id)
        rows.push({
          type: query.type,
          recallAtK: recallAtK(ranked, query.labels, args.k),
          mrr: reciprocalRank(ranked, query.labels, args.k),
          fast: hits.some((hit) => hit.fastPath === true),
        })
      }
      const types = [...new Set(rows.map((row) => row.type))]
      const byType = {}
      for (const type of types) {
        const subset = rows.filter((row) => row.type === type)
        byType[type] = {
          recallAtK: mean(subset.map((row) => row.recallAtK)),
          mrr: mean(subset.map((row) => row.mrr)),
        }
      }
      return {
        recallAtK: mean(rows.map((row) => row.recallAtK)),
        mrr: mean(rows.map((row) => row.mrr)),
        fastQueries: rows.filter((row) => row.fast).length,
        byType,
      }
    }

    const on = await run(true)
    const off = await run(false)
    const report = {
      version: 1,
      endpoint: args.endpoint,
      embedding: { model: args.model, dims: args.dims },
      k: args.k,
      minCoverage: args.minCoverage,
      queries: queries.length,
      records: dataset.records.length,
      dualOn: on,
      dualOff: off,
      loss: {
        recallAtK: Math.max(0, off.recallAtK - on.recallAtK),
        mrr: Math.max(0, off.mrr - on.mrr),
      },
    }
    const failures = []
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
      const tolerance = Number.isFinite(baseline.tolerance) ? baseline.tolerance : 0.02
      const expectedModel = baseline.embedding?.model
      const expectedDims = baseline.embedding?.dims
      if (expectedModel !== undefined && expectedModel !== args.model)
        failures.push(`嵌入模型不匹配：${args.model} ≠ ${expectedModel}`)
      if (expectedDims !== undefined && expectedDims !== args.dims)
        failures.push(`嵌入维度不匹配：${args.dims} ≠ ${expectedDims}`)
      if (off.fastQueries !== 0)
        failures.push(`双过程关闭时仍有 ${off.fastQueries} 条快通道命中`)
      if (on.fastQueries < (baseline.minFastQueries ?? 0))
        failures.push(`快通道触发不足：${on.fastQueries} < ${baseline.minFastQueries ?? 0}`)
      if (report.loss.recallAtK > tolerance)
        failures.push(`快通道 recall 损失 ${report.loss.recallAtK.toFixed(4)} > ${tolerance}`)
      if (report.loss.mrr > tolerance)
        failures.push(`快通道 MRR 损失 ${report.loss.mrr.toFixed(4)} > ${tolerance}`)
      if (baseline.minRecallAtK !== undefined && on.recallAtK < baseline.minRecallAtK)
        failures.push(`dual-on recall ${on.recallAtK.toFixed(4)} < ${baseline.minRecallAtK}`)
      if (baseline.minMrr !== undefined && on.mrr < baseline.minMrr)
        failures.push(`dual-on MRR ${on.mrr.toFixed(4)} < ${baseline.minMrr}`)
    }
    if (args.out !== undefined) {
      writeFileSync(args.out, `${JSON.stringify({ ...report, baseline, failures }, null, 2)}\n`, 'utf8')
    }
    if (!args.quiet) {
      process.stdout.write(
        `双过程 A/B：${dataset.records.length} 条记录 / ${queries.length} 条查询\n`
        + `  on ：recall@${args.k}=${on.recallAtK.toFixed(4)} mrr=${on.mrr.toFixed(4)} 快通道=${on.fastQueries}\n`
        + `  off：recall@${args.k}=${off.recallAtK.toFixed(4)} mrr=${off.mrr.toFixed(4)} 快通道=${off.fastQueries}\n`
        + `  loss：recall=${report.loss.recallAtK.toFixed(4)} mrr=${report.loss.mrr.toFixed(4)}\n`
        + (failures.length > 0 ? `失败：${failures.join('；')}\n` : 'A/B 门禁通过。\n'),
      )
    }
    if (args.check && failures.length > 0) {
      process.stderr.write(`双过程 A/B 门禁失败：\n- ${failures.join('\n- ')}\n`)
      return 1
    }
    return 0
  }
  finally {
    service.flushSync()
    rmSync(dir, { recursive: true, force: true })
  }
}

let exitCode = 0
try {
  exitCode = await main(process.argv.slice(2))
}
catch (error) {
  process.stderr.write(`[dual-process-eval] 失败：${error?.stack ?? error}\n`)
  exitCode = 1
}
process.exitCode = exitCode
