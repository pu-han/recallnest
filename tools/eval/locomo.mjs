#!/usr/bin/env node
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir, homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { LocalMemoryService } from '../../source/memory-local/src/index.ts'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback
}
const limitConvs = Number(flag('--convs', '0'))
const endpoint = flag('--endpoint', 'http://127.0.0.1:8078/v1/embeddings')
const dataPath = flag('--data', join(process.cwd(), '.ci-vector', 'locomo10.json'))
const outPath = flag('--out', '')
const topK = Number(flag('--topk', '10'))
const useVector = flag('--vector', '1') !== '0'
const minR5 = flag('--min-r5', '')

if (!existsSync(dataPath)) {
  console.error(`缺少数据集：${dataPath}\n下载：curl -fL -o ${dataPath} https://raw.githubusercontent.com/snap-research/locomo/main/data/locomo10.json`)
  process.exit(2)
}

const MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 }
function parseDate(text) {
  const m = /(\d{1,2}):(\d{2})\s*(am|pm)\s+on\s+(\d{1,2})\s+([A-Za-z]+),\s*(\d{4})/i.exec(String(text ?? ''))
  if (!m) return undefined
  let hour = Number(m[1]) % 12
  if (m[3].toLowerCase() === 'pm') hour += 12
  const month = MONTHS[m[5].toLowerCase()]
  if (month === undefined) return undefined
  return Date.UTC(Number(m[6]), month, Number(m[4]), hour, Number(m[2]))
}

