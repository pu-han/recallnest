#!/usr/bin/env node
/**
 * 全功能验收：全量测试 → 单包构建 → 安装验证 → 面板 API 冒烟 → 三档能力矩阵 → 向量后端实测 → 真实向量检索基线 → 双过程 A/B 门禁。
 * 用临时目录，不碰真实记忆库、不下载东西；任一失败退出码非 0。
 * 用法：npm run verify:all
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const OUT = join(ROOT, '.verify-run')

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
const results = []
function report(id, label, status, detail) {
  results.push({ id, label, status, detail })
  console.log(`${status === 'PASS' ? '✓' : status === 'SKIP' ? '·' : '✗'} ${label}：${detail}`)
}
function run(args, options = {}) {
  return spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: options.timeoutMs ?? 600_000, ...options })
}

function collectTests() {
  const files = []
  const sourceDir = join(ROOT, 'source')
  for (const pkgDir of readdirSync(sourceDir)) {
    const testDir = join(sourceDir, pkgDir, 'test')
    let entries = []
    try { entries = readdirSync(testDir) } catch { continue }
    for (const entry of entries) {
      if (entry.endsWith('.test.ts')) files.push(join(testDir, entry))
    }
  }
  return files
}

function stepTests() {
  const files = collectTests()
  if (files.length === 0) {
    report('tests', '单元 / 集成测试', 'FAIL', '没有找到任何 *.test.ts')
    return false
  }
  console.log(`… 运行 ${files.length} 个测试文件`)
  const startedAt = Date.now()
  const result = run(['--experimental-strip-types', '--test', ...files], { timeoutMs: 900_000 })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  const tests = /ℹ tests (\d+)/u.exec(output)?.[1]
  const pass = /ℹ pass (\d+)/u.exec(output)?.[1]
  const fail = /ℹ fail (\d+)/u.exec(output)?.[1]
  const seconds = Math.round((Date.now() - startedAt) / 1000)
  const ok = result.status === 0 && (fail === '0' || fail === undefined)
  report('tests', '单元 / 集成测试', ok ? 'PASS' : 'FAIL',
    `${tests ?? '?'} 例 / ${pass ?? '?'} pass / ${fail ?? '?'} fail（${seconds}s）`)
  if (!ok) {
    const failing = output.split('\n').filter((line) => line.startsWith('✖') || line.includes('not ok')).slice(0, 15)
    if (failing.length > 0) console.log(failing.join('\n'))
    // 完整输出落盘：偶发失败需要能回看断言与用例名，而不是只看到一行汇总。
    const logPath = join(ROOT, '.verify-last-tests.log')
    try { writeFileSync(logPath, output, 'utf8'); console.log(`完整测试输出：${logPath}`) } catch { /* 写不了日志不影响验收结论 */ }
  }
  return ok
}

function stepBuild() {
  rmSync(OUT, { recursive: true, force: true })
  const result = run(['tools/build-single-package.mjs', '--scope', pkg.name.split('/')[0], '--version', pkg.version, '--out', OUT, '--no-place'], { timeoutMs: 600_000 })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  const ok = result.status === 0 && output.includes('BUILD OK')
  const line = /built ([^:]+): (\d+) files, ([^\n]+) ->/u.exec(output)
  report('build', '单包构建', ok ? 'PASS' : 'FAIL', line === null ? (ok ? 'BUILD OK' : output.trim().split('\n').slice(-3).join(' / ')) : `${line[2]} 文件 / ${line[3].trim()}`)
  return ok
}

function stepTierEval() {
  const result = run(['--experimental-strip-types', 'tools/eval/tier-matrix.mjs', '--check', '--quiet'], { timeoutMs: 180_000 })
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
  const ok = result.status === 0
  report('tier-matrix', '三档对照评测矩阵', ok ? 'PASS' : 'FAIL',
    ok ? 'minimal / local / full 模式、零调用边界与质量基线通过' : output.trim().split('\n').slice(-4).join(' / '))
  return ok
}

/**
 * 只看源码会漏掉安装后才暴露的问题：图标超限、files 白名单缺文件、exports 指向未打包文件。
 */
