import { tokenize, cosine } from '../scoring.js';
import { alignedDetailConflict } from './contradiction.js';
                                                    
                                                                                                                                                           
                                  
                        
                             
                           
                                 
 
                               
                             
                                                       
                           
                                               
                                                                      
                                 
                                    
                                      
                                   
                                    
                                    
 
                                  
                              
                            
                               
 
                                
                                 
                               
                                
                                 
                                       
 
export const DEFAULT_NOOP_THRESHOLD = 0.92;
export const DEFAULT_UPDATE_THRESHOLD = 0.75;
export const DEFAULT_NOVELTY_FLOOR = 0.15;
export const DEFAULT_MAX_CANDIDATES = 500;
function clamp01(value                    , fallback        )         {
    if (value === undefined || !Number.isFinite(value))
        return fallback;
    return Math.min(1, Math.max(0, value));
}
function normalizeText(text        )         {
    return text.trim().replace(/\s+/g, ' ').toLowerCase();
}
function tokenSet(text        )              {
    return new Set(tokenize(text));
}
export function diceSimilarity(a        , b        )         {
    const ta = tokenSet(a);
    const tb = tokenSet(b);
    if (ta.size === 0 || tb.size === 0)
        return 0;
    let inter = 0;
    for (const token of ta)
        if (tb.has(token))
            inter++;
    return (2 * inter) / (ta.size + tb.size);
}
export function noveltyRatio(candidate        , existing        )         {
    const tc = tokenSet(candidate);
    if (tc.size === 0)
        return 0;
    const te = tokenSet(existing);
    let novel = 0;
    for (const token of tc)
        if (!te.has(token))
            novel++;
    return novel / tc.size;
}
                             
                                          
                                        
 
export function extractFactTokens(text        )             {
    const numbers = new Set        ();
    for (const m of text.matchAll(/[0-9]+(?:\.[0-9]+)*/g))
        numbers.add(m[0].replace(/^0+(?=\d)/, ''));
    const paths = new Set        ();
    for (const m of text.matchAll(/(?:[A-Za-z]:)?(?:[\\/]+[\w.@-]+){2,}/g)) {
        paths.add(m[0].replace(/\\/g, '/').replace(/\/+/g, '/'));
    }
    return { numbers, paths };
}
function sameSet(a                     , b                     )          {
    if (a.size !== b.size)
        return false;
    for (const v of a)
        if (!b.has(v))
            return false;
    return true;
}
const NEGATION_RE = /(?:不要|不能|不用|不允许|禁止|取消|停止|禁用|永不|勿|别|未|没|不|not\b|never\b|without\b|cannot\b|n't\b|disable)/i;
                                  
                              
                           
 
const NEGATION_FALSE_FRIENDS = /(不一样|不也|不错|不仅|不断|不同|不少|不久|不得不|不管|不论|不过|不免|不愧|不确定性)/g;
export function negationProfile(content        )                  {
    const cleaned = content.replace(NEGATION_FALSE_FRIENDS, '');
    const hits = cleaned.match(new RegExp(NEGATION_RE.source, 'gi')) ?? [];
    return { negated: hits.length > 0, count: hits.length };
}
export function hasNegationFlip(a        , b        )          {
    return negationProfile(a).negated !== negationProfile(b).negated;
}
                                 
                               
                              
                            
                               
 
export function detectFactConflict(a        , b        )                 {
    const fa = extractFactTokens(a);
    const fb = extractFactTokens(b);
    const numbers = fa.numbers.size > 0 && fb.numbers.size > 0 && !sameSet(fa.numbers, fb.numbers);
    const paths = fa.paths.size > 0 && fb.paths.size > 0 && !sameSet(fa.paths, fb.paths);
    const negation = hasNegationFlip(a, b);
    return { conflict: numbers || paths || negation, numbers, paths, negation };
}
function similarityOf(content        , vector                                      , neighbor                 , neighborVectors                                                    )         {
    const neighborVector = neighborVectors?.get(neighbor.id);
    if (vector != null && neighborVector != null && vector.length === neighborVector.length) {
        return Math.max(0, cosine(vector, neighborVector));
    }
    return diceSimilarity(content, neighbor.content);
}
export function decideWrite(input              )                {
    const noopThreshold = clamp01(input.noopThreshold, DEFAULT_NOOP_THRESHOLD);
    const updateThreshold = Math.min(clamp01(input.updateThreshold, DEFAULT_UPDATE_THRESHOLD), noopThreshold);
    const noveltyFloor = clamp01(input.noveltyFloor, DEFAULT_NOVELTY_FLOOR);
    const sameKindOnly = input.sameKindOnly !== false;
    const maxCandidates = Math.max(0, Math.floor(input.maxCandidates ?? DEFAULT_MAX_CANDIDATES));
    const emptyEvidence                  = { numbers: false, paths: false, negation: false };
    const explicit = input.supersedes?.trim();
    if (explicit !== undefined && explicit !== '') {
        return { action: 'UPDATE', targetId: explicit, similarity: 0, reason: 'explicit-supersedes', evidence: emptyEvidence };
    }
    const candidates = input.neighbors
        .filter((n) => !sameKindOnly || input.kind === undefined || n.kind === undefined || n.kind === input.kind)
        .slice(0, maxCandidates);
    if (candidates.length === 0) {
        return { action: 'ADD', similarity: 0, reason: 'below-threshold', evidence: emptyEvidence };
    }
    let best   
                                  
                           
                 ;
    for (const neighbor of candidates) {
        const similarity = similarityOf(input.content, input.vector, neighbor, input.neighborVectors);
        if (best === undefined
            || similarity > best.similarity
            || (similarity === best.similarity && (neighbor.importance ?? 0) > (best.neighbor.importance ?? 0))
            || (similarity === best.similarity && (neighbor.importance ?? 0) === (best.neighbor.importance ?? 0) && neighbor.id < best.neighbor.id)) {
            best = { neighbor, similarity };
        }
    }
    if (best === undefined) {
        return { action: 'ADD', similarity: 0, reason: 'below-threshold', evidence: emptyEvidence };
    }
    const similarity = Math.round(best.similarity * 1000) / 1000;
    const targetId = best.neighbor.id;
    const aligned = alignedDetailConflict(best.neighbor.content, input.content);
    const negation = hasNegationFlip(best.neighbor.content, input.content);
    const evidence                  = { numbers: aligned.numeric, paths: aligned.path, negation };
    if (normalizeText(best.neighbor.content) === normalizeText(input.content)) {
        return { action: 'NOOP', targetId, similarity, reason: 'identical-content', evidence };
    }
    if (similarity >= updateThreshold && (aligned.numeric || aligned.path)) {
        return { action: 'UPDATE', targetId, similarity, reason: 'fact-conflict', evidence };
    }
    if (similarity >= updateThreshold && negation) {
        return { action: 'UPDATE', targetId, similarity, reason: 'negation-flip', evidence };
    }
    if (similarity >= noopThreshold) {
        return { action: 'NOOP', targetId, similarity, reason: 'duplicate', evidence };
    }
    if (similarity >= updateThreshold) {
        if (noveltyRatio(input.content, best.neighbor.content) >= noveltyFloor) {
            return { action: 'ADD', targetId, similarity, reason: 'new-detail', evidence };
        }
        return { action: 'NOOP', targetId, similarity, reason: 'duplicate', evidence };
    }
    return { action: 'ADD', similarity, reason: 'below-threshold', evidence };
}


//# sourceURL=source/memory-local/src/cognitive/arbiter.ts