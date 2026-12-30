import { clamp01, normalizeContent } from '../store.js';
import { canonicalIdentifier } from '../entity-normalize.js';

/**
 * 声明语义的唯一内核：数值/路径/标识符的切分、单位归一到同一套规则。
 * criticalDetails 是保守集合视图（合并安全），alignedDetailConflict 是句级对齐视图（矛盾判定）。
 */
const STOP_WORDS = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have', 'has',
    'not', 'but', 'you', 'your', 'can', 'will', 'all', 'any', 'our', 'out', 'use', 'only',
]);
const BYTE_UNITS                         = {
    b: 1, kb: 1000, mb: 1000 ** 2, gb: 1000 ** 3, tb: 1000 ** 4,
    kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4,
};
                                  
                      
                    
                          
 
const EXTRACT_CLAIMS_CACHE_LIMIT = 512;
const EXTRACT_CLAIMS_CACHE = new Map                         ();
export function extractClaims(content        )                  {
    const cached = EXTRACT_CLAIMS_CACHE.get(content);
    if (cached !== undefined) {
        EXTRACT_CLAIMS_CACHE.delete(content);
        EXTRACT_CLAIMS_CACHE.set(content, cached);
        return cached;
    }
    const numbers           = [];
    const seenNumbers = new Set        ();
    for (const m of content.matchAll(/-?\d+(?:[.,]\d+)*/g)) {
        const value = Number(m[0].replace(/,/g, ''));
        if (!Number.isFinite(value) || seenNumbers.has(value))
            continue;
        seenNumbers.add(value);
        numbers.push(value);
    }
    const paths           = [];
    const seenPaths = new Set        ();
    for (const m of content.matchAll(/(?:\/[\w.\-]+){2,}|https?:\/\/\S+|[A-Za-z]:\\[^\s]+/g)) {
        if (seenPaths.has(m[0]))
            continue;
        seenPaths.add(m[0]);
        paths.push(m[0]);
    }
    const identifiers           = [];
    const seenIds = new Set        ();
    for (const m of content.toLowerCase().matchAll(/[a-z][a-z0-9_+.\-]{2,}/g)) {
        const token = canonicalIdentifier(m[0]);
        if (STOP_WORDS.has(token) || seenIds.has(token))
            continue;
        seenIds.add(token);
        identifiers.push(token);
    }
    const claims                  = { numbers, paths, identifiers };
    EXTRACT_CLAIMS_CACHE.set(content, claims);
    if (EXTRACT_CLAIMS_CACHE.size > EXTRACT_CLAIMS_CACHE_LIMIT) {
        const oldest = EXTRACT_CLAIMS_CACHE.keys().next().value;
        if (oldest !== undefined)
            EXTRACT_CLAIMS_CACHE.delete(oldest);
    }
    return claims;
}
export function textTokens(text        )           {
    const normalized = normalizeContent(text);
    const tokens = new Set        ();
    for (const m of normalized.matchAll(/[a-z0-9_.\-/]+/g))
        tokens.add(m[0]);
    const cjk = normalized.replace(/[^\u3400-\u9fff]/g, '');
    if (cjk.length === 1)
        tokens.add(cjk);
    for (let i = 0; i + 1 < cjk.length; i++)
        tokens.add(cjk.slice(i, i + 2));
    return [...tokens];
}
const CRITICAL_DETAILS_CACHE_LIMIT = 512;
const CRITICAL_DETAILS_CACHE = new Map                     ();
export function criticalDetails(content        )              {
    const cached = CRITICAL_DETAILS_CACHE.get(content);
    if (cached !== undefined) {
        CRITICAL_DETAILS_CACHE.delete(content);
        CRITICAL_DETAILS_CACHE.set(content, cached);
        return cached;
    }
    const out = new Set        ();
    let stripped = content;
    for (const m of content.matchAll(/(\d+(?:[.,]\d+)?)\s*(TiB|GiB|MiB|KiB|TB|GB|MB|KB|B)\b/gi)) {
        const value = Number.parseFloat(m[1] .replace(/,/g, ''));
        const unit = BYTE_UNITS[m[2] .toLowerCase()];
        if (Number.isFinite(value) && unit !== undefined)
            out.add(`n:${Math.round(value * unit)}`);
        stripped = stripped.replace(m[0], ' ');
    }
    for (const m of stripped.matchAll(/\d+(?:[.,]\d+)*/g))
        out.add(`n:${m[0].replace(/,/g, '')}`);
    for (const m of content.matchAll(/(?:\/[\w.\-]+){2,}|https?:\/\/\S+/g))
        out.add(`p:${m[0]}`);
    for (const m of content.toLowerCase().matchAll(/[a-z][a-z0-9_+.\-]{2,}/g)) {
        if (!STOP_WORDS.has(m[0]))
            out.add(`w:${canonicalIdentifier(m[0])}`);
    }
    CRITICAL_DETAILS_CACHE.set(content, out);
    if (CRITICAL_DETAILS_CACHE.size > CRITICAL_DETAILS_CACHE_LIMIT) {
        const oldest = CRITICAL_DETAILS_CACHE.keys().next().value;
        if (oldest !== undefined)
            CRITICAL_DETAILS_CACHE.delete(oldest);
    }
    return out;
}
export function hasCriticalDetailConflict(a        , b        )          {
    const left = criticalDetails(a);
    const right = criticalDetails(b);
    if (left.size === 0 || right.size === 0)
        return false;
    const isSubset = (x             , y             )          => {
        for (const token of x)
            if (!y.has(token))
                return false;
        return true;
    };
    if (isSubset(left, right) || isSubset(right, left))
        return false;
    return true;
}

                                                                 
const HEDGED = /(?:可能|也许|大概|或许|似乎|好像|据说|听说|不确定|估计|八成)|\b(?:maybe|perhaps|probably|might|seems?|rumor)\b/i;
const COMMITMENT = /(?:等一下|等等|稍等|等会儿?|一会儿|回头|待会儿?|改天|稍后|马上|立刻|尽快|将会|将要|打算|计划|准备|承诺|答应|保证)|(?:我|我们|他|她|它|你|对方|大人)\s*(?:会|要|将)|(?:\bwill\b|\bshall\b|\bgoing to\b|\bpromise\b|\bplan (?:to|on)\b|\bplanning to\b)/i;

