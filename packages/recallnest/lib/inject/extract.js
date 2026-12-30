import { createHash } from 'node:crypto';
import { evaluateSurprise, goalRelevanceScore, predictionErrorFromSimilarity } from '../provider/kernel.js';
                                                                        
import { classifyStructuredOutput, readLlmText } from './llm-output.js';
                                     
                    
                 
                   
                       
                   
                        
                      
                       
                     
                       
                        
 
const EXTRACT_KINDS = new Set(['fact', 'decision', 'preference', 'procedure', 'note', 'rule', 'todo']);
export const EXTRACT_SYSTEM_PROMPT = [
    '你是一个记忆整理助手。根据用户与 AI 的最近对话，提取值得长期保存的候选记忆。',
    '只输出一个 JSON 数组，不要输出解释或其它文字。',
    '每条形如 {"content":"一句自包含的陈述","kind":"fact|decision|preference|procedure|note|rule|todo","tags":["..."],"importance":0.5,"confidence":0.8,"evidence":"对话中的原话片段"}。',
    '只提取用户明确表达、以后可复用的事实、决策、偏好、流程、规则或待办；不要臆测。',
    '区分已证实事实、承诺/计划/意图与传闻或不确定说法：承诺、计划、意图优先归为 todo 或 state 并降低 confidence，不要当成事实；证据不足时不要从单方面说法推断。',
    '待办可带 "dueAt": 毫秒时间戳；事件/经历可带 "episodeId"（同一次经历/事件共用）、"eventAt"（事件发生时间）、"validFrom"/"validUntil"（事实有效期）。时间用 ISO 8601（如 2026-12-20T10:00:00+08:00）或毫秒时间戳；不确定就不要填，不要编造。',
    '没有可提取的内容就输出 []。',
].join('\n');
export function buildExtractionPrompt(transcript                 
                 
                 
  )         {
    return transcript
        .map((item) => `${item.role === 'assistant' ? '助手' : '用户'}：${item.text}`)
        .join('\n');
}
function parseTimeValue(value         )                     {
    if (typeof value === 'number')
        return Number.isFinite(value) && value > 0 ? value : undefined;
    if (typeof value !== 'string' || value.trim() === '')
        return undefined;
    const parsed = Date.parse(value.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
export function parseExtraction(raw        , maxItems        )                       {
    const text = String(raw ?? '').trim();
    if (text === '')
        return [];
    let body = text;
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
    if (fence !== null && fence[1] !== undefined) {
        body = fence[1];
    }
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
    const limit = Math.max(1, Math.min(20, Math.floor(Number.isFinite(maxItems) ? maxItems : 3)));
    const out                       = [];
    for (const item of parsed) {
        if (item === null || typeof item !== 'object')
            continue;
        const obj = item                           ;
        const content = typeof obj.content === 'string' ? obj.content.trim() : '';
        if (content === '' || content.length > 1000)
            continue;
        const kind = typeof obj.kind === 'string' && EXTRACT_KINDS.has(obj.kind) ? obj.kind : 'fact';
        const tags = Array.isArray(obj.tags)
            ? [...new Set(obj.tags.filter((tag)                => typeof tag === 'string').map((tag) => tag.trim()).filter((tag) => tag !== ''))].slice(0, 6)
            : [];
        const importanceRaw = typeof obj.importance === 'number' && Number.isFinite(obj.importance) ? obj.importance : 0.5;
        const importance = Math.min(1, Math.max(0, importanceRaw));
        const due = typeof obj.dueAt === 'number' && Number.isFinite(obj.dueAt) ? obj.dueAt : undefined;
        const confidenceRaw = typeof obj.confidence === 'number' && Number.isFinite(obj.confidence) ? obj.confidence : undefined;
        const confidence = confidenceRaw !== undefined ? Math.min(1, Math.max(0, confidenceRaw)) : undefined;
        const evidenceRaw = typeof obj.evidence === 'string' ? obj.evidence.trim().slice(0, 300) : undefined;
        const evidence = evidenceRaw !== undefined && evidenceRaw !== '' ? evidenceRaw : undefined;
        const episodeRaw = typeof obj.episodeId === 'string' ? obj.episodeId.trim().slice(0, 120) : '';
        const episodeId = episodeRaw !== '' ? episodeRaw : undefined;
        const eventAt = parseTimeValue(obj.eventAt);
        let validFrom = parseTimeValue(obj.validFrom);
        let validUntil = parseTimeValue(obj.validUntil);
        if (validFrom !== undefined && validUntil !== undefined && validFrom >= validUntil) {
            validFrom = undefined;
            validUntil = undefined;
        }
        out.push({
            content,
            kind,
            tags,
            importance,
            ...(due !== undefined ? { dueAt: due } : {}),
            ...(confidence !== undefined ? { confidence } : {}),
            ...(evidence !== undefined ? { evidence } : {}),
            ...(episodeId !== undefined ? { episodeId } : {}),
            ...(eventAt !== undefined ? { eventAt } : {}),
            ...(validFrom !== undefined ? { validFrom } : {}),
            ...(validUntil !== undefined ? { validUntil } : {}),
        });
        if (out.length >= limit)
            break;
    }
    return out;
}
                                   
                     
                                
                     
                     
                      
 
                                       
                   
                  
 
                                       
                                              
                       
                        
                
                             
                          
                      
      
 
                                      
                  
                 
                    
                    
                       
                   
                       
             
                       
      
                        
                      
                       
                     
                       
                        
                   
                
                         
                                
                              
                                 
                          
      
 
                                        
                  
                  
              
                      
      
 
                                    
                          
                          
                     
                     
        
                       
                 
                                 
                              
                          
                       
                  
                        
                         
                      
                       
                         
                         
                            
                             
                             
               
           
                          
                            
                                               
                                                    
                    
                   
                                                  
                      
                               
                                               
                     
                        
                      
                   
                              
                      
                              
                  
 
export async function runExtraction(deps                   )           
                                                             
                       
                       
   {
    const { cfg, transcript } = deps;
    const audit = (entry                      )       => {
        try {
            deps.audit?.(entry);
        }
        catch {
            /* 审计失败不影响抽取 */
        }
    };
    const skip = (reasonCode            
                          
                           
                           
    ) => {
        audit({ outcome: 'skipped', reasonCode });
        return { status: 'skipped', reasonCode, savedIds: [] };
    };
    if (!cfg.enabled || transcript.length === 0)
        return { status: 'skipped', reasonCode: 'disabled', savedIds: [] };
    const body = buildExtractionPrompt(transcript);
    const defaultEpisodeId = `ext-${createHash('sha1').update(body).digest('hex').slice(0, 12)}`;
    if (body.length < cfg.minChars)
        return skip('short_transcript');
    if (deps.daily !== undefined) {
        const dayKey = new Date(deps.now ?? Date.now()).toISOString().slice(0, 10);
        if (deps.daily.dayKey !== dayKey) {
            deps.daily.dayKey = dayKey;
            deps.daily.count = 0;
        }
        if (deps.daily.count >= cfg.maxPerDay)
            return skip('daily_limit');
    }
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
            system: EXTRACT_SYSTEM_PROMPT,
            messages: [{ role: 'user', content: [{ type: 'text', text: `以下是最近几轮对话，请提取候选记忆：\n${body}` }] }],
            maxTokens: 1000,
        });
        if (!llm.ok) {
            const reasonCode = llm.reasonCode === 'timeout' ? 'timeout'
                : llm.reasonCode === 'output_too_large' ? 'output_too_large' : 'extract_failed';
            audit({ outcome: 'failed', reasonCode });
            return { status: 'failed', reasonCode, savedIds: [] };
        }
        const items = parseExtraction(llm.text, cfg.maxItems);
        if (items.length === 0) {
            const shape = classifyStructuredOutput(llm.text, 'array');
            if (shape.status === 'valid' && shape.count === 0) {
                audit({ outcome: 'success', reasonCode: 'no_candidates', candidates: 0 });
                return { status: 'no_candidates', reasonCode: 'no_candidates', savedIds: [] };
            }
            audit({ outcome: 'failed', reasonCode: 'bad_output' });
            return { status: 'failed', reasonCode: 'bad_output', savedIds: [] };
        }
        const scope = cfg.scope === 'global' || deps.workspace === undefined ? 'global' : `project:${deps.workspace}`;
        const savedIds           = [];
        let gated = 0;
        for (const item of items) {
            let maxSimilarity = 0;
            if (deps.probe !== undefined) {
                try {
                    const probed = await deps.probe({ content: item.content, scope });
                    maxSimilarity = Math.min(1, Math.max(0, probed?.maxSimilarity ?? 0));
                }
                catch { /* 探测失败按新颖处理 */ }
            }
            const decision = evaluateSurprise({
                predictionError: predictionErrorFromSimilarity(maxSimilarity),
                goalRelevance: goalRelevanceScore(item.content, deps.goalText),
                evidenceStrength: Math.min(1, Math.max(0, ((item.confidence ?? 0.5) + (item.evidence !== undefined ? 0.1 : 0)) * (0.5 + 0.5 * Math.min(1, Math.max(0, deps.sourceReliability ?? 1))))),
            }, deps.surpriseWeights);
            if (!decision.write) {
                gated += 1;
                continue;
            }
            try {
                const saved = await deps.save({
                    scope,
                    kind: item.kind,
                    content: item.content,
                    ...(item.tags.length > 0 ? { tags: item.tags } : {}),
                    importance: item.importance,
                    ...(item.dueAt !== undefined ? { dueAt: item.dueAt } : {}),
                    ...(item.confidence !== undefined ? { confidence: item.confidence } : {}),
                    ...(item.evidence !== undefined ? { evidence: item.evidence } : {}),
                    episodeId: item.episodeId ?? defaultEpisodeId,
                    ...(item.eventAt !== undefined ? { eventAt: item.eventAt } : {}),
                    ...(item.validFrom !== undefined ? { validFrom: item.validFrom } : {}),
                    ...(item.validUntil !== undefined ? { validUntil: item.validUntil } : {}),
                    trust: 'inferred',
                    encoding: {
                        surprise: decision.score,
                        predictionError: decision.predictionError,
                        goalRelevance: decision.goalRelevance,
                        evidenceStrength: decision.evidenceStrength,
                        threshold: decision.threshold,
                    },
                    candidate: true,
                    source: { origin: 'auto' },
                });
                if (typeof saved?.id === 'string')
                    savedIds.push(saved.id);
            }
            catch {
                /* 单条失败继续 */
            }
        }
        if (savedIds.length === 0 && gated > 0) {
            audit({ outcome: 'success', reasonCode: 'surprise_gated', candidates: items.length, selected: { contentIds: [], hintIds: [], count: 0 } });
            return { status: 'skipped', reasonCode: 'surprise_gated', savedIds: [] };
        }
        const saved = savedIds.length > 0;
        if (saved && deps.daily !== undefined)
            deps.daily.count += 1;
        audit({
            outcome: saved ? 'success' : 'failed',
            reasonCode: saved ? 'candidates_saved' : 'save_failed',
            candidates: items.length,
            selected: { contentIds: savedIds, hintIds: [], count: savedIds.length },
        });
        return { status: saved ? 'saved' : 'failed', reasonCode: saved ? 'candidates_saved' : 'save_failed', savedIds };
    }
    catch {
        audit({ outcome: 'failed', reasonCode: 'extract_failed' });
        return { status: 'failed', reasonCode: 'extract_failed', savedIds: [] };
    }
}


//# sourceURL=source/memory-inject/src/extract.ts