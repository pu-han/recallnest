import { tokenize } from '../scoring.js';
                               
                 
                  
                        
                     
                     
                       
                       
                       
                       
                            
                            
                      
                      
                     
                       
                          
 
const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff]/;
const IDENTIFIER_RE = /[A-Za-z][A-Za-z0-9_.\/\\+\-:$]*/g;
const PATH_TOKEN_RE = /^[^\s]*[\/\\][^\s]*$/;
const PATH_EXT_RE = /\.(?:[cm]?[jt]sx?|json|jsonl|md|py|sh|ya?ml|toml|rs|go|java|txt|db|sql|log)$/i;
function clamp01(value        )         {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
function charCount(text        )         {
    return typeof text === 'string' ? [...text].length : 0;
}
export function queryProfile(text        )               {
    const source = typeof text === 'string' ? text : '';
    const chars = charCount(source);
    const significant = [...source].filter((ch) => !/\s/.test(ch)).length;
    let cjkChars = 0;
    let latinChars = 0;
    let digitChars = 0;
    for (const ch of source) {
        if (CJK_RE.test(ch))
            cjkChars += 1;
        else if (ch >= 'A' && ch <= 'Z')
            latinChars += 1;
        else if (ch >= 'a' && ch <= 'z')
            latinChars += 1;
        else if (ch >= '0' && ch <= '9')
            digitChars += 1;
    }
    let identifierChars = 0;
    for (const m of source.matchAll(IDENTIFIER_RE)) {
        const token = m[0];
        if (/[\d_\/\\+\-.$:]/.test(token) || /[a-z][A-Z]/.test(token) || PATH_EXT_RE.test(token))
            identifierChars += charCount(token);
    }
    let pathChars = 0;
    for (const token of source.trim().length === 0 ? [] : source.trim().split(/\s+/)) {
        if (PATH_EXT_RE.test(token) || PATH_TOKEN_RE.test(token))
            pathChars += charCount(token);
    }
    const denom = significant > 0 ? significant : 0;
    const ratio = (part        )         => (denom === 0 ? 0 : clamp01(part / denom));
    const cjkRatio = ratio(cjkChars);
    const latinRatio = ratio(latinChars);
    const digitRatio = ratio(digitChars);
    const identifierRatio = ratio(identifierChars);
    const hasPath = pathChars > 0;
    const codeSignal = clamp01(0.55 * identifierRatio
        + 0.25 * Math.min(1, digitRatio * 4)
        + 0.2 * (hasPath ? 1 : 0));
    const naturalLatin = clamp01(latinRatio * (1 - codeSignal));
    const naturalSignal = clamp01(0.7 * cjkRatio + 0.3 * (1 - codeSignal) + 0.5 * naturalLatin);
    return {
        text: source,
        chars,
        significant,
        cjkChars,
        cjkRatio,
        latinChars,
        latinRatio,
        digitChars,
        digitRatio,
        identifierChars,
        identifierRatio,
        pathChars,
        pathRatio: ratio(pathChars),
        hasPath,
        codeSignal,
        naturalSignal,
    };
}
export const LEXICAL_BASE = 0.5;
export const LEXICAL_CODE_GAIN = 0.45;
export const LEXICAL_NATURAL_PENALTY = 0.15;
export const MIN_LEXICAL_WEIGHT = 0.2;
export const MAX_LEXICAL_WEIGHT = 0.9;
                                
                    
                   
 
export function hybridWeights(profile              )                {
    const code = clamp01(profile.codeSignal);
    const naturalLatin = clamp01(profile.latinRatio * (1 - code));
    const lexical = Math.min(MAX_LEXICAL_WEIGHT, Math.max(MIN_LEXICAL_WEIGHT, LEXICAL_BASE + LEXICAL_CODE_GAIN * code - LEXICAL_NATURAL_PENALTY * clamp01(profile.cjkRatio + naturalLatin)));
    return { lexical, vector: 1 - lexical };
}
export function blendHybrid(lexical        , vector        , weights               )         {
    const lex = Number.isFinite(lexical) ? lexical : 0;
    const vec = Number.isFinite(vector) ? vector : 0;
    let wl = Number.isFinite(weights?.lexical) ? weights.lexical : 0;
    let wv = Number.isFinite(weights?.vector) ? weights.vector : 0;
    if (wl < 0)
        wl = 0;
    if (wv < 0)
        wv = 0;
    const total = wl + wv;
    if (!(total > 0))
        return (lex + vec) / 2;
    return (lex * wl + vec * wv) / total;
}
export const DEFAULT_ALPHA = 1;
export const DEFAULT_BETA = 0.5;
                                 
                   
                  
 
function unitVector(values                   , dim        )               {
    const out = new Float32Array(dim);
    let sum = 0;
    for (let i = 0; i < dim; i++) {
        const v = Number.isFinite(values[i]) ? values[i]  : 0;
        out[i] = v;
        sum += v * v;
    }
    const norm = Math.sqrt(sum);
    if (norm > 0)
        for (let i = 0; i < dim; i++)
            out[i] = out[i]  / norm;
    return out;
}
function usableVector(v                                      , dim        )                         {
    if (v == null || v.length !== dim || dim === 0)
        return false;
    for (let i = 0; i < dim; i++) {
        const value = v[i];
        if (typeof value === 'number' && Number.isFinite(value) && value !== 0)
            return true;
    }
    return false;
}
export function expandQuery(qvec                                      , topDocVecs                                                                      , opts                 = {})                      {
    const dim = qvec?.length ?? 0;
    if (dim === 0 || !usableVector(qvec, dim))
        return null;
    const alpha = Math.max(0, Number.isFinite(opts.alpha) ? opts.alpha  : DEFAULT_ALPHA);
    const beta = Math.max(0, Number.isFinite(opts.beta) ? opts.beta  : DEFAULT_BETA);
    const docs                      = [];
    for (const doc of topDocVecs ?? []) {
        if (usableVector(doc, dim))
            docs.push(doc);
    }
    if (docs.length === 0)
        return unitVector(qvec, dim);
    const result = new Float32Array(dim);
    let sum = 0;
    for (let i = 0; i < dim; i++) {
        let centroid = 0;
        for (const doc of docs)
            centroid += Number.isFinite(doc[i]) ? doc[i]  : 0;
        centroid /= docs.length;
        const q = Number.isFinite(qvec[i]) ? qvec[i]  : 0;
        result[i] = alpha * q + beta * centroid;
        sum += result[i]  * result[i] ;
    }
    if (!(sum > 0))
        return unitVector(qvec, dim);
    const norm = Math.sqrt(sum);
    for (let i = 0; i < dim; i++)
        result[i] = result[i]  / norm;
    return result;
}
                                                                   
                                       
                  
                     
  
                             
                      
                        
                   
 
export function prfTokens(queryTokens                   , pseudoDocs                 
                                          
  , df                             , totalDocs        , options             = {})           {
    const maxTerms = Math.max(1, Math.min(8, Math.floor(options.maxTerms ?? 2)));
    const maxDfRatio = Math.min(1, Math.max(0.1, options.maxDfRatio ?? 0.5));
    const maxDf = Math.max(2, Math.floor(options.maxDf ?? 3));
    if (!Array.isArray(queryTokens) || pseudoDocs.length === 0 || totalDocs <= 0)
        return [];
    const querySet = new Set(queryTokens);
    const weights = new Map                ();
    for (const doc of pseudoDocs) {
        for (const [term, tf] of doc.termFreq) {
            if (querySet.has(term))
                continue;
            if (!(tf > 0))
                continue;
            const termDf = df.get(term) ?? 0;
            if (termDf < 2 || termDf > maxDf || termDf / totalDocs > maxDfRatio)
                continue;
            const idf = Math.log(1 + (totalDocs - termDf + 0.5) / (termDf + 0.5));
            if (!(idf > 0))
                continue;
            weights.set(term, (weights.get(term) ?? 0) + tf * idf);
        }
    }
    return [...weights.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, maxTerms)
        .map(([term]) => term);
}
                               
                 
                           
                     
                   
                   
 
                                       
                                          
                                        
                         
                              
                          
                         
                           
                            
                                 
 
export const DEFAULT_MAX_KEYWORDS = 6;
export const DEFAULT_MAX_NEIGHBOR_TERMS = 4;
export const DEFAULT_MAX_NEIGHBORS = 3;
export const DEFAULT_MAX_QUERY_VARIANTS = 4;
export const DEFAULT_KEYWORD_VARIANT_WEIGHT = 0.9;
export const DEFAULT_NEIGHBOR_VARIANT_WEIGHT = 0.7;
export const DEFAULT_NEIGHBOR_TERMS_WEIGHT = 0.6;
function optionInt(value                    , fallback        )         {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return fallback;
    return Math.max(0, Math.floor(value));
}
function optionWeight(value                    , fallback        )         {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return fallback;
    return Math.max(0, value);
}
function compareTokens(a        , b        )         {
    if (a < b)
        return -1;
    if (a > b)
        return 1;
    return 0;
}
function mergeExpandOptions(input                                                                     , extra                      )                       {
    if (Array.isArray(input))
        return { ...extra, neighbors: input                              };
    if (input !== null && input !== undefined && typeof input === 'object') {
        return { ...(input                        ), ...extra };
    }
    return extra;
}
function neighborTextOf(item                                   )                     {
    if (typeof item === 'string')
        return item;
    if (item === null || item === undefined || typeof item !== 'object')
        return undefined;
    if (typeof item.text === 'string')
        return item.text;
    if (typeof item.content === 'string')
        return item.content;
    return undefined;
}
function resolveNeighborTexts(options                      )           {
    const maxNeighbors = optionInt(options.maxNeighbors, DEFAULT_MAX_NEIGHBORS);
    if (maxNeighbors <= 0)
        return [];
    const raw = Array.isArray(options.neighbors) && options.neighbors.length > 0
        ? options.neighbors
        : (Array.isArray(options.vectors) ? options.vectors : []);
    const texts           = [];
    for (const item of raw) {
        if (texts.length >= maxNeighbors)
            break;
        const text = neighborTextOf(item);
        if (text !== undefined && text.trim().length > 0)
            texts.push(text);
    }
    return texts;
}
function createKeywordVariant(text        , baseTokens                   , maxKeywords        , weight        )                      {
    if (maxKeywords <= 0)
        return null;
    const strong           = [];
    const seen = new Set        ();
    for (const token of baseTokens) {
        if (token.length < 2 || seen.has(token))
            continue;
        seen.add(token);
        strong.push(token);
        if (strong.length >= maxKeywords)
            break;
    }
    if (strong.length === 0)
        return null;
    const variantText = strong.join(' ');
    if (variantText === text.trim())
        return null;
    return {
        text: variantText,
        kind: 'keyword',
        tokens: strong,
        weight,
        reason: `关键词变体:只保留 ${strong.length} 个强 token(拉丁词 / CJK 二元),丢掉单字弱 token`,
    };
}
const NEIGHBOR_TOKEN_CACHE_MAX = 256;
const NEIGHBOR_TOKEN_CACHE_CHARS = 1_000_000;
const neighborTokenCache = new Map                           ();
let neighborTokenCacheChars = 0;
function neighborTokensOf(text        )                    {
    const cached = neighborTokenCache.get(text);
    if (cached !== undefined)
        return cached;
    const tokens = tokenize(text);
    if (neighborTokenCache.size >= NEIGHBOR_TOKEN_CACHE_MAX || neighborTokenCacheChars > NEIGHBOR_TOKEN_CACHE_CHARS) {
        neighborTokenCache.clear();
        neighborTokenCacheChars = 0;
    }
    neighborTokenCache.set(text, tokens);
    neighborTokenCacheChars += text.length;
    return tokens;
}
function collectNeighborTerms(neighborTexts                   , excludeTokens                     , maxTerms        )           {
    if (maxTerms <= 0)
        return [];
    const scores = new Map                ();
    for (let i = 0; i < neighborTexts.length; i++) {
        const neighborWeight = 1 / (i + 1);
        const seen = new Set        ();
        for (const token of neighborTokensOf(neighborTexts[i] )) {
            if (token.length < 2 || excludeTokens.has(token) || seen.has(token))
                continue;
            seen.add(token);
            scores.set(token, (scores.get(token) ?? 0) + neighborWeight);
        }
    }
    const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1] || compareTokens(a[0], b[0]));
    return ranked.slice(0, maxTerms).map(([token]) => token);
}
export function expandQueries(text        , optsOrNeighbors                                                          , opts                       = {})                 {
    const options = mergeExpandOptions(optsOrNeighbors, opts);
    const source = typeof text === 'string' ? text : '';
    if (source.trim().length === 0)
        return [];
    const maxVariants = optionInt(options.maxVariants, DEFAULT_MAX_QUERY_VARIANTS);
    if (maxVariants === 0)
        return [];
    const baseTokens = tokenize(source);
    const variants                 = [{
            text: source,
            kind: 'original',
            tokens: baseTokens,
            weight: 1,
            reason: '原查询:不做改写,权重最高',
        }];
    if (variants.length < maxVariants) {
        const keyword = createKeywordVariant(source, baseTokens, optionInt(options.maxKeywords, DEFAULT_MAX_KEYWORDS), optionWeight(options.keywordWeight, DEFAULT_KEYWORD_VARIANT_WEIGHT));
        if (keyword !== null)
            variants.push(keyword);
    }
    const neighborTexts = resolveNeighborTexts(options);
    if (neighborTexts.length > 0) {
        const terms = collectNeighborTerms(neighborTexts, new Set(baseTokens), optionInt(options.maxNeighborTerms, DEFAULT_MAX_NEIGHBOR_TERMS));
        if (terms.length > 0) {
            const joined = terms.join(' ');
            if (variants.length < maxVariants) {
                variants.push({
                    text: `${source} ${joined}`,
                    kind: 'neighbor',
                    tokens: [...baseTokens, ...terms],
                    weight: optionWeight(options.neighborWeight, DEFAULT_NEIGHBOR_VARIANT_WEIGHT),
                    reason: `近邻文档词扩展:原查询 + 近邻正文新词(${terms.join(' / ')})`,
                });
            }
            if (variants.length < maxVariants) {
                variants.push({
                    text: joined,
                    kind: 'neighbor',
                    tokens: terms,
                    weight: optionWeight(options.neighborTermsWeight, DEFAULT_NEIGHBOR_TERMS_WEIGHT),
                    reason: `纯近邻词查询:只用近邻正文新词(${terms.join(' / ')}),原查询噪声大时兜底`,
                });
            }
        }
    }
    return variants.slice(0, maxVariants);
}


//# sourceURL=source/memory-local/src/retrieval/expand.ts