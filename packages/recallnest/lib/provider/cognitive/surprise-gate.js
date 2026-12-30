function clamp01(value        )         {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
                                
                            
                          
                             
 
                                  
                            
                          
                             
                      
 
export const DEFAULT_SURPRISE_WEIGHTS                            = {
    predictionError: 0.5,
    goalRelevance: 0.3,
    evidenceStrength: 0.2,
    threshold: 0.35,
};
                                   
                  
                            
                          
                             
                      
                   
                                            
 
export function evaluateSurprise(input               , weights                           )                   {
    const pick = (key                       )         => {
        const value = weights?.[key];
        return typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_SURPRISE_WEIGHTS[key];
    };
    const wPrediction = Math.max(0, pick('predictionError'));
    const wGoal = Math.max(0, pick('goalRelevance'));
    const wEvidence = Math.max(0, pick('evidenceStrength'));
    const total = wPrediction + wGoal + wEvidence;
    const predictionError = clamp01(input.predictionError);
    const goalRelevance = clamp01(input.goalRelevance);
    const evidenceStrength = clamp01(input.evidenceStrength);
    const threshold = clamp01(pick('threshold'));
    const score = total > 0
        ? (wPrediction * predictionError + wGoal * goalRelevance + wEvidence * evidenceStrength) / total
        : 0;
    const write = score >= threshold;
    return {
        score: Number(score.toFixed(6)),
        predictionError, goalRelevance, evidenceStrength, threshold,
        write,
        reasonCode: write ? 'write' : 'below_threshold',
    };
}
export function predictionErrorFromSimilarity(similarity        )         {
    return 1 - clamp01(similarity);
}
function tokenizeLite(text        )              {
    const out = new Set        ();
    const lower = text.toLowerCase();
    for (const match of lower.matchAll(/[\p{Script=Han}]+/gu)) {
        const run = match[0];
        if (run.length === 1)
            out.add(run);
        else {
            for (let index = 0; index < run.length - 1; index += 1)
                out.add(run.slice(index, index + 2));
        }
    }
    for (const match of lower.matchAll(/[a-z0-9_]{2,}/g))
        out.add(match[0]);
    return out;
}
export function goalRelevanceScore(content        , goalText         )         {
    if (goalText === undefined || goalText.trim() === '')
        return 0;
    const contentTokens = tokenizeLite(content);
    const goalTokens = tokenizeLite(goalText);
    if (contentTokens.size === 0 || goalTokens.size === 0)
        return 0;
    let overlap = 0;
    for (const token of goalTokens) {
        if (contentTokens.has(token))
            overlap += 1;
    }
    return Math.min(1, overlap / Math.min(6, goalTokens.size));
}


//# sourceURL=source/memory-local/src/cognitive/surprise-gate.ts