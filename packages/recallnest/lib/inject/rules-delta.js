                                               
import { latestSystemText, renderRulesDelta, ruleLine, seenRuleLines,                          } from './rules.js';
import { sessionIdOf } from './inject.js';
                                                                      
                                       
                               
 
                                   
                                                
                      
                          
                      
                       
                       
 
const MAX_TRACKED_SESSIONS = 500;
export function derivedHistoryOf(agent         )                                   {
    try {
        const session = (agent     
                                           
                     )?.session;
        const derive = session?.deriveMessages;
        if (typeof derive !== 'function')
            return undefined;
        const history = derive.call(session);
        return Array.isArray(history) ? (history                        ) : undefined;
    }
    catch {
        return undefined;
    }
}
                                    
                  
                            
                    
                   
                                 
       
                    
                             
                   
                          
       
 
export class RulesDeltaInjector {
                     baselines = new Map                             ();
    maybeInject(agent         , memory                  , cfg               )                     {
        return this.maybeInjectDetailed(agent, memory, cfg).text;
    }
    maybeInjectDetailed(agent         , memory                  , cfg               )                    {
        const history = derivedHistoryOf(agent);
        if (history === undefined || latestSystemText(history) === undefined)
            return { records: [], changes: [] };
        let scopes           = ['global'];
        try {
            const resolved = memory.resolveReadScopes?.(agent);
            if (Array.isArray(resolved) && resolved.length > 0)
                scopes = resolved            ;
        }
        catch {
            scopes = ['global'];
        }
        let records                ;
        try {
            records = memory.listSync?.({ scopes, kind: 'rule', limit: 100 }) ?? [];
        }
        catch {
            return { records: [], changes: [] };
        }
        const sessionId = sessionIdOf(agent);
        const seen = seenRuleLines(history);
        const baseline = (sessionId === undefined ? undefined : this.baselines.get(sessionId)) ?? seedBaseline(records, seen);
        const changes         
                       
                                     
           = [];
        const unseen = records.filter((record) => {
            const line = ruleLine(record);
            const before = baseline.get(record.id);
            const changed = before !== undefined ? before !== line : !seen.has(line);
            if (changed)
                changes.push({ id: record.id, reason: before !== undefined ? 'edited' : 'new' });
            return changed;
        });
        if (sessionId !== undefined)
            this.remember(sessionId, records);
        const rendered = renderRulesDelta(unseen, cfg);
        const text = rendered.text === '' ? undefined : rendered.text;
        return {
            ...(text !== undefined ? { text } : {}),
            records: unseen,
            changes,
            ...(text !== undefined ? { tokens: rendered.tokens } : {}),
            ...(text !== undefined ? { injectedEntries: rendered.stats.injectedEntries } : {}),
        };
    }
            remember(sessionId        , records                         )       {
        const snapshot = new Map                ();
        for (const record of records)
            snapshot.set(record.id, ruleLine(record));
        this.baselines.delete(sessionId);
        this.baselines.set(sessionId, snapshot);
        if (this.baselines.size > MAX_TRACKED_SESSIONS) {
            const oldest = this.baselines.keys().next();
            if (!oldest.done)
                this.baselines.delete(oldest.value);
        }
    }
}
function seedBaseline(records                         , seen                     )                      {
    const baseline = new Map                ();
    for (const record of records) {
        const line = ruleLine(record);
        if (seen.has(line))
            baseline.set(record.id, line);
    }
    return baseline;
}


//# sourceURL=source/memory-inject/src/rules-delta.ts