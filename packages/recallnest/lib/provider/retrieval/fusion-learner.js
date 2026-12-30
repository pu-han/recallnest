                                                           
                               
                 
                  
 
                                
                    
                   
                  
                    
 
export const DEFAULT_FUSION_WEIGHTS                = { lexical: 1, vector: 1, graph: 1, samples: 0 };
const CHANNELS                  = ['lexical', 'vector', 'graph'];
export function emptyStats()                                      {
    return { lexical: { hits: 0, pulls: 0 }, vector: { hits: 0, pulls: 0 }, graph: { hits: 0, pulls: 0 } };
}
export function updateStats(stats                                     , ranks                                                             , usedIds                   )                                      {
    const next = {
        lexical: { ...stats.lexical },
        vector: { ...stats.vector },
        graph: { ...stats.graph },
    };
    for (const id of usedIds) {
        const channelRanks = ranks.get(id);
        if (channelRanks === undefined)
            continue;
        for (const channel of CHANNELS) {
            const rank = channelRanks[channel];
            if (rank === undefined)
                continue;
            next[channel].pulls += 1;
            if (rank < 5)
                next[channel].hits += 1;
        }
    }
    return next;
}
export function weightsFromStats(stats                                     )                {
    const weightOf = (stat              )         => {
        if (stat.pulls <= 0)
            return 1;
        const posterior = (stat.hits + 1) / (stat.pulls + 2);
        return Math.round((0.5 + posterior) * 1000) / 1000;
    };
    const samples = CHANNELS.reduce((sum, channel) => sum + stats[channel].pulls, 0);
    return {
        lexical: weightOf(stats.lexical),
        vector: weightOf(stats.vector),
        graph: weightOf(stats.graph),
        samples,
    };
}


//# sourceURL=source/memory-local/src/retrieval/fusion-learner.ts