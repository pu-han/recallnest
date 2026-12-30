import { daysBetween, retrievability, stabilityOf, utilityScore,                     } from './retention.js';
                              
                      
                    
                       
                       
 
export const DEFAULT_RANK_WEIGHTS                        = {
    retention: 0.5,
    utility: 0.3,
    importance: 0.4,
    superseded: 0.3,
};
export const DEFAULT_RANK_HALF_LIFE_DAYS = 30;
                                                       
               
                      
                         
 
                                
                      
                      
                            
                    
                          
                       
                             
                             
                  
 
                                 
                
                                   
                          
 
function clamp01(value        )         {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
function resolveWeights(weights                                  )              {
    const pick = (key                   )         => {
        const value = weights?.[key];
        const fallback = DEFAULT_RANK_WEIGHTS[key];
        const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
        return Math.min(1, Math.max(0, n));
    };
    return {
        retention: pick('retention'),
        utility: pick('utility'),
        importance: pick('importance'),
        superseded: pick('superseded'),
    };
}
function retentionOf(candidate               , now        , halfLifeDays        )         {
    const anchor = candidate.lastUsedAt ?? candidate.createdAt;
    if (typeof candidate.stability === 'number' && Number.isFinite(candidate.stability) && candidate.stability > 0) {
        return retrievability(daysBetween(anchor, now), candidate.stability);
    }
    const hasContentClues = candidate.content !== undefined || candidate.kind !== undefined || candidate.accessCount !== undefined;
    if (hasContentClues)
        return retrievability(daysBetween(anchor, now), stabilityOf(candidate));
    if (anchor === undefined)
        return 1;
    const ageDays = daysBetween(anchor, now);
    return Math.pow(0.5, ageDays / Math.max(0.001, halfLifeDays));
}
export function explainCandidate(candidate               , opts                )                {
    const weights = resolveWeights(opts.weights);
    const now = Number.isFinite(opts.now) ? opts.now : 0;
    const halfLifeDays = typeof opts.halfLifeDays === 'number' && Number.isFinite(opts.halfLifeDays) && opts.halfLifeDays > 0
        ? opts.halfLifeDays
        : DEFAULT_RANK_HALF_LIFE_DAYS;
    const relevance = Math.max(0, Number.isFinite(candidate.relevance) ? candidate.relevance : 0);
    const retention = retentionOf(candidate, now, halfLifeDays);
    const utility = utilityScore(candidate, now);
    const importance = clamp01(typeof candidate.importance === 'number' ? candidate.importance : 0);
    const retentionFactor = 1 - weights.retention * (1 - retention);
    const utilityFactor = 1 + weights.utility * utility;
    const importanceFactor = 1 - weights.importance * (1 - importance);
    const supersededFactor = candidate.superseded ? weights.superseded : 1;
    const score = relevance * retentionFactor * utilityFactor * importanceFactor * supersededFactor;
    return {
        relevance,
        retention,
        retentionFactor,
        utility,
        utilityFactor,
        importance,
        importanceFactor,
        supersededFactor,
        score: Number.isFinite(score) ? score : 0,
    };
}
                                                     
                   
 
                                                           
                 
                  
                             
 
export function rankCandidates                         (candidates              , opts             )                       {
    const limit = opts.limit === undefined
        ? candidates.length
        : Math.max(0, Math.min(candidates.length, Math.floor(Number.isFinite(opts.limit) ? opts.limit : 0)));
    const ranked                       = candidates.map((candidate) => {
        const breakdown = explainCandidate(candidate, opts);
        return { candidate, score: breakdown.score, breakdown };
    });
    ranked.sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id));
    return limit >= ranked.length ? ranked : ranked.slice(0, limit);
}


//# sourceURL=source/memory-local/src/retrieval/rank.ts