import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
                                
                  
                 
                     
 
                                    
                 
                            
                            
                         
                           
                             
                          
                                    
 
                                  
                    
                      
                      
                      
                        
                        
                         
                      
                    
                          
 
const EMPTY_STATS = ()                  => ({
    docHits: 0,
    docMisses: 0,
    docWrites: 0,
    queryHits: 0,
    queryMisses: 0,
    queryWrites: 0,
    corruptLines: 0,
    evictions: 0,
    flushes: 0,
    persistErrors: 0,
});
const CACHE_FILE_VERSION = 'v1';
const CACHE_HEADER_PREFIX = '#dsh-memory-embed-cache';
export function identityKeyOf(identity               )         {
    return `${identity.model}|${identity.dims}|${identity.pooling ?? ''}`;
}
export function contentHashOf(text        )         {
    return createHash('sha256').update(text).digest('hex');
}
export function embedCacheKey(identityKey        , contentHash        )         {
    return createHash('sha256').update(identityKey).update('\u0000').update(contentHash).digest('hex');
}
function encodeVector(vector              )         {
    return Buffer.from(vector.buffer, vector.byteOffset, vector.byteLength).toString('base64');
}
function decodeVector(text        , dims        )                      {
    let buf        ;
    try {
        buf = Buffer.from(text, 'base64');
    }
    catch {
        return null;
    }
    if (buf.byteLength !== dims * 4)
        return null;
    const copy = new Float32Array(dims);
    for (let i = 0; i < dims; i++)
        copy[i] = buf.readFloatLE(i * 4);
    return copy;
}
export class EmbedCache {
                     opts                   ;
            identity               ;
            identityKey        ;
            dir                    ;
            file                    ;
            docs = new Map                      ();
            queries = new Map                      ();
            stats                  = EMPTY_STATS();
            dirty = false;
            timer                                       = null;
            lastWarnAt = 0;
    constructor(opts                   ) {
        this.opts = opts;
        this.identity = { ...opts.identity };
        this.identityKey = identityKeyOf(this.identity);
        if (opts.dir !== undefined && opts.documentCache !== false) {
            this.dir = opts.dir;
            this.file = join(opts.dir, 'embed-cache.jsonl');
            this.load();
        }
    }
    get identityInfo()                {
        return { ...this.identity };
    }
    get filePath()                     {
        return this.file;
    }
    get documentCacheEnabled()          {
        return this.opts.documentCache !== false;
    }
    get queryCacheEnabled()          {
        return this.opts.queryCache !== false;
    }
    get documentCount()         {
        return this.docs.size;
    }
    get queryCount()         {
        return this.queries.size;
    }
    get statsSnapshot()                  {
        return { ...this.stats };
    }
    get hitRate()         {
        const lookups = this.stats.docHits + this.stats.docMisses + this.stats.queryHits + this.stats.queryMisses;
        if (lookups === 0)
            return 0;
        return (this.stats.docHits + this.stats.queryHits) / lookups;
    }
    get requestsSaved()         {
        return this.stats.docHits + this.stats.queryHits;
    }
    resetStats()       {
        this.stats = EMPTY_STATS();
    }
    getDocument(text        )                      {
        if (!this.documentCacheEnabled)
            return null;
        const key = this.keyFor(text);
        const hit = this.docs.get(key);
        if (hit === undefined) {
            this.stats.docMisses += 1;
            return null;
        }
        this.stats.docHits += 1;
        return hit;
    }
    hasDocument(text        )          {
        return this.documentCacheEnabled && this.docs.has(this.keyFor(text));
    }
    putDocument(text        , vector              )       {
        if (!this.documentCacheEnabled)
            return;
        this.putDocumentByHash(contentHashOf(text), vector);
    }
            putDocumentByHash(contentHash        , vector              )       {
        const key = embedCacheKey(this.identityKey, contentHash);
        if (vector.length !== this.identity.dims)
            return;
        this.docs.set(key, vector);
        this.stats.docWrites += 1;
        const cap = Math.max(1, this.opts.maxDocEntries ?? 20000);
        while (this.docs.size > cap) {
            const oldest = this.docs.keys().next().value;
            if (oldest === undefined)
                break;
            this.docs.delete(oldest);
            this.stats.evictions += 1;
        }
        this.dirty = true;
        this.scheduleFlush();
    }
    getDocumentByHash(contentHash        )                      {
        if (!this.documentCacheEnabled)
            return null;
        const hit = this.docs.get(embedCacheKey(this.identityKey, contentHash));
        if (hit === undefined) {
            this.stats.docMisses += 1;
            return null;
        }
        this.stats.docHits += 1;
        return hit;
    }
    getQuery(text        )                      {
        if (!this.queryCacheEnabled)
            return null;
        const hit = this.queries.get(text);
        if (hit === undefined) {
            this.stats.queryMisses += 1;
            return null;
        }
        this.queries.delete(text);
        this.queries.set(text, hit);
        this.stats.queryHits += 1;
        return hit;
    }
    putQuery(text        , vector              )       {
        if (!this.queryCacheEnabled)
            return;
        if (vector.length !== this.identity.dims)
            return;
        this.queries.delete(text);
        this.queries.set(text, vector);
        this.stats.queryWrites += 1;
        const cap = Math.max(1, this.opts.maxQueryEntries ?? 512);
        while (this.queries.size > cap) {
            const oldest = this.queries.keys().next().value;
            if (oldest === undefined)
                break;
            this.queries.delete(oldest);
            this.stats.evictions += 1;
        }
        this.dirty = true;
        this.scheduleFlush();
    }
    setIdentity(identity               )          {
        const nextKey = identityKeyOf(identity);
        if (nextKey === this.identityKey)
            return false;
        this.identity = { ...identity };
        this.identityKey = nextKey;
        this.docs.clear();
        this.queries.clear();
        this.dirty = true;
        this.scheduleFlush();
        return true;
    }
    clear()       {
        this.docs.clear();
        this.queries.clear();
        this.dirty = true;
        this.scheduleFlush();
    }
            keyFor(text        )         {
        return embedCacheKey(this.identityKey, contentHashOf(text));
    }
            warn(message        )       {
        const now = Date.now();
        if (now - this.lastWarnAt < 60000)
            return;
        this.lastWarnAt = now;
        (this.opts.log ?? ((text        ) => console.warn(`[dsh-memory-local] ${text}`)))(message);
    }
            load()       {
        if (this.file === undefined)
            return;
        let raw        ;
        try {
            raw = readFileSync(this.file, 'utf8');
        }
        catch {
            return;
        }
        const lines = raw.split('\n');
        const header = lines[0]?.split('\t') ?? [];
        const identityMatches = header[0] === CACHE_HEADER_PREFIX
            && header[1] === CACHE_FILE_VERSION
            && header[2] === this.identityKey
            && header[3] === String(this.identity.dims);
        if (!identityMatches) {
            return;
        }
        const cap = Math.max(1, this.opts.maxDocEntries ?? 20000);
        let loaded = 0;
        for (let i = 1; i < lines.length; i++) {
            const line = lines[i] ;
            if (line === '')
                continue;
            const tab = line.indexOf('\t');
            if (tab <= 0) {
                this.stats.corruptLines += 1;
                continue;
            }
            const vector = decodeVector(line.slice(tab + 1), this.identity.dims);
            if (vector === null) {
                this.stats.corruptLines += 1;
                continue;
            }
            const key = line.slice(0, tab);
            if (key.startsWith('q:')) {
                const queryText = Buffer.from(key.slice(2), 'base64').toString('utf8');
                if (queryText !== '') {
                    this.queries.set(queryText, vector);
                    const queryCap = Math.max(1, this.opts.maxQueryEntries ?? 512);
                    while (this.queries.size > queryCap) {
                        const oldest = this.queries.keys().next().value;
                        if (oldest === undefined)
                            break;
                        this.queries.delete(oldest);
                    }
                }
                continue;
            }
            this.docs.set(key, vector);
            loaded += 1;
        }
        while (this.docs.size > cap) {
            const oldest = this.docs.keys().next().value;
            if (oldest === undefined)
                break;
            this.docs.delete(oldest);
        }
        if (loaded > cap)
            this.dirty = true;
    }
    scheduleFlush()       {
        if (this.file === undefined || this.timer !== null)
            return;
        const delay = Math.max(1, this.opts.flushDelayMs ?? 1000);
        const timer = setTimeout(() => {
            this.timer = null;
            this.flushSync();
        }, delay);
        timer.unref?.();
        this.timer = timer;
    }
    flushSync()       {
        if (this.file === undefined || !this.dirty)
            return;
        const file = this.file;
        const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
        const lines           = [`${CACHE_HEADER_PREFIX}\t${CACHE_FILE_VERSION}\t${this.identityKey}\t${this.identity.dims}`];
        for (const [key, vector] of this.docs)
            lines.push(`${key}\t${encodeVector(vector)}`);
        for (const [text, vector] of this.queries)
            lines.push(`q:${Buffer.from(text, 'utf8').toString('base64')}\t${encodeVector(vector)}`);
        try {
            mkdirSync(this.dir , { recursive: true });
            writeFileSync(tmp, lines.join('\n') + '\n', 'utf8');
            renameSync(tmp, file);
            this.dirty = false;
            this.stats.flushes += 1;
        }
        catch (error) {
            this.stats.persistErrors += 1;
            this.warn(`嵌入缓存落盘失败（${file}）：${(error         )?.message ?? String(error)}`);
        }
    }
    dispose()       {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        this.flushSync();
    }
}
                                                                           
                       
                                                 
                                        
                      
                        
 