function stepInstall() {
  const result = run(['tools/verify-packed-install.mjs', '--package', OUT], { timeoutMs: 300_000 })
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  const ok = result.status === 0
  const failed = output.split('\n').filter((line) => line.startsWith('✗'))
  report('install', '打包产物安装验证', ok ? 'PASS' : 'FAIL', ok
    ? output.trim().split('\n').slice(-1)[0] ?? '安装形态可加载'
    : failed[0] ?? output.trim().split('\n').slice(-3).join(' / '))
  return ok
}

async function stepPanelSmoke() {
  const lib = join(OUT, 'lib')
  let handleRequest
  let LocalMemoryService
  try {
    ;({ handleRequest } = await import(`file://${join(lib, 'panel.js')}`))
    ;({ LocalMemoryService } = await import(`file://${join(lib, 'provider/index.js')}`))
  } catch (error) {
    report('panel', '面板 API 冒烟', 'FAIL', `产物无法加载：${error?.message ?? error}`)
    return false
  }
  const storeDir = mkdtempSync(join(tmpdir(), 'dsh-verify-'))
  const svc = new LocalMemoryService({ storeDir, scopes: { global: true, project: true } })
  const ctx = { get: (name) => (name === 'memory' ? svc : undefined), logger: { warn() {} } }
  const ROUTE = '/memory/api'
  const call = (method, path, body) => new Promise((resolveCall) => {
    const out = { status: null, body: null }
    const res = { writeHead(status) { out.status = status }, end(text) { try { out.body = JSON.parse(text) } catch { out.body = String(text) } } }
    const req = {
      url: ROUTE + path,
      method,
      headers: { host: '127.0.0.1:19387' },
      async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)) },
    }
    Promise.resolve(handleRequest(ctx, ROUTE, req, res)).then(() => resolveCall(out))
  })
  const checks = [
    ['GET', '/status', undefined, (v) => v != null],
    ['GET', '/records?scope=global', undefined, (v) => Array.isArray(v?.records)],
    ['POST', '/create', { scope: 'global', kind: 'fact', content: 'verify-all 冒烟样本' }, (v) => typeof (v?.id ?? v?.record?.id) === 'string'],
    ['GET', '/search?q=verify', undefined, (v) => v != null],
    ['GET', '/health', undefined, (v) => v != null],
    ['GET', '/conflicts', undefined, (v) => Array.isArray(v?.conflicts)],
    ['GET', '/backups', undefined, (v) => Array.isArray(v?.backups)],
    ['POST', '/backups', {}, (v) => typeof v?.name === 'string'],
    ['GET', '/audit', undefined, (v) => v != null],
    ['GET', '/visibility?session=verify-all', undefined, (v) => v != null],
    ['GET', '/embed/status', undefined, (v) => typeof v?.provider === 'string'],
    ['GET', '/analysis/overview', undefined, (v) => v != null],
    ['GET', '/export', undefined, (v) => v != null],
    ['GET', '/selfcheck', undefined, (v) => Array.isArray(v?.checks)],
    ['GET', '/anchor?q=verify', undefined, () => true],
    ['POST', '/provider', { provider: 'off' }, () => true],
  ]
  const failed = []
  for (const [method, path, body, verify] of checks) {
    try {
      const out = await call(method, path, body)
      if (out.status !== 200 || out.body?.ok !== true || !verify(out.body?.value)) {
        failed.push(`${method} ${path} → HTTP ${out.status} ${out.body?.error?.message ?? ''}`)
      }
    } catch (error) {
      failed.push(`${method} ${path} → 抛错 ${error?.message ?? error}`)
    }
  }
  rmSync(storeDir, { recursive: true, force: true })
  const ok = failed.length === 0
  report('panel', '面板 API 冒烟', ok ? 'PASS' : 'FAIL', ok ? `${checks.length}/${checks.length} 接口通过` : `失败 ${failed.length}：${failed.slice(0, 3).join('；')}`)
  return ok
}

