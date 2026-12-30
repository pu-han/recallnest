                                                                                                                                                                                                                                      
import { MEMORY_FEATURE_SPECS, scopeDisplayName,                         } from '../provider/kernel.js';
                                                   
                            
                  
                           
  
export const DEDUPE_NOTE = '本次请求部分记忆摘要因上下文去重机制被省略，若要获取完整内容请使用 memory_get';
export const shortId = (id        )         => id.slice(0, 8);
const day = (value         )         => typeof value === 'number' && Number.isFinite(value) ? new Date(value).toISOString().slice(0, 10) : '';
const joinList = (value         )         => Array.isArray(value) ? value.map(String).filter((v) => v !== '').join(', ') : '';
function explainLine(hit                                 )         {
    const explain = hit.explain;
    if (explain === undefined)
        return '';
    const parts           = [];
    if (explain.fastPath === true)
        parts.push('双过程快通道（跳过语义向量检索）');
    if (explain.graphExpanded === true)
        parts.push('图/时序补召回');
    const num = (value         )         => typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : '?';
    if (explain.lexical !== undefined) {
        const ratio = explain.lexical.ratio;
        parts.push(`词法 ${num(explain.lexical.score)}${typeof ratio === 'number' ? `（覆盖 ${Math.round(ratio * 100)}%）` : ''}`);
    }
    if (explain.vector !== undefined)
        parts.push(`向量 ${num(explain.vector.score)}`);
    if (explain.recallScore !== undefined)
        parts.push(`相关 ${num(explain.recallScore)}`);
    if (explain.rankBeforeRerank !== undefined && explain.rank !== undefined)
        parts.push(`名次 ${explain.rankBeforeRerank}→${explain.rank}${explain.reranked === true ? '（重排）' : ''}`);
    else if (explain.rank !== undefined)
        parts.push(`名次 #${explain.rank}`);
    if (explain.scoreBeforeRerank !== undefined && explain.reranked === true)
        parts.push(`重排前分 ${num(explain.scoreBeforeRerank)}→${hit.score.toFixed(2)}`);
    const activation = explain.activation;
    if (activation !== undefined) {
        const n = (key        )         => {
            const value = activation[key];
            return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : '?';
        };
        parts.push(`激活分解 score=${n('score')} 相关=${n('relevance')} 保持=${n('retention')} 效用=${n('utility')} 重要=${n('importance')} 置信=${n('confidence')} 联想=${n('association')} 情境=${n('contextBoost')}`);
    }
    return parts.join('；');
}
function diagnosticsLine(diagnostics                             )         {
    if (diagnostics === undefined)
        return '';
    const parts           = [];
    if (typeof diagnostics.latencyMs === 'number')
        parts.push(`耗时 ${diagnostics.latencyMs.toFixed(1)}ms`);
    if (typeof diagnostics.candidateCount === 'number')
        parts.push(`候选 ${diagnostics.candidateCount}`);
    if (typeof diagnostics.returned === 'number')
        parts.push(`返回 ${diagnostics.returned}`);
    if (typeof diagnostics.belowFloorDropped === 'number')
        parts.push(`低分淘汰 ${diagnostics.belowFloorDropped}`);
    if (typeof diagnostics.dedupeMerged === 'number')
        parts.push(`去重合并 ${diagnostics.dedupeMerged}`);
    if (diagnostics.fastPath === true)
        parts.push('快通道');
    if (typeof diagnostics.effectiveMinCoverage === 'number')
        parts.push(`阈值 ${diagnostics.effectiveMinCoverage.toFixed(2)}`);
    if (diagnostics.vectorUsed === false)
        parts.push('未用向量');
    if (diagnostics.rerank !== undefined && diagnostics.rerank !== 'none')
        parts.push(`重排 ${diagnostics.rerank}`);
    if (diagnostics.rerank === 'none' && diagnostics.rerankReason !== undefined)
        parts.push(`重排失败 ${diagnostics.rerankReason}`);
    return parts.length === 0 ? '' : `检索诊断：${parts.join(' · ')}`;
}
const CAPABILITY_REASON_TEXT                                   = {
    ok: '正常',
    'vector-disabled': '向量已关闭',
    'vector-unconfigured': '向量未配置',
    'vector-warming': '向量预热中',
    'vector-unhealthy': '向量不可用',
    'llm-unavailable': 'LLM 服务不可用',
    'no-model': '未选择可用模型',
    'provider-unavailable': '模型 provider 未注册',
    'model-unavailable': '模型不在宿主目录',
    'model-checking': '模型校验中',
    'llm-circuit-open': 'LLM 熔断中',
    'llm-probe-failed': '能力探测失败',
};
function capabilityReason(reason         )         {
    if (typeof reason !== 'string' || reason === '')
        return '';
    return CAPABILITY_REASON_TEXT[reason] ?? reason;
}
function capabilitySummary(capability                                )         {
    if (capability === undefined)
        return '';
    const vector = capability.vector.available ? '可用' : capability.vector.enabled ? `不可用（${capabilityReason(capability.vector.reason)}）` : '关闭';
    const llm = capability.llm.available ? '可用' : capability.llm.enabled ? `不可用（${capabilityReason(capability.llm.reason)}）` : '关闭';
    const fallback = capability.reasons.length > 0 ? ` · 回退 ${capability.reasons.map(capabilityReason).join('/')}` : '';
    return `能力：${capability.label}（${capability.mode}） · 向量 ${vector} · LLM ${llm}${fallback}`;
}
export function renderStatusResult(value                    )         {
    const vector = value.vector;
    const llm = value.llm;
    const vectorState = vector.available
        ? `可用${vector.model ? ` · ${vector.model}${vector.dims ? ` (${vector.dims}d)` : ''}` : ''}`
        : vector.enabled ? `不可用（${capabilityReason(vector.reason)}）` : '关闭';
    const llmRoute = llm.provider || llm.model ? ` · ${llm.provider || '?'}/${llm.model || '?'}` : '';
    const llmSource = llm.source && llm.source !== 'none' ? ` · ${llm.source === 'selected' ? '指定模型' : '当前模型'}` : '';
    const llmState = (llm.available
        ? '可用'
        : llm.enabled ? `不可用（${capabilityReason(llm.reason)}）` : '关闭') + llmRoute + llmSource;
    const labels = new Map(MEMORY_FEATURE_SPECS.map((spec) => [spec.id, spec.label]));
    const features = Object.entries(value.features).map(([id, feature]) => {
        const label = labels.get(id) ?? id;
        const state = feature.available
            ? '可用'
            : feature.enabled ? `不可用（${capabilityReason(feature.reason)}）` : '关闭';
        return `${label}=${state}`;
    });
    const lines = [
        `记忆能力：${value.label}（${value.mode}） · revision ${value.revision}`,
        `向量：${vectorState}`,
        `LLM：${llmState}`,
    ];
    if (features.length > 0)
        lines.push(`功能：${features.join('；')}`);
    if (value.reasons.length > 0)
        lines.push(`回退原因：${value.reasons.map(capabilityReason).join('、')}`);
    if (value.issues.length > 0)
        lines.push(`问题：${value.issues.map((issue) => `${issue.severity}:${issue.code}=${issue.message}`).join('；')}`);
    if (value.cause !== undefined && value.cause !== '')
        lines.push(`最近触发：${value.cause}`);
    if (value.usage !== undefined) {
        const usage = value.usage;
        lines.push(`LLM 预算：今日 ${usage.llm.usedToday}/${usage.llm.budgetTokens} tokens`);
        const analysis = usage.analysis;
        const stamp = (ts                    )         => {
            if (typeof ts !== 'number' || !Number.isFinite(ts))
                return '—';
            const date = new Date(ts);
            const pad = (value        )         => String(value).padStart(2, '0');
            return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
        };
        lines.push(`分析：${analysis.relations} 条关系（确认 ${analysis.confirmed} / 推荐 ${analysis.suggested} / 忽略 ${analysis.ignored}） · 待裁决冲突 ${analysis.conflictsPending} · ${analysis.clusters} 簇 / ${analysis.paths} 路径 · 最近 ${stamp(analysis.lastAnalyzedAt)}${analysis.mode ? ` · ${analysis.mode}` : ''}${analysis.engine ? ` · 引擎 ${analysis.engine}` : ''}`);
        const background = usage.background;
        const parts = [`抽取 ${background.extract.count}/${background.extract.maxPerDay}${background.extract.dayKey ? `（${background.extract.dayKey}）` : ''}`];
        if (background.selfTune !== undefined)
            parts.push(`调参 ${stamp(background.selfTune.lastAt)}（每 ${background.selfTune.intervalHours ?? '?'}h）`);
        if (background.replay !== undefined)
            parts.push(`回放 ${stamp(background.replay.lastAt)}（每 ${background.replay.intervalHours ?? '?'}h）`);
        if (background.induction !== undefined)
            parts.push(`归纳 ${stamp(background.induction.lastAt)}（每 ${background.induction.intervalHours ?? '?'}h）`);
        lines.push(`后台：${parts.join(' · ')}`);
    }
    return lines.join('\n');
}
export function renderWithheldNote(withheld                          )         {
    if (withheld === undefined || withheld.count <= 0)
        return '';
    const count = withheld.count;
    switch (withheld.reason) {
        case 'out-of-scope':
            return `另有 ${count} 条记忆在本会话的可见域外（限制等级：普通限制），本次没有弹审批。要看正文需要显式发起：用 memory_search 带 requestApproval=true 重发同一次搜索（会弹审批），或用 memory_scopes(action="request") 申请该作用域的会话权限。`;
        case 'rejected':
            return `另有 ${count} 条记忆在本会话的可见域外，用户拒绝了本次访问（限制等级：普通限制），未返回。如确实需要，请让用户调整「记忆范围」后重试。`;
        case 'timeout':
            return `另有 ${count} 条记忆在本会话的可见域外，审批在 5 分钟内没有得到答复，已按拒绝处理，未返回。如确实需要，请让用户调整「记忆范围」后重试。`;
        case 'unavailable':
            return `另有 ${count} 条记忆在本会话的可见域外，当前环境无法发起审批，未返回。`;
        case 'partial':
            return `另有 ${count} 条记忆在本会话的可见域外，用户在本次审批中只允许了其余条目（限制等级：普通限制），未返回。如确实需要，请让用户调整「记忆范围」后重试。`;
        case 'absolute':
            return `另有 ${count} 条记忆在本会话的可见域外，当前限制等级为「绝对限制」，不会发起审批，未返回。如确实是本次任务需要的内容，请让用户调整「记忆范围」后重试。`;
        case 'read-disabled':
            return `另有 ${count} 条记忆所在的作用域在本会话记忆范围里被标记为「不可读」（可读/可写按钮），未返回。如确实需要，请让用户打开该作用域的「可读」状态后重试。`;
        case 'scope-disabled':
            return `另有 ${count} 条记忆所在的作用域已被配置关闭（global / project / session / custom 开关），未返回。如确实需要，请让用户打开对应类型的作用域。`;
        case 'blocked':
            return `另有 ${count} 条记忆被你主动屏蔽了（会话级或工作区级），未返回。要恢复请用 memory_block({action:"unblock", ...}) 解除，或用 memory_block({action:"list"}) 看当前清单。`;
        default:
            return '';
    }
}
export const OUT_OF_SCOPE_INDEX_NOTE = '以上只列了作用域，不含任何记忆内容。需要正文时：用 memory_search 带 requestApproval=true 重新发起同一次搜索（会弹审批），或用 memory_scopes(action="request") 申请该作用域的本会话权限。';
function renderOutOfScopeIndex(outOfScope                                         , label            )         {
    const total = outOfScope.scopes.reduce((sum, entry) => sum + entry.records, 0);
    const lines = outOfScope.scopes.map((entry) => {
        const text = typeof entry.description === 'string' ? entry.description.trim() : '';
        const description = text === '' ? '（未填写用途）' : text;
        const meta = [`${entry.records} 条`];
        if (entry.requestable === false)
            meta.push('不可申请');
        return `- ${label(entry.scope)}（${meta.join(' · ')}）：${description}`;
    });
    const head = `范围外命中（只列作用域与用途，不含条目内容）：${outOfScope.scopes.length} 个作用域 / ${total} 条`;
    return [head, ...lines, '', OUT_OF_SCOPE_INDEX_NOTE].join('\n');
}
export function renderSearchResult(value              , label            )         {
    const index = value.outOfScope !== undefined && value.outOfScope.scopes.length > 0
        ? renderOutOfScopeIndex(value.outOfScope, label)
        : '';
    const note = index !== '' && value.withheld?.reason === 'out-of-scope'
        ? ''
        : renderWithheldNote(value.withheld);
    const capability = capabilitySummary(value.capabilities);
    if (value.records.length === 0) {
        const hint = value.coverage?.covered === false && value.coverage.hint !== undefined ? value.coverage.hint : '';
        const diagnostics = diagnosticsLine(value.diagnostics);
        if (note === '' && index === '' && hint === '' && diagnostics === '' && capability === '')
            return '没有找到相关记忆。';
        return ['没有找到可见范围内的相关记忆。', hint, index, note, diagnostics, capability].filter((part) => part !== '').join('\n\n');
    }
    const shown           = [];
    const bare           = [];
    for (const hit of value.records) {
        if (hit.deduped === true) {
            bare.push(shortId(hit.id));
            continue;
        }
        const tags = joinList(hit.tags);
        const meta = `${label(hit.scope)}/${hit.kind}${tags === '' ? '' : ` · ${tags}`}${hit.graphExpanded === true ? ' · 联想' : ''}`;
        const explanation = explainLine(hit);
        shown.push(`[${hit.score.toFixed(3)}] ${shortId(hit.id)} (${meta}) ${hit.summary}${explanation === '' ? '' : `\n  说明：${explanation}`}`);
    }
    const body = [shown.join('\n'), bare.join('\n')].filter((part) => part !== '').join('\n\n');
    const coverageNote = value.coverage?.covered === false && value.coverage.hint !== undefined ? value.coverage.hint : '';
    const diagnostics = diagnosticsLine(value.diagnostics);
    const tail = [bare.length > 0 ? DEDUPE_NOTE : '', index, note, coverageNote, diagnostics, capability].filter((part) => part !== '').join('\n\n');
    return tail === '' ? body : `${body}\n\n${tail}`;
}
export function renderListResult(value            , label            )         {
    let omitted = 0;
    const body = value.records.length === 0
        ? '该作用域还没有记忆。'
        : value.records.map((record) => {
            if (record.deduped === true) {
                omitted += 1;
                return shortId(record.id);
            }
            const full = record.fullTime;
            const timeLine = full === undefined
                ? ''
                : ` [创建 ${full.createdAt} · 更新 ${full.updatedAt}${full.expiresAt !== undefined ? ` · 过期 ${full.expiresAt}` : ''}]`;
            return `(${label(record.scope)}/${record.kind})${timeLine} ${record.content}`;
        }).join('\n');
    const note = renderWithheldNote(value.withheld);
    const tail = [omitted > 0 ? DEDUPE_NOTE : '', note].filter((part) => part !== '').join('\n\n');
    return tail === '' ? body : `${body}\n\n${tail}`;
}
export function renderScopesResult(value                  , label            )         {
    if ('results' in value) {
        if (value.results.length === 0)
            return '没有需要申请的作用域权限。';
        const statusText = (status        )         => {
            switch (status) {
                case 'granted': return '已授予（本会话）';
                case 'already-allowed': return '本来就允许';
                case 'already-granted': return '已有本会话授权';
                case 'not-requestable': return '不可申请';
                case 'unavailable': return '作用域不可用';
                case 'denied': return '用户拒绝';
                case 'timeout': return '审批超时';
                case 'approval-unavailable': return '当前环境无法审批';
                default: return status;
            }
        };
        const reasonText = (reason                    )         => {
            switch (reason) {
                case 'ABSOLUTE_ISOLATION': return '（绝对限制）';
                case 'SCOPE_DISABLED': return '（作用域已关闭）';
                case 'READ_DISABLED': return '（用户已关闭可读）';
                case 'WRITE_DISABLED': return '（用户已关闭可写）';
                default: return '';
            }
        };
        const body = value.results.map((item) => `- ${label(item.scope)}：${item.permission === 'read' ? '只读' : '写入 / 删除'} → ${statusText(item.status)}${reasonText(item.reason)}`).join('\n');
        return `作用域权限申请结果：\n${body}`;
    }
    if ('scope' in value) {
        const name = value.name !== undefined && value.name !== '' ? scopeDisplayName(value.scope, value.name) : label(value.scope);
        const lines = [`作用域已更新：${name}（${value.scope}）`];
        if (value.description !== undefined) {
            lines.push(value.description === ''
                ? '- 用途：已清空（回退到按类型的默认描述）'
                : `- 用途：${value.description}`);
        }
        if (value.name !== undefined) {
            lines.push(value.name === '' ? '- 别名：已移除（显示名回退到作用域键）' : `- 别名：${value.name}`);
        }
        return lines.join('\n');
    }
    if (value.scopes.length === 0)
        return '当前没有可列出的作用域。';
    const body = value.scopes.map((item) => {
        const name = item.name !== undefined && item.name !== '' ? scopeDisplayName(item.scope, item.name) : label(item.scope);
        const description = item.description !== undefined && item.description.trim() !== ''
            ? item.description.trim()
            : '（未填写用途）';
        const meta           = [];
        if (item.records !== undefined)
            meta.push(`${item.records} 条`);
        if (item.archived === true) {
            meta.push(item.archivedKind === 'project'
                ? '已归档 · 面板里解除归档即恢复'
                : '已归档 · 恢复会话后自动恢复读写');
        }
        else if (item.blocked === true) {
            meta.push(`已屏蔽（${item.blockedLevel === 'workspace' ? '工作区级' : '会话级'}）· 解除后立刻复原`);
        }
        else if (item.inScope) {
            meta.push(item.accessStatus === 'default'
                ? '范围内'
                : item.accessStatus === 'read-only'
                    ? '范围内 · 只读'
                    : item.accessStatus === 'read-write'
                        ? '范围内 · 读写'
                        : '范围内 · 受限');
        }
        else if (item.readable || item.writable) {
            meta.push(`范围外 · 已授权${item.readable && item.writable ? '读写' : item.readable ? '只读' : '可写'}`);
        }
        else {
            const canRead = item.canRequestRead;
            const canWrite = item.canRequestWrite;
            meta.push(canRead || canWrite
                ? `范围外 · 可申请${canRead ? '只读' : ''}${canWrite ? (canRead ? '/读写' : '读写') : ''}`
                : '范围外 · 不可申请');
        }
        const initial = Array.isArray(item.initialRecords) && item.initialRecords.length > 0
            ? `\n  初始记录：${item.initialRecords.map((record) => `[${record.kind}] ${record.content}`).join(' / ')}`
            : '';
        return `- ${name}（${item.scope}）：${description}（${meta.join(' · ')}）${initial}`;
    }).join('\n');
    const tail = value.omitted > 0 ? `\n…另有 ${value.omitted} 个作用域未列出，可调整 limit。` : '';
    return `作用域目录（共 ${value.total} 个）：\n${body}${tail}`;
}
export function renderEventsResult(value              )         {
    const stamp = (value                    )         => typeof value === 'number' && Number.isFinite(value)
        ? new Date(value).toISOString().replace('T', ' ').slice(0, 16)
        : '?';
    const page = value.offset !== undefined || value.limit !== undefined || value.totalMatched !== undefined
        ? `（offset ${value.offset ?? 0}${value.limit !== undefined ? ` · limit ${value.limit}` : ''}${value.totalMatched !== undefined ? ` · 匹配 ${value.totalMatched}` : ''}）`
        : '';
    const head = value.action === 'graph'
        ? `事件图：显示 ${value.facts.length} 条（可见 ${value.visibleFacts} / 候选 ${value.totalFacts}）${page}，全图 ${value.episodeCount ?? value.episodes?.length ?? 0} 个情景 / ${value.causalEdgeCount ?? value.causalEdges?.length ?? 0} 条因果边（本页 ${value.episodes?.length ?? 0} 情景 / ${value.causalEdges?.length ?? 0} 因果边）`
        : `事件时间线：显示 ${value.facts.length} 条（可见 ${value.visibleFacts} / 候选 ${value.totalFacts}）${page}`;
    if (value.facts.length === 0)
        return `${head}。`;
    const lines = value.facts.map((fact) => {
        const at = fact.eventAt ?? fact.validFrom ?? fact.recordedAt;
        const episode = fact.episodeId !== undefined ? ` · ep=${fact.episodeId}` : '';
        const causes = fact.causes.length > 0 ? ` · causes=${fact.causes.map((id) => shortId(id)).join(',')}` : '';
        return `- ${stamp(at)} ${shortId(fact.id)} [${fact.kind}] ${fact.content.replace(/\s+/g, ' ').slice(0, 180)}${episode}${causes}`;
    });
    const tail = value.hasMore === true && value.nextOffset !== undefined
        ? `（还有更多；下一页 offset=${value.nextOffset}）`
        : value.truncated === true ? '（结果已截断；可缩小范围或调大 limit）' : '';
    return [head, ...lines, ...(tail === '' ? [] : [tail])].join('\n');
}
export function renderRestoreResult(value               )         {
    const label = value.mode === 'forgotten' ? '恢复被遗忘记录' : '撤销自动失效';
    if (value.restored)
        return `已${label}：${value.id}`;
    const reason = value.reason === 'not-found'
        ? '找不到记录'
        : value.reason === 'not-tombstoned'
            ? '记录没有被软删'
            : value.reason === 'not-invalidated'
                ? '记录当前没有自动失效或冲突标记'
                : value.reason === 'tombstoned'
                    ? '记录处于已删除状态（请用 mode=forgotten 恢复）'
                    : value.reason === 'quarantined'
                        ? '记录处于隔离待复核状态，需先解除隔离'
                        : value.reason === 'candidate'
                            ? '记录仍是候选，需先在面板批准'
                            : value.reason === 'expired'
                                ? (value.mode === 'forgotten'
                                    ? '已过墓碑保留期（需要 force=true）'
                                    : '记录已过期（TTL），不属于自动失效恢复范围')
                                : value.reason === 'superseded'
                                    ? '已被新版取代，旧版不作为当前版本检索'
                                    : value.reason ?? '未知原因';
    return `未能${label} ${value.id}：${reason}`;
}
export function renderExportResult(value              )         {
    const scopes = value.scopes.length > 0 ? value.scopes.join(', ') : '无';
    const withheld = value.withheld > 0 ? `；${value.withheld} 条不在可见范围或已被过滤` : '';
    return `已导出 ${value.records} 条记忆（${scopes}）到 ${value.path}，${value.bytes} 字节${withheld}。`;
}
export function renderImportResult(value              )         {
    const tail = `共 ${value.total} 条；被权限/屏蔽跳过 ${value.blocked} 条${value.blockedScopes.length > 0 ? `（${value.blockedScopes.join(', ')}）` : ''}，无效 ${value.invalid} 条`;
    if (value.dryRun)
        return `导入预览：计划导入 ${value.planned} 条；${tail}。确认后带 confirm=true 再调用一次。`;
    const errors = value.errors !== undefined && value.errors.length > 0 ? `\n错误：${value.errors.join('；')}` : '';
    return `导入完成：导入 ${value.imported ?? 0}，跳过重复 ${value.skipped ?? 0}，拒绝 ${value.rejected ?? 0}；${tail}。${errors}`;
}
export function renderGetResult(value           , label            )         {
    const fields = new Set          (value.fields);
    const body = value.records.map((record) => {
        const meta           = [];
        const scope = typeof record.scope === 'string' ? record.scope : '';
        const kind = typeof record.kind === 'string' ? record.kind : '';
        if (fields.has('scope') && fields.has('kind'))
            meta.push(`${label(scope)}/${kind}`);
        else if (fields.has('scope'))
            meta.push(label(scope));
        else if (fields.has('kind'))
            meta.push(kind);
        if (fields.has('tags')) {
            const tags = joinList(record.tags);
            if (tags !== '')
                meta.push(`标签 ${tags}`);
        }
        if (fields.has('attachments') && Array.isArray(record.attachments) && record.attachments.length > 0) {
            const parts = record.attachments.map((item, index) => {
                const entry = item                                                                          ;
                const mime = typeof entry.mime === 'string' ? entry.mime : '文件';
                const bytes = typeof entry.bytes === 'number' ? ` ${Math.round(entry.bytes / 1024)}KB` : '';
                const name = typeof entry.name === 'string' && entry.name !== '' ? ` ${entry.name}` : '';
                const caption = typeof entry.caption === 'string' && entry.caption !== '' ? `（${entry.caption}）` : '';
                return `#${index + 1} ${mime}${bytes}${name}${caption}`;
            });
            meta.push(`附件 ${parts.join('；')}`);
        }
        if (fields.has('importance') && typeof record.importance === 'number')
            meta.push(`重要度 ${record.importance}`);
        if (fields.has('createdAt')) {
            const created = day(record.createdAt);
            if (created !== '')
                meta.push(`创建 ${created}`);
        }
        if (fields.has('updatedAt')) {
            const updated = day(record.updatedAt);
            if (updated !== '')
                meta.push(`更新 ${updated}`);
        }
        if (fields.has('expiresAt')) {
            const expires = day(record.expiresAt);
            if (expires !== '')
                meta.push(`过期 ${expires}`);
        }
        if (fields.has('validFrom')) {
            const validFrom = day(record.validFrom);
            if (validFrom !== '')
                meta.push(`生效 ${validFrom}`);
        }
        if (fields.has('validUntil')) {
            const validUntil = day(record.validUntil);
            if (validUntil !== '')
                meta.push(`失效 ${validUntil}`);
        }
        if (fields.has('triggers')) {
            const triggers = joinList(record.triggers);
            if (triggers !== '')
                meta.push(`触发词 ${triggers}`);
        }
        if (fields.has('supersedes') && typeof record.supersedes === 'string' && record.supersedes !== '') {
            meta.push(`修正 ${shortId(record.supersedes)}`);
        }
        if (fields.has('initial') && record.initial === true)
            meta.push('初始记录');
        const head = `[${record.id}]${meta.length > 0 ? ` (${meta.join(' · ')})` : ''}`;
        const content = typeof record.content === 'string' ? record.content : undefined;
        const summary = typeof record.summary === 'string' ? record.summary : undefined;
        const text = content ?? (summary === undefined ? '' : `摘要：${summary}`);
        return text === '' ? head : `${head}\n${text}`;
    }).join('\n\n');
    const missing = value.missing.length > 0 ? `未找到：${value.missing.join(', ')}` : '';
    const note = renderWithheldNote(value.withheld);
    const tail = [missing, note].filter((part) => part !== '').join('\n\n');
    if (body === '')
        return tail === '' ? '没有找到记忆。' : tail;
    return tail === '' ? body : `${body}\n\n${tail}`;
}
export function renderBlockResult(value             , label            )         {
    const levelText = (level        )         => level === 'workspace' ? '工作区级（影响该工作区所有会话）' : '会话级（只影响本会话）';
    const describe = (block                 )         => {
        const target = block.scope !== undefined
            ? label(block.scope)
            : block.recordId !== undefined
                ? `记录 ${shortId(block.recordId)}${block.recordKind !== undefined ? `（${block.recordKind}）` : ''}`
                : `前缀 ${block.prefix ?? '?'}`;
        return `- ${target} · ${levelText(block.level)}${block.reason !== undefined ? ` · ${block.reason}` : ''}`;
    };
    if (value.action === 'list') {
        if (value.blocks.length === 0)
            return '当前没有屏蔽任何记忆。';
        return `当前屏蔽（${value.blocks.length} 条）：\n${value.blocks.map(describe).join('\n')}`;
    }
    if (value.action === 'unblock') {
        if (value.outcome !== 'unblocked')
            return value.note ?? '没有找到匹配的屏蔽记录。';
        const rest = value.blocks.length === 0 ? '现在没有生效的屏蔽。' : `剩余 ${value.blocks.length} 条屏蔽：\n${value.blocks.map(describe).join('\n')}`;
        return `已解除 ${value.removed ?? 0} 条屏蔽。${rest}`;
    }
    if (value.outcome !== 'blocked') {
        return value.note ?? (value.outcome === 'rejected'
            ? '用户拒绝了这次屏蔽；记忆保持原样。'
            : value.outcome === 'timeout'
                ? '审批超时，屏蔽没有生效。'
                : '当前环境无法发起屏蔽。');
    }
    const head = value.blocks.length === 1
        ? `已屏蔽 ${describe(value.blocks[0] ).slice(2)}。`
        : `已屏蔽 ${value.blocks.length} 条：\n${value.blocks.map(describe).join('\n')}`;
    const records = value.records !== undefined && value.records.length > 0
        ? `\n涉及记录：${value.records.map((record) => `[${shortId(record.id)}] ${label(record.scope)}/${record.kind}`).join('、')}`
        : '';
    const note = value.note !== undefined ? `\n${value.note}` : '';
    return `${head}${records}${note}\n（屏蔽不删除任何记忆，数据原样保留；解除后立刻复原。）`;
}
export function renderHooksResult(value             , label            )         {
    const phaseText                         = {
        'before-save': '保存前校验（可拒绝保存）',
        'after-save': '保存后观察（不阻断）',
        'before-inject': '注入前解析（可改写/丢弃）',
    };
    const pending = (hook                )          => hook.pendingApproval === true;
    const describe = (hook                )         => {
        const parts = [`[${shortId(hook.id)}] ${hook.name}`, phaseText[hook.phase] ?? hook.phase];
        if (!hook.enabled)
            parts.push('已停用');
        if (pending(hook))
            parts.push('⏳ 待用户批准（不会运行）');
        if (hook.scopes.length > 0)
            parts.push(`作用域 ${hook.scopes.map(label).join('/')}`);
        if (hook.kinds.length > 0)
            parts.push(`类型 ${hook.kinds.join('/')}`);
        if (hook.runCount > 0)
            parts.push(`运行 ${hook.runCount}${hook.rejectCount > 0 ? ` / 拒 ${hook.rejectCount}` : ''}${hook.errorCount > 0 ? ` / 错 ${hook.errorCount}` : ''}`);
        if (hook.lastOutcome === 'error')
            parts.push(`最近出错：${hook.lastMessage ?? '（无说明）'}`);
        else if (hook.lastOutcome === 'rejected')
            parts.push(`最近拒绝：${hook.lastMessage ?? '（无说明）'}`);
        return `- ${parts.join(' · ')}`;
    };
    const settingsLine = ()         => {
        const s = value.settings;
        if (s === undefined)
            return '';
        const state = s.enabled ? '开启' : '关闭';
        return `钩子总开关：${state}；超时 ${s.timeoutMs}ms；带代码的规则${s.requireApproval ? '需要用户批准一次' : '不要求批准（已关闭审批）'}。`;
    };
    if (value.action === 'get') {
        const hook = value.hooks[0];
        if (hook === undefined)
            return '这个钩子不存在。';
        const head = describe(hook);
        const body = hook.code.split('\n').map((line, index) => `${String(index + 1).padStart(3, ' ')}| ${line}`).join('\n');
        const tail = pending(hook) ? '\n\n⚠ 这段代码还没被用户批准，**当前不会运行**。' : '';
        return `${head}\n\n\`\`\`js\n${body}\n\`\`\`${tail}`;
    }
    if (value.action === 'run') {
        const hook = value.hooks[0];
        const phase = hook?.phase;
        const phaseLabel = phase === 'before-save' ? '保存前校验' : phase === 'after-save' ? '保存后观察' : phase === 'before-inject' ? '注入前解析' : '脚本';
        const head = hook !== undefined ? `${describe(hook)} · 试跑（${phaseLabel}）` : `试跑（${phaseLabel}）`;
        const outcomes = value.outcomes ?? [];
        const detail = outcomes.length === 0
            ? '（脚本没有命中这次输入）'
            : outcomes.map((outcome) => {
                const lines           = [];
                if (outcome.error !== undefined)
                    lines.push(`运行失败：${outcome.error}`);
                else {
                    if (phase === 'before-save')
                        lines.push(outcome.ok ? '判定：允许保存（通过）' : `判定：拒绝保存 —— ${outcome.message ?? '（脚本没给理由）'}`);
                    else if (phase === 'after-save')
                        lines.push(outcome.ok ? '判定：观察通过（不阻断）' : `判定：附注 —— ${outcome.message ?? '（无说明）'}`);
                    else
                        lines.push(outcome.ok ? '判定：保留并记录（通过）' : `判定：不通过 —— ${outcome.message ?? '（脚本没给理由）'}`);
                    if (outcome.content !== undefined)
                        lines.push(`改写后正文：${outcome.content.slice(0, 400)}`);
                    if (outcome.drop === true)
                        lines.push('整条丢弃（drop:true）');
                    if (outcome.message !== undefined && phase !== 'before-save')
                        lines.push(`脚本说明：${outcome.message}`);
                    if (outcome.raw !== undefined) {
                        let rawText        ;
                        try {
                            rawText = JSON.stringify(outcome.raw);
                        }
                        catch {
                            rawText = String(outcome.raw);
                        }
                        lines.push(`脚本真实输出：${rawText}`);
                    }
                }
                if (outcome.logs !== undefined && outcome.logs.length > 0)
                    lines.push(`日志：${outcome.logs.join(' / ')}`);
                lines.push(`耗时 ${outcome.durationMs}ms`);
                return lines.join('\n');
            }).join('\n');
        return [head, detail, value.note ?? ''].filter((part) => part !== '').join('\n');
    }
    const list = value.hooks;
    if (list.length === 0) {
        return [value.note ?? '', '当前没有任何记忆钩子。']
            .filter((part) => part !== '')
            .concat('在 memory_save 里带上 hookCode 就能随规则一起登记一段校验脚本。')
            .join('\n');
    }
    const body = list.map(describe).join('\n');
    const note = value.note !== undefined ? `${value.note}\n` : '';
    const settings = settingsLine();
    return `${body}${settings !== '' ? `\n\n${settings}` : ''}${note !== '' ? `\n${note}` : ''}`;
}


//# sourceURL=source/tool-memory/src/render.ts