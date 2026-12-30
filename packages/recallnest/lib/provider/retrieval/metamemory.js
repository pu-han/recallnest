                                   
                       
                     
                  
 
const MIN_COVERAGE = 0.5;
const MIN_TOP_SCORE = 0.35;
export function estimateCoverage(scores                   , text        )                   {
    const sampled = scores.slice(0, 5).filter((score) => Number.isFinite(score) && score > 0);
    if (sampled.length === 0) {
        return {
            confidence: 0,
            covered: false,
            hint: `没有检索到与「${text.slice(0, 20)}」相关的记忆：我可能没记过这件事。`,
        };
    }
    const top = Math.max(...sampled);
    const depth = Math.min(1, sampled.length / 3);
    const confidence = Math.round(Math.min(1, (top / 0.7) * (0.6 + 0.4 * depth)) * 1000) / 1000;
    if (confidence >= MIN_COVERAGE && top >= MIN_TOP_SCORE)
        return { confidence, covered: true };
    return {
        confidence,
        covered: false,
        hint: `相关记忆很少（覆盖度 ${(confidence * 100).toFixed(0)}%）：我的记忆里可能没有这件事，或者说法与你问的不一样。`,
    };
}


//# sourceURL=source/memory-local/src/retrieval/metamemory.ts