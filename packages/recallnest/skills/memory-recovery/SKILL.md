---
description: 恢复或搬运记忆：误删、自动失效、被新版取代、迁移导入。用 memory_restore 撤销 validUntil 或恢复软删，用 memory_export / memory_import 备份与回灌。适用于"这条记忆不见了""把误删的找回来""恢复失效""导入记忆""记忆消失了"这类请求；先读本技能判断消失原因再恢复。
---

# 记忆恢复

> 相关技能：确认是不是自动裁决/检索问题用 `memory-audit`，整理库用 `memory-curator`，迁移用 `memory-migrate`。

先确认是哪一种消失，再决定恢复方式；不要一上来就 force。

## 1. 判断消失原因

- 被自动冲突裁决写入 `validUntil`：`memory_get` 取 `validFrom` / `validUntil`，`memory_search` 带 `explain` 看检索路径与激活场；确认是误判才恢复。
- 被 `memory_forget` 或容量淘汰软删：记录进入墓碑，`memory_search` 不再返回；通过已知 id 恢复。
- 被新版取代（`supersedes`）：`memory_diff` 看版本链，通常应保留新版，不要 force 让旧版复活。
- 候选、被屏蔽或不在作用域：先查 `memory_scopes` 与 `memory_block`（action=list）；这些不是恢复问题。
- 过期（`expiresAt`/`expiredAt`）：与 `validUntil` 不同，属于 TTL，不在 validity 恢复范围内。

## 2. 恢复

- `memory_restore` mode=validity id=...：清除自动写入的 `validUntil`、冲突标记与休眠标记，记录重新生效并写入 `restoredAt`。需要当前会话对该作用域有写权限。
- `memory_restore` mode=forgotten id=...：恢复软删记录；只有墓碑保留期已过或记录被新版取代时才需要 `force: true`，且应在用户确认后使用。
- 前缀能唯一匹配时可用 8 位 id；匹配多条必须给完整 id。
- 恢复后重新检索确认可见；清理/恢复的记录可再跑 `memory_repair` check。

## 3. 备份与搬运

- 面板「维护」的本地备份是纯手动：不会自动创建或自动删除；可以手动创建、恢复、导出（下载 `.jsonl.gz`）和删除单份备份。
- `memory_export` path=...：写入明文 JSON，只含当前可见且仍有效的记忆；不含候选、墓碑、已被取代版本、向量、ledger 或作用域描述。默认拒绝覆盖已有文件。
- `memory_import` path=...：默认只预览；`confirm: true` 才写入。只写入当前会话可写且未被屏蔽的作用域，忽略 payload 中的 scope 描述等元数据。
- 整目录备份（保留 `.vec`、`ledger.jsonl`、作用域描述与审计）仍应复制数据目录；`memory_export` 是跨设备可移植影像，不是冷备替代品。
- 不要在导出文件里长期明文保存凭据；用完按现场规则清理。

## 4. 禁止

- 不凭猜测恢复被新版取代的记录。
- 不为了省事 force 过期墓碑；先查 `memory_diff` 和用户确认。
- 不把 `memory_import` 当作绕过作用域权限的通道。
