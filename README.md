![浦涵 的赞赏码](./sponsor-qr.png)

## 0.0.7 本版新增（含 0.0.6 能力）

- **可靠性**：`proactiveTick` 每日自动快照（`backup.enabled/intervalHours/keep` 可调，默认 24h、保留 14 份）+ 手动恢复/导入导出保留；`createBackup(now)` 支持注入时间戳。
- **冲突裁决落地**：后台分析冲突不再「只记不落地」——`autoAdjudicateAnalysisConflicts` 现在真正执行 invalidate-old / merge 并如实写 `resolution.applied`；低相似冲突按 `analysis.conflictMinSimilarity`（默认 0.6）标记 ignored；merge/invalidate 前经 LLM 复核（`analysis.conflictLlmReview`，可关）；`analysis.maxConflicts`（默认 500）封顶老化。
- **关系分级**：`analysis.autoIgnoreBelow` 默认改为 `确认阈值-0.2`（0.75→0.55），留出「待复核」档；旧调参里忽略阈值≥确认阈值时自动拉开。
- **查询路由**：新增本地时间解析（今天/昨天/前天/上周/本周/上月/去年/最近N天/具体日期 → 时间窗，空窗自动回退不丢结果）；关系问句（含「关系/关联/联系/relation」且点出两端实体）直查已确认关系并加权来源记忆（`diagnostics.timeWindow` / `relationDirect`）。
- **分层摘要**：日摘要生成走云端 LLM（脱敏后；`cognitive.hierarchy.llm` 可关），失败回退规则摘要；主题/全局摘要继承。
- **LLM 判分校准**：`calibrateAbstention()` 采样硬回放题 + 负例，云端 LLM 判相关性后网格搜索最优拒答阈值（`abstention.minLexRatio/minVector`），只在基线准确率提升 ≥5% 时写回；`proactiveTick` 每日自动跑（`abstention.calibrate` 可关）。
- **重排提速**：新增 `llm.rerankTimeoutMs`（默认 1500ms，超时回退原排序）与失败冷却 `llm.rerankCooldownMs`（默认 5 分钟，冷却期诊断 `llm-cooldown`）。
- **质量门禁 + 故障注入**：新增 `npm run quality:gate`（合成语料 + 真实检索路径 + 硬回放 + 负例，门禁 Recall@5/nDCG/MRR/误命中率/延迟）；CI 增加该步骤、每日定时（cron）与 LoCoMo 2 段夜间门禁（`--min-r5 0.50`）；新增向量不可达 / JSONL 坏行 / 附件缺失三个故障注入测试。
- **修复**：词法索引候选过滤不再把 df=0 的查询词当成「有区分度词」（小库下带新词的查询不再清空候选集）；补齐 0.0.6 遗留的两处类型错误。
- **实测（2027-01-02 副本）**：测试 1745 项（1744 通过 / 1 跳过）；quality:gate 通过（Recall@5 93.3% · nDCG@10 .836 · MRR .803 · 负例 0 误命中）；LoCoMo10 2 段 233 题 R@5 55.8% / R@10 64.8% / MRR .476；回放 hardScore 0.844（n=15，库已增至 195+ 条；拒答 2/6 为库内已有记录含负例原文所致，非门控回归）。

## 0.0.6 本版新增（含 0.0.5 能力）

- **检索质量**：英文自然查询不再误判为代码（`queryProfile` 只把带数字/路径/下划线/camelCase 的 token 当标识符）；混合打分里词法不再拉低强向量命中（`recallScore = max(vector, blended)`）。
- **历史时点 asOf**：只取该时刻已存在的记录（按 `createdAt` 过滤未来记录）；历史检索不做跨时期近似合并（保留被更新的旧版本）；asOf 排名用纯相关性（不走激活场/强度衰减）。
- **拒答**：新增低相关拒答门控（直接命中无实义词法支持且最大向量分 <0.55 时返回空；`core.abstention.*` 可调），无意义提问误命中 2/6 → 0/6。
- **重排**：新增歧义门控（首条分数明显领先时跳过 LLM，省时省钱，`core.llm.rerankGate*` 可调）；重排只在原 top-K 结果集合内调整顺序，R@5 / R@K 不再下降；`memory_insight evaluate` 样本 16→25。
- **关系保留**：合并封顶 500 时按 手动/已确认/建议/忽略 的优先级保留，确认关系不再被新建议或忽略项挤出。
- **评测口径修正**：relation 样本的目标记忆必须真的包含两个实体（旧口径随便取 `sourceMemIds[0]` 不公平）；LoCoMo / LongMemEval 脚本结果随检索修复重测。
- **实测（2026-12-30 副本）**：easy R@5 100%；hardScore **0.802→0.853**；question R@1 **53→61%**；relation R@5 **55→65%**；asof R@1 37→47%、R@5 84→100%；拒答 **2/6→0/6**；LoCoMo10 2 段 233 题 R@5 **20.6→55.8%**、R@10 28.3→65.2%、MRR .171→.477；测试 1723 项（1722 通过 / 1 跳过）。

