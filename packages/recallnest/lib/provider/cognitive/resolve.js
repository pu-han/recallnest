import { clamp01, generationOf, normalizeContent,                                                            } from '../store.js';
import { CONTRADICTION_HIGH, CONTRADICTION_MEDIUM, assessContradiction } from './contradiction.js';
import { unionTags } from './merge.js';
export const DEFAULT_EVIDENCE_WEIGHT = 0.45;
export const DEFAULT_CREDIBILITY_WEIGHT = 0.35;
export const DEFAULT_TIME_WEIGHT = 0.2;
export const DECISION_CONTRADICTION_WEIGHT = 0.6;
export const DECISION_ADVANTAGE_WEIGHT = 0.4;
export const DEFAULT_INVALIDATE_THRESHOLD = 0.6;
export const DEFAULT_KEEP_THRESHOLD = 0.4;
export { SOURCE_CREDIBILITY, DEFAULT_SOURCE_CREDIBILITY } from '../source-credibility.js';
import { credibilityOf } from '../source-credibility.js';
const TRUST_FACTOR                                   = {
    user: 1, explicit: 1, manual: 1, verified: 1,
    tool: 0.9, consolidation: 0.8, agent: 0.7, subagent: 0.65, inferred: 0.6, auto: 0.5, import: 0.4,
};
export function sourceCredibility(record              )         {
    const source = record.source     
                         
                 ;
    let weight = credibilityOf(source?.origin);
    const confidence = (record                                           ).confidence;
    if (typeof confidence === 'number' && Number.isFinite(confidence))
        weight *= 0.5 + 0.5 * clamp01(confidence);
    const trust = (record                                      ).trust;
    if (typeof trust === 'string') {
        const factor = TRUST_FACTOR[trust.trim().toLowerCase()];
        if (factor !== undefined)
            weight *= factor;
    }
    return clamp01(weight);
}
                                                                     
                                                                                                                                                                                                   
                                   
                          
                          
                        
                           
 
                                 
                              
                               
                                 
                           
                            
                               
                        
                 
                           
 
                                       
                        
                        
                                
                             
 
                                  
                            
                               
                            
                             
                             
                           
                             
              
                         
                            
                     
      
 
                                    
                    
                   
                       
 
                                   
                          
                          
                       
                    
                    
                                 
                          
                           
                             
               
                             
                             
                            
                                       
      
                 
                                 
                                  
                                    
                              
      
                        
                              
                          
 
function countOf(value         )         {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0)
        return 0;
    return Math.floor(value);
}
function normalizeWeights(options                )   
                     
                        
                 
  {
    const raw = {
        evidence: options.evidenceWeight ?? DEFAULT_EVIDENCE_WEIGHT,
        credibility: options.credibilityWeight ?? DEFAULT_CREDIBILITY_WEIGHT,
        time: options.timeWeight ?? DEFAULT_TIME_WEIGHT,
    };
    const safe = {
        evidence: Number.isFinite(raw.evidence) && raw.evidence >= 0 ? raw.evidence : DEFAULT_EVIDENCE_WEIGHT,
        credibility: Number.isFinite(raw.credibility) && raw.credibility >= 0 ? raw.credibility : DEFAULT_CREDIBILITY_WEIGHT,
        time: Number.isFinite(raw.time) && raw.time >= 0 ? raw.time : DEFAULT_TIME_WEIGHT,
    };
    const sum = safe.evidence + safe.credibility + safe.time;
    if (sum <= 0)
        return { evidence: DEFAULT_EVIDENCE_WEIGHT, credibility: DEFAULT_CREDIBILITY_WEIGHT, time: DEFAULT_TIME_WEIGHT };
    return { evidence: safe.evidence / sum, credibility: safe.credibility / sum, time: safe.time / sum };
}
function pct(value        )         {
    return `${(clamp01(value) * 100).toFixed(1)}%`;
}
export function resolveConflict(input                      )                   {
    const { newer, older } = input;
    if (newer === null || typeof newer !== 'object' || older === null || typeof older !== 'object') {
        throw new TypeError('resolveConflict: newer / older 必须是记忆记录');
    }
    if (newer.id === older.id)
        throw new TypeError('resolveConflict: newer 与 older 必须是两条不同的记录');
    const evidence = input.evidence ?? {};
    const options = input.options ?? {};
    const now = options.now ?? Date.now();
    const weights = normalizeWeights(options);
    const lowContradiction = clamp01(options.lowContradiction ?? CONTRADICTION_MEDIUM);
    const highContradiction = clamp01(options.highContradiction ?? CONTRADICTION_HIGH);
    const invalidateThreshold = clamp01(options.invalidateThreshold ?? DEFAULT_INVALIDATE_THRESHOLD);
    const keepThreshold = clamp01(options.keepThreshold ?? DEFAULT_KEEP_THRESHOLD);
    const supportNewer = countOf(evidence.supportNewer);
    const supportOlder = countOf(evidence.supportOlder);
    const similarity = typeof evidence.similarity === 'number' && Number.isFinite(evidence.similarity)
        ? clamp01(evidence.similarity)
        : undefined;
    const contradictionOverride = typeof evidence.contradiction === 'number' && Number.isFinite(evidence.contradiction)
        ? clamp01(evidence.contradiction)
        : undefined;
    const contradiction = contradictionOverride
        ?? assessContradiction(newer.content, older.content, similarity !== undefined ? { similarity } : {}).confidence;
    const evidenceBalance = (supportNewer + 1) / (supportNewer + supportOlder + 2);
    const credibilityNewer = sourceCredibility(newer);
    const credibilityOlder = sourceCredibility(older);
    const credibilitySum = credibilityNewer + credibilityOlder;
    const credibilityBalance = credibilitySum > 0 ? credibilityNewer / credibilitySum : 0.5;
    const timeFavorsNewer = newer.updatedAt > older.updatedAt ? 1 : newer.updatedAt === older.updatedAt ? 0.5 : 0;
    const newerAdvantage = clamp01(weights.evidence * evidenceBalance +
        weights.credibility * credibilityBalance +
        weights.time * timeFavorsNewer);
    const decisionStrength = clamp01(DECISION_CONTRADICTION_WEIGHT * contradiction + DECISION_ADVANTAGE_WEIGHT * newerAdvantage);
    const signals                  = {
        evidenceBalance,
        credibilityBalance,
        timeFavorsNewer,
        credibilityNewer,
        credibilityOlder,
        newerAdvantage,
        decisionStrength,
        weights,
    };
    const thresholds = { lowContradiction, highContradiction, invalidateThreshold, keepThreshold };
    const lineage                     = typeof newer.supersedes === 'string' && newer.supersedes !== '' ? newer.supersedes : undefined;
    const lineageSafe = lineage === undefined || lineage === older.id;
    const explanation           = [
        `矛盾置信度 ${pct(contradiction)}（可共存 < ${pct(lowContradiction)} ≤ 冲突 < ${pct(highContradiction)} ≤ 高冲突）。`,
        `新陈述优势 ${pct(newerAdvantage)} = 证据 ${pct(evidenceBalance)}×${weights.evidence.toFixed(2)}` +
            ` + 来源 ${pct(credibilityBalance)}×${weights.credibility.toFixed(2)}` +
            ` + 时间 ${pct(timeFavorsNewer)}×${weights.time.toFixed(2)}` +
            `（同向记录 ${supportNewer}:${supportOlder}，来源可信度 ${credibilityNewer}:${credibilityOlder}）。`,
    ];
    const base = {
        newerId: newer.id,
        olderId: older.id,
        scope: newer.scope,
        contradiction,
        newerAdvantage,
        signals,
        evidence: { supportNewer, supportOlder, ...(similarity !== undefined ? { similarity } : {}), ...(contradictionOverride !== undefined ? { contradictionOverride } : {}) },
        thresholds,
        explanation,
    };
    if (newer.scope !== older.scope) {
        explanation.push(`决策：保留双方 —— 两条记录分属不同作用域（${newer.scope} vs ${older.scope}），不自动失效/合并。`);
        return { ...base, action: 'keep-both', reason: 'cross-scope', confidence: clamp01(1 - newerAdvantage) };
    }
    const identical = normalizeContent(newer.content) === normalizeContent(older.content);
    if (identical) {
        if (!lineageSafe) {
            explanation.push('决策：保留双方 —— 内容相同但新记录已有别的谱系前驱，不能接上第二条 supersedes。');
            return { ...base, action: 'keep-both', reason: 'lineage-conflict', confidence: clamp01(1 - newerAdvantage) };
        }
        const merge = buildMergePlan(newer, older, options);
        explanation.push('决策：合并 —— 两条内容相同（重复写入），合并标签/重要性后让旧版本退役。');
        return { ...base, action: 'merge', reason: 'identical-content', confidence: 1, merge };
    }
    if (contradiction < lowContradiction) {
        if (!lineageSafe) {
            explanation.push('决策：保留双方 —— 虽可共存，但新记录已有别的谱系前驱，不能自动合并。');
            return { ...base, action: 'keep-both', reason: 'lineage-conflict', confidence: clamp01(1 - newerAdvantage) };
        }
        const merge = buildMergePlan(newer, older, options);
        explanation.push(`决策：合并 —— 矛盾 ${pct(contradiction)} 低于可共存阈值 ${pct(lowContradiction)}，两条说的是同一件事的不同侧面。`);
        return {
            ...base,
            action: 'merge',
            reason: 'compatible-statements',
            confidence: clamp01(1 - contradiction / Math.max(lowContradiction, 1e-6)),
            merge,
        };
    }
    if (contradiction >= highContradiction && newerAdvantage >= invalidateThreshold) {
        explanation.push(`决策：旧记录失效 —— 矛盾 ${pct(contradiction)} ≥ ${pct(highContradiction)} 且新陈述优势 ${pct(newerAdvantage)} ≥ ${pct(invalidateThreshold)}。`);
        return {
            ...base,
            action: 'invalidate-old',
            reason: 'newer-dominant',
            confidence: decisionStrength,
            validUntil: now,
        };
    }
    if (contradiction >= highContradiction && newerAdvantage <= keepThreshold) {
        explanation.push(`决策：保留双方 —— 矛盾高，但新陈述优势 ${pct(newerAdvantage)} ≤ ${pct(keepThreshold)}（旧陈述来源/时间更强），不贸然推翻。`);
        return { ...base, action: 'keep-both', reason: 'older-dominant', confidence: clamp01(1 - newerAdvantage) };
    }
    explanation.push(`决策：保留双方 —— 矛盾 ${pct(contradiction)}，优势 ${pct(newerAdvantage)} 未形成压倒性结论，交给人工裁决。`);
    return { ...base, action: 'keep-both', reason: 'balanced-evidence', confidence: clamp01(1 - newerAdvantage) };
}
function buildMergePlan(newer              , older              , options                )                    {
    const mergedContent = options.mergedContent?.trim();
    return {
        content: mergedContent !== undefined && mergedContent !== '' ? mergedContent : newer.content,
        tags: unionTags(older.tags, newer.tags),
        importance: Math.max(clamp01(older.importance), clamp01(newer.importance)),
    };
}
                                                                                                    
                                      
                     
                          
                                 
                      
                          
 
export function applyConflictResolution(store             , decision                  )                      {
    if (decision.action === 'keep-both') {
        return { applied: false, action: decision.action, reason: 'keep-both', updated: [] };
    }
    const locatedOlder = store.scopeOf(decision.olderId);
    if (locatedOlder === undefined) {
        return { applied: false, action: decision.action, reason: 'not-found', updated: [] };
    }
    if (decision.action === 'invalidate-old') {
        const validUntil = typeof decision.validUntil === 'number' && Number.isFinite(decision.validUntil)
            ? decision.validUntil
            : Date.now();
        const updated = store.updateMetrics(decision.olderId, { validUntil });
        if (updated === undefined) {
            return { applied: false, action: decision.action, reason: 'not-found', updated: [] };
        }
        return { applied: true, action: decision.action, updated: [decision.olderId], record: updated };
    }
    const plan = decision.merge;
    if (plan === undefined) {
        return { applied: false, action: decision.action, reason: 'not-found', updated: [] };
    }
    const locatedNewer = store.scopeOf(decision.newerId);
    if (locatedNewer === undefined) {
        return { applied: false, action: decision.action, reason: 'not-found', updated: [] };
    }
    const current = locatedNewer.record                   ;
    const olderRecord = locatedOlder.record;
    const previous = typeof current.supersedes === 'string' && current.supersedes !== '' ? current.supersedes : undefined;
    if (previous !== undefined && previous !== decision.olderId) {
        return { applied: false, action: decision.action, reason: 'lineage-conflict', updated: [] };
    }
    if (previous === decision.olderId) {
        return { applied: false, action: decision.action, reason: 'already-merged', updated: [] };
    }
    const now = Date.now();
    const next                  = {
        ...current,
        content: plan.content !== '' ? plan.content : current.content,
        tags: [...plan.tags],
        importance: clamp01(plan.importance),
        generation: Math.max(generationOf(current), generationOf(olderRecord)) + 1,
        supersedes: decision.olderId,
        updatedAt: now,
        lastAccessedAt: now,
    };
    delete next.conflictWith;
    delete next.conflictConfidence;
    delete next.dormantAt;
    locatedNewer.store.insert(next);
    return { applied: true, action: decision.action, updated: [decision.newerId], record: next };
}


//# sourceURL=source/memory-local/src/cognitive/resolve.ts