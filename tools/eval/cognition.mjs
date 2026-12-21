#!/usr/bin/env node
/**
 * 认知基准：干扰回忆、延迟回忆、冲突消解、时间有效期、候选隔离、前瞻记忆。
 * 用 LocalMemoryService 跑真实检索/存储路径（向量关闭，固定数据），离线可复现。
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LocalMemoryService } from '../../source/memory-local/src/index.ts'
import { runExtraction } from '../../source/memory-inject/src/extract.ts'
import { runReplay } from '../../source/memory-inject/src/replay.ts'
import { runInduction } from '../../source/memory-inject/src/induction.ts'
import { evaluateTuningOutcome } from '../../source/memory-local/src/cognitive/metacognition.ts'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const args = process.argv.slice(2)
const has = (name) => args.includes(name)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const baselinePath = flag('--baseline', join(ROOT, 'tools/eval/cognition-baseline.json'))
const writePath = flag('--write', undefined)
const tolerance = Number(flag('--tolerance', '0.05'))
const DAY = 86400000

async function withService(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-cognition-'))
  const svc = new LocalMemoryService({
    storeDir: dir,
    scopes: { global: true },
    retrieval: { vector: { enabled: false }, activationField: !has('--no-activation') },
    cognitive: { arbiter: { enabled: false } },
  })
  try {
    return await fn(svc)
  }
  finally {
    try { svc.flushSync() } catch { /* ignore */ }
    rmSync(dir, { recursive: true, force: true })
  }
}
const rankOf = (hits, id) => {
  const index = hits.findIndex((hit) => hit.record.id === id)
  return index < 0 ? null : index + 1
}
const summarizeRanks = (ranks) => {
  const total = ranks.length
  const hit1 = ranks.filter((rank) => rank === 1).length
  const hit5 = ranks.filter((rank) => rank !== null && rank <= 5).length
  const mrr = ranks.reduce((sum, rank) => sum + (rank === null ? 0 : 1 / rank), 0) / Math.max(1, total)
  return {
    queries: total,
    recallAt1: Number((hit1 / Math.max(1, total)).toFixed(4)),
    recallAt5: Number((hit5 / Math.max(1, total)).toFixed(4)),
    mrr: Number(mrr.toFixed(4)),
    ranks,
  }
}

async function interferenceScenario() {
  return withService(async (svc) => {
    const projects = ['蓝鲸', '星图', '极光', '霜叶', '青岚', '白桦', '赤霄', '玄武', '朱雀', '长庚', '启明', '天枢', '摇光', '云岫', '松涛', '竹影', '梅坞', '兰亭', '菊篱', '荷塘', '星河', '烟雨', '朝露', '暮雪']
    const targets = []
    for (const [index, project] of projects.entries()) {
      const content = `项目「${project}」的部署窗口是周五晚上九点，值班负责人是第${index + 1}组。`
      const record = await svc.save({ scope: 'global', kind: 'fact', content, importance: 0.6, tags: ['认知基准', '干扰'] })
      targets.push({ id: record.id, project })
    }
    for (let i = 0; i < 96; i += 1) {
      await svc.save({
        scope: 'global', kind: 'fact', importance: 0.6, tags: ['认知基准', '干扰'],
        content: `项目临时公告第${i + 1}号：本周进行例行维护与日志归档，部署窗口与负责人安排见值班表。`,
      })
    }
    const ranks = []
    for (const target of targets) {
      const hits = await svc.search({ text: `部署窗口 ${target.project} 值班负责人`, scopes: ['global'], topK: 5 })
      ranks.push(rankOf(hits, target.id))
    }
    return summarizeRanks(ranks)
  })
}

