import { tokenize } from '../scoring.js';
export const DEFAULT_BM25_K1 = 1.2;
export const DEFAULT_BM25_B = 0.75;
export const DEFAULT_CONTENT_WEIGHT = 1;
export const DEFAULT_TAGS_WEIGHT = 1.5;
                                                       
                               
               
                           
                         
 
                              
                
               
                           
                        
 
                                      
               
              
                          
                       
 
                               
               
                   
                                  
 
                                                        
              
                            
                      
                                    
 
                          
               
                  
 
function clamp(value        , lo        , hi        )         {
    return Math.min(hi, Math.max(lo, value));
}
function finiteOr(value                    , fallback        )         {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function weightOr(value                    , fallback        )         {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return fallback;
    return Math.max(0, value);
}
function resolveOptions(opts              = {})                      {
    return {
        k1: Math.max(0, finiteOr(opts.k1, DEFAULT_BM25_K1)),
        b: clamp(finiteOr(opts.b, DEFAULT_BM25_B), 0, 1),
        contentWeight: weightOr(opts.contentWeight, DEFAULT_CONTENT_WEIGHT),
        tagsWeight: weightOr(opts.tagsWeight, DEFAULT_TAGS_WEIGHT),
    };
}
function fieldTokens(field                           )           {
    if (typeof field === 'string')
        return tokenize(field);
    if (!Array.isArray(field))
        return [];
    const tokens           = [];
    for (const token of field                     ) {
        if (typeof token === 'string' && token.length > 0)
            tokens.push(token);
    }
    return tokens;
}
export function buildBm25Docs(docs                         , opts              = {})            {
    const resolved = resolveOptions(opts);
    const byId = new Map                      ();
    for (const doc of docs ?? []) {
        if (doc === null || doc === undefined)
            continue;
        if (typeof doc.id !== 'string' || doc.id.length === 0)
            continue;
        const contentTokens = fieldTokens(doc.content);
        const tagsTokens = fieldTokens(doc.tags);
        const termFreq = new Map                ();
        const accumulate = (tokens                   , fieldWeight        )       => {
            if (!(fieldWeight > 0))
                return;
            for (const token of tokens)
                termFreq.set(token, (termFreq.get(token) ?? 0) + fieldWeight);
        };
        accumulate(contentTokens, resolved.contentWeight);
        accumulate(tagsTokens, resolved.tagsWeight);
        const length = resolved.contentWeight * contentTokens.length
            + resolved.tagsWeight * tagsTokens.length;
        byId.set(doc.id, { id: doc.id, length, termFreq });
    }
    const df = new Map                ();
    let totalLength = 0;
    for (const doc of byId.values()) {
        totalLength += doc.length;
        for (const token of doc.termFreq.keys())
            df.set(token, (df.get(token) ?? 0) + 1);
    }
    return {
        n: byId.size,
        df,
        avgLength: byId.size > 0 ? totalLength / byId.size : 0,
        docs: byId,
        ...resolved,
    };
}
export function bm25Idf(df        , n        )         {
    if (!(n > 0) || !Number.isFinite(n))
        return 0;
    const freq = clamp(Number.isFinite(df) ? df : 0, 0, n);
    const idf = Math.log(1 + (n - freq + 0.5) / (freq + 0.5));
    return Number.isFinite(idf) ? Math.max(0, idf) : 0;
}
export function bm25Score(queryTokens                   , doc                                 , index                              )         {
    if (doc === null || doc === undefined || index === null || index === undefined)
        return 0;
    if (!(index.n > 0))
        return 0;
    const seen = new Set        ();
    let score = 0;
    for (const token of queryTokens ?? []) {
        if (typeof token !== 'string' || token.length === 0 || seen.has(token))
            continue;
        seen.add(token);
        const tf = doc.termFreq.get(token) ?? 0;
        if (!(tf > 0))
            continue;
        const idf = bm25Idf(index.df.get(token) ?? 0, index.n);
        if (!(idf > 0))
            continue;
        const lengthNorm = index.avgLength > 0 && Number.isFinite(doc.length)
            ? 1 - index.b + index.b * (doc.length / index.avgLength)
            : 1;
        const denominator = tf + index.k1 * lengthNorm;
        if (!(denominator > 0))
            continue;
        score += (idf * (tf * (index.k1 + 1))) / denominator;
    }
    return Number.isFinite(score) ? Math.max(0, score) : 0;
}
function compareIds(a        , b        )         {
    if (a < b)
        return -1;
    if (a > b)
        return 1;
    return 0;
}
export function rankByBm25(queryTokens                   , index                              , limit         )            {
    if (index === null || index === undefined || !(index.n > 0))
        return [];
    const hits            = [];
    for (const doc of index.docs.values()) {
        const score = bm25Score(queryTokens, doc, index);
        if (score > 0)
            hits.push({ id: doc.id, score });
    }
    hits.sort((a, b) => b.score - a.score || compareIds(a.id, b.id));
    const cap = limit === undefined
        ? hits.length
        : Math.max(0, Math.min(hits.length, Number.isFinite(limit) ? Math.floor(limit) : 0));
    return cap >= hits.length ? hits : hits.slice(0, cap);
}


//# sourceURL=source/memory-local/src/retrieval/bm25.ts