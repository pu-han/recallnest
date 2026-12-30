#!/usr/bin/env node
/**
 * LLM 真实模型端到端评测：runExtraction（抽取→惊奇门控→候选）+ runTune（统计→模型→注册表白名单变更→生效）。
 * 需要 OpenAI 兼容端点（DSH_EVAL_LLM_ENDPOINT / DSH_EVAL_LLM_MODEL）；未配置时 SKIP 并 exit 0，
 * 配置 DSH_MEMORY_VERIFY_REQUIRE_LLM=1 或 --require 后未配置即 FAIL。
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LocalMemoryService } from '../../source/memory-local/src/index.ts'
import { runExtraction } from '../../source/memory-inject/src/extract.ts'
import { runTune } from '../../source/memory-inject/src/tune.ts'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const endpoint = flag('--endpoint', process.env.DSH_EVAL_LLM_ENDPOINT ?? '')
const model = flag('--model', process.env.DSH_EVAL_LLM_MODEL ?? '')
const apiKey = process.env.DSH_EVAL_LLM_API_KEY ?? ''
const required = args.includes('--require')
  || ['1', 'true', 'yes'].includes((process.env.DSH_MEMORY_VERIFY_REQUIRE_LLM ?? '').trim().toLowerCase())
if (args.includes('--help') || args.includes('-h')) {
  console.log('LLM 真实模型端到端评测：node --experimental-strip-types tools/eval/llm-e2e.mjs [--endpoint <url>] [--model <name>] [--require]')
  process.exit(0)
}
if (endpoint === '' || model === '') {
  const message = '未配置 DSH_EVAL_LLM_ENDPOINT / DSH_EVAL_LLM_MODEL'
  if (required) {
    console.error(`FAIL：${message}，但当前要求真实 LLM 门禁。`)
    process.exit(1)
  }
  console.log(`SKIP：${message}，真实模型端到端评测跳过。`)
  process.exit(0)
}
function openaiStream(options) {
  return (async function* () {
    const messages = [
      { role: 'system', content: options.system },
      ...options.messages.map((message) => ({
        role: message.role,
        content: message.content.map((block) => block.text).join('\n'),
      })),
    ]
    const response = await fetch(endpoint, {
      method: 'POST',
      signal: options.signal,
      headers: {
        'content-type': 'application/json',
        ...(apiKey !== '' ? { authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ model, messages, max_tokens: options.maxTokens, temperature: 0, stream: false }),
    })
    if (!response.ok)
      throw new Error(`LLM HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`)
    const json = await response.json()
    const text = json?.choices?.[0]?.message?.content ?? json?.choices?.[0]?.text ?? ''
    if (typeof text !== 'string' || text.trim() === '')
      throw new Error('LLM 返回空文本')
    yield { type: 'text-delta', text }
    yield { type: 'finish' }
  })()
}

const dir = mkdtempSync(join(tmpdir(), 'dsh-llm-e2e-'))
const svc = new LocalMemoryService({
  storeDir: dir,
  scopes: { global: true },
  retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
  cognitive: { arbiter: { enabled: false } },
})
svc.setLlmCapabilityProvider(() => ({ available: true, provider: 'e2e', model, source: 'current' }))
const report = { endpoint: endpoint.replace(/\/\/[^/]+/, '//<host>'), model, extraction: null, tuning: null }
let failed = false
try {
  await svc.save({ scope: 'global', kind: 'fact', content: '发布窗口是周五晚上九点，负责人陈默。' })
  const extractionAudits = []
  const extractCfg = { enabled: true, scope: 'global', maxItems: 3, minChars: 10, maxPerDay: 20 }
  const extraction = await runExtraction({
    cfg: extractCfg,
    transcript: [{ role: 'user', text: '记住：发布前必须跑全量测试，部署负责人改成了林澈，发布窗口改到周六上午十点。另外提醒：发布窗口是周五晚上九点。' }],
    defaultSelection: () => ({ provider: 'e2e', model }),
    probe: async ({ content, scope }) => {
      const hits = await svc.search({ text: content, scopes: [scope], topK: 3, touch: false })
      let maxSimilarity = 0
      for (const hit of hits) {
        const relevance = Number(hit.activation?.relevance ?? hit.score)
        if (Number.isFinite(relevance))
          maxSimilarity = Math.max(maxSimilarity, Math.min(1, Math.max(0, relevance)))
      }
      return { maxSimilarity }
    },
    stream: (options) => openaiStream(options),
    save: (input) => svc.save(input),
    audit: (entry) => extractionAudits.push(entry),
  })
  const candidates = svc.candidateRecords()
  report.extraction = {
    status: extraction.status,
    reasonCode: extraction.reasonCode,
    savedIds: extraction.savedIds,
    candidateCount: candidates.length,
    candidateKinds: candidates.map((record) => record.kind),
    hasConfidence: candidates.some((record) => typeof record.confidence === 'number'),
    audits: extractionAudits.slice(-2),
  }
  if (extraction.status === 'failed' || extraction.status === 'skipped')
    failed = true
  const reportHealth = svc.healthReport()
  const values = svc.tunableValues()
  const availability = { llm: true, vector: false }
  const tuneInput = {
    current: values,
    health: { score: reportHealth.score, conflicted: reportHealth.conflicted, total: reportHealth.total },
    pendingCandidates: candidates.length,
    audit: { stats: { entries: 0 }, channelOutcomes: {}, skipReasons: {} },
    maxChanges: 5,
  }
  const tuneOutcome = await runTune({
    cfg: { maxChanges: 5 },
    values,
    input: tuneInput,
    availability,
    defaultSelection: () => ({ provider: 'e2e', model }),
    stream: (options) => openaiStream(options),
  })
  let applied = false
  if (tuneOutcome.status === 'proposed' && tuneOutcome.result !== undefined) {
    for (const change of tuneOutcome.result.changes) {
      const result = svc.setTunableValue(change.path, change.to)
      if (result.ok !== true) {
        failed = true
        break
      }
      applied = true
    }
  }
  report.tuning = {
    status: tuneOutcome.status,
    reasonCode: tuneOutcome.reasonCode,
    changes: tuneOutcome.result?.changes ?? [],
    rejected: tuneOutcome.result?.rejected ?? 0,
    applied,
  }
  if (tuneOutcome.status === 'failed' || tuneOutcome.status === 'skipped')
    failed = true
  console.log(JSON.stringify(report, null, 2))
} finally {
  try { svc.flushSync() } catch { /* ignore */ }
  rmSync(dir, { recursive: true, force: true })
}
process.exit(failed ? 1 : 0)