export class CachedEmbedder {
                     cache            ;
                     batch              ;
    constructor(opts                       ) {
        this.cache = opts.cache;
        this.batch = opts.batch;
    }
    async embedDocuments(texts          , signal              , opts    
                           
     )                                             {
        return this.embedWith(texts, signal, opts, true);
    }
    async embedQueries(texts          , signal              , opts    
                           
     )                                             {
        return this.embedWith(texts, signal, opts, false);
    }
            async embedWith(texts          , signal                         , opts   
                           
                 , documents         )                                             {
        if (texts.length === 0)
            return [];
        const out                             = new Array(texts.length).fill(null);
        const miss           = [];
        for (let i = 0; i < texts.length; i++) {
            const text = texts[i] ;
            const hit = documents ? this.cache.getDocument(text) : this.cache.getQuery(text);
            if (hit === null)
                miss.push(i);
            else
                out[i] = hit;
        }
        if (miss.length === 0)
            return out;
        const vectors = await this.batch(miss.map((i) => texts[i] ), signal, opts);
        if (vectors === null)
            return null;
        for (let j = 0; j < miss.length; j++) {
            const vector = vectors[j];
            if (vector === null || vector === undefined)
                continue;
            const index = miss[j] ;
            out[index] = vector;
            if (documents)
                this.cache.putDocument(texts[index] , vector);
            else
                this.cache.putQuery(texts[index] , vector);
        }
        return out;
    }
}


//# sourceURL=source/memory-local/src/embed-cache.ts