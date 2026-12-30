import { retrievabilityOf, utilityScore,                     } from '../retrieval/retention.js';
const DAY = 86400000;
function clamp01(value        )         {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
                                                      
                
                             
                           
 
                                
                    
                        
                     
                    
                       
 
export const DEFAULT_REPLAY_WEIGHTS                          = {
    utility: 1,
    instability: 0.65,
    conflict: 0.8,
    recency: 0.5,
    importance: 0.4,
};
                                          
                    
                      
                        
                           
                    
                       
                  
 
export function replayPriority(record              , options   
                 
                                     
  = {})                          {
    const now = Number.isFinite(options.now) ? (options.now          ) : Date.now();
    const pick = (key                     )         => {
        const value = options.weights?.[key];
        return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : DEFAULT_REPLAY_WEIGHTS[key];
    };
    const strengthRecord = record                  ;
    const utility = Math.max(clamp01(utilityScore(strengthRecord, now)), clamp01((record.importance ?? 0.5) * 0.5));
    const retention = clamp01(retrievabilityOf(strengthRecord, now));
    const instability = 1 - retention;
    const conflicts = Array.isArray(record.conflictWith) ? record.conflictWith.length : 0;
    const conflictSignal = conflicts > 0 ? 0.5 + 0.5 * Math.min(1, conflicts / 3) : 0;
    const ageDays = Math.max(0, now - (record.lastUsedAt ?? record.updatedAt ?? record.createdAt ?? now)) / DAY;
    const recency = Math.pow(0.5, ageDays / 14);
    const importance = clamp01(record.importance ?? 0.5);
    const utilityWeight = Math.max(0, pick('utility'));
    const priority = Math.pow(utility, utilityWeight)
        * (1 + pick('instability') * instability)
        * (1 + pick('conflict') * conflictSignal)
        * (0.6 + pick('recency') * recency)
        * (0.7 + pick('importance') * importance);
    return {
        utility, retention, instability, conflictSignal, recency, importance,
        score: Number.isFinite(priority) ? Number(priority.toFixed(6)) : 0,
    };
}
export function selectReplayBatch                        (records              , options   
                 
                   
                                     
  = {})         
              
                                      
   {
    const now = Number.isFinite(options.now) ? (options.now          ) : Date.now();
    const limit = Math.max(0, Math.floor(Number.isFinite(options.limit) ? (options.limit          ) : 8));
    const ranked = records.map((record) => ({ record, priority: replayPriority(record, { now, ...(options.weights !== undefined ? { weights: options.weights } : {}) }) }));
    ranked.sort((a, b) => b.priority.score - a.priority.score || String(a.record.id ?? '').localeCompare(String(b.record.id ?? '')));
    return ranked.slice(0, limit);
}


//# sourceURL=source/memory-local/src/cognitive/replay-scheduler.ts