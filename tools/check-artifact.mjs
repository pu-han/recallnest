import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { sourceDigest } from './build-inputs.mjs'

const root = process.cwd()
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const manifestPath = join(root, 'packages/recallnest/package.json')
if (!existsSync(manifestPath)) {
  console.error('缺少 packages/recallnest/package.json：还没有提交构建产物。')
  process.exit(1)
}
let manifest
try {
  manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
}
catch (error) {
  console.error(`packages/recallnest/package.json 无法解析：${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
const mismatches = []
const expected = sourceDigest(root)
if (manifest.sourceDigest !== expected) mismatches.push('sourceDigest 与当前源码不一致（源码改了，产物没重建）')
if (manifest.version !== pkg.version) mismatches.push(`产物版本 ${String(manifest.version)} ≠ 根版本 ${String(pkg.version)}`)
if (mismatches.length > 0) {
  console.error('packages/recallnest 与源码不同步（请运行 npm run build 并提交产物）：')
  for (const line of mismatches) console.error(`  ${line}`)
  console.error(`  产物记录的源摘要：${String(manifest.sourceDigest ?? '(无)')}`)
  console.error(`  当前源码摘要：${expected}`)
  process.exit(1)
}
console.log(`产物与源码同步：v${pkg.version} sourceDigest ${expected.slice(0, 12)}`)