async function delayedRecallScenario() {
  return withService(async (svc) => {
    const target = await svc.save({
      scope: 'global', kind: 'fact', importance: 0.7, tags: ['认知基准', '延迟'],
      content: '发布窗口改到周四凌晨两点，负责人林澈，变更单号 CHG-2048。',
    })
    for (let i = 0; i < 29; i += 1) {
      await svc.save({
        scope: 'global', kind: 'fact', importance: 0.7, tags: ['认知基准', '延迟'],
        content: `发布窗口惯例记录第${i + 1}号：周四凌晨有例行发布安排，负责人与变更单见值班表。`,
      })
    }
    const now = Date.now()
    const ages = [0, 7, 30, 90]
    const byAge = {}
    const ranks = []
    for (const age of ages) {
      const hits = await svc.search({
        text: '发布窗口 周四 凌晨 负责人 变更单 CHG-2048',
        scopes: ['global'], topK: 5, asOf: now + age * DAY,
      })
      const rank = rankOf(hits, target.id)
      ranks.push(rank)
      byAge[`${age}d`] = { rank, topScore: Number((hits[0]?.score ?? 0).toFixed(4)) }
    }
    return { ...summarizeRanks(ranks), byAge }
  })
}

async function conflictScenario() {
  return withService(async (svc) => {
    const old = await svc.save({ scope: 'global', kind: 'fact', content: '服务端口是 8080。', importance: 0.7, tags: ['认知基准', '冲突'] })
    const next = await svc.save({ scope: 'global', kind: 'fact', content: '服务端口是 8443。', importance: 0.7, tags: ['认知基准', '冲突'], supersedes: old.id })
    const hits = await svc.search({ text: '服务端口', scopes: ['global'], topK: 5 })
    const ids = hits.map((hit) => hit.record.id)
    return { correct: ids[0] === next.id && !ids.includes(old.id) ? 1 : 0, topId: ids[0] ?? null, expectedId: next.id }
  })
}

async function temporalScenario() {
  return withService(async (svc) => {
    const now = Date.now()
    const expiring = await svc.save({
      scope: 'global', kind: 'fact', content: '限时活动报名截止周五，过期自动失效。', importance: 0.7,
      tags: ['认知基准', '时间'], expiresAt: now + 1000,
    })
    const before = await svc.search({ text: '限时活动 报名截止', scopes: ['global'], topK: 5, asOf: now + 500 })
    const after = await svc.search({ text: '限时活动 报名截止', scopes: ['global'], topK: 5, asOf: now + 1500 })
    const correct = (before.some((hit) => hit.record.id === expiring.id) ? 1 : 0) + (after.some((hit) => hit.record.id === expiring.id) ? 0 : 1)
    return { correct, checks: 2 }
  })
}

async function candidateScenario() {
  return withService(async (svc) => {
    const cand = await svc.save({ scope: 'global', kind: 'fact', content: '候选记忆：新版本代号是青岚。', importance: 0.6, candidate: true, tags: ['认知基准', '候选'] })
    const before = await svc.search({ text: '新版本代号 青岚', scopes: ['global'], topK: 5 })
    svc.approveCandidate(cand.id)
    const after = await svc.search({ text: '新版本代号 青岚', scopes: ['global'], topK: 5 })
    const correct = (before.some((hit) => hit.record.id === cand.id) ? 0 : 1) + (after.some((hit) => hit.record.id === cand.id) ? 1 : 0)
    return { correct, checks: 2 }
  })
}