async function stepVector() {
  const endpoint = process.env.DSH_MEMORY_VERIFY_ENDPOINT ?? 'http://127.0.0.1:8078/v1/embeddings'
  const healthUrl = new URL('../health', endpoint).toString()
  let healthy = false
  try {
    const res = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) })
    healthy = res.ok
  } catch { /* 没有在跑的服务 */ }
  if (!healthy) {
    const required = ['1', 'true', 'yes'].includes((process.env.DSH_MEMORY_VERIFY_REQUIRE_VECTOR ?? '').trim().toLowerCase())
    if (required) {
      report('vector', '向量后端实测', 'FAIL', `未发现运行中的服务（${healthUrl}）；DSH_MEMORY_VERIFY_REQUIRE_VECTOR 要求真实向量服务，不允许跳过`)
      return false
    }
    report('vector', '向量后端实测', 'SKIP', `未发现运行中的服务（${healthUrl}）；装了 llm 后端时可用 DSH_MEMORY_VERIFY_ENDPOINT 指定`)
    return true
  }
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ input: ['verify-all 探针'], model: 'bge-m3' }),
      signal: AbortSignal.timeout(30_000),
    })
    const body = await res.json()
    const dims = body?.data?.[0]?.embedding?.length ?? 0
    const ok = res.ok && dims > 0
    report('vector', '向量后端实测', ok ? 'PASS' : 'FAIL', ok ? `${healthUrl} · ${dims} 维` : `HTTP ${res.status}`)
    if (!ok)
      return false
  } catch (error) {
    report('vector', '向量后端实测', 'FAIL', `请求失败：${error?.message ?? error}`)
    return false
  }
  const outDir = mkdtempSync(join(tmpdir(), 'dsh-vector-eval-'))
  try {
    const result = run([
      '--experimental-strip-types', 'tools/eval/run.mjs',
      '--mode', 'live', '--no-public', '--quiet', '--check',
      '--endpoint', endpoint, '--out', outDir,
    ], { timeoutMs: 300_000 })
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`
    const ok = result.status === 0
    report('vector-semantic', '真实向量检索基线', ok ? 'PASS' : 'FAIL',
      ok ? 'live bge-m3 语义基线通过' : output.trim().split('\n').slice(-4).join(' / '))
    if (!ok)
      return false
    const dual = run([
      '--experimental-strip-types', 'tools/eval/dual-process.mjs',
      '--check', '--quiet', '--endpoint', endpoint,
    ], { timeoutMs: 300_000 })
    const dualOutput = `${dual.stdout ?? ''}${dual.stderr ?? ''}`
    const dualOk = dual.status === 0
    report('dual-process', '双过程 A/B 门禁', dualOk ? 'PASS' : 'FAIL',
      dualOk ? '快通道触发且无超容差召回损失' : dualOutput.trim().split('\n').slice(-4).join(' / '))
    return dualOk
  }
  catch (error) {
    report('vector-semantic', '真实向量检索基线', 'FAIL', `无法运行：${error?.message ?? error}`)
    return false
  }
  finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}

async function main() {
  // 验收脚本不触发自举（装包/下模型）：临时服务实例也会跑构造函数，不关掉会去下载模型。
  if ((process.env.DSH_MEMORY_AUTO_BOOTSTRAP ?? '').trim() === '') process.env.DSH_MEMORY_AUTO_BOOTSTRAP = 'off'
  console.log(`\nDSH 记忆系统 · 全功能验收（v${pkg.version}）\n`)
  // 各段分别归因：测试失败不应把面板冒烟误标成构建失败。
  const testOk = stepTests()
  const buildOk = stepBuild()
  let ok = testOk && buildOk
  if (buildOk) {
    ok = stepInstall() && ok
    const panelOk = await stepPanelSmoke()
    ok = panelOk && ok
  } else {
    report('panel', '面板 API 冒烟', 'SKIP', '构建失败，产物无法加载')
  }
  ok = stepTierEval() && ok
  ok = (await stepVector()) && ok
  rmSync(OUT, { recursive: true, force: true })

  const pass = results.filter((item) => item.status === 'PASS').length
  const fail = results.filter((item) => item.status === 'FAIL').length
  const skip = results.filter((item) => item.status === 'SKIP').length
  console.log(`\n结论：${fail === 0 ? 'PASS' : 'FAIL'}（${pass} 通过 / ${fail} 失败 / ${skip} 跳过）\n`)
  process.exit(fail === 0 && ok ? 0 : 1)
}

main().catch((error) => {
  console.error('验收脚本自身出错：', error)
  process.exit(2)
})
