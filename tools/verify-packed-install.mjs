#!/usr/bin/env node
/**
 * 按安装后的形态验证打包产物：仅复制 files 白名单、校验图标与 exports、加载入口与四个半边。
 * 用法：node tools/verify-packed-install.mjs [--package packages/recallnest]
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerHooks } from 'node:module'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PKG_ARG = process.argv.includes('--package')
  ? process.argv[process.argv.indexOf('--package') + 1]
  : 'packages/recallnest'
// resolve 而不是 join：--package 允许绝对路径（verify:all 传的就是绝对路径）。
const PKG = resolve(ROOT, PKG_ARG)

const ICON_LIMIT = 256 * 1024
const problems = []
const ok = (label, detail = '') => console.log(`✓ ${label}${detail ? `：${detail}` : ''}`)
const bad = (label, detail) => { problems.push(`${label}：${detail}`); console.log(`✗ ${label}：${detail}`) }

const meta = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'))
const iconField = typeof meta.icon === 'string' ? meta.icon.replace(/^\.\//, '') : ''

const dir = mkdtempSync(join(tmpdir(), 'dsh-packed-install-'))
try {
  const files = Array.isArray(meta.files) ? meta.files : []
  if (files.length === 0) bad('files 白名单', 'package.json 没有 files，安装内容不可控')
  for (const entry of files) {
    const from = join(PKG, entry)
    if (!existsSync(from)) { bad('白名单文件缺失', entry); continue }
    const to = join(dir, entry.replace(/\/$/, ''))
    cpSync(from, to, { recursive: true })
  }
  ok('files 白名单复制', `${files.length} 项`)

  if (iconField === '') bad('图标', 'package.json 没有 icon 字段')
  else {
    const iconPath = join(dir, iconField)
    if (!existsSync(iconPath)) bad('图标缺失', iconField)
    else {
      const size = statSync(iconPath).size
      const head = readFileSync(iconPath).subarray(0, 4)
      const isPng = head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
      const isSvg = readFileSync(iconPath, 'utf8').trimStart().startsWith('<svg')
      if (!isPng && !isSvg) bad('图标格式', `${iconField} 既不是 PNG 也不是 SVG`)
      else if (size > ICON_LIMIT) bad('图标超限', `${size} 字节，宿主上限 ${ICON_LIMIT}（超限会让插件被停用）`)
      else ok('图标', `${iconField} ${size} 字节 ${isPng ? 'PNG' : 'SVG'}`)
    }
  }
  for (const [sub, target] of Object.entries(meta.exports ?? {})) {
    const file = String(target).replace(/^\.\//, '')
    // package.json 由 npm 强制打包，不在 files 白名单里也一定存在。
    if (file === 'package.json' || existsSync(join(dir, file))) continue
    bad('exports 目标缺失', `${sub} → ${file}`)
  }

  // 从安装后的目录加载，确认不依赖仓库里未打包的文件。
  const CORDIS = 'data:text/javascript,' + encodeURIComponent('export class Service { constructor(ctx, name) { this.ctx = ctx; this.name = name } }')
  const TOOLS = 'data:text/javascript,' + encodeURIComponent('export function defineTool(spec) { return spec }')
  const LLM = 'data:text/javascript,' + encodeURIComponent('export function createUserMessage(input) { return { role: "user", content: [], source: { kind: "memory" } } }')
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@deepseek-ai/cordis') return { url: CORDIS, shortCircuit: true }
      if (specifier === '@deepseek-ai/dsh-tools') return { url: TOOLS, shortCircuit: true }
      if (specifier === '@deepseek-ai/dsh-llm') return { url: LLM, shortCircuit: true }
      return nextResolve(specifier, context)
    },
  })
  const entry = await import(new URL(`file://${join(dir, 'lib', 'index.js')}`))
  if (typeof entry.apply !== 'function') bad('入口', 'lib/index.js 没有导出 apply')
  else ok('入口加载', 'lib/index.js')

  for (const half of ['provider/apply.js', 'tools/apply.js', 'inject/apply.js', 'panel.js']) {
    try {
      await import(new URL(`file://${join(dir, 'lib', half)}`))
      ok('半边加载', half)
    } catch (error) {
      bad('半边加载失败', `${half} — ${error.message.split('\n')[0]}`)
    }
  }

  const toolsModule = await import(new URL(`file://${join(dir, 'lib', 'tools', 'index.js')}`))
  const registry = toolsModule.memoryTools({ getService: () => ({}) })
  const names = Object.keys(registry).sort()
  const invalid = Object.entries(registry).filter(([key, tool]) => tool?.name !== key || typeof tool?.execute !== 'function' || typeof tool?.description !== 'string' || tool.description.trim() === '')
  if (names.length === 0) bad('工具注册', 'memoryTools 返回空注册表')
  else if (new Set(names).size !== names.length) bad('工具注册', `注册表有重复工具名：${names.join(',')}`)
  else if (invalid.length > 0) bad('工具注册', `注册表条目不完整：${invalid.map(([key]) => key).join(',')}`)
  else ok('工具注册', `${names.length} 个（按注册表动态发现）`)

  const client = readFileSync(join(dir, 'lib', 'client.js'), 'utf8')
  const declared = client.match(/__ModuleLoader__\.load\(\{\s*id:\s*'([^']+)'/)
  if (declared?.[1] !== meta.name) bad('客户端 bundle', `注册 id ${declared?.[1] ?? '(无)'} != 包名 ${meta.name}`)
  else ok('客户端 bundle', declared[1])
} catch (error) {
  bad('安装验证异常', error.message.split('\n')[0])
} finally {
  rmSync(dir, { recursive: true, force: true })
}

if (problems.length > 0) {
  console.error(`\n安装验证失败（${problems.length} 项）`)
  process.exit(1)
}
console.log('\n安装验证通过：装进去的就是能跑的')