async function prospectiveScenario() {
  return withService(async (svc) => {
    const now = Date.now()
    const due = await svc.save({ scope: 'global', kind: 'todo', content: '明天上午九点前提交发布复盘。', importance: 0.8, dueAt: now + 3600000, tags: ['认知基准', '前瞻'] })
    await svc.save({ scope: 'global', kind: 'todo', content: '很久以后才需要处理的事项。', importance: 0.6, dueAt: now + 30 * DAY, tags: ['认知基准', '前瞻'] })
    const dueNow = svc.prospectiveRecords({ now, horizonMs: 3 * DAY, scopes: ['global'] })
    const ids = dueNow.map((record) => record.id)
    return { correct: ids.includes(due.id) && dueNow.length === 1 ? 1 : 0, checks: 1, dueCount: dueNow.length }
  })
}
async function paraphraseScenario() {
  return withService(async (svc) => {
    const pairs = [
      {
        content: '每次发版都在周五晚上九点进行，值班负责人是陈默。',
        query: '周末前最后一个工作日天黑后要上线，谁盯着？',
      },
      {
        content: '项目代号蓝鲸使用 PostgreSQL 作为主数据库。',
        query: '那个蓝色大鲸鱼系统的底层存储选型是什么？',
      },
      {
        content: '报销流程：先填单，再由部门主管审批，最后财务打款。',
        query: '公司怎么走报销审批和打款？',
      },
      {
        content: '用户偏好中文回答，不喜欢收到多余的下一步提示。',
        query: '跟这个人交流有什么习惯要注意？',
      },
      {
        content: 'bge-m3 是本地嵌入模型，向量维度是 1024。',
        query: '离线算语义向量用的是哪个模型、多少维？',
      },
      {
        content: '候选记忆默认不参与检索，批准之后才会生效。',
        query: '没确认的记忆能不能被想起来？',
      },
    ]
    for (let i = 0; i < 24; i += 1) {
      await svc.save({
        scope: 'global', kind: 'fact', importance: 0.4, tags: ['认知基准', '改写'],
        content: `库存盘点记录第${i + 1}号：本周仓库货架与出入库台账已完成核对。`,
      })
    }
    const targets = []
    for (const pair of pairs) {
      const record = await svc.save({ scope: 'global', kind: 'fact', importance: 0.6, tags: ['认知基准', '改写'], content: pair.content })
      targets.push({ record, query: pair.query })
    }
    const ranks = []
    for (const target of targets) {
      const hits = await svc.search({ text: target.query, scopes: ['global'], topK: 5 })
      ranks.push(rankOf(hits, target.record.id))
    }
    return summarizeRanks(ranks)
  })
}

async function metaFeedbackScenario() {
  return withService(async (svc) => {
    for (let i = 0; i < 4; i += 1) {
      const rejected = await svc.save({ scope: 'global', kind: 'fact', content: `被拒样本 ${i}`, candidate: true, confidence: 0.9, trust: 'inferred' })
      svc.rejectCandidate(rejected.id)
    }
    const low = await svc.save({ scope: 'global', kind: 'fact', content: '元认知反哺 低可靠来源', confidence: 0.9, trust: 'inferred' })
    const high = await svc.save({ scope: 'global', kind: 'fact', content: '元认知反哺 高可靠来源', confidence: 0.9, trust: 'user' })
    const hits = await svc.search({ text: '元认知反哺 可靠来源', scopes: ['global'], topK: 5 })
    const lowHit = hits.find((hit) => hit.record.id === low.id)
    const highHit = hits.find((hit) => hit.record.id === high.id)
    const correct = lowHit !== undefined && highHit !== undefined
      && (lowHit.activation?.confidence ?? 1) < (highHit.activation?.confidence ?? 1)
      && (lowHit.activation?.confidenceFactor ?? 1) < (highHit.activation?.confidenceFactor ?? 1) ? 1 : 0
    return { correct, checks: 1 }
  })
}

