#!/usr/bin/env node
/**
 * 记忆库自检（只读）：检查数据文件、settings、健康度、冲突、规则代码、向量服务与备份。
 * 用法：npm run doctor [-- --store /path]
 * 退出码：有 ✗（数据损坏级）→ 1；否则 0。
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { LocalMemoryService } from '../source/memory-local/src/index.ts'
import { LEDGER_ANCHOR_FILE_NAME, verifyLedger } from '../source/memory-local/src/ledger.ts'
import { PanelAuditLog } from '../source/memory-local/src/panel-audit.ts'

const args = process.argv.slice(2)
const storeIndex = args.indexOf('--store')
const storeDir = storeIndex >= 0 && args[storeIndex + 1]
  ? args[storeIndex + 1]
  : (process.env.DSH_MEMORY_STORE || join(homedir(), '.dsh-memory'))

const checks = []
const add = (level, name, detail, hint) => checks.push({ level, name, detail, ...(hint ? { hint } : {}) })
const pct = (value) => `${(Number(value) * 100).toFixed(1)}%`

// 数据文件检查直接读盘，不依赖服务加载。
let malformed = 0
let malformedSamples = []
let recordLines = 0
let scopeFiles = 0
const projectsDir = join(storeDir, 'projects')
if (!existsSync(storeDir)) {
  add('fail', '记忆库目录', `不存在：${storeDir}`, '确认 storeDir 配置；首次使用会创建。')
} else {
  add('ok', '记忆库目录', storeDir)
  // 作用域文件只有两处：global.jsonl 在库根目录，其余作用域在 projects/ 下。
  // 根目录还有 approvals.jsonl 等**其它格式**的旁路日志，不能按记忆记录校验。
  const scopeFilesOnDisk = []
  if (existsSync(join(storeDir, 'global.jsonl'))) scopeFilesOnDisk.push(join(storeDir, 'global.jsonl'))
  if (existsSync(projectsDir)) {
    for (const file of readdirSync(projectsDir)) {
      if (file.endsWith('.jsonl')) scopeFilesOnDisk.push(join(projectsDir, file))
    }
  }
  for (const path of scopeFilesOnDisk) {
    const file = path.slice(path.lastIndexOf('/') + 1)
    scopeFiles += 1
    let text = ''
    try { text = readFileSync(path, 'utf8') } catch { add('fail', '数据文件读取', `读不了 ${path}`); continue }
    let lineNo = 0
    for (const line of text.split('\n')) {
      lineNo += 1
      const trimmed = line.trim()
      if (!trimmed) continue
      recordLines += 1
      try {
        const rec = JSON.parse(trimmed)
        if (!rec || typeof rec.id !== 'string' || typeof rec.content !== 'string' || typeof rec.scope !== 'string') throw new Error('bad shape')
      } catch {
        malformed += 1
        if (malformedSamples.length < 3) malformedSamples.push(`${file}:${lineNo}`)
      }
    }
  }
  add(malformed === 0 ? 'ok' : 'fail', 'JSONL 完整性',
    malformed === 0 ? `${scopeFiles} 个作用域文件 / ${recordLines} 行记录，全部可解析` : `${malformed} 行损坏（${malformedSamples.join('、')}）`,
    malformed === 0 ? undefined : '损坏行会被加载器跳过；建议备份后手工修复或让维护任务重写。')
  if (scopeFiles === 0) add('warn', '作用域数据', '库里还没有任何 JSONL 记录（空库或尚未初始化）')
  // 备份超过保留上限只提示，不自动删。
  const backupDir = join(storeDir, 'backups')
  const backups = existsSync(backupDir) ? readdirSync(backupDir).filter((f) => f.endsWith('.jsonl.gz')) : []
  add(backups.length <= 20 ? 'ok' : 'warn', '备份',
    backups.length === 0 ? '暂无备份（面板「维护 → 立即备份」可创建）' : `${backups.length} 个本地备份`,
    backups.length <= 20 ? undefined : '备份超过 20 份：备份为纯手动策略，插件不会自动创建/删除；可手动清理 backups/ 或显式调用 pruneBackups。')
  try {
  // 写入账本只读校验哈希链，不修复、不阻断；断链 = 记忆文件可能在外部被改过。
  try {
    const ledger = verifyLedger(join(storeDir, 'ledger.jsonl'), join(storeDir, LEDGER_ANCHOR_FILE_NAME))
    if (ledger.entries === 0) add('ok', '写入账本', '尚无账本（0.110.0 起自动生成）')
    else if (ledger.ok) add('ok', '写入账本', `${ledger.entries} 条，哈希链完整`)
    else add('warn', '写入账本', `哈希链不完整：${ledger.error}`, '记忆文件可能在外部被改动过；如确认无误可删除 ledger.jsonl 重新开始。')
  } catch (error) {
    add('warn', '写入账本', `无法校验：${error instanceof Error ? error.message : String(error)}`)
  }
  try {
    const auditLog = new PanelAuditLog(storeDir)
    const audit = auditLog.verify()
    const anchor = auditLog.verifyAnchor()
    if (audit !== undefined && audit.ok && !anchor.ok)
        audit.ok = false
    if (audit !== undefined && anchor.error !== undefined)
        audit.error = anchor.error
    if (audit === undefined) add('ok', '面板审计', '当前 provider 未提供审计链接口')
    else if (audit.entries === 0) add('ok', '面板审计', '尚无可校验条目')
    else if (audit.ok) add('ok', '面板审计', `${audit.entries} 条，哈希链完整${audit.legacy > 0 ? `（另有 ${audit.legacy} 条旧格式）` : ''}`)
    else add('fail', '面板审计', `哈希链不完整：${audit.error}`, '面板写操作可能被外部改动过，请保留证据并人工核查。')
  } catch (error) {
    add('warn', '面板审计', `无法校验：${error instanceof Error ? error.message : String(error)}`)
  }

  const approvalsLog = join(storeDir, 'approvals.jsonl')
    if (existsSync(approvalsLog)) {
      const bytes = statSync(approvalsLog).size
      add(bytes <= 5 * 1024 * 1024 ? 'ok' : 'warn', '审批日志',
        `${(bytes / 1024).toFixed(0)} KB`,
        bytes <= 5 * 1024 * 1024 ? undefined : '超过 5MB：下次审批写入会自动轮转保留最近 2000 行。')
    }
  } catch { /* 读不到不影响其它检查 */ }
  const settingsPath = join(storeDir, 'settings.json')
  if (!existsSync(settingsPath)) {
    // 全新库没有 settings.json 是正常状态（= 全部默认值），不算问题。
    add('ok', 'settings.json', '不存在（全部使用默认设置）')
  } else {
    try {
      const settings = JSON.parse(readFileSync(settingsPath, 'utf8'))
      const missing = []
      if (settings.impression?.dynamic === undefined) missing.push('impression.dynamic')
      if (settings.graph === undefined) missing.push('graph')
      add(missing.length === 0 ? 'ok' : 'warn', 'settings.json',
        missing.length === 0 ? '可解析，新设置键齐全' : `缺少 ${missing.join(' / ')}（默认值仍在生效）`,
        missing.length === 0 ? undefined : '在面板「设置」里改动一次即可落盘；不影响功能。')
    } catch (error) {
      add('fail', 'settings.json', `解析失败：${error instanceof Error ? error.message : String(error)}`, '备份后删除该文件可回到默认设置。')
    }
  }
}

