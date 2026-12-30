import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const INPUT_DIRS = [
  'source/memory-local/src',
  'source/tool-memory/src',
  'source/memory-inject/src',
  'source/memory-plugin/src',
  'source/memory-plugin/skills',
  'source/memory-panel/lib',
  'source/memory-panel/locale',
]
const INPUT_FILES = [
  'icon.png',
  'package.json',
  'tools/build-single-package.mjs',
  'tools/assemble-client.mjs',
  'source/memory-panel/icon.svg',
]

function collect(root) {
  const entries = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      const stat = statSync(path)
      if (stat.isDirectory()) walk(path)
      else entries.push(relative(root, path).split('\\').join('/'))
    }
  }
  for (const dir of INPUT_DIRS) {
    if (existsSync(join(root, dir))) walk(join(root, dir))
  }
  for (const file of INPUT_FILES) {
    if (existsSync(join(root, file))) entries.push(file)
  }
  return entries.sort()
}

export function sourceDigest(root) {
  const hash = createHash('sha256')
  for (const entry of collect(root)) {
    hash.update(entry)
    hash.update('\0')
    hash.update(readFileSync(join(root, entry)))
    hash.update('\0')
  }
  return hash.digest('hex')
}
