---
description: 从任务结果中学习：把成功/失败复盘沉淀成规则、流程或偏好候选，候选由 autoAdjudicate 按置信度自动采纳或拒绝。适用于"复盘""记住这次经验""以后别再犯/每次都这样做"等请求。
---

# 记忆进化

> 相关技能：整理库存用 `memory-curator`，排查用 `memory-audit`，迁移用 `memory-migrate`。

目标是把一次任务的价值变成下次能复用的记忆，而不是把流水账写进库。

## 步骤

1. **先查**：用 `memory_search` 搜同主题的规则、流程或偏好，确认是否已有；不要重复写。
2. **复盘**：提炼 1~3 条可执行的结论：场景、做法或禁忌、验证证据。没有证据的猜测不写。
3. **落候选**：用 `memory_save` 写 `rule` / `procedure` / `preference`，并带 `candidate:true`：
   - `procedure` 带 `triggers`（工具名、关键词、路径）方便以后命中；
   - `content` 写成自包含的一句话，附上证据或上下文；
   - 与旧记录矛盾时用 `memory_link` 标 `contradicts`，不要自动删除或改写旧记录。
4. **置信度**：`autoAdjudicate` 默认开启（每 5 分钟一次）：置信度 ≥ `autoAdjudicate.minConfidence`（默认 0.6）且无冲突的候选会自动转正，低的自动拒绝。写候选时如实给 `confidence` 与 `evidence`；不要把没把握的结论写成高置信度。
5. **核心块**：身份、用户画像或长期目标的变化，用 `memory_core` 提出版本更新，不要直接覆盖未经确认的目标。
6. **收尾**：用 `memory_insight report` 检查是否产生冲突或低价值噪声。

## 禁止

- 不把一次性的偶然细节写成规则。
- 不绕过自动裁决（不要手工 approve/reject 候选）；候选交由系统按阈值处理。
- 不把"这次用户这样说"推导成永久偏好，除非用户明确要求。