- **分析引擎真异步**：`analyzeMemories` 在 `worker_threads` 中执行，主线程不再被分析阻塞；worker 不可用时自动回退主线程分片。`analysisRunner()` 可查最近一次执行方式（`worker` / `inline`）。
- **多模态附件**：`memory_save` 新增 `attachments`（JSON 数组字符串）：支持图片（png/jpg/webp/gif）与 PDF；按 sha256 落盘到 `~/.dsh-memory/attachments/` 去重（每条最多 4 个、单个 ≤4MB）；`caption`/`name` 进入词法检索；`memory_get` 加 `fields: ["attachments"]` 取元数据（含本地 path）；面板记录页显示缩略图；无引用附件由维护自动回收。
- **公开基准**：新增 `tools/eval/locomo.mjs`（LoCoMo10）与 `tools/eval/longmemeval-public.mjs`（LongMemEval_s 抽样），按证据召回口径实测（结果见下表）。
- **修复**：`spawn.enabled=false` 且接外部向量服务时不再被误判为「向量加载中」（之前启动后前 3 分钟检索会跳过向量）。

## 与其他记忆系统的对比

**图例**：✅ 原生支持 · ⚠️ 部分支持 / 需额外配置 · ❌ 明确不支持 · — 官方未公开或本次未核对  
对比信息按各项目官方 README / 文档（2026-12-30）核对；标注「实测」的是本机运行数据。GitHub ⭐ 为数当日 API 实测值。

### 定位与部署

| 能力 | 拾忆 RecallNest | Mem0 | Graphiti / Zep | Letta | Cognee | MemOS |
| --- | --- | --- | --- | --- | --- | --- |
| 定位 | 本地优先的 DSH 记忆系统 | 记忆层 SDK / 云平台 | 时序知识图谱框架 / 云平台 | 有状态 Agent 运行时 | 开源 AI 记忆平台 | 记忆操作系统（框架 + 插件） |
| 开源许可 | ✅ MIT | ✅ Apache-2.0 | ✅ Apache-2.0 | ✅ Apache-2.0 | ✅ Apache-2.0 | ✅ Apache-2.0 |
| 数据留本机 | ✅ 本地 JSONL + 本地 bge-m3 | ⚠️ 可自托管，需 LLM | ⚠️ 自托管需图库 + LLM | ⚠️ 自托管需服务 + 模型 | ✅ 无 key 可本地小模型 | ⚠️ 本地插件可行，核心需模型 |
| 离线可用 | ✅ 无 LLM 可回退纯词法 | ⚠️ 需模型 | ⚠️ 需模型 | ⚠️ 需模型 | ✅ 本地小模型 | ⚠️ 本地插件 100% 本地 |
| 开箱依赖 | ✅ 零外部数据库 | ❌ 需向量库 + LLM | ❌ 需 Neo4j 等图库 + LLM | ❌ 需服务/DB + 模型 | ⚠️ 需图库/向量库 | ⚠️ SQLite/图库/模型 |
| 接口与生态 | ✅ 21 工具 + 6 技能 + 7 页面板 | ✅ SDK/REST/控制台 | ✅ 框架 + MCP/REST + 平台 | ✅ CLI/Server/SDK/ADE | ✅ 库/平台/插件 | ✅ API + DSH 本地/云插件 |
| GitHub ⭐（2026-12-30） | 7 | 71,154 | 34,043（Zep 5,063） | 25,872 | 34,304 | 12,729 |
| 免费无付费墙 | ✅ MIT | ⚠️ 开源 + 云付费 | ⚠️ 开源 + Zep 付费 | ✅ 开源 + 可选云 | ✅ 开源 + 商业版 | ✅ 开源 + 云插件 |

### 记忆表示

