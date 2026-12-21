#!/usr/bin/env node
/**
 * 存量 PII 加密迁移：给未带 `pii` 标签的明文 PII 记录补标签，落盘时按 pii 标签 AES-256-GCM 加密。
 * 用法：npm run migrate:pii -- --store <记忆库目录> [--dry-run] [--json]（默认 ~/.dsh-memory）
 */
import { homedir } from 'node:os'
import { join } from 'node:path'
import { LocalMemoryService } from '../source/memory-local/src/index.ts'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback
}
const storeDir = flag('--store', process.env.DSH_MEMORY_DIR ?? join(homedir(), '.dsh-memory'))
const dryRun = args.includes('--dry-run')
const json = args.includes('--json')
if (args.includes('--help') || args.includes('-h')) {
  console.log('用法：npm run migrate:pii -- --store <记忆库目录> [--dry-run] [--json]')
  process.exit(0)
}
const svc = new LocalMemoryService({
  storeDir,
  scopes: { global: true, project: true, session: true },
  retrieval: { vector: { enabled: false } },
  security: { encryptSecrets: true, encryptPii: true },
})
try {
  const result = svc.migratePiiEncryption({ dryRun })
  if (json) console.log(JSON.stringify(result))
  else {
    console.log(`扫描 ${result.scanned} 条，命中 PII ${result.matched} 条，${dryRun ? '待补标签' : '已补标签'} ${dryRun ? result.wouldTag : result.tagged} 条${result.skipped ? `（跳过：${result.skipped}）` : ''}`)
    if (result.ids.length > 0) console.log(`示例 id：${result.ids.slice(0, 5).join(', ')}${result.ids.length >= 50 ? ' …' : ''}`)
    if (dryRun) console.log('dry-run：未修改任何记录。')
  }
} finally {
  try { svc.flushSync() } catch { /* ignore */ }
}
process.exit(0)
