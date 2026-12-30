                                               
import { escapeTemplateBraces } from './braces.js';
import { estimateTokens,                     } from '../provider/kernel.js';
import { digestForRecall } from './summarize.js';
const HEADER = '以下是本项目 / 全局已有的记忆摘要（按重要度挑出的前几条；' +
    '需要原文用 memory_get，定位用 memory_search；无关条目用 memory_block 屏蔽，过时/写错的才用 memory_forget 删除）：';
const HINT_HEADER = '相关记忆索引（正文未注入）：';
const HINT_FOOTER = '这些条目的正文尚未加载；遇到相关任务时，按 ID 用 memory_get 取正文，按标签用 memory_search 定位；与本轮无关的用 memory_block 屏蔽。';
                                                                                      
                                 
               
                             
                  
                    
 
                                  
                       
                     
                        
                          
                   
                   
                     
 
                              
                       
                   
                     
                        
                          
                              
                           
                         
                       
                              
                          
                      
                      
                        
                   
                          
       
                        
                   
                          
       
 
                               
                 
                   
                  
                       
 
export function digestScopeLabel(scope        )         {
    if (scope === 'global')
        return '全局';
    if (scope === 'project' || scope.startsWith('project:'))
        return '项目';
    if (scope === 'session' || scope.startsWith('session:'))
        return '会话';
    return `custom:${scope}`;
}
export function rankForDigest(records                         , now = Date.now())                 {
    const weight = (scope        )         => {
        if (scope.startsWith('session:'))
            return 3;
        if (scope.startsWith('project:'))
            return 2;
        if (scope === 'global')
            return 0;
        return 1;
    };
    const dueBoost = (record              )         => {
        const due = (record                    
                            
         ).dueAt;
        if (typeof due !== 'number' || !Number.isFinite(due))
            return 0;
        const left = due - now;
        if (left <= 0)
            return 1.2;
        if (left <= 24 * 3600000)
            return 1;
        if (left <= 3 * 86400000)
            return 0.6;
        return 0.1;
    };
    const score = (record              )         => Math.pow(0.5, Math.max(0, now - record.updatedAt) / 86400000 / 30) * (0.1 + record.importance) + dueBoost(record);
    return [...records].sort((a, b) => {
        const ra = score(a);
        const rb = score(b);
        if (rb !== ra)
            return rb - ra;
        const wa = weight(a.scope);
        const wb = weight(b.scope);
        if (wa !== wb)
            return wb - wa;
        if ((b.accessCount ?? 0) !== (a.accessCount ?? 0))
            return (b.accessCount ?? 0) - (a.accessCount ?? 0);
        return a.content.localeCompare(b.content);
    });
}
export function supersededIds(records                         )              {
    const ids = new Set        ();
    for (const record of records) {
        if (typeof record.supersedes === 'string' && record.supersedes.length > 0)
            ids.add(record.supersedes);
    }
    return ids;
}
function tagsOf(record              )           {
    return (record.tags ?? [])
        .map((tag) => String(tag).trim())
        .filter((tag) => tag.length > 0);
}
export function digestHintLine(record              )         {
    const tags = tagsOf(record).slice(0, 4);
    const topic = tags.length > 0 ? tags.join('/') : record.content.replace(/\s+/g, ' ').trim().slice(0, 30);
    return `- \`${record.id.slice(0, 8)}\` · ${topic} · ${record.kind} · ${digestScopeLabel(record.scope)}`;
}
const OPERATIONAL_TAGS = new Set([
    'release', 'publish', 'deploy', 'deployment', 'credentials', 'credential',
    'npm', 'git', 'github', 'push', 'rollback', '发布', '推送', '部署', '凭据',
]);
function hintPriority(record              )         {
    const tags = tagsOf(record).map((tag) => tag.toLowerCase());
    let score = 0;
    if (tags.some((tag) => tag === 'mandatory' || tag === 'pinned' || tag === '必含' || tag === '强制'))
        score += 100;
    if (tags.some((tag) => OPERATIONAL_TAGS.has(tag) || tag.startsWith('phase:')))
        score += 60;
    if (record.kind === 'procedure' || record.kind === 'rule')
        score += 20;
    if (record.kind === 'todo')
        score += 30;
    return score;
}
function prioritizeHints(records                         )                 {
    return [...records]
        .map((record, index) => ({ record, index, priority: hintPriority(record) }))
        .sort((a, b) => b.priority - a.priority || a.index - b.index)
        .map((entry) => entry.record);
}
function renderHintIndex(omitted                         , cfg                )   
                        
                   
                     
                        
                          
                          
  {
    if (omitted.length === 0) {
        return { text: null, tokens: 0, injected: 0, omittedTopK: 0, omittedBudget: 0, injectedIds: [] };
    }
    let tokens = estimateTokens(HINT_HEADER) + 4;
    const lines           = [];
    const injectedIds           = [];
    let omittedTopK = 0;
    let omittedBudget = 0;
    for (const record of prioritizeHints(omitted)) {
        if (lines.length >= cfg.hintMaxItems) {
            omittedTopK += 1;
            continue;
        }
        const line = digestHintLine(record);
        const cost = estimateTokens(line) + 1;
        if (tokens + cost > cfg.hintBudget) {
            omittedBudget += 1;
            continue;
        }
        lines.push(line);
        injectedIds.push(record.id);
        tokens += cost;
    }
    if (lines.length === 0) {
        return { text: null, tokens: 0, injected: 0, omittedTopK, omittedBudget, injectedIds };
    }
    let text = `${HINT_HEADER}\n${lines.join('\n')}\n${HINT_FOOTER}`;
    const extra           = [];
    if (omittedTopK > 0)
        extra.push(`条数上限 ${omittedTopK}`);
    if (omittedBudget > 0)
        extra.push(`预算 ${omittedBudget}`);
    if (extra.length > 0)
        text += `\n（另有 ${extra.join(' / ')} 条索引未展示）`;
    return { text, tokens, injected: lines.length, omittedTopK, omittedBudget, injectedIds };
}
export function recordKindPrefix(record              )         {
    return record.kind === 'state' ? '【状态，使用前验证】' : '';
}
export function digestLine(record              )         {
    const summary = digestForRecall(record.content, 160);
    return `- ${record.id.slice(0, 8)} [${digestScopeLabel(record.scope)}/${record.kind}] ${recordKindPrefix(record)}${summary}`;
}
export function renderDigest(records                         , cfg                , now = Date.now())                      {
    if (records.length === 0)
        return null;
    const retired = supersededIds(records);
    const active                 = [];
    const omitted                   = [];
    let omittedSuperseded = 0;
    let omittedExpired = 0;
    let omittedRules = 0;
    for (const record of records) {
        if (record.kind === 'rule') {
            omittedRules += 1;
            omitted.push({ id: record.id, reason: 'rule', kind: record.kind, tags: tagsOf(record) });
            continue;
        }
        if (retired.has(record.id)) {
            omittedSuperseded += 1;
            omitted.push({ id: record.id, reason: 'superseded', kind: record.kind, tags: tagsOf(record) });
            continue;
        }
        if (record.expiredAt !== undefined && record.expiredAt < now) {
            omittedExpired += 1;
            omitted.push({ id: record.id, reason: 'expired', kind: record.kind, tags: tagsOf(record) });
            continue;
        }
        active.push(record);
    }
    const ranked = rankForDigest(active, now);
    const selected                 = [];
    const hintCandidates                 = [];
    let tokens = estimateTokens(HEADER) + 4;
    let omittedTopK = 0;
    let omittedBudget = 0;
    let budgetExhausted = false;
    for (const record of ranked) {
        if (selected.length >= cfg.topK) {
            omittedTopK += 1;
            hintCandidates.push(record);
            omitted.push({ id: record.id, reason: 'top_k', kind: record.kind, tags: tagsOf(record) });
            continue;
        }
        if (budgetExhausted) {
            omittedBudget += 1;
            hintCandidates.push(record);
            omitted.push({ id: record.id, reason: 'budget', kind: record.kind, tags: tagsOf(record) });
            continue;
        }
        const line = digestLine(record);
        const cost = estimateTokens(line) + 1;
        if (tokens + cost > cfg.tokenBudget) {
            budgetExhausted = true;
            omittedBudget += 1;
            hintCandidates.push(record);
            omitted.push({ id: record.id, reason: 'budget', kind: record.kind, tags: tagsOf(record) });
            continue;
        }
        selected.push(record);
        tokens += cost;
    }
    const hint = renderHintIndex(hintCandidates, cfg);
    const bodyText = selected.length > 0
        ? `${HEADER}\n${selected.map((record) => digestLine(record)).join('\n')}`
        : '';
    const text = [bodyText, hint.text].filter((part) => part !== null && part !== '').join('\n\n');
    if (text === '')
        return null;
    const stats              = {
        candidates: records.length,
        active: active.length,
        injected: selected.length,
        omittedTopK,
        omittedBudget,
        omittedSuperseded,
        omittedExpired,
        omittedRules,
        truncated: omitted.length > 0,
        omitted,
        hint: {
            candidates: hintCandidates.length,
            injected: hint.injected,
            omittedTopK: hint.omittedTopK,
            omittedBudget: hint.omittedBudget,
            tokens: hint.tokens,
            budget: cfg.hintBudget,
            maxItems: cfg.hintMaxItems,
        },
        bodyIds: selected.map((record) => record.id),
        hintIds: hint.injectedIds,
        bodyEntries: selected.map((record) => ({ id: record.id, updatedAt: record.updatedAt })),
        hintEntries: hintCandidates
            .filter((record) => hint.injectedIds.includes(record.id))
            .map((record) => ({ id: record.id, updatedAt: record.updatedAt })),
    };
    return { text: escapeTemplateBraces(text), tokens, count: selected.length, stats };
}
export function renderDigestBlock(records                         , cfg                , now = Date.now())                      {
    return renderDigest(records, cfg, now);
}


//# sourceURL=source/memory-inject/src/digest.ts