| 能力 | 拾忆 RecallNest | Mem0 | Graphiti / Zep | Letta | Cognee | MemOS |
| --- | --- | --- | --- | --- | --- | --- |
| 强类型记忆（事实/偏好/流程/规则/待办…） | ✅ 9 类 + 重要度/标签/触发词/到期 | ⚠️ 自由文本 + metadata | ⚠️ 实体/事实/Episode + 自定义类型 | ⚠️ 可编辑 memory blocks | ✅ 本体 + 自定义模型 | ⚠️ 多模态（文本/图像/工具轨迹/角色） |
| 情景 / 事件模型 | ✅ Episode→Event→Fact + 自动情景 + 因果边 | ❌ | ✅ Episode 溯源 | ✅ recall（对话历史） | ✅ 会话 + 数据源→图 | ⚠️ 任务轨迹 L1–L3（插件） |
| 知识图谱（实体-关系） | ✅ 关系引擎 + PPR + 力导向网 | ⚠️ 旧版可选图，新算法改实体链接 | ✅ 核心即时序图 | ❌ | ✅ 图 + 向量 + 本体 | ✅ 图结构记忆 |
| 双时态 / 有效期 / asOf | ✅ validFrom/validUntil + asOf | ⚠️ 时间感知检索 | ✅ 事实有效期 + 历史查询 | ❌ | ✅ 事实有效期（valid_to） | — |
| 版本链 / 取代（supersedes） | ✅ memory_diff + 因果边 | ⚠️ 平台历史 | ✅ 旧事实失效留痕 | ⚠️ 可编辑 | ⚠️ 未核对 | ✅ 反馈修正替换 |
| 冲突检测 / 自动裁决 | ✅ 规则 + LLM 自动仲裁，0 待人工 | ✅ 自动消解矛盾 | ✅ 自动失效（留历史） | ❌ | ✅ 时序有效性 + 矛盾检测 | ⚠️ 反馈修正 |
| 关系置信度 / 自动确认忽略 | ✅ 四因子公式 + 自动确认/忽略 | — | — | — | — | — |
| 聚类 / 演化 / 时间线 | ✅ 16 簇 / 100 路径 / 200 演化（实测） | ❌ | ⚠️ 实体摘要演化 + 社区 | ❌ | ⚠️ 图可视化 | — |
| 多跳推理 / 路径 | ✅ 2-hop 路径 + 因果边 | — | ✅ 图遍历混合检索 | ❌ | ✅ 图推理 | ⚠️ |
| 多模态 | ⚠️ 文本 + 图片/PDF 附件（caption 检索，无视觉向量） | ⚠️ 平台多模态 | ⚠️ 文本/结构化 | ⚠️ 文本 | ⚠️ 文本/代码/媒体（需 key） | ✅ 文本/图像/工具轨迹/角色 |

### 检索与质量

| 能力 | 拾忆 RecallNest | Mem0 | Graphiti / Zep | Letta | Cognee | MemOS |
| --- | --- | --- | --- | --- | --- | --- |
| 向量语义 | ✅ 本地 bge-m3 1024d | ✅ 可配 embedder | ✅ 可配 embedder | ✅ | ✅ | ✅ |
| 关键词 / BM25 | ✅ BM25 | ✅ BM25 | ✅ 关键词 | ✅ recall 向量+关键词 | ✅ 关键词策略 | ✅ FTS5 |
| 混合融合 | ✅ RRF | ✅ 语义+BM25+实体 | ✅ 多策略 + RRF/MMR/Cross-Encoder | ⚠️ | ✅ 自动路由 | ✅ FTS5+向量 |
| 图增强多跳 | ✅ PPR + 门控 | — | ✅ 图遍历 | ❌ | ✅ 图检索 | ⚠️ |
| LLM 重排（可开关） | ✅ topN 可调 + 每日预算 | — | ✅ 可配 reranker（非 LLM） | ❌ | — | — |
| 查询改写 | ✅ 弱结果触发 + 预算 | — | — | — | — | — |
| 双过程快路径 | ✅ | — | — | — | — | — |
| 延迟（本机实测） | ✅ 70.0ms / 586.0ms | 官方 p50 0.88–1.09s（基准口径） | 论文口径低延迟 | — | — | — |
| 拒答（无答案不误命中） | ✅ 6/6 无误命中 | — | — | — | — | — |
| 可解释诊断 | ✅ explain + 激活分解 + 检索诊断 | ⚠️ | ⚠️ | — | — | — |
| 公开基准 | ⚠️ 自建回放 hard 0.853（191 条副本：easy R@5 100%、question R@1 61%、relation R@5 65%、asof R@5 100%、拒答 0/6）；LoCoMo10 2 段 233 题 R@5 55.8% / R@10 65.2%；LongMemEval_s 5 题仅词法 R@5 100%（小样本） | ✅ LoCoMo 92.5 / LongMemEval 94.4（平台） | ✅ 论文 LongMemEval / DMR | — | — | ✅ LoCoMo 88.83 / LongMemEval 89.20 |
| 重排 A/B（25 样本） | ✅ 只调顺序不改 top-K 集合（R@K 不降）+ 歧义门控省调用；样本 16→25 | — | — | — | — | — |
| HNSW-lite ANN | ✅ 向量数 ≥2000 自动启用 | — | — | — | — | — |