/**
 * 区分陈述性事实、承诺/计划与不确定表述，避免用一句单方面的承诺推翻事实。
 * 这只是保守的语用标注，不替代证据与来源可信度。
 */
export function claimModality(text        )                {
    const normalized = text.toLowerCase();
    if (HEDGED.test(normalized))
        return 'hedged';
    if (COMMITMENT.test(normalized))
        return 'commitment';
    return 'asserted';
}

                                        
                        
                     
                  
                        
                       
                                 
                                  
 
                              
                                
                  
 
function splitClaimSentences(content        )           {
    return content
        .split(/[\n。！？；;!?]+/u)
        .map((part) => part.trim())
        .filter((part) => part !== '');
}
function scanAlignedDetails(sentence        )   
                  
                                 
  {
    const pattern = /(https?:\/\/[^\s]+)|((?:\/[\w.\-]+){2,})|([A-Za-z]:\\[^\s]+)|(-?\d+(?:[.,]\d+)*)|([A-Za-z][a-z0-9_+.\-]{2,})/g;
    const tokens                       = [];
    let frame = '';
    let last = 0;
    for (const match of sentence.matchAll(pattern)) {
        const index = match.index ?? 0;
        if (index < last)
            continue;
        const raw = match[0];
        let kind                            ;
        let value        ;
        let consumed = raw.length;
        if (match[1] !== undefined || match[2] !== undefined || match[3] !== undefined) {
            kind = 'path';
            value = raw;
        }
        else if (match[4] !== undefined) {
            kind = 'num';
            value = raw.replace(/,/g, '');
            const unitMatch = /^\s*(TiB|GiB|MiB|KiB|TB|GB|MB|KB|B)\b/i.exec(sentence.slice(index + raw.length));
            if (unitMatch !== null) {
                const unit = BYTE_UNITS[unitMatch[1] .toLowerCase()];
                const numeric = Number(value);
                if (unit !== undefined && Number.isFinite(numeric)) {
                    value = `bytes:${Math.round(numeric * unit)}`;
                    consumed += unitMatch[0].length;
                }
            }
        }
        else {
            const id = raw.toLowerCase();
            if (STOP_WORDS.has(id)) {
                frame += sentence.slice(last, index) + raw;
                last = index + raw.length;
                continue;
            }
            kind = 'id';
            value = id;
        }
        frame += sentence.slice(last, index) + `<${kind}>`;
        tokens.push({ kind, value });
        last = index + consumed;
    }
    frame += sentence.slice(last);
    return { frame, tokens };
}
function frameJaccard(left        , right        )         {
    const a = new Set(textTokens(left));
    const b = new Set(textTokens(right));
    if (a.size === 0 || b.size === 0)
        return 0;
    let common = 0;
    for (const token of a)
        if (b.has(token))
            common++;
    return clamp01(common / (a.size + b.size - common));
}

