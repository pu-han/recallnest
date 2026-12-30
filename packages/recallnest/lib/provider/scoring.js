                               
                            
              
 
function identifierParts(raw        )           {
    if (!/[A-Z_]/.test(raw))
        return [];
    const out = new Set        ();
    for (const chunk of raw.split('_')) {
        const split = chunk
            .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
            .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
            .split(' ');
        for (const part of split) {
            const lower = part.toLowerCase();
            if (lower.length >= 2)
                out.add(lower);
        }
    }
    return [...out];
}
export function tokenize(text        )           {
    const tokens           = [];
    for (const m of text.matchAll(/[A-Za-z0-9][A-Za-z0-9_+\-.]{1,}/g)) {
        const raw = m[0];
        const base = raw.toLowerCase();
        tokens.push(base);
        for (const part of identifierParts(raw)) {
            if (part !== base)
                tokens.push(part);
        }
    }
    const lower = text.toLowerCase();
    for (const run of lower.matchAll(/[\u3400-\u4dbf\u4e00-\u9fff]+/g)) {
        const chars = [...run[0]];
        for (const c of chars)
            tokens.push(c);
        for (let i = 0; i + 1 < chars.length; i++)
            tokens.push(chars[i]  + chars[i + 1] );
    }
    return tokens;
}
export function buildStats(tokenSets                       )               {
    const df = new Map                ();
    let n = 0;
    for (const set of tokenSets) {
        n++;
        for (const t of set)
            df.set(t, (df.get(t) ?? 0) + 1);
    }
    return { df, n };
}
export function lexicalScore(queryTokens          , recordTokens             , stats              )         {
    const unique = [...new Set(queryTokens)];
    if (unique.length === 0 || stats.n === 0)
        return 0;
    let hit = 0;
    let total = 0;
    for (const t of unique) {
        const idf = Math.log(1 + stats.n / (1 + (stats.df.get(t) ?? 0)));
        total += idf;
        if (recordTokens.has(t))
            hit += idf;
    }
    return total === 0 ? 0 : hit / total;
}
export function hasStrongHit(queryTokens          , recordTokens             )          {
    for (const t of queryTokens) {
        if (t.length >= 2 && recordTokens.has(t))
            return true;
    }
    return false;
}
export function recencyFactor(lastAccessedAt        , now        , halfLifeDays        )         {
    const ageDays = Math.max(0, now - lastAccessedAt) / 86400000;
    return Math.pow(0.5, ageDays / Math.max(halfLifeDays, 0.001));
}
                                     
                
                         
                        
 
export function recordScore(lexical        , importance        , accessCount        , lastAccessedAt        , opts                    )         {
    const recency = recencyFactor(lastAccessedAt, opts.now, opts.halfLifeDays);
    const importanceFactor = 0.5 + 0.5 * Math.min(1, Math.max(0, importance));
    const accessBoost = 1 + 0.1 * Math.log(1 + accessCount);
    const penalty = opts.superseded ? 0.3 : 1;
    return lexical * recency * importanceFactor * accessBoost * penalty;
}
export function cosine(a                   , b                   )         {
    const n = Math.min(a.length, b.length);
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < n; i++) {
        dot += a[i]  * b[i] ;
        na += a[i]  * a[i] ;
        nb += b[i]  * b[i] ;
    }
    if (na === 0 || nb === 0)
        return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
export function normalizeInPlace(v              )               {
    let sum = 0;
    for (let i = 0; i < v.length; i++)
        sum += v[i]  * v[i] ;
    const norm = Math.sqrt(sum);
    if (norm > 0)
        for (let i = 0; i < v.length; i++)
            v[i] = v[i]  / norm;
    return v;
}
                             
               
                  
                                      
 