async function autoStructureScenario() {
  return withService(async (svc) => {
    const result = await runExtraction({
      cfg: { enabled: true, scope: 'global', maxItems: 3, minChars: 10, maxPerDay: 20 },
      transcript: [{ role: 'user', text: '记住：周日发布事故，先 redis 超时后回滚完成。' }],
      defaultSelection: () => ({ provider: 'p', model: 'm' }),
      stream: () => (async function* () {
        yield { type: 'text-delta', text: '[{"content":"发布事故：redis 超时","kind":"fact","episodeId":"ep-auto","eventAt":"2026-12-20T10:00:00+08:00"},{"content":"发布事故：回滚完成","kind":"fact","episodeId":"ep-auto","eventAt":"2026-12-20T10:20:00+08:00"}]' }
      })(),
      save: (input) => svc.save(input),
    })
    const timeline = svc.eventTimeline({ episodeId: 'ep-auto' })
    const correct = result.status === 'saved' && timeline.length === 2
      && timeline[0].eventAt === Date.parse('2026-12-20T10:00:00+08:00')
      && timeline[1].eventAt === Date.parse('2026-12-20T10:20:00+08:00')
      && svc.eventGraph().episodes.some((episode) => episode.id === 'ep-auto' && episode.factIds.length === 2) ? 1 : 0
    return { correct, checks: 1 }
  })
}

async function analogyScenario() {
  return withService(async (svc) => {
    const a = await svc.save({ scope: 'global', kind: 'fact', content: '星图项目 redis 故障复盘', episodeId: 'ep-a', tags: ['发布', '部署'] })
    const b = await svc.save({ scope: 'global', kind: 'fact', content: '值班负责人陈默 联系方式见值班表', episodeId: 'ep-b', tags: ['发布', '回滚'] })
    const c = await svc.save({ scope: 'global', kind: 'fact', content: '完全无关的库存盘点', episodeId: 'ep-c', tags: ['库存'] })
    const hits = await svc.search({ text: 'redis 故障复盘', scopes: ['global'], topK: 5 })
    const correct = hits.some((hit) => hit.record.id === a.id)
      && hits.some((hit) => hit.record.id === b.id)
      && !hits.some((hit) => hit.record.id === c.id) ? 1 : 0
    return { correct, checks: 1 }
  })
}
async function inductionScenario() {
  const saves = []
  await runInduction({
    cfg: { enabled: true, intervalHours: 24, minEpisodes: 3, maxItems: 2 },
    records: [
      { id: 'p-a1', episodeId: 'ep-a', kind: 'procedure', tags: ['部署', '发布'], content: '周五晚部署' },
      { id: 'p-b1', episodeId: 'ep-b', kind: 'procedure', tags: ['部署', '发布'], content: '周五晚部署' },
      { id: 'p-c1', episodeId: 'ep-c', kind: 'procedure', tags: ['部署', '发布'], content: '周五晚部署' },
    ],
    scope: 'global',
    defaultSelection: () => ({ provider: 'p', model: 'm' }),
    stream: () => (async function* () {
      yield { type: 'text-delta', text: '[{"content":"部署类任务：先跑全量测试再发布","kind":"rule","derivedFrom":["p-a1","p-b1","p-c1"],"confidence":0.85}]' }
    })(),
    save: async (input) => {
      saves.push(input)
      return { id: `i${saves.length}` }
    },
  })
  const record = saves[0]
  const correct = saves.length === 1 && record.candidate === true && record.kind === 'rule'
    && record.tags.includes('induction') && record.derivedFrom.length === 3 ? 1 : 0
  return { correct, checks: 1 }
}

async function eventGraphScenario() {
  return withService(async (svc) => {
    const a = await svc.save({ scope: 'global', kind: 'fact', content: '事件图谱-星图使用 redis 缓存', episodeId: 'ep', eventAt: 1000 })
    const b = await svc.save({ scope: 'global', kind: 'fact', content: '事件图谱-值班负责人陈默', episodeId: 'ep', eventAt: 2000 })
    const now = Date.now()
    const future = await svc.save({ scope: 'global', kind: 'fact', content: '事件图谱-未来生效规则', validFrom: now + 5000 })
    const hits = await svc.search({ text: 'redis 缓存', scopes: ['global'], topK: 5 })
    const before = await svc.search({ text: '未来生效规则', scopes: ['global'], topK: 5, asOf: now + 1000 })
    const active = await svc.search({ text: '未来生效规则', scopes: ['global'], topK: 5, asOf: now + 6000 })
    const timeline = svc.eventTimeline({ episodeId: 'ep' }).map((fact) => fact.id)
    const correct = hits.some((hit) => hit.record.id === a.id)
      && hits.some((hit) => hit.record.id === b.id)
      && !before.some((hit) => hit.record.id === future.id)
      && active.some((hit) => hit.record.id === future.id)
      && timeline.length === 2 ? 1 : 0
    return { correct, checks: 1 }
  })
}

