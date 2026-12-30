import { createHash } from 'node:crypto';
                                                 
                      
                           
               
 
export class RerankCache {
            entries = new Map                    ();
                     maxEntries        ;
                     ttlMs        ;
    constructor(maxEntries = 256, ttlMs = 30 * 60000) {
        this.maxEntries = maxEntries;
        this.ttlMs = ttlMs;
    }
    static key(query        , candidateIds                   , judgeModel        )         {
        return createHash('sha256')
            .update(query)
            .update('\u0000')
            .update([...candidateIds].sort().join(','))
            .update('\u0000')
            .update(judgeModel)
            .digest('hex');
    }
    get(key        , now = Date.now())                       {
        const e = this.entries.get(key);
        if (!e)
            return null;
        if (now - e.at > this.ttlMs) {
            this.entries.delete(key);
            return null;
        }
        return e.outcome;
    }
    set(key        , outcome               , now = Date.now())       {
        if (this.entries.size >= this.maxEntries) {
            const oldest = this.entries.keys().next().value;
            if (oldest !== undefined)
                this.entries.delete(oldest);
        }
        this.entries.set(key, { outcome, at: now });
    }
    get size()         {
        return this.entries.size;
    }
    clear()       {
        this.entries.clear();
    }
}


//# sourceURL=source/memory-local/src/rerank-cache.ts