export const FINAL_SCORE_FLOOR = 0.25;
export function finalFloor            
                  
  (hits              , floor         = FINAL_SCORE_FLOOR)      {
    if (!(floor > 0))
        return [...hits];
    return hits.filter((hit) => hit.score >= floor);
}
export const DEFAULT_SEMANTIC_DEDUPE_THRESHOLD = 0.85;
                                                                           
                                                      
 
                                                             
              
                     
                                  
 
function usableVector(item            )                                {
    const v = item.vector;
    return v != null && v.length > 0 ? v : undefined;
}
function similarityOfItems(a            , b            )         {
    const va = usableVector(a);
    const vb = usableVector(b);
    if (!va || !vb)
        return 0;
    return cosine(va, vb);
}
function byScoreThenId                      (items              )      {
    return [...items].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
export function semanticDedupe                      (hits              , threshold         = DEFAULT_SEMANTIC_DEDUPE_THRESHOLD, opts                           = {})                          {
    const sorted = byScoreThenId(hits);
    const kept      = [];
    const merged           = [];
    const mergeMap = new Map                ();
    for (const hit of sorted) {
        let survivor               ;
        for (const rep of kept) {
            const sim = opts.similarityOf?.(hit, rep) ?? similarityOfItems(hit, rep);
            if (sim >= threshold) {
                survivor = rep;
                break;
            }
        }
        if (survivor) {
            merged.push(hit.id);
            mergeMap.set(hit.id, survivor.id);
        }
        else {
            kept.push(hit);
        }
    }
    return { hits: kept, merged, mergeMap };
}
export const DEFAULT_MMR_LAMBDA = 0.7;
export function mmrSelect                      (candidates              , lambda         = DEFAULT_MMR_LAMBDA, k         = candidates.length)      {
    const best = new Map           ();
    for (const c of candidates) {
        const prev = best.get(c.id);
        if (prev === undefined || c.score > prev.score)
            best.set(c.id, c);
    }
    const pool = byScoreThenId([...best.values()]);
    const limit = Math.max(0, Math.min(Math.floor(k), pool.length));
    if (limit === 0)
        return [];
    if (!pool.some((c) => usableVector(c) !== undefined))
        return pool.slice(0, limit);
    const lo = Math.min(...pool.map((c) => c.score));
    const hi = Math.max(...pool.map((c) => c.score));
    const span = hi - lo;
    const rel = pool.map((c) => (span > 0 ? (c.score - lo) / span : 1));
    const weight = Math.min(1, Math.max(0, lambda));
    const simCache = new Map                ();
    const sim = (i        , j        )         => {
        const a = i > j ? i : j;
        const b = i > j ? j : i;
        const key = a * pool.length + b;
        const cached = simCache.get(key);
        if (cached !== undefined)
            return cached;
        const value = similarityOfItems(pool[a] , pool[b] );
        simCache.set(key, value);
        return value;
    };
    const selected           = [];
    const chosen = new Set        ();
    while (selected.length < limit) {
        let bestIdx = -1;
        let bestValue = Number.NEGATIVE_INFINITY;
        for (let i = 0; i < pool.length; i++) {
            if (chosen.has(i))
                continue;
            let redundancy = 0;
            for (const j of selected)
                redundancy = Math.max(redundancy, sim(i, j));
            const value = weight * rel[i]  - (1 - weight) * redundancy;
            if (value > bestValue
                || (value === bestValue && bestIdx >= 0 && rel[i]  > rel[bestIdx] )) {
                bestValue = value;
                bestIdx = i;
            }
        }
        if (bestIdx < 0)
            break;
        selected.push(bestIdx);
        chosen.add(bestIdx);
    }
    return selected.map((i) => pool[i] );
}
export class LruSet    {
            map = new Map           ();
             capacity        ;
    constructor(capacity        ) {
        this.capacity = capacity;
    }
    get(key        )                {
        const v = this.map.get(key);
        if (v !== undefined) {
            this.map.delete(key);
            this.map.set(key, v);
        }
        return v;
    }
    set(key        , value   )       {
        if (this.map.has(key))
            this.map.delete(key);
        this.map.set(key, value);
        while (this.map.size > this.capacity) {
            const oldest = this.map.keys().next().value;
            if (oldest === undefined)
                break;
            this.map.delete(oldest);
        }
    }
}
const GENERIC_CJK_CHARS                      = new Set([
    '的', '了', '是', '在', '有', '和', '与', '或', '就', '都', '也', '很', '会', '能', '要', '想',
    '我', '你', '他', '她', '它', '们', '这', '那', '哪', '什', '么', '怎', '如', '何', '为', '吗',
    '呢', '吧', '啊', '呀', '哦', '嗯', '个', '些', '点', '下', '上', '中', '里', '天', '时', '候',
    '多', '少', '好', '可', '以', '办', '弄', '搞', '做', '事', '情', '样', '法', '话', '说', '等',
    '把', '被', '让', '给', '对', '从', '向', '到', '于', '而', '但', '却', '又', '再', '还', '只',
    '更', '最', '太', '挺', '才', '已', '经', '过', '着', '得', '地', '之', '其', '此', '该', '每',
    '各', '某', '谁', '啥', '俩', '您', '咱', '正', '刚', '快', '慢', '真', '假', '像', '跟', '同',
]);
export function isGenericCjkToken(token        )          {
    if (!/^[\u3400-\u4dbf\u4e00-\u9fff]+$/u.test(token))
        return false;
    for (const char of token)
        if (!GENERIC_CJK_CHARS.has(char))
            return false;
    return true;
}
export function hasContentHit(queryTokens          , recordTokens             )          {
    for (const token of queryTokens) {
        if (token.length >= 2 && recordTokens.has(token) && !isGenericCjkToken(token))
            return true;
    }
    return false;
}
export function isGenericOnlyQuery(tokens                   )          {
    if (tokens.length === 0)
        return false;
    return tokens.every((token) => isGenericCjkToken(token));
}


//# sourceURL=source/memory-local/src/scoring.ts