/** 只比较同一句式里同位置的关键细节；承诺/计划/不确定语气不作为断言来判冲突。 */
export function alignedDetailConflict(leftContent        , rightContent        , options   
                             
  = {})                        {
    const threshold = clamp01(options.frameSimilarity ?? 0.6);
    const leftSentences = splitClaimSentences(leftContent);
    const rightSentences = splitClaimSentences(rightContent);
    const out                        = { conflicted: false, numeric: false, path: false, identifier: false, similarity: 0 };
    let bestModalitySimilarity = -1;
    for (const leftSentence of leftSentences) {
        const left = scanAlignedDetails(leftSentence);
        if (left.tokens.length === 0)
            continue;
        const leftModality = claimModality(leftSentence);
        for (const rightSentence of rightSentences) {
            const right = scanAlignedDetails(rightSentence);
            if (right.tokens.length !== left.tokens.length)
                continue;
            const similarity = frameJaccard(left.frame, right.frame);
            if (similarity < threshold)
                continue;
            let differs = false;
            let pairNumeric = false;
            let pairPath = false;
            let pairIdentifier = false;
            for (let index = 0; index < left.tokens.length; index++) {
                const a = left.tokens[index] ;
                const b = right.tokens[index] ;
                if (a.kind === b.kind && a.value === b.value)
                    continue;
                differs = true;
                if (a.kind === 'num' || b.kind === 'num')
                    pairNumeric = true;
                if (a.kind === 'path' || b.kind === 'path')
                    pairPath = true;
                if (a.kind === 'id' || b.kind === 'id')
                    pairIdentifier = true;
            }
            if (!differs)
                continue;
            const rightModality = claimModality(rightSentence);
            if (similarity > bestModalitySimilarity) {
                bestModalitySimilarity = similarity;
                out.leftModality = leftModality;
                out.rightModality = rightModality;
            }
            if (leftModality !== 'asserted' || rightModality !== 'asserted')
                continue;
            out.conflicted = true;
            if (pairNumeric)
                out.numeric = true;
            if (pairPath)
                out.path = true;
            if (pairIdentifier)
                out.identifier = true;
            if (similarity > out.similarity)
                out.similarity = similarity;
        }
    }
    out.similarity = Number(out.similarity.toFixed(4));
    return out;
}
export function hasAlignedCriticalDetailConflict(leftContent        , rightContent        )          {
    return alignedDetailConflict(leftContent, rightContent).conflicted;
}


//# sourceURL=source/memory-local/src/cognitive/claims.ts