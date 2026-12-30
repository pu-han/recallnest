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
const endpoint = flag('--endpoint', 'http://127.0.0.1:8078/v1/embeddings')
const dataPath = flag('--data', existsSync(join(process.cwd(), '.ci-vector', 'longmemeval_s.json')) ? join(process.cwd(), '.ci-vector', 'longmemeval_s.json') : join(process.cwd(), '.ci-vector', 'longmemeval_oracle.json'))
const limit = Math.max(1, Number(flag('--limit', '10')))
const outPath = flag('--out', '')
const topK = Number(flag('--topk', '10'))
const useVector = flag('--vector', '1') !== '0'

if (!existsSync(dataPath)) {
  console.error(`缺少数据集：${dataPath}\n下载：curl -fL -o .ci-vector/longmemeval_s.json https://huggingface.co/datasets/xiaowu0162/longmemeval/resolve/main/longmemeval_s`)
  process.exit(2)
}

const raw = JSON.parse(readFileSync(dataPath, 'utf8'))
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
const stride = raw.length / limit
const picked = []
for (let i = 0; i < limit; i++) picked.push(raw[Math.min(raw.length - 1, Math.floor(i * stride))])

function chunksOfSession(turns, maxChars) {
  const parts = []
  let current = ''
  for (const turn of turns ?? []) {
    if (!turn || typeof turn.content !== 'string') continue
    const piece = `${String(turn.role ?? 'user')}: ${turn.content}`
    if (current !== '' && current.length + piece.length + 1 > maxChars) {
      parts.push(current)
      current = piece
    } else {
      current = current === '' ? piece : `${current}\n${piece}`
    }
    while (current.length > maxChars) {
      parts.push(current.slice(0, maxChars))
      current = current.slice(maxChars)
    }
  }
  if (current !== '') parts.push(current)
  return parts
}

const results = []
for (let idx = 0; idx < picked.length; idx++) {
  const instance = picked[idx]
  const dir = mkdtempSync(join(tmpdir(), 'dsh-lme-'))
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
    const sessions = Array.isArray(instance.haystack_sessions) ? instance.haystack_sessions : []
    const sessionIds = Array.isArray(instance.haystack_session_ids) ? instance.haystack_session_ids : []
    const dates = Array.isArray(instance.haystack_dates) ? instance.haystack_dates : []
    const sessionByRecord = new Map()
    let chunks = 0
    for (let s = 0; s < sessions.length; s++) {
      const sessionId = String(sessionIds[s] ?? `session-${s}`)
      const date = String(dates[s] ?? '')
      for (const piece of chunksOfSession(sessions[s], 3000)) {
        const saved = await svc.save({
          scope: 'global', kind: 'note', importance: 0.4,
          content: `[${date}] ${piece}`.slice(0, 3900),
          tags: ['longmemeval', sessionId],
        })
        sessionByRecord.set(saved.id, sessionId)
        chunks += 1
      }
    }
    const evidence = new Set((Array.isArray(instance.answer_session_ids) ? instance.answer_session_ids : []).map(String))
    const question = String(instance.question ?? '')
    const hits = await svc.search({ text: question, scopes: ['global'], topK, touch: false, rerank: false, rewrite: false })
    const ids = hits.map((h) => h.record.id)
    const ranks = []
    for (let i = 0; i < ids.length; i++) {
      const sid = sessionByRecord.get(ids[i])
      if (sid !== undefined && evidence.has(sid)) ranks.push(i + 1)
    }
    const rank = ranks.length > 0 ? Math.min(...ranks) : -1
    let dcg = 0
    const seenSessions = new Set()
    for (let i = 0; i < Math.min(ids.length, 10); i++) {
      const sid = sessionByRecord.get(ids[i])
      if (sid === undefined || !evidence.has(sid) || seenSessions.has(sid)) continue
      seenSessions.add(sid)
      dcg += 1 / Math.log2(i + 2)
    }
    const ideal = Math.min(evidence.size, 10)
    let idcg = 0
    for (let i = 0; i < ideal; i++) idcg += 1 / Math.log2(i + 2)
    results.push({
      questionId: instance.question_id,
      questionType: String(instance.question_type ?? ''),
      evidenceSessions: evidence.size,
      chunks,
      rank1: rank === 1,
      rank5: rank >= 1 && rank <= 5,
      rank10: rank >= 1 && rank <= 10,
      mrr: rank > 0 ? 1 / rank : 0,
      ndcg10: idcg > 0 ? dcg / idcg : 0,
    })
    console.log(`[${idx + 1}/${picked.length}] ${instance.question_id} ${instance.question_type}: ${chunks} 块入库, rank=${rank}`)
  } finally {
    try { svc.flushSync() } catch { }
    rmSync(dir, { recursive: true, force: true })
  }
}

const pct = (v) => `${(v * 100).toFixed(1)}%`
const summarize = (list) => {
  const n = list.length
  if (n === 0) return null
  return {
    n,
    r1: list.filter((x) => x.rank1).length / n,
    r5: list.filter((x) => x.rank5).length / n,
    r10: list.filter((x) => x.rank10).length / n,
    mrr: list.reduce((s, x) => s + x.mrr, 0) / n,
    ndcg10: list.reduce((s, x) => s + x.ndcg10, 0) / n,
  }
}
const overall = summarize(results)
const types = [...new Set(results.map((x) => x.questionType))]
console.log(`\n## LongMemEval 检索评测（${useVector ? '向量+词法' : '仅词法'}，${raw.length} 题中抽取 ${picked.length} 题，证据召回口径）`)
console.log(`\n| 组别 | 题数 | R@1 | R@5 | R@10 | MRR | nDCG@10 |`)
console.log(`| --- | --- | --- | --- | --- | --- | --- |`)
if (overall) console.log(`| 总体 | ${overall.n} | ${pct(overall.r1)} | ${pct(overall.r5)} | ${pct(overall.r10)} | ${overall.mrr.toFixed(3)} | ${overall.ndcg10.toFixed(3)} |`)
for (const type of types) {
  const s = summarize(results.filter((x) => x.questionType === type))
  if (s) console.log(`| ${type} | ${s.n} | ${pct(s.r1)} | ${pct(s.r5)} | ${pct(s.r10)} | ${s.mrr.toFixed(3)} | ${s.ndcg10.toFixed(3)} |`)
}
console.log(`\n> 口径：${raw.length} 题全量里按等距抽取 ${picked.length} 题；每题把 haystack 会话按 ≤3000 字切块逐块入库（标签带 session id），检索问题 top${topK}，命中证据会话即算 recall；未使用官方 QA 判分（无 LLM judge）。`)
if (outPath !== '') {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, `${JSON.stringify({ dataset: dataPath.split('/').pop(), total: raw.length, sampled: picked.length, topK, useVector, overall, cases: results }, null, 2)}\n`)
  console.log(`结果写入：${outPath}`)
}
process.exit(0)
