#!/usr/bin/env node
/**
 * 全量内容加密迁移：以 encryptAll:true 打开库，强制整写所有作用域，把已有明文记录加密落盘。
 * 用法：npm run migrate:encrypt -- --store <记忆库目录> [--dry-run] [--json]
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
  console.log('用法：npm run migrate:encrypt -- --store <记忆库目录> [--dry-run] [--json]')
  process.exit(0)
}
const svc = new LocalMemoryService({
  storeDir,
  scopes: { global: true, project: true, session: true },
  retrieval: { vector: { enabled: false } },
  security: { encryptSecrets: true, encryptAll: true, encryptPii: true },
})
try {
  const result = svc.migrateEncryptionAll({ dryRun })
  if (json) console.log(JSON.stringify(result))
  else {
    console.log(`作用域 ${result.scopes} 个、记录 ${result.records} 条，${dryRun ? '待重写' : '已重写'} ${dryRun ? result.records : result.rewritten} 条${result.skipped ? `（跳过：${result.skipped}）` : ''}`)
    if (dryRun) console.log('dry-run：未修改任何记录。')
  }
} finally {
  try { svc.flushSync() } catch { /* ignore */ }
}
process.exit(0)
