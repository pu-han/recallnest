import { selectReplayBatch,                                       } from '../provider/kernel.js';
import { classifyStructuredOutput, readLlmText } from './llm-output.js';
const REPLAY_KINDS = new Set(['fact', 'decision', 'preference', 'procedure', 'note', 'rule', 'todo']);
                               
                     
                          
                     
                      
 
                                 
                    
                 
                   
                       
                        
                          
 
                                   
                                              
                       
                        
                
                             
                          
                      
      
 
export const REPLAY_SYSTEM_PROMPT = [
    '你是记忆巩固助手。下面会给你一组需要回放复盘的记忆（含 id、类型、重要度、冲突信息与正文）。',
    '请找出可以合并的重复记忆、可以提炼的流程/规则，或需要指出的冲突，输出 1 到若干条候选记忆的 JSON 数组。',
    '只输出 JSON 数组，不要解释。每条形如：',
    '{"content":"一句自包含的陈述","kind":"fact|decision|preference|procedure|note|rule|todo","tags":["..."],"importance":0.6,"confidence":0.8,"derivedFrom":["原记忆id1","原记忆id2"]}',
    '要求：derivedFrom 只能引用给定的记忆 id；不要编造输入中没有的信息；没有可巩固的内容就输出 []。',
].join('\n');
export function buildReplayPrompt(records                         )         {
    return records.map((record) => {
        const content = String(record.content ?? '').replace(/\s+/g, ' ').slice(0, 700);
        const conflicts = Array.isArray(record.conflictWith) && record.conflictWith.length > 0
            ? `, conflicts=[${record.conflictWith.map(String).join(',')}]`
            : '';
        return `[${String(record.id ?? '')}] kind=${String(record.kind ?? 'fact')}, importance=${Number(record.importance ?? 0.5).toFixed(2)}${conflicts}\n${content}`;
    }).join('\n\n');
}
export function parseReplayProposals(raw        , allowedIds                   , maxItems        )                   {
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
    const limit = Math.max(1, Math.min(20, Math.floor(Number.isFinite(maxItems) ? maxItems : 3)));
    const out                   = [];
    for (const item of parsed) {
        if (item === null || typeof item !== 'object')
            continue;
        const obj = item                           ;
        const content = typeof obj.content === 'string' ? obj.content.trim() : '';
        if (content === '' || content.length > 1000)
            continue;
        const kind = typeof obj.kind === 'string' && REPLAY_KINDS.has(obj.kind) ? obj.kind : 'fact';
        const tags = Array.isArray(obj.tags)
            ? [...new Set(obj.tags.filter((tag)                => typeof tag === 'string').map((tag) => tag.trim()).filter((tag) => tag !== ''))].slice(0, 6)
            : [];
        const importanceRaw = typeof obj.importance === 'number' && Number.isFinite(obj.importance) ? obj.importance : 0.5;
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
                                  
                   
                 
                    
                    
                       
                        
                   
                           
                       
             
                       
      
                    
 
                                
                      
                                     
                                           
                 
                              
                          
                       
                  
                        
                         
                      
                       
                         
                         
                            
                             
                             
               
           
                          
                            
                         
                      
                      
                  
                          
          
       
                                                
                    
                   
                                              
                   
 
export async function runReplay(deps               )           
                                                             
                       
                       
   {
    const { cfg } = deps;
    const audit = (entry                  )       => {
        try {
            deps.audit?.(entry);
        }
        catch { /* 审计失败不影响回放 */ }
    };
    const skip = (reasonCode            
                          
                           
                           
    ) => {
        audit({ outcome: 'skipped', reasonCode });
        return { status: 'skipped', reasonCode, savedIds: [] };
    };
    if (!cfg.enabled || deps.records.length < 2)
        return skip('too_few');
    const now = deps.now ?? Date.now();
    const batch = selectReplayBatch(deps.records, { now, limit: cfg.batchSize, ...(deps.replayWeights !== undefined ? { weights: deps.replayWeights } : {}) });
    if (batch.length < 2)
        return skip('too_few');
    if (typeof deps.stream !== 'function' || typeof deps.save !== 'function')
        return skip('llm_unavailable');
    const selection = deps.defaultSelection?.();
    if (typeof selection?.provider !== 'string' || typeof selection?.model !== 'string')
        return skip('no_model');
    const provider = selection.provider;
    const model = selection.model;
    try {
        const llm = await readLlmText({
            stream: deps.stream,
            provider,
            model,
            system: REPLAY_SYSTEM_PROMPT,
            messages: [{ role: 'user', content: [{ type: 'text', text: buildReplayPrompt(batch.map((entry) => entry.record)) }] }],
            maxTokens: 1000,
        });
        if (!llm.ok) {
            const reasonCode = llm.reasonCode === 'timeout' ? 'timeout'
                : llm.reasonCode === 'output_too_large' ? 'output_too_large' : 'replay_failed';
            audit({ outcome: 'failed', reasonCode });
            return { status: 'failed', reasonCode, savedIds: [] };
        }
        const allowedIds = batch.map((entry) => String(entry.record.id ?? '')).filter((id) => id !== '');
        const proposals = parseReplayProposals(llm.text, allowedIds, cfg.maxItems);
        if (proposals.length === 0) {
            const shape = classifyStructuredOutput(llm.text, 'array');
            if (shape.status === 'valid' && shape.count === 0) {
                audit({ outcome: 'success', reasonCode: 'no_proposals', candidates: 0 });
                return { status: 'no_candidates', reasonCode: 'no_proposals', savedIds: [] };
            }
            audit({ outcome: 'failed', reasonCode: 'bad_output' });
            return { status: 'failed', reasonCode: 'bad_output', savedIds: [] };
        }
        const savedIds           = [];
        for (const proposal of proposals) {
            try {
                const saved = await deps.save({
                    ...(deps.scope !== undefined ? { scope: deps.scope } : {}),
                    kind: proposal.kind,
                    content: proposal.content,
                    tags: ['replay', ...proposal.tags],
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
        audit({ outcome: 'failed', reasonCode: 'replay_failed' });
        return { status: 'failed', reasonCode: 'replay_failed', savedIds: [] };
    }
}


//# sourceURL=source/memory-inject/src/replay.ts