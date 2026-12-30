function clamp01(value        )         {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
                                  
                      
                       
                      
                    
                        
                         
                  
                      
                          
                         
 
                                    
                      
                    
                       
                        
                 
                       
                       
                         
 
export const DEFAULT_ACTIVATION_WEIGHTS                              = {
    retention: 0.5,
    utility: 0.3,
    importance: 0.4,
    association: 0.08,
    goal: 0.05,
    confidence: 0.15,
    superseded: 0.3,
    interference: 0.8,
};
                                      
                      
                      
                            
                    
                          
                       
                             
                       
                             
                        
                              
                 
                       
                     
                         
                             
                  
 
function resolveWeights(weights                                        )                    {
    const pick = (key                         )         => {
        const value = weights?.[key];
        const fallback = DEFAULT_ACTIVATION_WEIGHTS[key];
        return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    };
    return {
        retention: Math.max(0, pick('retention')),
        utility: Math.max(0, pick('utility')),
        importance: Math.max(0, pick('importance')),
        association: Math.max(0, pick('association')),
        goal: Math.max(0, pick('goal')),
        confidence: Math.max(0, pick('confidence')),
        superseded: clamp01(pick('superseded')),
        interference: clamp01(pick('interference')),
    };
}
export function activationScore(input                 , weights                             )                      {
    const w = resolveWeights(weights);
    const relevance = Math.max(0, Number.isFinite(input.relevance) ? input.relevance : 0);
    const retention = clamp01(input.retention);
    const utility = Number.isFinite(input.utility) ? Math.max(0, input.utility) : 0;
    const importance = clamp01(input.importance);
    const confidence = clamp01(input.confidence ?? 1);
    const association = clamp01(input.association ?? 0);
    const goal = clamp01(input.goal ?? 0);
    const temporal = Number.isFinite(input.temporal) ? Math.max(0, input.temporal ?? 1) : 1;
    const contextBoost = Number.isFinite(input.contextBoost) ? Math.max(0, input.contextBoost ?? 1) : 1;
    const retentionFactor = 1 - w.retention * (1 - retention);
    const utilityFactor = 1 + w.utility * utility;
    const importanceFactor = 1 - w.importance * (1 - importance);
    const confidenceFactor = 1 - w.confidence * (1 - confidence);
    const associationFactor = 1 + w.association * association;
    const goalFactor = 1 + w.goal * goal;
    const supersededFactor = input.superseded === true ? w.superseded : 1;
    const score = relevance
        * retentionFactor
        * utilityFactor
        * importanceFactor
        * confidenceFactor
        * associationFactor
        * goalFactor
        * temporal
        * contextBoost
        * supersededFactor;
    return {
        relevance,
        retention,
        retentionFactor,
        utility,
        utilityFactor,
        importance,
        importanceFactor,
        confidence,
        confidenceFactor,
        association,
        associationFactor,
        goal,
        goalFactor,
        temporal,
        contextBoost,
        supersededFactor,
        score: Number.isFinite(score) ? score : 0,
    };
}
                                            
                                        
                                       
                  
                                         
                              
 
                                         
            
                  
                                   
                         
 
export function activationFieldSelect   (items              , options                           )                           {
    const w = resolveWeights(options.weights);
    const limit = Math.max(0, Math.min(items.length, Math.floor(Number.isFinite(options.limit) ? options.limit : 0)));
    const floor = typeof options.suppressionFloor === 'number' && Number.isFinite(options.suppressionFloor)
        ? clamp01(options.suppressionFloor)
        : 0.15;
    const remaining = items.map((item) => {
        const breakdown = activationScore(options.input(item), w);
        return { item, breakdown, suppression: 1, suppressedBy: 0 };
    });
    const picked                           = [];
    while (picked.length < limit && remaining.length > 0) {
        let bestIndex = -1;
        let bestScore = -1;
        for (let index = 0; index < remaining.length; index += 1) {
            const entry = remaining[index] ;
            const score = entry.breakdown.score * entry.suppression;
            if (score > bestScore) {
                bestScore = score;
                bestIndex = index;
            }
        }
        if (bestIndex < 0)
            break;
        const chosen = remaining.splice(bestIndex, 1)[0] ;
        const chosenScore = chosen.breakdown.score * chosen.suppression;
        picked.push({
            item: chosen.item,
            score: chosenScore,
            breakdown: chosen.breakdown,
            suppressedBy: chosen.suppressedBy,
        });
        for (const entry of remaining) {
            const similarity = Math.max(0, Math.min(1, options.similarity(chosen.item, entry.item)));
            if (similarity <= 0)
                continue;
            const suppression = Math.max(floor, 1 - w.interference * similarity);
            entry.suppression *= suppression;
            entry.suppressedBy = Math.max(entry.suppressedBy, similarity);
        }
    }
    return picked;
}


//# sourceURL=source/memory-local/src/cognitive/activation-field.ts