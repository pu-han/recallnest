import { findRepeatedPatterns,                                                 } from '../provider/kernel.js';
const INDUCTION_KINDS = new Set(['rule', 'procedure', 'fact', 'decision', 'preference', 'note']);
                                  
                     
                          
                        
                     
 
                                     
                   
                 
                    
                    
                       
                        
                   
                           
                       
             
                       
      
 
                                      
                                              
                       
                        
                
                             
                          
                      
      
 
export const INDUCTION_SYSTEM_PROMPT = [
    '你是记忆归纳助手。下面给出若干「重复经历模式」：每个模式由多个共享标签/类型的 episode 聚类而成，并附上相关记忆。',
    '请把这些重复经历归纳成可复用的规则/流程/事实候选，只输出 JSON 数组，不要解释。',
    '每条形如：{"content":"一句可复用的规则/流程/事实","kind":"rule|procedure|fact|decision|preference|note","tags":["..."],"importance":0.6,"confidence":0.8,"derivedFrom":["原记忆id1"]}',
    '要求：只基于给出的记忆归纳，不要编造；derivedFrom 只能引用给出的 id；没有可归纳的就输出 []。',
].join('\n');
export function buildInductionPrompt(patterns                               , recordsById                                        )         {
    return patterns.map((pattern, index) => {
        const lines = pattern.recordIds.map((id) => {
            const record = recordsById.get(id);
            if (record === undefined)
                return `[${id}] (缺失)`;
            const content = String(record.content ?? '').replace(/\s+/g, ' ').slice(0, 500);
            return `[${id}] kind=${String(record.kind ?? 'note')} tags=${JSON.stringify(record.tags ?? [])} episode=${String(record.episodeId ?? '')}\n${content}`;
        });
        return `## 模式 ${index + 1}（支持 ${pattern.support} 次 · 标签 ${pattern.tags.join('/')} · 类型 ${pattern.kinds.join('/') || 'any'}）\n${lines.join('\n')}`;
    }).join('\n\n');
}
export function parseInductionProposals(raw        , allowedIds                   , maxItems        )         
                    
                 
                   
                       
                        
                          
   {
    const text = String(raw ?? '').trim();
    if (text === '')
        return [];
    let body = text;
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
    if (fence !== null && fence[1] !== undefined)
        body = fence[1];
    else {
        const start = text.indexOf('[');
        const end = text.lastIndexOf(']');
        if (start >= 0 && end > start)
            body = text.slice(start, end + 1);
    }
    let parsed         ;
    try {
        parsed = JSON.parse(body);
    }
    catch {
        return [];
    }
    if (!Array.isArray(parsed))
        return [];
    const allowed = new Set(allowedIds);
    const limit = Math.max(1, Math.min(10, Math.floor(Number.isFinite(maxItems) ? maxItems : 2)));
    const out         
                        
                     
                       
                           
                            
                              
       = [];
    for (const item of parsed) {
        if (item === null || typeof item !== 'object')
            continue;
        const obj = item                           ;
        const content = typeof obj.content === 'string' ? obj.content.trim() : '';
        if (content === '' || content.length > 1000)
            continue;
        const kind = typeof obj.kind === 'string' && INDUCTION_KINDS.has(obj.kind) ? obj.kind : 'rule';
        const tags = Array.isArray(obj.tags)
            ? [...new Set(obj.tags.filter((tag)                => typeof tag === 'string').map((tag) => tag.trim()).filter((tag) => tag !== ''))].slice(0, 6)
            : [];
        const importanceRaw = typeof obj.importance === 'number' && Number.isFinite(obj.importance) ? obj.importance : 0.6;
        const importance = Math.min(1, Math.max(0, importanceRaw));
        const confidenceRaw = typeof obj.confidence === 'number' && Number.isFinite(obj.confidence) ? obj.confidence : undefined;
        const confidence = confidenceRaw !== undefined ? Math.min(1, Math.max(0, confidenceRaw)) : undefined;
        const derivedFrom = Array.isArray(obj.derivedFrom)
            ? [...new Set(obj.derivedFrom.filter((id)               => typeof id === 'string' && allowed.has(id)))].slice(0, 20)
            : [];
        if (derivedFrom.length === 0)
            continue;
        out.push({
            content, kind, tags, importance, derivedFrom,
            ...(confidence !== undefined ? { confidence } : {}),
        });
        if (out.length >= limit)
            break;
    }
    return out;
}
                                   
                         
                                          
                 
                   
                              
                          
                       
                  
                        
                         
                      
                       
                         
                         
                            
                             
                             
               
           
                          
                            
                         
                      
                      
                  
                          
          
       
                                                   
                    
                   
                                                 
 
export async function runInduction(deps                  )           
                                                             
                       
                       
   {
    const { cfg } = deps;
    const audit = (entry                     )       => {
        try {
            deps.audit?.(entry);
        }
        catch { /* 审计失败不影响归纳 */ }
    };
    const skip = (reasonCode            
                          
                           
                           
    ) => {
        audit({ outcome: 'skipped', reasonCode });
        return { status: 'skipped', reasonCode, savedIds: [] };
    };
    if (!cfg.enabled)
        return skip('disabled');
    const patterns = findRepeatedPatterns(deps.records, { minEpisodes: cfg.minEpisodes, limit: 3 });
    if (patterns.length === 0)
        return skip('no_pattern');
    if (typeof deps.stream !== 'function' || typeof deps.save !== 'function')
        return skip('llm_unavailable');
    const selection = deps.defaultSelection?.();
    if (typeof selection?.provider !== 'string' || typeof selection?.model !== 'string')
        return skip('no_model');
    const provider = selection.provider;
    const model = selection.model;
    const recordsById = new Map                           ();
    for (const record of deps.records) {
        if (typeof record.id === 'string' && record.id !== '')
            recordsById.set(record.id, record);
    }
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 60000);
        timer.unref?.();
        let raw = '';
        try {
            for await (const chunk of deps.stream({
                provider,
                model,
                system: INDUCTION_SYSTEM_PROMPT,
                messages: [{ role: 'user', content: [{ type: 'text', text: buildInductionPrompt(patterns, recordsById) }] }],
                maxTokens: 900,
                signal: controller.signal,
            })) {
                if (chunk?.type === 'text-delta' && typeof chunk.text === 'string')
                    raw += chunk.text;
                else if (chunk?.type === 'finish' && chunk.reason?.kind === 'error') {
                    audit({ outcome: 'failed', reasonCode: 'induction_failed' });
                    return { status: 'failed', reasonCode: 'induction_failed', savedIds: [] };
                }
            }
        }
        finally {
            clearTimeout(timer);
        }
        const allowedIds = [...new Set(patterns.flatMap((pattern) => pattern.recordIds))];
        const proposals = parseInductionProposals(raw, allowedIds, cfg.maxItems);
        if (proposals.length === 0) {
            audit({ outcome: 'success', reasonCode: 'no_proposals', candidates: 0 });
            return { status: 'no_candidates', reasonCode: 'no_proposals', savedIds: [] };
        }
        const savedIds           = [];
        for (const proposal of proposals) {
            try {
                const saved = await deps.save({
                    ...(deps.scope !== undefined ? { scope: deps.scope } : {}),
                    kind: proposal.kind,
                    content: proposal.content,
                    tags: ['induction', ...proposal.tags],
                    importance: proposal.importance,
                    ...(proposal.confidence !== undefined ? { confidence: proposal.confidence } : {}),
                    trust: 'inferred',
                    derivedFrom: proposal.derivedFrom,
                    candidate: true,
                    source: { origin: 'auto' },
                });
                if (typeof saved?.id === 'string')
                    savedIds.push(saved.id);
            }
            catch { /* 单条失败继续 */ }
        }
        const saved = savedIds.length > 0;
        audit({
            outcome: saved ? 'success' : 'failed',
            reasonCode: saved ? 'proposals_saved' : 'save_failed',
            candidates: proposals.length,
            selected: { contentIds: savedIds, hintIds: [], count: savedIds.length },
        });
        return { status: saved ? 'saved' : 'failed', reasonCode: saved ? 'proposals_saved' : 'save_failed', savedIds };
    }
    catch {
        audit({ outcome: 'failed', reasonCode: 'induction_failed' });
        return { status: 'failed', reasonCode: 'induction_failed', savedIds: [] };
    }
}


//# sourceURL=source/memory-inject/src/induction.ts