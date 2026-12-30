import { createHash } from 'node:crypto';
import { noteError } from '../provider/kernel.js';
                                                                                          
                                      
               
                              
                    
               
                  
 
                                        
                      
                      
                         
                         
                     
                      
                                   
 
                                       
                                   
                        
 
                                      
                                             
                                                          
                           
                                        
                  
                   
                    
 
                 
                              
                    
               
                  
 
                        
                                
                     
                      
 
export function contentDedupeHash(content        )         {
    return createHash('sha1').update(content.replace(/\s+/g, ' ').trim()).digest('hex');
}
const MAX_SESSIONS = 500;
const MAX_ENTRIES = 4000;
export class InjectionState {
                     sessions = new Map                      ();
                     stores = new Map                             ();
                     digestDone = new Set        ();
    attach(sessionId                    , store                     )       {
        if (sessionId === undefined || this.stores.has(sessionId))
            return;
        const state = this.stateOf(sessionId);
        this.stores.set(sessionId, store);
        let snapshot                                  ;
        try {
            snapshot = store.load();
        }
        catch (error) { noteError("source/memory-inject/src/state.ts", error); }
        if (snapshot !== undefined) {
            for (const entry of snapshot.entries) {
                const previous = state.entries.get(entry.id);
                if (previous === undefined || entry.at >= previous.at) {
                    state.entries.set(entry.id, { status: entry.status, version: entry.version, at: entry.at });
                }
            }
            this.trim(state, sessionId);
        }
        if (snapshot?.digestDone === true)
            this.markDigest(sessionId);
    }
    hasStore(sessionId                    )          {
        return sessionId !== undefined && this.stores.has(sessionId);
    }
    digestDoneOf(sessionId                    )          {
        return sessionId !== undefined && this.digestDone.has(sessionId);
    }
    markDigestDone(sessionId                    )       {
        if (sessionId === undefined || this.digestDone.has(sessionId))
            return;
        this.markDigest(sessionId);
        this.storeOf(sessionId)?.markDigestDone();
    }
            markDigest(sessionId        )       {
        this.digestDone.add(sessionId);
        if (this.digestDone.size <= MAX_SESSIONS)
            return;
        const oldest = this.digestDone.values().next();
        if (!oldest.done)
            this.digestDone.delete(oldest.value);
    }
            stateOf(sessionId                    )               {
        const key = sessionId ?? '__unknown__';
        let state = this.sessions.get(key);
        if (state === undefined) {
            state = { entries: new Map(), lastText: '', lastQuery: '' };
            this.sessions.set(key, state);
            if (this.sessions.size > MAX_SESSIONS) {
                const oldest = this.sessions.keys().next();
                if (!oldest.done) {
                    const store = this.stores.get(oldest.value);
                    if (store !== undefined) {
                        try {
                            store.dispose();
                        }
                        catch (error) { noteError("source/memory-inject/src/state.ts", error); }
                        this.stores.delete(oldest.value);
                    }
                    this.digestDone.delete(oldest.value);
                    this.sessions.delete(oldest.value);
                }
            }
        }
        return state;
    }
            storeOf(sessionId                    )                                  {
        return sessionId === undefined ? undefined : this.stores.get(sessionId);
    }
    markHint(sessionId                    , records                 
                   
                          
      )       {
        const state = this.stateOf(sessionId);
        const now = Date.now();
        const changed                        = [];
        for (const record of records) {
            const previous = state.entries.get(record.id);
            if (previous?.status === 'content_injected' || previous?.status === 'summary_injected')
                continue;
            const entry = { status: 'hint_injected'         , version: record.updatedAt, at: now };
            state.entries.set(record.id, entry);
            changed.push({ id: record.id, ...entry });
        }
        if (changed.length > 0)
            this.storeOf(sessionId)?.append(changed);
        this.trim(state, sessionId);
    }
    markSummary(sessionId                    , records                 
                   
                          
      )       {
        const state = this.stateOf(sessionId);
        const now = Date.now();
        const changed                        = [];
        for (const record of records) {
            const previous = state.entries.get(record.id);
            if (previous?.status === 'content_injected' && previous.version === record.updatedAt)
                continue;
            if (previous?.status === 'summary_injected' && previous.version === record.updatedAt)
                continue;
            const entry = { status: 'summary_injected'         , version: record.updatedAt, at: now };
            state.entries.set(record.id, entry);
            changed.push({ id: record.id, ...entry });
        }
        if (changed.length > 0)
            this.storeOf(sessionId)?.append(changed);
        this.trim(state, sessionId);
    }
    markContent(sessionId                    , records                 
                   
                          
                         
      )       {
        const state = this.stateOf(sessionId);
        const now = Date.now();
        const changed                        = [];
        for (const record of records) {
            const entry = { status: 'content_injected'         , version: record.updatedAt, at: now, ...(record.content !== undefined ? { hash: contentDedupeHash(record.content) } : {}) };
            state.entries.set(record.id, entry);
            changed.push({ id: record.id, ...entry });
        }
        if (changed.length > 0)
            this.storeOf(sessionId)?.append(changed);
        this.trim(state, sessionId);
    }
    filterNewContent            
                   
                          
                         