async function metacognitionScenario() {
  return withService(async (svc) => {
    const a = await svc.save({ scope: 'global', kind: 'fact', content: '元认知-批准样本', candidate: true, confidence: 0.9, trust: 'inferred' })
    const b = await svc.save({ scope: 'global', kind: 'fact', content: '元认知-拒绝样本', candidate: true, confidence: 0.2, trust: 'user' })
    svc.approveCandidate(a.id)
    svc.rejectCandidate(b.id)
    const report = svc.metacognitionReport()
    const rollback = evaluateTuningOutcome({ healthScore: 0.8 }, { healthScore: 0.6 }).rollback
    const correct = report.samples === 2 && report.accuracy === 0.5 && report.brier > 0 && rollback ? 1 : 0
    return { correct, checks: 1, samples: report.samples }
  })
}

async function replayScenario() {
  const saves = []
  await runReplay({
    cfg: { enabled: true, intervalHours: 24, maxItems: 3, batchSize: 8 },
    records: [
      { id: 'rec-a', content: '发布窗口是周五晚上九点。', kind: 'fact', importance: 0.7, createdAt: Date.now() },
      { id: 'rec-b', content: '发布前要跑全量测试。', kind: 'procedure', importance: 0.8, createdAt: Date.now() },
    ],
    defaultSelection: () => ({ provider: 'p', model: 'm' }),
    stream: () => (async function* () {
      yield { type: 'text-delta', text: '[{"content":"发布流程候选","kind":"procedure","derivedFrom":["rec-a","rec-b"],"confidence":0.8}]' }
    })(),
    save: async (input) => {
      saves.push(input)
      return { id: `r${saves.length}` }
    },
  })
  const record = saves[0]
  const correct = saves.length === 1 && record.candidate === true && Array.isArray(record.derivedFrom) && record.derivedFrom.length === 2 && record.tags.includes('replay') ? 1 : 0
  return { correct, checks: 1, saved: saves.length }
}

async function surpriseGateScenario() {
  const saves = []
  const result = await runExtraction({
    cfg: { enabled: true, scope: 'global', maxItems: 5, minChars: 1, maxPerDay: 5 },
    transcript: [{ role: 'user', text: '记住：已知事实保持原样，全新事实是本周要完成可靠性重构。' }],
    defaultSelection: () => ({ provider: 'p', model: 'm' }),
    probe: async ({ content }) => ({ maxSimilarity: content.includes('已知') ? 0.95 : 0.1 }),
    stream: () => (async function* () {
      yield { type: 'text-delta', text: '[{"content":"已知事实","confidence":0.9},{"content":"全新事实 可靠性重构","confidence":0.8,"evidence":"用户说"}]' }
    })(),
    save: async (input) => {
      saves.push(input)
      return { id: `s${saves.length}` }
    },
  })
  const correct = saves.length === 1 && String(saves[0].content).includes('全新事实') && saves[0].evidence === '用户说' ? 1 : 0
  return { correct, checks: 1, status: result.status, saved: saves.length }
}

