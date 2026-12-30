import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = process.cwd()
const ALLOWED = new Set(['kernel.ts', 'apply.ts', 'index.ts'])

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    const stat = statSync(path)
    if (stat.isDirectory()) {
      if (entry === 'test' || entry === 'vendor') continue
      walk(path, out)
      continue
    }
    if (path.endsWith('.ts') || path.endsWith('.js')) out.push(path)
  }
  return out
}

const violations = []
for (const file of walk(join(root, 'source'))) {
  const rel = relative(root, file).split('\\').join('/')
  if (rel.startsWith('source/memory-local/')) continue
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(/(['"])((?:\.\.\/)+memory-local\/src\/[^'"]+)\1/g)) {
    const specifier = match[2]
    const target = specifier.split('/').pop()
    if (ALLOWED.has(target)) continue
    violations.push(`${rel} -> ${specifier}`)
  }
}

if (violations.length > 0) {
  console.error('发现绕过 kernel 边界的深引用（只允许 kernel.ts / apply.ts / index.ts）：')
  for (const line of violations) console.error(`  ${line}`)
  process.exit(1)
}
console.log('架构边界检查通过：非 memory-local 半包只经 kernel.ts / apply.ts / index.ts 访问内核')
