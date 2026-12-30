---
description: 整理记忆库：找出重复、冲突、过时与低价值记忆，给出合并、修正、删除建议并逐条确认。适用于"整理记忆""去重""合并""清理""记忆太乱"这类请求，或 memory_insight 报告冲突、低价值记录过多时使用。
---

# 记忆整理

> 相关技能：排查原因用 `memory-audit`，找回/恢复用 `memory-recovery`，复盘沉淀用 `memory-evolve`，迁移/换模型用 `memory-migrate`。

目标是让库更干净，不是更小。任何删除都必须由用户确认。

`autoAdjudicate` 默认开启：冲突、高分候选（置信度 ≥0.6）、反思候选会自动裁决、不再留在人工队列。规则拿不准的冲突（keep-both 或置信度低）在 LLM 可用且 `autoAdjudicate.llmArbitration` 开启时会再调 LLM 仲裁（动作记 `ai-conflict-arbitration`）。本技能用于人工主导的深度整理，解决自动裁决处理不了的重复/过时/低价值问题。

## 步骤

1. 盘点
   - `memory_insight` action=report：看健康分、待裁决冲突、低效用、陈旧规则。
   - `memory_list` 按 scope 取当前作用域记录，标记超过 30 天未更新的高重要度条目。

2. 找重复
   - 对每条记录调 `memory_search`（同作用域），余弦/相似度高的两条列为候选。
   - 用 `memory_diff` 确认它们确实是同一事实的不同说法，而不是数值/路径不同。

3. 分三类处理
   - 重复：用 `memory_save` 写一条合并版，`supersedes` 指向被合并的旧记录（只填一条主目标）。
   - 矛盾：用 `memory_link` relation=contradicts 标记；再按"哪个更新/更重要"决定保留谁。
   - 过时：写一条带 `expiresAt` 的新版并 `supersedes` 旧版，或建议用户删除。

4. 收尾
   - 执行 `memory_repair` mode=check 确认库结构完好。
   - 汇总：合并 N 条、标记冲突 M 条、建议删除 K 条（列出 id 与理由，等用户点头）。

## 禁止

- 不自动删除任何记录。
- 不把两条数值不同（如 "10.4GB" 与 "20GB"）的记忆合并。
- 不跨 kind 合并（事实与偏好分开）。