// 服务层检查只读；禁用向量自举避免副作用。
try {
  const svc = new LocalMemoryService({
    storeDir,
    scopes: { global: true, project: true, session: true, custom: true },
    retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
  })
  try {
    const stats = svc.scopeStats()
    const records = stats.reduce((sum, item) => sum + item.records, 0)
    const candidates = svc.candidateRecords().length
    const pending = stats.reduce((sum, item) => sum + item.pendingEmbeds, 0)
    add(pending === 0 ? 'ok' : 'warn', '记录与向量', `${records} 条记录（含 ${candidates} 条待确认候选） / ${stats.length} 个作用域 / ${pending} 条待嵌入`,
      pending === 0 ? undefined : '向量服务恢复后会自动回填；纯词法模式可忽略。')
    add('ok', '待确认候选', `${candidates} 条候选不参与检索与健康度`)
    const health = svc.healthReport()
    add(health.score >= 80 ? 'ok' : health.score >= 60 ? 'warn' : 'fail', '健康度',
      `${health.score}/100（活跃 ${health.live} · 历史版本 ${health.superseded} · 休眠 ${health.dormant} · 失效 ${health.invalid} · 软删 ${health.tombstoned} · 冲突 ${health.conflicted} · 隔离 ${health.quarantined}）`,
      health.score >= 80 ? undefined : '看面板「服务 → 记忆健康」与冲突中心定位原因。')
    if (health.duplicateSampled > 0) add('ok', '重复率', `${pct(health.duplicateRate)}（抽样 ${health.duplicateSampled} 个锚点）`)
    const conflicts = svc.listConflicts()
    add(conflicts.length === 0 ? 'ok' : 'warn', '冲突中心', conflicts.length === 0 ? '没有待裁决冲突' : `${conflicts.length} 条带冲突标记`,
      conflicts.length === 0 ? undefined : '面板「关系分析 → 冲突中心」可自动/逐条裁决。')
    const hooks = svc.listHooks()
    const settings = svc.hookSettings()
    const pendingHooks = hooks.filter((hook) => svc.hookPendingApproval(hook.id)).length
    add(pendingHooks === 0 ? 'ok' : 'warn', '规则代码',
      `钩子 ${hooks.length} 个（${settings.enabled ? '启用' : '停用'}）${pendingHooks > 0 ? `，${pendingHooks} 个待审批` : ''}`,
      pendingHooks === 0 ? undefined : '面板「规则代码」逐行审查后批准；未批准不会执行。')
  } finally {
    try { svc.flushSync() } catch { /* 只读体检，flush 失败不影响结论 */ }
  }
} catch (error) {
  add('fail', '服务层', `初始化失败：${error instanceof Error ? error.message : String(error)}`)
}

// 向量服务可达性只提示，不计失败。
try {
  const response = await fetch('http://127.0.0.1:8078/health', { signal: AbortSignal.timeout(1500) })
  const body = await response.json()
  add('ok', '向量服务', `127.0.0.1:8078 → ${body.status ?? response.status}`)
} catch {
  add('warn', '向量服务', '127.0.0.1:8078 不可达（纯词法模式仍可用）', '面板「服务 → 向量服务」可安装/启动。')
}

const icon = { ok: '✓', warn: '⚠', fail: '✗' }
console.log(`\nDSH 记忆系统 · 自检（${storeDir}）\n`)
for (const check of checks) {
  console.log(`${icon[check.level]} ${check.name}：${check.detail}`)
  if (check.hint) console.log(`   ↳ ${check.hint}`)
}
const fails = checks.filter((check) => check.level === 'fail').length
const warns = checks.filter((check) => check.level === 'warn').length
console.log(`\n结论：${fails > 0 ? 'FAIL' : warns > 0 ? 'WARN' : 'PASS'}（${checks.length - fails - warns} ok / ${warns} warn / ${fails} fail）\n`)
process.exit(fails > 0 ? 1 : 0)