async function associativePlasticityScenario() {
  return withService(async (svc) => {
    const a = await svc.save({ scope: 'global', kind: 'fact', content: '周一 星图 项目 使用 redis 缓存' })
    const b = await svc.save({ scope: 'global', kind: 'fact', content: '周一 值班负责人 陈默 联系方式见值班表' })
    const before = await svc.search({ text: '星图 redis', scopes: ['global'], topK: 5 })
    for (let i = 0; i < 3; i += 1)
      await svc.search({ text: '周一', scopes: ['global'], topK: 2 })
    const after = await svc.search({ text: '星图 redis', scopes: ['global'], topK: 5 })
    const beforeHidden = !before.some((hit) => hit.record.id === b.id)
    const afterFound = after.some((hit) => hit.record.id === a.id) && after.some((hit) => hit.record.id === b.id)
    return { correct: (beforeHidden ? 1 : 0) + (afterFound ? 1 : 0), checks: 2 }
  })
}

const report = {
  name: 'cognition-v1',
  generatedAt: new Date().toISOString(),
  scenarios: {
    interference: await interferenceScenario(),
    delayedRecall: await delayedRecallScenario(),
    conflictResolution: await conflictScenario(),
    temporalValidity: await temporalScenario(),
    candidateIsolation: await candidateScenario(),
    prospectiveMemory: await prospectiveScenario(),
    paraphrase: await paraphraseScenario(),
    associativePlasticity: await associativePlasticityScenario(),
    surpriseGate: await surpriseGateScenario(),
    replay: await replayScenario(),
    metacognition: await metacognitionScenario(),
    eventGraph: await eventGraphScenario(),
    analogy: await analogyScenario(),
    induction: await inductionScenario(),
    autoStructure: await autoStructureScenario(),
    metaFeedback: await metaFeedbackScenario(),
  },
}
report.metrics = {
  interferenceRecallAt5: report.scenarios.interference.recallAt5,
  delayedRecallAt5: report.scenarios.delayedRecall.recallAt5,
  delayedRecallMrr: report.scenarios.delayedRecall.mrr,
  conflictAccuracy: report.scenarios.conflictResolution.correct,
  temporalAccuracy: Number((report.scenarios.temporalValidity.correct / report.scenarios.temporalValidity.checks).toFixed(4)),
  candidateAccuracy: Number((report.scenarios.candidateIsolation.correct / report.scenarios.candidateIsolation.checks).toFixed(4)),
  prospectiveAccuracy: Number((report.scenarios.prospectiveMemory.correct / report.scenarios.prospectiveMemory.checks).toFixed(4)),
  paraphraseRecallAt5: report.scenarios.paraphrase.recallAt5,
  associativePlasticityAccuracy: Number((report.scenarios.associativePlasticity.correct / report.scenarios.associativePlasticity.checks).toFixed(4)),
  surpriseGateAccuracy: Number((report.scenarios.surpriseGate.correct / report.scenarios.surpriseGate.checks).toFixed(4)),
  replayProposalAccuracy: Number((report.scenarios.replay.correct / report.scenarios.replay.checks).toFixed(4)),
  metacognitionAccuracy: Number((report.scenarios.metacognition.correct / report.scenarios.metacognition.checks).toFixed(4)),
  eventGraphAccuracy: Number((report.scenarios.eventGraph.correct / report.scenarios.eventGraph.checks).toFixed(4)),
  analogyAccuracy: Number((report.scenarios.analogy.correct / report.scenarios.analogy.checks).toFixed(4)),
  inductionAccuracy: Number((report.scenarios.induction.correct / report.scenarios.induction.checks).toFixed(4)),
  autoStructureAccuracy: Number((report.scenarios.autoStructure.correct / report.scenarios.autoStructure.checks).toFixed(4)),
  metaFeedbackAccuracy: Number((report.scenarios.metaFeedback.correct / report.scenarios.metaFeedback.checks).toFixed(4)),
}

