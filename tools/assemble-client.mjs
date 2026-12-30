/**
 * 把 `source/memory-panel/lib/` 下的图渲染分片装配成单个 `client.js`。
 * 分片不能有顶层 const/let 与 client.js 重名，也不能有 import/export；标记与分片必须一一对应。
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')

/** 面板源码目录(唯一真源)。 */
export const PANEL_LIB = join(ROOT, 'source', 'memory-panel', 'lib')

/** 当前无待装配分片（client.js 里已无 @@INLINE 标记）。 */
export const CLIENT_FRAGMENTS = []

const MARKER = /^([ \t]*)\/\/ @@INLINE ([\w.-]+) @@[ \t]*$/gm

function indent(text, prefix) {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => (line.length === 0 ? line : prefix + line))
    .join('\n')
}

/** 读 `client.js`，把 `// @@INLINE <file> @@` 标记替换成对应分片的正文。 */
export function assembleClientSource(libDir = PANEL_LIB) {
  const entry = readFileSync(join(libDir, 'client.js'), 'utf8')
  const used = []
  const source = entry.replace(MARKER, (match, indentText, fileName) => {
    if (!CLIENT_FRAGMENTS.includes(fileName)) {
      throw new Error(`client.js 引用了未登记的装配分片 "${fileName}"(见 tools/assemble-client.mjs 的 CLIENT_FRAGMENTS)`)
    }
    if (used.includes(fileName)) {
      throw new Error(`装配分片 "${fileName}" 在 client.js 里被标记了不止一次`)
    }
    used.push(fileName)
    const body = readFileSync(join(libDir, fileName), 'utf8').replace(/\r\n/g, '\n').replace(/\s+$/, '')
    if (/^\s*(?:import|export)\s/m.test(body)) {
      throw new Error(`装配分片 "${fileName}" 含有 import/export,产物必须是 classic script`)
    }
    // 用标记行的缩进作为分片缩进，让产物保持可读。
    return indent(body, indentText)
  })
  const missing = CLIENT_FRAGMENTS.filter((name) => !used.includes(name))
  if (missing.length > 0) {
    throw new Error(`client.js 缺少装配标记:${missing.map((name) => `// @@INLINE ${name} @@`).join('、')}`)
  }
  return { source, used }
}

export function writeClientBundle(outFile, libDir = PANEL_LIB) {
  const { source } = assembleClientSource(libDir)
  writeFileSync(outFile, source, 'utf8')
  return outFile
}

// 直接运行时把产物写到 stdout（不写仓库文件）。
if (process.argv[1] && join(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { source, used } = assembleClientSource()
  process.stderr.write(`assembled ${relative(ROOT, join(PANEL_LIB, 'client.js'))} + ${used.join(', ')} → ${source.length} chars\n`)
  process.stdout.write(source)
}
