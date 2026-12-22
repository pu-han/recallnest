/**
 * 把四个源半边打成一个 npm 包 `@scope/recallnest`（单包单入口）。
 * 宿主要求一个包名只有一个解析源，所以只写一条裸包名 entry。
 * 用法：node tools/build-single-package.mjs --scope @pu-han [--version x.y.z] [--out dir] [--repo url] [--no-place] [--host-modules <dir>]
 */
import { stripTypeScriptTypes } from 'node:module'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeClientBundle } from './assemble-client.mjs'
import { sourceDigest } from './build-inputs.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..')
const PKGS = existsSync(join(ROOT, 'source')) ? join(ROOT, 'source') : join(ROOT, 'packages')

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback
}
const has = (name) => process.argv.includes(`--${name}`)

const SCOPE = (arg('scope', '') || '').replace(/^@?/, '@')
if (!arg('scope', '')) {
  console.error('usage: node tools/build-single-package.mjs --scope <npm-scope> [--version x.y.z] [--out dir] [--repo url]')
  process.exit(2)
}
const VERSION = arg('version', JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version)
const OUT = resolve(ROOT, arg('out', '.build/single'))
const REPO_URL = arg('repo', '')
const HOST_MODULES = arg('host-modules', process.env.DSH_HOST_MODULES ?? '')
const PLACE = !has('no-place')
const PLACE_DIR = join(ROOT, 'packages', 'recallnest')
const LEGACY_DIR = join(ROOT, 'packages', 'dsh-memory-panel')
const NAME = `${SCOPE}/${arg('basename', 'recallnest')}`

const emitted = []

const GROUPS = [
  { src: join(PKGS, 'memory-local', 'src'), dest: 'lib/provider' },
  { src: join(PKGS, 'tool-memory', 'src'), dest: 'lib/tools' },
  { src: join(PKGS, 'memory-inject', 'src'), dest: 'lib/inject' },
  { src: join(PKGS, 'memory-plugin', 'src'), dest: 'lib' },
]

/**
 * 把源码树里按目录写的相对 import 重映射到摊平后的产物布局（按目标半边决定）。
 * 规则只匹配源码形状，因此顺序无关。
 */
/** 判断产物文件属于哪个半边（按 posix 分隔，跨平台一致）。 */
function halfOf(destFile) {
  const posix = destFile.split('\\').join('/')
  if (posix.endsWith('/lib/panel.js') || posix.endsWith('/lib/index.js')) return 'entry'
  if (posix.includes('/lib/provider/')) return 'provider'
  if (posix.includes('/lib/tools/')) return 'tools'
  if (posix.includes('/lib/inject/')) return 'inject'
  return 'unknown'
}

const REWRITES = [
  {
    from: /(?:\.\.\/){2}memory-local\/src\/(.+)/,
    to: (half, file) => (half === 'provider' ? `./${file}` : half === 'entry' ? `./provider/${file}` : `../provider/${file}`),
  },
  {
    // 只匹配以 ../ 开头的单层引用；两层 ../ 已由上一条规则处理。
    from: /^\.\.\/memory-local\/src\/(.+)/,
    to: (half, file) => (half === 'provider' || half === 'tools' || half === 'inject' ? `../provider/${file}` : `./provider/${file}`),
  },
  {
    from: /^\.\.\/(tool-memory|memory-inject)\/src\/(.+)/,
    to: (_half, group, file) => `${group === 'tool-memory' ? './tools' : './inject'}/${file}`,
  },
  { from: /^\.\.\/memory-panel\/lib\/(.+)/, to: (_half, file) => (file === 'index.js' ? './panel.js' : `./${file}`) },
]

function rewriteSpecifier(spec, half) {
  for (const rule of REWRITES) {
    const match = rule.from.exec(spec)
    rule.from.lastIndex = 0
    if (!match) continue
    const target = rule.to(half, ...match.slice(1))
    return spec.slice(0, match.index) + target + spec.slice(match.index + match[0].length)
  }
  return spec
}