const lines = [
  '# 认知基准 v1',
  '',
  '| 场景 | 指标 | 结果 |',
  '| --- | --- | --- |',
  `| 干扰回忆 | recall@1 / recall@5 / MRR | ${report.scenarios.interference.recallAt1} / ${report.scenarios.interference.recallAt5} / ${report.scenarios.interference.mrr} |`,
  `| 延迟回忆 | recall@5（0/7/30/90 天） | ${report.scenarios.delayedRecall.recallAt5}（${Object.entries(report.scenarios.delayedRecall.byAge).map(([age, entry]) => `${age}:${entry.rank ?? 'miss'}`).join(' ')}） |`,
  `| 冲突消解 | 最新事实优先、旧事实退役 | ${report.scenarios.conflictResolution.correct ? '对' : '错'} |`,
  `| 时间有效期 | 过期前可见 / 过期后隐藏 | ${report.scenarios.temporalValidity.correct}/${report.scenarios.temporalValidity.checks} |`,
  `| 候选隔离 | 候选不检索 / 批准后检索 | ${report.scenarios.candidateIsolation.correct}/${report.scenarios.candidateIsolation.checks} |`,
  `| 前瞻记忆 | 到期待办进入时间窗 / 远期不进入 | ${report.scenarios.prospectiveMemory.correct}/${report.scenarios.prospectiveMemory.checks} |`,
  `| 语义改写 | recall@1 / recall@5 / MRR | ${report.scenarios.paraphrase.recallAt1} / ${report.scenarios.paraphrase.recallAt5} / ${report.scenarios.paraphrase.mrr} |`,
  `| 联想可塑性 | 学习前不联想 / 共激活后按联想召回 | ${report.scenarios.associativePlasticity.correct}/${report.scenarios.associativePlasticity.checks} |`,
  `| 惊奇门控 | 已知内容被过滤 / 新颖内容保存并带证据置信 | ${report.scenarios.surpriseGate.correct}/${report.scenarios.surpriseGate.checks} |`,
  `| 回放巩固 | 提案保存为候选并带 derivedFrom/replay 标签 | ${report.scenarios.replay.correct}/${report.scenarios.replay.checks} |`,
  `| 元认知 | 候选审批形成校准样本 / 健康分下降触发回滚判定 | ${report.scenarios.metacognition.correct}/${report.scenarios.metacognition.checks} |`,
  `| 事件图谱 | 同 episode 联想补召回 / validFrom 生效边界 | ${report.scenarios.eventGraph.correct}/${report.scenarios.eventGraph.checks} |`,
  `| 类比检索 | 同标签/类型 episode 跨情景补召回 | ${report.scenarios.analogy.correct}/${report.scenarios.analogy.checks} |`,
  `| 重复经历归纳 | 重复 episode 聚类 → 规则候选带 derivedFrom/induction 标签 | ${report.scenarios.induction.correct}/${report.scenarios.induction.checks} |`,
  `| 自动结构化抽取 | 抽取自动带 episodeId/eventAt → 事件图谱时间线可查 | ${report.scenarios.autoStructure.correct}/${report.scenarios.autoStructure.checks} |`,
  `| 元认知反哺 | 低可靠来源的激活场 confidence 因子降权 | ${report.scenarios.metaFeedback.correct}/${report.scenarios.metaFeedback.checks} |`,
  '',
]
if (writePath !== undefined) {
  mkdirSync(dirname(writePath), { recursive: true })
  writeFileSync(writePath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  lines.push(`报告已写入：${writePath}`, '')
}
console.log(lines.join('\n'))

let failed = false
if (has('--check')) {
  if (!existsSync(baselinePath)) {
    console.error(`基线不存在：${baselinePath}`)
    failed = true
  }
  else {
    const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'))
    for (const [key, value] of Object.entries(baseline.metrics ?? {})) {
      const current = report.metrics[key]
      const floor = Number((Number(value) - tolerance).toFixed(4))
      if (typeof current !== 'number' || current < floor) {
        console.error(`指标回退：${key} 当前 ${current}，基线 ${value}，下限 ${floor}`)
        failed = true
      }
    }
  }
}
process.exit(failed ? 1 : 0)
