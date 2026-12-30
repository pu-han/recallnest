const DAY = 86400000;
                              
                           
                           
                          
                             
 
                                
                 
                            
                            
                           
 
export function reflectionDue(state             , options                = {})          {
    const now = options.now ?? Date.now();
    const every = options.reflectEveryMs ?? DAY;
    return state.lastReflectAt === undefined || now - state.lastReflectAt >= every;
}
export function proposalDue(state             , options                = {})          {
    const now = options.now ?? Date.now();
    const every = options.proposeEveryMs ?? 3 * DAY;
    return state.lastProposeAt === undefined || now - state.lastProposeAt >= every;
}
export function backupDue(state             , options                = {})          {
    const now = options.now ?? Date.now();
    const every = options.backupEveryMs ?? DAY;
    return state.lastBackupAt === undefined || now - state.lastBackupAt >= every;
}
                                
                       
                       
                       
                        
 
                   
               
                 
                    
                       
                      
  
const GOAL_HINTS = ['下一步', '待办', '计划', '准备', '接下来', '未完成', 'TODO', '之后要', '还需要'];
const SELF_REFERENTIAL = ['候选目标', '自省报告', '节律自省'];
export function inferGoalCandidates(records                       , options                = {})                  {
    const now = options.now ?? Date.now();
    const since = now - 14 * DAY;
    const candidates                  = [];
    for (const record of records) {
        if (record.updatedAt < since)
            continue;
        if (record.kind !== 'decision' && record.kind !== 'state')
            continue;
        if (record.importance < 0.7)
            continue;
        if (SELF_REFERENTIAL.some((marker) => record.content.includes(marker)))
            continue;
        const hits = GOAL_HINTS.filter((hint) => record.content.includes(hint));
        if (hits.length === 0)
            continue;
        candidates.push({
            conclusion: record.content.slice(0, 120),
            evidence: [`命中线索：${hits.join('、')}`, `来源记忆 ${record.id.slice(0, 8)}（${record.kind}）`],
            confidence: Math.min(0.9, 0.5 + 0.1 * hits.length + record.importance * 0.2),
            sourceIds: [record.id],
        });
    }
    return candidates.slice(0, 3);
}
export function hasRecentCandidate(records                 
                 
                    
                      
                        
  , conclusion        , options                   
                        
  = {})          {
    const now = options.now ?? Date.now();
    const windowMs = options.proposeEveryMs ?? 7 * DAY;
    const key = conclusion.trim();
    if (key === '')
        return false;
    return records.some((record) => record.kind === (options.kind ?? 'reflection')
        && record.updatedAt > now - windowMs
        && (record.conclusion ?? record.content).includes(key.slice(0, 40)));
}


//# sourceURL=source/memory-local/src/cognitive/rhythm.ts