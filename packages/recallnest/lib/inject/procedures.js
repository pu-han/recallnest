import { escapeTemplateBraces } from './braces.js';
                                               
import { estimateTokens,                         } from '../provider/kernel.js';
import { supersededIds } from './digest.js';
import { textHasTag } from './signals.js';
export const PROCEDURES_HEADER = '以下是当前工作区 / 任务相关的流程索引（按需用 memory_get <id> 取全文）：';
                                   
                   
                              
                                      
                 
 
                                    
               
                                           
 
                                  
                       
                    
                     
                   
                  
                                 
 
                                   
                 
                   
                  
                  
                           
 
function triggersOf(record              )           {
    const raw = (record                    
                           
     ).triggers;
    if (!Array.isArray(raw))
        return [];
    const out           = [];
    const seen = new Set        ();
    for (const value of raw) {
        if (typeof value !== 'string')
            continue;
        const term = value.trim();
        if (term === '')
            continue;
        const key = term.toLowerCase();
        if (seen.has(key))
            continue;
        seen.add(key);
        out.push(term);
    }
    return out;
}
export function procedureTerms(record              )           {
    const triggers = triggersOf(record);
    if (triggers.length > 0)
        return triggers;
    return (record.tags ?? []).map((tag) => String(tag).trim()).filter((tag) => tag !== '');
}
function titleOf(record              )         {
    return record.content.replace(/\s+/g, ' ').trim().slice(0, 80);
}
export function procedureLine(record              )         {
    const terms = procedureTerms(record).slice(0, 3);
    const trigger = terms.length > 0 ? terms.join('/') : '流程';
    return `- \`${record.id.slice(0, 8)}\` · ${trigger} → ${titleOf(record)}`;
}
function matches(terms                   , haystack        )          {
    if (terms.length === 0)
        return false;
    return terms.some((term) => textHasTag(haystack, term));
}
export function renderProcedureIndex(records                         , cfg                    , context                   = {})                          {
    if (!cfg.enabled)
        return null;
    const now = context.now ?? Date.now();
    const retired = supersededIds(records);
    const projectScopes = new Set(context.projectScopes ?? []);
    const haystack = [
        context.query ?? '',
        ...(context.tools ?? []),
        ...projectScopes,
    ].join(' ');
    const candidates                 = [];
    const omitted                      = [];
    for (const record of records) {
        if (record.kind !== 'procedure')
            continue;
        if (retired.has(record.id))
            continue;
        if (record.expiredAt !== undefined && record.expiredAt < now)
            continue;
        candidates.push(record);
    }
    const matched                 = [];
    for (const record of candidates) {
        const terms = procedureTerms(record);
        const isProject = projectScopes.has(record.scope);
        if (isProject || matches(terms, haystack))
            matched.push(record);
        else
            omitted.push({ id: record.id, reason: 'unmatch' });
    }
    const ordered = [...matched].sort((a, b) => Number(projectScopes.has(b.scope)) - Number(projectScopes.has(a.scope)) ||
        b.importance - a.importance ||
        b.updatedAt - a.updatedAt ||
        a.content.localeCompare(b.content));
    let tokens = estimateTokens(PROCEDURES_HEADER) + 4;
    const lines           = [];
    const ids           = [];
    let omittedTopK = 0;
    let omittedBudget = 0;
    let budgetExhausted = false;
    for (const [index, record] of ordered.entries()) {
        if (index >= cfg.maxItems) {
            omittedTopK += 1;
            omitted.push({ id: record.id, reason: 'top_k' });
            continue;
        }
        if (budgetExhausted) {
            omittedBudget += 1;
            omitted.push({ id: record.id, reason: 'budget' });
            continue;
        }
        const line = procedureLine(record);
        const cost = estimateTokens(line) + 1;
        if (tokens + cost > cfg.tokenBudget) {
            budgetExhausted = true;
            omittedBudget += 1;
            omitted.push({ id: record.id, reason: 'budget' });
            continue;
        }
        lines.push(line);
        ids.push(record.id);
        tokens += cost;
    }
    if (lines.length === 0)
        return null;
    return {
        text: escapeTemplateBraces(`${PROCEDURES_HEADER}\n${lines.join('\n')}`),
        tokens,
        count: lines.length,
        ids,
        stats: {
            candidates: candidates.length,
            matched: matched.length,
            injected: lines.length,
            tokens,
            ids,
            omitted,
        },
    };
}


//# sourceURL=source/memory-inject/src/procedures.ts