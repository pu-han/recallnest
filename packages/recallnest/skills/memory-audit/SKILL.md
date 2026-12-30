---
description: 排查记忆系统问题：为什么没召回、为什么注入了某条、为什么写入被拒、为什么检索变慢。适用于"为什么它没想起来""这条为什么进了上下文""保存失败""记忆不生效""memory 排查"这类问题；遇到 recallnest/记忆插件的异常先读本技能再动工具。
---

# 记忆排查

> 相关技能：整理库用 `memory-curator`，找回/恢复用 `memory-recovery`，复盘沉淀用 `memory-evolve`，迁移/换模型用 `memory-migrate`，规则脚本用 `memory-hook-scripts`。

## 1. 没召回

依次检查，不要跳步：

- 作用域：目标记录是否在本次检索的 scope 里（`memory_scopes` list 看目录）。
- 能力：先 `memory_status` 看当前是三档中的哪一档、向量/LLM 是否可用、模型路由与降级原因；`memory_search(explain=true)` 也会附能力快照。
- 可见性：是否被 `memory_block` 屏蔽、是否属于已归档 session、是否已过期。
- 退役：是否被新版本 `supersedes`（用 `memory_diff` 看链）。
- 失效：是否被自动冲突裁决写入了 `validUntil`（用 `memory_get` 的 fields 取 `validFrom`/`validUntil`，或看面板「审计」的冲突裁决，动作名 `ai-conflict-arbitration` 为 LLM 仲裁）。规则拿不准（keep-both 或置信度低于阈值）且 LLM 可用时，会自动再调 LLM 仲裁一次；互补记录不应互相失效。
- 候选：被自动抽取的 `candidate:true` 记录默认不检索；`autoAdjudicate` 默认开启，会在后台按置信度（默认 ≥0.6、无冲突）自动通过或拒绝，可在面板「记录 → 待确认」查看剩余。
- 设置：`autoAdjudicate.*` 默认开；如果用户关掉了它，候选与冲突才会留在人工队列。
- 检索模式：调用 `memory_search` 后看返回是否只有关键词命中；如果语义通道没参与，通常是向量服务未就绪。
- 检索解释：`memory_search` 带 `explain=true`，看是否走双过程快通道、是否图/时序补召回，以及激活场分解（相关/保持/效用/重要/置信/contextBoost）。
- 时序与事件：`memory_events` action=timeline 按时间查事件，action=graph 看 episode 与因果边；只返回当前会话可读且未被 memory_block 的记录。
- 词法：中文单字、功能词查询会被词法通道拒掉，换实义词再试。

## 2. 为什么注入了这条

- 注入块头部有 8 位 id；用 `memory_get` 取全文确认是否真的相关。
- 带「（联想）」标记的是图增强补召回，不是直接命中。
- 面板「审计」页能看到每轮的候选、过滤、省略原因（top_k / budget / conflict / hook）。

## 3. 写入被拒

按错误码处理：

| 错误码 | 处理 |
|---|---|
| SCOPE_DESCRIPTION_REQUIRED | 新建自定义作用域时补 `scopeDescription` |
| SCOPE_BLOCKED | 该作用域被屏蔽，先 `memory_block` unblock |
| SECRET_DETECTED | 内容命中凭据规则，删掉密钥再写 |
| HOOK_REJECTED | 规则钩子否决，按提示改内容；用 `memory_get` 取关联规则全文 |
| SUPERSEDES_UNKNOWN | 旧 id 不存在，先用 `memory_get` 确认完整 id |

## 4. 结构问题

`memory_repair` mode=check 巡检；发现坏行再 mode=fix（会隔离到 `.bad-时间戳`）。

## 5. 恢复

- 被自动冲突裁决写入 `validUntil`：确认是误判后 `memory_restore` mode=validity id=...（同时清除冲突标记）。
- 面板记录页对已失效记录也提供「恢复失效」按钮；它只清除自动失效/冲突/休眠标记，不会绕过墓碑、隔离、候选状态、新版取代或 TTL 过期。
- 被 `memory_forget` 或容量淘汰软删：`memory_restore` mode=forgotten；`force` 只在用户确认后用于过期墓碑或被新版取代的记录。
- 恢复前先 `memory_diff` / `memory_get` 确认是不是新版才该保留；恢复后重新检索确认可见，再跑 `memory_repair` check。