      (sessionId                    , records              )   
                   
                               
                          
      {
        const state = this.stateOf(sessionId);
        const fresh      = [];
        const deduplicated           = [];
        const updated           = [];
        for (const record of records) {
            const entry = state.entries.get(record.id);
            const hash = record.content !== undefined ? contentDedupeHash(record.content) : undefined;
            const same = entry?.status === 'content_injected'
                && ((hash !== undefined && entry.hash !== undefined) ? entry.hash === hash : entry.version === record.updatedAt);
            if (same) {
                deduplicated.push(record.id);
                continue;
            }
            if (entry?.status === 'content_injected')
                updated.push(record.id);
            fresh.push(record);
        }
        return { fresh, deduplicated, updated };
    }
    seenInContext(sessionId                    , records                 
                   
                          
      )              {
        const state = this.stateOf(sessionId);
        const seen = new Set        ();
        for (const record of records) {
            const entry = state.entries.get(record.id);
            if (entry === undefined || entry.version !== record.updatedAt)
                continue;
            if (entry.status === 'content_injected' || entry.status === 'summary_injected')
                seen.add(record.id);
        }
        return seen;
    }
    lastTextOf(sessionId                    )         {
        return this.stateOf(sessionId).lastText;
    }
    setLastText(sessionId                    , text        )       {
        this.stateOf(sessionId).lastText = text;
    }
    lastQueryOf(sessionId                    )         {
        return this.stateOf(sessionId).lastQuery;
    }
    setLastQuery(sessionId                    , query        )       {
        this.stateOf(sessionId).lastQuery = query;
    }
    clear(sessionId                    )       {
        const key = sessionId ?? '__unknown__';
        const store = this.stores.get(key);
        if (store !== undefined) {
            try {
                store.remove();
            }
            catch (error) { noteError("source/memory-inject/src/state.ts", error); }
            this.stores.delete(key);
        }
        this.sessions.delete(key);
        this.digestDone.delete(key);
    }
    flushAll()       {
        for (const store of this.stores.values()) {
            try {
                store.flush();
            }
            catch (error) { noteError("source/memory-inject/src/state.ts", error); }
        }
    }
    dispose()       {
        for (const store of this.stores.values()) {
            try {
                store.dispose();
            }
            catch (error) { noteError("source/memory-inject/src/state.ts", error); }
        }
        this.stores.clear();
        this.sessions.clear();
        this.digestDone.clear();
    }
    statusOf(sessionId                    , id        )                                 {
        return this.stateOf(sessionId).entries.get(id)?.status ?? 'not_seen';
    }
    snapshot(sessionId        )                        {
        const state = this.sessions.get(sessionId);
        if (state === undefined) {
            return { sessionId, hintCount: 0, summaryCount: 0, contentCount: 0, lastText: '', lastQuery: '', entries: [] };
        }
        const entries = [...state.entries.entries()].map(([id, entry]) => ({ id, ...entry }));
        return {
            sessionId,
            hintCount: entries.filter((entry) => entry.status === 'hint_injected').length,
            summaryCount: entries.filter((entry) => entry.status === 'summary_injected').length,
            contentCount: entries.filter((entry) => entry.status === 'content_injected').length,
            lastText: state.lastText,
            lastQuery: state.lastQuery,
            entries,
        };
    }
            trim(state              , sessionId                    )       {
        if (state.entries.size <= MAX_ENTRIES)
            return;
        const evicted           = [];
        for (const key of state.entries.keys()) {
            state.entries.delete(key);
            evicted.push(key);
            if (state.entries.size <= MAX_ENTRIES)
                break;
        }
        if (evicted.length > 0)
            this.storeOf(sessionId)?.evict(evicted);
    }
}


//# sourceURL=source/memory-inject/src/state.ts