### 写入与生命周期

| 能力 | 拾忆 RecallNest | Mem0 | Graphiti / Zep | Letta | Cognee | MemOS |
| --- | --- | --- | --- | --- | --- | --- |
| LLM 自动抽取 | ✅ 轮末抓取 + 每日配额 | ✅ 单次 ADD 抽取 | ✅ 自动建图 | ⚠️ Agent 自管理 + 后台整理 | ✅ cognify/remember | ✅ 异步 MemScheduler |
| 候选 / 自动裁决 | ✅ 候选→按置信度自动采纳/拒绝 | — | — | ⚠️ Agent 决定 | ⚠️ improve 反馈 | ⚠️ 反馈修正 |
| 去重 / 合并 / 巩固 | ✅ 巩固 + 合并 + 近重复 | ✅ | ✅ 实体/边去重 | ⚠️ | ✅ improve | ✅ smart dedup |
| 衰减 / 休眠 / 归档 / 清理 | ✅ 衰减、休眠、低价值归档、TTL、墓碑、purge/evict、空会话回收 | — | ⚠️ 只失效不清理 | ⚠️ archival 持久 | — | — |
| 恢复 / 回滚 | ✅ restore / diff / 墓碑 / 失效恢复 | ⚠️ 平台历史 | ✅ 历史时刻查询 | ⚠️ | ⚠️ | ✅ 反馈修正 |
| 每日 LLM 预算 | ✅ 200000 tokens/天（可调） | — | — | — | — | — |
| AI 自动调参 + 回滚门禁 | ✅ 影子质量门禁（Recall@5/nDCG） | ❌ | ❌ | ❌ | ❌ | ❌ |
| 定时待办 / TTL / 过期 | ✅ expiresAt / validUntil / dueAt | — | ✅ 时效 | — | ✅ valid_to | — |
| 自动分析（关系/聚类/路径/冲突） | ✅ worker 线程 + 15 分钟间隔 + 增量；500 关系 / 16 簇 / 100 路径（实测） | — | ⚠️ 自动失效 | — | — | — |

### 安全、治理与可观测

| 能力 | 拾忆 RecallNest | Mem0 | Graphiti / Zep | Letta | Cognee | MemOS |
| --- | --- | --- | --- | --- | --- | --- |
| 作用域 / 隔离 / 权限 | ✅ global/project/session/自定义 + 读写权限 + 越权审批 | ✅ user/agent/session | ⚠️ 需自建租户（Zep 平台有） | ✅ Agent/block 隔离 | ✅ dataset 隔离 | ✅ MemCube 隔离/共享 |
| PII 加密 | ✅ 默认开启 | — | — | — | — | — |
| LLM 调用前脱敏 | ✅ 统一 redactSecrets | — | — | — | — | — |
| 审计链（哈希链） | ✅ ledger + 关系/冲突留痕 | ⚠️ 平台历史 | ⚠️ 事实溯源 | — | — | — |
| 健康分 / 自省 | ✅ 98.3/100、memory_insight | — | — | — | — | — |
| 能力快照 / 降级原因 | ✅ 全开/纯本地/底线 + 原因码 | — | — | — | — | — |
| LLM 预算 / 后台任务可见 | ✅ | — | — | — | — | — |
| 规则代码钩子 | ✅ memory_hooks | ❌ | ❌ | ❌ | ❌ | ❌ |
| 备份 / 导入导出 / 迁移 | ✅ export/import + 快照 + 备份 | ⚠️ 平台 API | ⚠️ 图库自带 | ⚠️ | ✅ COGX 可导 Mem0/Letta/Zep/Graphiti | ⚠️ |
| 内置自动化测试 | ✅ 1745 项（1744 通过 / 1 跳过） | ⚠️ CI | ⚠️ CI | ⚠️ CI | ⚠️ CI | ⚠️ CI |
| 可视化面板 | ✅ 7 页 + 力导向网络 | ✅ 平台控制台 | ⚠️ 需 Zep 平台 | ✅ ADE | ⚠️ 图可视化 | ✅ Memory Viewer |

### 云端助手内置记忆

