#!/usr/bin/env node
/**
 * LongMemEval / LoCoMo 风格的长对话记忆评测：内置合成的多 session 语料（时间窗、知识更新、拒答），
 * 衡量 recall@1/@5、MRR、evidenceRecall@5、abstention。纯本地、向量关闭、确定性。
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LocalMemoryService } from '../../source/memory-local/src/index.ts'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const baselinePath = flag('--baseline', 'tools/eval/longmemeval-baseline.json')
const datasetPath = flag('--dataset', '')
const ABSTAIN_SCORE = flag('--abstain-score', '0') === '0' ? 0.2 : Number(flag('--abstain-score', '0.2'))
const now = Date.now()
const DAY = 86400000

function buildSyntheticDataset() {
  const corpus = []
  const questions = []
  let seq = 0
  const add = (record) => {
    const item = { id: `lm-${String(seq).padStart(4, '0')}`, ...record }
    seq += 1
    corpus.push(item)
    return item.id
  }
  const distractWords = ['松树', '河流', '桌游', '咖啡豆', '自行车', '天气', '诗集', '徒步', '陶艺', '面包', '邮票', '木工']
  for (let session = 0; session < 14; session += 1) {
    for (let line = 0; line < 6; line += 1) {
      add({ content: `日常记录 会话${session}：${distractWords[(session + line) % distractWords.length]} 相关安排已登记，条目 ${session}-${line}。`, kind: 'note', tags: ['长评测', '日常'], episodeId: `daily-${session}` })
    }
  }
  const single1 = add({ content: '发布窗口记录：蓝鲸项目的发布窗口是周五晚上九点，验证词是静海-阿尔法。', kind: 'fact', tags: ['长评测', 'single'], episodeId: 'single-1' })
  const single2 = add({ content: '备份策略记录：数据库备份只保留最近十四天，归档存放在冷库七号。', kind: 'fact', tags: ['长评测', 'single'], episodeId: 'single-2' })
  questions.push({ id: 'q-single-1', category: 'single-session', query: '蓝鲸项目 发布窗口 验证词', answerIds: [single1] })
  questions.push({ id: 'q-single-2', category: 'single-session', query: '数据库备份 保留 十四天 冷库七号', answerIds: [single2] })
  const multiA = add({ content: '跨会话记录：星图项目的前端负责人是陈默。', kind: 'fact', tags: ['长评测', 'multi'], episodeId: 'multi-a' })
  const multiB = add({ content: '跨会话记录：星图项目的后端负责人是林澈。', kind: 'fact', tags: ['长评测', 'multi'], episodeId: 'multi-b' })
  const multiC = add({ content: '跨会话记录：霜叶项目的数据库负责人是周岸。', kind: 'fact', tags: ['长评测', 'multi'], episodeId: 'multi-c' })
  const multiD = add({ content: '跨会话记录：霜叶项目的客户端负责人是陆遥。', kind: 'fact', tags: ['长评测', 'multi'], episodeId: 'multi-d' })
  questions.push({ id: 'q-multi-1', category: 'multi-session', query: '星图项目 前端负责人 后端负责人', answerIds: [multiA, multiB] })
  questions.push({ id: 'q-multi-2', category: 'multi-session', query: '霜叶项目 数据库负责人 客户端负责人', answerIds: [multiC, multiD] })
  const temporalOld = add({ content: '冬季值班表：时间窗内的值班负责人是周岸。', kind: 'fact', tags: ['长评测', 'temporal'], validFrom: now - 1000, validUntil: now + 5000 })
  const temporalNew = add({ content: '春季值班表：时间窗内的值班负责人是陆遥。', kind: 'fact', tags: ['长评测', 'temporal'], validFrom: now + 5000, validUntil: now + 9000 })
  add({ content: '数据保留策略：时间窗内的保留周期是三十天。', kind: 'fact', tags: ['长评测', 'temporal'], validFrom: now - 1000, validUntil: now + 2000 })
  add({ content: '数据保留策略：时间窗内的保留周期是九十天。', kind: 'fact', tags: ['长评测', 'temporal'], validFrom: now + 2000, validUntil: now + 6000 })
  questions.push({ id: 'q-temporal-old', category: 'temporal', query: '值班表 时间窗 值班负责人', answerIds: [temporalOld], asOf: now + 1000 })
  questions.push({ id: 'q-temporal-new', category: 'temporal', query: '值班表 时间窗 值班负责人', answerIds: [temporalNew], asOf: now + 6000 })
  const updateOld = add({ content: '发布负责人记录：发布负责人是陈默。', kind: 'fact', tags: ['长评测', 'update'], episodeId: 'update-1' })
  add({ content: '发布负责人记录：发布负责人改为林澈。', kind: 'fact', tags: ['长评测', 'update'], episodeId: 'update-1', supersedes: updateOld })
  const updateQuestion = { id: 'q-update-1', category: 'knowledge-update', query: '发布负责人记录 发布负责人', answerIds: [] }
  questions.push(updateQuestion)
  questions.push({ id: 'q-abstain-1', category: 'abstention', query: '量子香蕉星际税率', answerIds: [] })
  questions.push({ id: 'q-abstain-2', category: 'abstention', query: '火星热带雨林气候', answerIds: [] })
  // 更新题答案：取最新一条被 supersedes 的记录 id
  updateQuestion.answerIds = [corpus[corpus.length - 1].id]
  return { corpus, questions }
}

const dataset = datasetPath !== ''
  ? JSON.parse(readFileSync(datasetPath, 'utf8'))
  : buildSyntheticDataset()
const dir = mkdtempSync(join(tmpdir(), 'dsh-longmem-'))
const svc = new LocalMemoryService({
  storeDir: dir, scopes: { global: true },
  retrieval: { vector: { enabled: false } },
  cognitive: { arbiter: { enabled: false } },
})
const report = { questions: dataset.questions.length, categories: {}, overall: null }
try {
  const corpusIdToSaved = new Map()
  for (const item of dataset.corpus) {
    const supersedes = typeof item.supersedes === 'string'
      ? (corpusIdToSaved.get(item.supersedes) ?? item.supersedes)
      : undefined
    const saved = await svc.save({
      scope: 'global', kind: item.kind ?? 'fact', content: item.content,
      ...(Array.isArray(item.tags) && item.tags.length > 0 ? { tags: item.tags } : {}),
      ...(item.episodeId !== undefined ? { episodeId: item.episodeId } : {}),
      ...(item.eventAt !== undefined ? { eventAt: item.eventAt } : {}),
      ...(item.validFrom !== undefined ? { validFrom: item.validFrom } : {}),
      ...(item.validUntil !== undefined ? { validUntil: item.validUntil } : {}),
      ...(supersedes !== undefined ? { supersedes } : {}),
      ...(item.importance !== undefined ? { importance: item.importance } : {}),
    })
    if (typeof item.id === 'string') {
      item._savedId = saved.id
      corpusIdToSaved.set(item.id, saved.id)
    }
  }
  // 外部数据集的 id 映射：优先使用原 id
  const idMap = new Map(dataset.corpus.map((item) => [item.id, item._savedId ?? item.id]))
  const perCategory = new Map()
  const overall = { questions: 0, recallAt1: 0, recallAt5: 0, mrrSum: 0, evidenceSum: 0, abstainTotal: 0, abstainCorrect: 0 }
  for (const q of dataset.questions) {
    const hits = await svc.search({
      text: q.query, scopes: ['global'], topK: 5,
      ...(typeof q.asOf === 'number' ? { asOf: q.asOf } : {}),
    })
    const hitIds = hits.map((hit) => hit.record.id)
    const answerIds = (q.answerIds ?? []).map((id) => idMap.get(id) ?? id)
    const category = q.category ?? 'uncategorized'
    const entry = perCategory.get(category) ?? { questions: 0, recallAt1: 0, recallAt5: 0, mrrSum: 0, evidenceSum: 0, abstainTotal: 0, abstainCorrect: 0 }
    entry.questions += 1
    overall.questions += 1
    if (answerIds.length === 0) {
      const abstain = hits.length === 0 || (hits[0].score < ABSTAIN_SCORE)
      entry.abstainTotal += 1
      overall.abstainTotal += 1
      if (abstain) {
        entry.abstainCorrect += 1
        overall.abstainCorrect += 1
      }
    } else {
      const firstRank = hitIds.findIndex((id) => answerIds.includes(id))
      const at1 = hitIds[0] !== undefined && answerIds.includes(hitIds[0])
      const at5 = firstRank >= 0
      const mrr = firstRank >= 0 ? 1 / (firstRank + 1) : 0
      const evidence = answerIds.filter((id) => hitIds.includes(id)).length / answerIds.length
      if (at1) entry.recallAt1 += 1
      if (at5) entry.recallAt5 += 1
      entry.mrrSum += mrr
      entry.evidenceSum += evidence
      if (at1) overall.recallAt1 += 1
      if (at5) overall.recallAt5 += 1
      overall.mrrSum += mrr
      overall.evidenceSum += evidence
    }
    perCategory.set(category, entry)
  }
  const finish = (entry) => {
    const answerable = entry.questions - entry.abstainTotal
    return {
      questions: entry.questions,
      answerable,
      recallAt1: answerable > 0 ? Number((entry.recallAt1 / answerable).toFixed(4)) : null,
      recallAt5: answerable > 0 ? Number((entry.recallAt5 / answerable).toFixed(4)) : null,
      mrr: answerable > 0 ? Number((entry.mrrSum / answerable).toFixed(4)) : null,
      evidenceRecallAt5: answerable > 0 ? Number((entry.evidenceSum / answerable).toFixed(4)) : null,
      abstentionAccuracy: entry.abstainTotal > 0 ? Number((entry.abstainCorrect / entry.abstainTotal).toFixed(4)) : null,
    }
  }
  for (const [category, entry] of perCategory) report.categories[category] = finish(entry)
  report.overall = finish(overall)
  report.dataset = datasetPath !== '' ? datasetPath : 'synthetic-longmemeval-lite'
  console.log('| LongMemEval-style 长记忆评测 | 结果 |')
  console.log('| --- | --- |')
  for (const [category, metric] of Object.entries(report.categories)) {
    const extra = metric.abstentionAccuracy !== null ? ` · 拒答 ${metric.abstentionAccuracy}` : ''
    console.log(`| ${category} | R@1 ${metric.recallAt1} · R@5 ${metric.recallAt5} · MRR ${metric.mrr} · evidence@5 ${metric.evidenceRecallAt5}${extra} |`)
  }
  const o = report.overall
  console.log(`| **总体** | R@1 ${o.recallAt1} · R@5 ${o.recallAt5} · MRR ${o.mrr} · evidence@5 ${o.evidenceRecallAt5}${o.abstentionAccuracy !== null ? ` · 拒答 ${o.abstentionAccuracy}` : ''} |`)
  if (args.includes('--write')) {
    writeFileSync(baselinePath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
    console.log(`基线已写入：${baselinePath}`)
  }
  if (args.includes('--check')) {
    const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
    const failures = []
    for (const metric of ['recallAt1', 'recallAt5', 'mrr', 'evidenceRecallAt5']) {
      const before = baseline.overall?.[metric]
      const current = report.overall[metric]
      if (typeof before !== 'number' || typeof current !== 'number') continue
      if (current < before - 0.05) failures.push(`${metric}: ${current} < ${before} - 0.05`)
    }
    if (typeof baseline.overall?.abstentionAccuracy === 'number' && typeof report.overall.abstentionAccuracy === 'number'
      && report.overall.abstentionAccuracy < baseline.overall.abstentionAccuracy - 0.1)
      failures.push(`abstentionAccuracy: ${report.overall.abstentionAccuracy} < ${baseline.overall.abstentionAccuracy} - 0.1`)
    if (failures.length > 0) {
      console.error(`指标回退：\n- ${failures.join('\n- ')}`)
      process.exitCode = 1
    } else {
      console.log('基线检查通过。')
    }
  }
} finally {
  try { svc.flushSync() } catch { /* ignore */ }
  rmSync(dir, { recursive: true, force: true })
}
process.exit(process.exitCode ?? 0)