const raw = JSON.parse(readFileSync(dataPath, 'utf8'))
const convs = limitConvs > 0 ? raw.slice(0, limitConvs) : raw
async function warmup(svc) {
  for (let i = 0; i < 300; i++) {
    if (i % 5 === 0) {
      try { await svc.probeCapabilities?.(true) } catch { }
    }
    const diag = svc.retrievalDiagnostics?.()
    if (diag?.warming === false && diag?.vectorHealthy === true) return true
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  return false
}
const all = []
for (const conv of convs) {
  const conversation = conv.conversation ?? {}
  const sessionKeys = Object.keys(conversation).filter((k) => /^session_\d+$/.test(k)).sort((a, b) => Number(a.split('_')[1]) - Number(b.split('_')[1]))
  const dir = mkdtempSync(join(tmpdir(), 'dsh-locomo-'))
  const svc = new LocalMemoryService({
    storeDir: dir,
    scopes: { global: true },
    retrieval: {
      vector: { enabled: useVector, endpoint, provider: 'local', autoInstall: { dir: join(homedir(), '.dsh', 'memory-vector') }, spawn: { enabled: false } },
    },
    cognitive: { arbiter: { enabled: false }, merge: { enabled: false }, conflict: { enabled: false }, consolidation: { enabled: false } },
    analysis: { auto: false, autoAdjudicate: false },
  })
  try {
    if (useVector) await warmup(svc)
    const idByDia = new Map()
    let turns = 0
    for (const key of sessionKeys) {
      const session = conversation[key]
      if (!Array.isArray(session)) continue
      const dateText = conversation[`${key}_date_time`] ?? ''
      const eventAt = parseDate(dateText)
      for (const turn of session) {
        if (!turn || typeof turn.text !== 'string') continue
        const speaker = String(turn.speaker ?? 'speaker')
        const content = `[${dateText}] ${speaker}: ${turn.text}`.slice(0, 3900)
        const saved = await svc.save({
          scope: 'global', kind: 'note', content, importance: 0.4,
          ...(eventAt !== undefined ? { eventAt } : {}),
          ...(turn.dia_id !== undefined ? { tags: ['locomo', String(turn.dia_id)] } : {}),
        })
        if (typeof turn.dia_id === 'string') idByDia.set(turn.dia_id, saved.id)
        turns += 1
      }
    }
    const qa = Array.isArray(conv.qa) ? conv.qa : []
    for (const item of qa) {
      const question = String(item.question ?? '')
      if (question === '') continue
      const category = Number(item.category ?? 0)
      const evidence = (Array.isArray(item.evidence) ? item.evidence : []).map(String)
      const expected = new Set(evidence.map((id) => idByDia.get(id)).filter((id) => typeof id === 'string'))
      const hits = await svc.search({ text: question, scopes: ['global'], topK, touch: false, rerank: false, rewrite: false })
      if (category === 5) {
        all.push({ sample: conv.sample_id, category, question, negative: true })
        continue
      }
      const ids = hits.map((h) => h.record.id)
      const ranks = []
      for (let i = 0; i < ids.length; i++) if (expected.has(ids[i])) ranks.push(i + 1)
      const rank = ranks.length > 0 ? Math.min(...ranks) : -1
      const allIn5 = expected.size > 0 && [...expected].every((id) => ids.slice(0, 5).includes(id))
      let dcg = 0
      for (let i = 0; i < Math.min(ids.length, 10); i++) if (expected.has(ids[i])) dcg += 1 / Math.log2(i + 2)
      const ideal = Math.min(expected.size, 10)
      let idcg = 0
      for (let i = 0; i < ideal; i++) idcg += 1 / Math.log2(i + 2)
      all.push({
        sample: conv.sample_id, category, question,
        evidenceCount: expected.size,
        rank1: rank === 1, rank5: rank >= 1 && rank <= 5, rank10: rank >= 1 && rank <= 10,
        allIn5, mrr: rank > 0 ? 1 / rank : 0, ndcg10: idcg > 0 ? dcg / idcg : 0,
      })
    }
    console.log(`会话 ${conv.sample_id}: ${turns} 轮入库 / ${qa.length} 问`)
  } finally {
    try { svc.flushSync() } catch { }
    rmSync(dir, { recursive: true, force: true })
  }
}

const scored = all.filter((x) => x.negative !== true)
const negatives = all.filter((x) => x.negative === true)
const pct = (v) => `${(v * 100).toFixed(1)}%`
const summarize = (list) => {
  const n = list.length
  if (n === 0) return null
  return {
    n,
    r1: list.filter((x) => x.rank1).length / n,
    r5: list.filter((x) => x.rank5).length / n,
    r10: list.filter((x) => x.rank10).length / n,
    all5: list.filter((x) => x.allIn5).length / n,
    mrr: list.reduce((s, x) => s + x.mrr, 0) / n,
    ndcg10: list.reduce((s, x) => s + x.ndcg10, 0) / n,
  }
}
const overall = summarize(scored)
const byCat = {}
for (const cat of [1, 2, 3, 4]) byCat[cat] = summarize(scored.filter((x) => x.category === cat))
console.log(`\n## LoCoMo 检索评测（${useVector ? '向量+词法' : '仅词法'}，证据召回口径，非官方 LLM 判分 QA）`)
console.log(`\n| 组别 | 题数 | R@1 | R@5 | R@10 | 全证据@5 | MRR | nDCG@10 |`)
console.log(`| --- | --- | --- | --- | --- | --- | --- | --- |`)
if (overall) console.log(`| 总体(cat1-4) | ${overall.n} | ${pct(overall.r1)} | ${pct(overall.r5)} | ${pct(overall.r10)} | ${pct(overall.all5)} | ${overall.mrr.toFixed(3)} | ${overall.ndcg10.toFixed(3)} |`)
for (const cat of [1, 2, 3, 4]) {
  const s = byCat[cat]
  if (s) console.log(`| cat${cat} | ${s.n} | ${pct(s.r1)} | ${pct(s.r5)} | ${pct(s.r10)} | ${pct(s.all5)} | ${s.mrr.toFixed(3)} | ${s.ndcg10.toFixed(3)} |`)
}
if (negatives.length > 0) console.log(`\n对抗题(cat5)：${negatives.length} 题未计入（官方用 LLM 判分；本脚本只做证据召回，0.35 阈值不适用于该语料）`)
console.log(`\n> 口径：将每段对话逐轮入库（含日期），用问题检索 top${topK}，证据指回 dia_id 对应轮次；R@k = 任一证据进入前 k，全证据@5 = 全部证据都在前5，nDCG@10 按证据二元相关性。向量=${useVector ? `本地 ${endpoint}` : '关闭'}。`)
if (outPath !== '') {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, `${JSON.stringify({ dataset: 'LoCoMo10', convs: convs.length, topK, useVector, overall, byCategory: byCat, negatives: { n: negatives.length, hits: negHits }, cases: scored }, null, 2)}\n`)
  console.log(`结果写入：${outPath}`)
}
if (minR5 !== '') {
  const floor = Number(minR5)
  if (!Number.isFinite(floor) || floor < 0 || floor > 1) {
    console.error(`--min-r5 取值非法：${minR5}`)
    process.exit(2)
  }
  if (overall === null || overall.r5 < floor) {
    console.error(`\nLoCoMo 证据召回门禁失败：R@5 ${overall === null ? 'n/a' : overall.r5.toFixed(3)} < ${floor}`)
    process.exit(1)
  }
  console.log(`\nLoCoMo 证据召回门禁通过：R@5 ${overall.r5.toFixed(3)} ≥ ${floor}`)
}
process.exit(0)