function transpileFile(srcFile, destFile) {
  let code = readFileSync(srcFile, 'utf8')
  // sourceUrl 必须是仓库相对 posix 路径：绝对路径会泄露本机路径，且让同一源码在不同机器产出不同字节。
  const sourceUrl = relative(ROOT, srcFile).split('\\').join('/')
  const half = halfOf(destFile)
  code = stripTypeScriptTypes(code, { mode: 'strip', sourceUrl })
  code = code.replace(/(from\s*')(\.[^']*?)\.ts(')/g, '$1$2.js$3')
  code = code.replace(/(import\(')(\.[^']*?)\.ts('\))/g, '$1$2.js$3')
  // 只重写相对 specifier，不整条匹配 import（多行 import 会漏）。
  code = code.replace(/(['"])(\.\.?\/[^'"]*)\1/g, (whole, quote, spec) => {
    const target = rewriteSpecifier(spec, half)
    return target === spec ? whole : `${quote}${target}${quote}`
  })
  mkdirSync(dirname(destFile), { recursive: true })
  writeFileSync(destFile, code, 'utf8')
  emitted.push(destFile)
}

function copyTree(srcDir, destDir) {
  mkdirSync(destDir, { recursive: true })
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const src = join(srcDir, entry.name)
    if (entry.isDirectory()) { copyTree(src, join(destDir, entry.name)); continue }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts') || entry.name.endsWith('.d.ts')) continue
    transpileFile(src, join(destDir, entry.name.replace(/\.ts$/, '.js')))
  }
}

function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

const OWNER = SCOPE.replace(/^@/, '')

const PATCH = `# ${NAME} bundle patch: 单包单入口 —— provider + 模型工具 + 召回注入 + 面板(服务端与客户端同包)。
#
# 只有一行,而且必须是包名:宿主的 client-modules 只为「能解析到包名的活 entry」
# 提供 client bundle(见 dsh-client-modules reconcilePackage)。纯 insert、不带
# config,是为了让这一行可被宿主热挂载(带 config 只能重启生效)。
- insert:
    - id: recallnest
      name: '${NAME}'
`

const MIT_LICENSE = `MIT License

Copyright (c) 2026 restregular (original author)
Copyright (c) 2026 ${OWNER} (independent maintenance fork)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`

rmSync(OUT, { recursive: true, force: true })
for (const group of GROUPS) copyTree(group.src, join(OUT, group.dest))

// 面板服务端半边含相对 import，需要经 transpileFile 改写。
const panelDir = join(PKGS, 'memory-panel')
mkdirSync(join(OUT, 'lib'), { recursive: true })
transpileFile(join(panelDir, 'lib', 'index.js'), join(OUT, 'lib', 'panel.js'))
// client.js 由 assemble-client.mjs 装配；不能直接复制源码，否则发出的仍是未装配源码。
writeClientBundle(join(OUT, 'lib', 'client.js'), join(panelDir, 'lib'))
cpSync(join(panelDir, 'icon.svg'), join(OUT, 'icon.svg'))
if (existsSync(join(process.cwd(), 'icon.png'))) cpSync(join(process.cwd(), 'icon.png'), join(OUT, 'icon.png'))
// 宿主通过 exports 读 locale/<lang>.json 的 meta.title/meta.description，因此 locale 目录要原样进包。
cpSync(join(panelDir, 'locale'), join(OUT, 'locale'), { recursive: true })

// 随包技能与代码同版本发布（插件用 resourceBase 指过去）。
const skillsDir = join(PKGS, 'memory-plugin', 'skills')
if (existsSync(skillsDir)) cpSync(skillsDir, join(OUT, 'skills'), { recursive: true })

writeJson(join(OUT, 'package.json'), {
  name: NAME,
  version: VERSION,
  description: "DeepSeek Harness 记忆系统（单包单入口）：工具与随包技能按注册表装配；三档能力（向量+LLM / 仅向量 / 纯词法回退）与能力快照诊断；统一可调注册表与 AI 自动调参（白名单/审计/回滚）；自研 MDK 内核（激活场/联想可塑性/惊奇门控/回放巩固/元认知）+ Episode→Event→Fact 事件图谱 + 重复经历归纳；4 路召回（BM25/向量/PPR 图/PRF）+ RRF；JSONL + 审计链 + 默认 PII 加密；Android/Termux、Linux、macOS、Windows。",
  icon: './icon.png',
  type: 'module',
  exports: {
    '.': './lib/index.js',
    './client': './lib/client.js',
    './locale/en.json': './locale/en.json',
    './locale/zh.json': './locale/zh.json',
    './package.json': './package.json',
  },
  files: ['lib/', 'locale/', 'skills/', 'cordis.patch.yml', 'icon.svg', 'icon.png', 'LICENSE'],
  dsh: {
    bundle: { patch: './cordis.patch.yml' },
    client: { inject: ['@deepseek-ai/dsh-client-ui-slots'], platform: 'web' },
  },
  peerDependencies: {
    '@deepseek-ai/cordis': '*',
    '@deepseek-ai/dsh-tools': '*',
    '@deepseek-ai/dsh-llm': '*',
  },
  peerDependenciesMeta: {
    '@deepseek-ai/cordis': { optional: true },
    '@deepseek-ai/dsh-tools': { optional: true },
    '@deepseek-ai/dsh-llm': { optional: true },
  },
  ...(REPO_URL
    ? {
        repository: { type: 'git', url: REPO_URL.startsWith('git+') ? REPO_URL : `git+${REPO_URL}`, directory: 'packages/recallnest' },
        bugs: { url: `${REPO_URL.replace(/^git\+/, '').replace(/\.git$/, '')}/issues` },
      }
    : {}),
  // 原作者署名：MIT 要求保留原始版权声明；维护者信息放在 contributors。
  author: 'RestRegular (original author)',
  contributors: [{ name: 'pu-han', url: 'https://github.com/pu-han' }],
  // 作用域包默认是私有可见性,发 npm 必须显式 public —— 写进包里,`npm publish` 不加参数也不会错。
  publishConfig: { access: 'public' },
  keywords: ['dsh-category-memory', 'dsh-plugin', 'deepseek-harness', 'memory', 'bge-m3', 'embeddings', 'recall', 'panel'],
  engines: { node: '>=22.13.0' },
  license: 'MIT',
  sourceDigest: sourceDigest(ROOT),
})
writeFileSync(join(OUT, 'cordis.patch.yml'), PATCH, 'utf8')
writeFileSync(join(OUT, 'LICENSE'), MIT_LICENSE, 'utf8')

let bad = 0
for (const file of emitted) {
  const res = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' })
  if (res.status !== 0) { console.error(`SYNTAX FAIL ${relative(ROOT, file)}\n${res.stderr}`); bad++ }
  const leftovers = [...readFileSync(file, 'utf8').matchAll(/from\s*'(\.[^']*\.ts)'/g)].map((m) => m[1])
  if (leftovers.length > 0) { console.error(`TS SPECIFIER LEFT ${relative(ROOT, file)}: ${leftovers.join(', ')}`); bad++ }
}
// 入口的跨半边改写必须真的生效(少了它,产物装到用户机器上才会 Cannot find module)
const entry = readFileSync(join(OUT, 'lib', 'index.js'), 'utf8')
for (const spec of ['./provider/apply.js', './tools/apply.js', './inject/apply.js', './panel.js']) {
  if (!entry.includes(`'${spec}'`)) { console.error(`ENTRY IMPORT MISSING ${spec} (rewrite did not apply)`); bad++ }
}

// patch 必须只有一行 insert，且 name 就是包名。
const patchText = readFileSync(join(OUT, 'cordis.patch.yml'), 'utf8')
const patchNames = [...patchText.matchAll(/^\s*name:\s*'([^']+)'/gm)].map((m) => m[1])
if (patchNames.length !== 1 || patchNames[0] !== NAME) {
  console.error(`PATCH NAME FAIL: expected exactly one name '${NAME}', got ${JSON.stringify(patchNames)}`)
  bad++
}
const meta = JSON.parse(readFileSync(join(OUT, 'package.json'), 'utf8'))
if (meta.name !== NAME) { console.error(`PACKAGE NAME FAIL: ${meta.name} != ${NAME}`); bad++ }
if (meta.dsh?.bundle?.patch === undefined) { console.error('PACKAGE FAIL: missing dsh.bundle.patch'); bad++ }
if (meta.dsh?.client?.platform !== 'web') { console.error('PACKAGE FAIL: missing dsh.client.platform=web'); bad++ }
if (meta.exports?.['./client'] !== './lib/client.js') { console.error('PACKAGE FAIL: missing exports["./client"]'); bad++ }
// 显示名/描述只读包内 locale，且必须能通过 exports 解析到；否则静默回退成包名/description。
for (const lang of ['en', 'zh']) {
  const file = join(OUT, 'locale', `${lang}.json`)
  if (!existsSync(file)) { console.error(`LOCALE FAIL: missing locale/${lang}.json`); bad++; continue }
  let locale
  try { locale = JSON.parse(readFileSync(file, 'utf8')) } catch (error) { console.error(`LOCALE FAIL: locale/${lang}.json is not JSON: ${error.message}`); bad++; continue }
  if (typeof locale?.meta?.title !== 'string' || locale.meta.title.trim() === '') { console.error(`LOCALE FAIL: locale/${lang}.json lacks meta.title`); bad++ }
  if (typeof locale?.meta?.description !== 'string' || locale.meta.description.trim() === '') { console.error(`LOCALE FAIL: locale/${lang}.json lacks meta.description`); bad++ }
  if (meta.exports?.[`./locale/${lang}.json`] !== `./locale/${lang}.json`) { console.error(`LOCALE FAIL: exports is missing "./locale/${lang}.json"`); bad++ }
}
// 图标:宿主只接受包内 svg/png/jpeg/webp 且 ≤256 KiB。
const iconFile = join(OUT, 'icon.png')
if (!existsSync(iconFile)) { console.error('ICON FAIL: missing icon.png'); bad++ }
else if (statSync(iconFile).size > 256 * 1024) { console.error(`ICON FAIL: icon.png exceeds 256 KiB (${statSync(iconFile).size} bytes)`); bad++ }
else if (!readFileSync(iconFile).subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) { console.error('ICON FAIL: icon.png is not a PNG image'); bad++ }
// 客户端 bundle:注册 id 必须 == 包名(client-modules 按包名建图行)
const client = readFileSync(join(OUT, 'lib', 'client.js'), 'utf8')
const declared = client.match(/__ModuleLoader__\.load\(\{\s*id:\s*'([^']+)'/)
if (!declared) { console.error('CLIENT FAIL: no window.__ModuleLoader__.load({ id: … }) registration'); bad++ }
else if (declared[1] !== NAME) { console.error(`CLIENT ID FAIL: bundle registers "${declared[1]}" but the package is "${NAME}"`); bad++ }
else console.log(`client id check: "${declared[1]}" == package name ✓`)

// 加载验证：用普通 node import 入口，证明产物在真实安装环境能解析加载。
// HOST_MODULES 指向 @deepseek-ai 目录，用 junction 挂到 <out>/node_modules/@deepseek-ai，匹配真实 profile 的解析路径。
function verifyLoads() {
  if (!HOST_MODULES) {
    console.log('skip load proof: pass --host-modules <dir-of-@deepseek-ai> (or set DSH_HOST_MODULES) to enable it')
    return
  }
  if (!existsSync(join(HOST_MODULES, 'cordis'))) {
    console.error(`LOAD FAIL: ${HOST_MODULES} 不像 @deepseek-ai 目录(里面应有 cordis/、dsh-tools/ 等)`)
    bad++
    return
  }
  const nm = join(OUT, 'node_modules')
  rmSync(nm, { recursive: true, force: true })
  mkdirSync(nm, { recursive: true })
  try { symlinkSync(resolve(HOST_MODULES), join(nm, '@deepseek-ai'), 'junction') } catch (error) {
    console.error(`junction failed: ${error.message}`); bad++; return
  }
  const targets = [join(OUT, 'lib', 'index.js'), join(OUT, 'lib', 'panel.js')]
  const script = `
const targets = ${JSON.stringify(targets.map((t) => t.replace(/\\/g, '/')))}
for (const t of targets) {
  const mod = await import('file:///' + t)
  console.log('loaded', t.split('/').slice(-2).join('/'), '-> apply=' + typeof mod.apply, 'name=' + (mod.name ?? '(none)'))
}
`
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' })
  rmSync(nm, { recursive: true, force: true })
  process.stdout.write(res.stdout ?? '')
  if (res.status !== 0) { console.error(`LOAD FAIL\n${res.stderr ?? ''}`); bad++ }
}
verifyLoads()

const count = (dir) => {
  let n = 0, bytes = 0
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else { n++; bytes += statSync(p).size }
    }
  }
  walk(dir)
  return { n, bytes }
}
const { n, bytes } = count(OUT)
console.log(`\nbuilt ${NAME}@${VERSION}: ${n} files, ${(bytes / 1024).toFixed(1)} KiB -> ${relative(ROOT, OUT)}`)

if (PLACE) {
  rmSync(PLACE_DIR, { recursive: true, force: true })
  mkdirSync(dirname(PLACE_DIR), { recursive: true })
  cpSync(OUT, PLACE_DIR, { recursive: true, filter: (src) => !src.includes(`${'node_modules'}`) })
  console.log(`placed ${relative(ROOT, PLACE_DIR)}`)
  if (existsSync(LEGACY_DIR)) {
    console.log(`note: ${relative(ROOT, LEGACY_DIR)} 是旧的独立面板包,合并后已无构建来源 —— 验证通过后可删除`)
  }
}

console.log(bad === 0 ? '\nBUILD OK' : `\nBUILD FAILED (${bad} problem(s))`)
process.exit(bad === 0 ? 0 : 1)