| 能力 | 拾忆 RecallNest | ChatGPT 记忆 | Claude 记忆 |
| --- | --- | --- | --- |
| 运行形态 | ✅ 本机 / 自托管 | ❌ 云端 | ❌ 云端 |
| 记忆来源 | ✅ 对话抽取 + 手动 + 分析关系 | ✅ 过往聊天 / 已保存记忆 / 自定义指令 / 文件 / 连接应用 | ✅ 聊天记忆（主题保存）+ 搜索过往聊天 + 项目 |
| 知识图谱 | ✅ | ❌ | ❌ |
| 双时态 / 有效期 | ✅ | ❌ | ❌ |
| 记忆编辑 / 删除 | ✅ 工具 + 面板（含 diff / 版本链） | ✅ 记忆摘要、已保存记忆可编辑/删除/「不再提及」 | ✅ 可查看/编辑已保存内容 |
| 导出 / 迁移 | ✅ JSONL export/import + 快照 | ⚠️ 账号级数据导出 | ⚠️ 账号级数据导出 |
| 离线 / 本地模型 | ✅ | ❌ | ❌ |
| 编程接口 | ✅ 21 工具 + 面板 API | ⚠️ 无公开记忆 API | ⚠️ 无公开记忆 API |
| 隐私机制 | ✅ 本地存储 + PII 加密 + 出站脱敏 | ⚠️ 平台隐私设置 | ⚠️ 平台隐私设置 |

### 对比口径与来源

- 「实测」数据来自本机副本（Android/Termux，DeepSeek Harness，2027-01-02 0.0.7 源码）：自动化测试 1745 项（1744 通过 / 1 跳过）；真实回放（195+ 条副本、向量+词法）hardScore 0.844（n=15）、asof R@5 100%（R@1 47%）、relation R@5 80%（n=20，目标＝含两实体的记忆）、question R@5 80%；拒答 6 条误命中 2（库内一条记录含负例原文，非门控回归）；第 8 节 quality:gate 通过（Recall@5 93.3% · nDCG .836 · 负例 0/4）。0.0.6 数据（191 条副本）见上节。
- 线上 0.0.5 运行态（2027-01-01 重启后实测）：记忆库 195 条；关系 500（确认 299 / 忽略 201）；冲突 966 全部已裁决；16 簇 / 100 路径 / 200 演化；健康分 98/100；重排对照 16 条硬样本关 R@5 88% / nDCG .701 / MRR .628 / 346ms，开 R@5 81% / nDCG .816 / MRR .762（delta +0.026）。
- 公开基准口径：LoCoMo10 取前 2 段对话、233 条可答题（cat1–4），逐轮（含日期）入库、向量+词法检索 top10，证据指回 dia_id；非官方 LLM 判分 QA 分，cat5 对抗题未计。LongMemEval_s 500 题等距抽 5 题，haystack 会话按 ≤3000 字切块入库（仅词法、向量关闭），命中证据会话即算；小样本，非官方 QA 分。脚本：`tools/eval/locomo.mjs`（`--convs 0` 全量 10 段）、`tools/eval/longmemeval-public.mjs`（`--limit 500` 全量；`--vector 1` 开向量较慢）。
- 注：0.0.5 修掉了「`spawn.enabled=false` 且接外部向量服务时被误判为向量加载中、启动后前 3 分钟检索跳过向量」的 bug；此前版本的实测数字因此偏差（例如拒答此前报 0 误命中，修正后真实为 2/6 误命中）。
- 对比项目功能可能随版本变化，以各项目官方文档为准；"—" 表示官方文档未公开或本次未核对，不代表必然没有。
- LangMem（MIT，1,835 ⭐）提供记忆 SDK（hot-path 工具 + 后台整理），不是完整记忆系统，故未列入主表。
- 来源：[Mem0](https://github.com/mem0ai/mem0) · [Graphiti](https://github.com/getzep/graphiti) · [Zep 检索文档](https://help.getzep.com/v2/graphiti/working-with-data/searching) · [Zep 论文](https://arxiv.org/abs/2501.13956) · [Letta](https://github.com/letta-ai/letta) · [Cognee](https://github.com/topoteretes/cognee) · [Cognee 文档](https://docs.cognee.ai) · [Cognee 时序图](https://www.cognee.ai/temporal-knowledge-graph) · [MemOS](https://github.com/MemTensor/MemOS) · [ChatGPT 记忆](https://help.openai.com/en/articles/8590148-memory-faq) · [Claude 记忆](https://support.claude.com/zh-CN/articles/11817273) · [LangMem](https://github.com/langchain-ai/langmem)
