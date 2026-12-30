import { clamp01, cosineSimilarity, generationOf, isTombstonedRecord, newId, normalizeContent,                                                                                                                     } from '../store.js';
import { unionTags } from './merge.js';
import { hasCriticalDetailConflict } from './claims.js';
import { validFromOf, validUntilOf } from './temporal.js';
import { tokenize } from '../scoring.js';
export const CONSOLIDATION_THRESHOLD = 0.9;
export const CONSOLIDATED_TAG = 'consolidated';
export const LEXICAL_CONSOLIDATION_THRESHOLD = 0.8;
export const DEFAULT_MAX_CHARS = 2000;
export const DEFAULT_MAX_RECORDS = 2000;
const MIN_TRUNCATED_POINT = 8;
const POINT_SEPARATOR = '\n';
                                 
                       
                                                                                         
                                                              
                              
                              
                        
                                
 
                                
                       
                  
                            
                     
 
                                
                              
                          
                              
 
function vectorOf(vectors                           , id        )                           {
    if (vectors === undefined)
        return undefined;
    if (vectors instanceof Map)
        return vectors.get(id);
    const found = (vectors                                          )[id];
    return found;
}
class UnionFind {
            parent = new Map                ();
            rank = new Map                ();
    add(id        )       {
        if (!this.parent.has(id)) {
            this.parent.set(id, id);
            this.rank.set(id, 0);
        }
    }
    find(id        )         {
        let root = id;
        while (this.parent.get(root) !== root)
            root = this.parent.get(root) ;
        let cursor = id;
        while (cursor !== root) {
            const next = this.parent.get(cursor) ;
            this.parent.set(cursor, root);
            cursor = next;
        }
        return root;
    }
    union(a        , b        )       {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb)
            return;
        const rankA = this.rank.get(ra) ?? 0;
        const rankB = this.rank.get(rb) ?? 0;
        if (rankA < rankB)
            this.parent.set(ra, rb);
        else if (rankA > rankB)
            this.parent.set(rb, ra);
        else {
            this.parent.set(rb, ra);
            this.rank.set(ra, rankA + 1);
        }
    }
}
export function lexicalContentSimilarity(a              , b              )         {
    if (hasCriticalDetailConflict(a.content, b.content))
        return 0;
    const left = new Set(tokenize(a.content));
    const right = new Set(tokenize(b.content));
    if (left.size === 0 || right.size === 0)
        return 0;
    let inter = 0;
    for (const token of left)
        if (right.has(token))
            inter += 1;
    return (2 * inter) / (left.size + right.size);
}
function clusterScope(scope             , records                , options                , result               )       {
    if (records.length < 2)
        return;
    const lexicalMode = options.vectors === undefined && options.similarity === undefined && options.lexicalFallback !== false;
    const exactOnly = options.vectors === undefined && options.similarity === undefined && !lexicalMode;
    const threshold = clamp01(lexicalMode
        ? (options.lexicalThreshold ?? LEXICAL_CONSOLIDATION_THRESHOLD)
        : (options.threshold ?? CONSOLIDATION_THRESHOLD));
    const custom = options.similarity;
    const uf = new UnionFind();
    for (const record of records)
        uf.add(record.id);
    if (exactOnly) {
        const buckets = new Map                  ();
        for (const record of records) {
            const key = normalizeContent(record.content);
            const list = buckets.get(key);
            if (list === undefined)
                buckets.set(key, [record.id]);
            else
                list.push(record.id);
        }
        for (const ids of buckets.values()) {
            result.comparedPairs += (ids.length * (ids.length - 1)) / 2;
            for (let i = 1; i < ids.length; i++)
                uf.union(ids[0] , ids[i] );
        }
    }
    else {
        const similarityOf = (a              , b              )         => {
            if (hasCriticalDetailConflict(a.content, b.content))
                return 0;
            if (custom !== undefined)
                return clamp01(custom(a, b));
            if (lexicalMode)
                return lexicalContentSimilarity(a, b);
            const va = vectorOf(options.vectors, a.id);
            const vb = vectorOf(options.vectors, b.id);
            if (va === undefined || vb === undefined)
                return 0;
            return clamp01(cosineSimilarity(va, vb));
        };
        for (let i = 0; i < records.length; i++) {
            for (let j = i + 1; j < records.length; j++) {
                result.comparedPairs++;
                if (similarityOf(records[i] , records[j] ) >= threshold)
                    uf.union(records[i] .id, records[j] .id);
            }
        }
    }
    const groups = new Map                        ();
    for (const record of records) {
        const root = uf.find(record.id);
        const list = groups.get(root);
        if (list === undefined)
            groups.set(root, [record]);
        else
            list.push(record);
    }
    for (const group of groups.values()) {
        if (group.length < 2)
            continue;
        group.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
        let sum = 0;
        let pairs = 0;
        for (let i = 0; i < group.length; i++) {
            for (let j = i + 1; j < group.length; j++) {
                pairs++;
                if (exactOnly && normalizeContent(group[i] .content) === normalizeContent(group[j] .content))
                    sum += 1;
                else if (custom !== undefined)
                    sum += clamp01(custom(group[i] , group[j] ));
                else if (lexicalMode)
                    sum += lexicalContentSimilarity(group[i] , group[j] );
                else {
                    const va = vectorOf(options.vectors, group[i] .id);
                    const vb = vectorOf(options.vectors, group[j] .id);
                    if (va !== undefined && vb !== undefined)
                        sum += clamp01(cosineSimilarity(va, vb));
                }
            }
        }
        result.clusters.push({
            scope,
            ids: group.map((record) => record.id),
            records: group,
            cohesion: pairs === 0 ? 1 : clamp01(sum / pairs),
        });
    }
}
export function clusterRecords(records                        , options                 = {})                {
    const result                = { clusters: [], comparedPairs: 0, skippedNoVector: [] };
    const maxRecords = Math.max(2, Math.floor(options.maxRecords ?? DEFAULT_MAX_RECORDS));
    const byScope = new Map                             ();
    for (const record of records) {
        if (options.includeTombstoned !== true && isTombstonedRecord(record))
            continue;
        if (options.vectors !== undefined) {
            if (vectorOf(options.vectors, record.id) === undefined) {
                result.skippedNoVector.push(record.id);
                continue;
            }
        }
        const list = byScope.get(record.scope);
        if (list === undefined)
            byScope.set(record.scope, [record]);
        else
            list.push(record);
    }
    for (const [scope, candidates] of byScope) {
        candidates.sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
        clusterScope(scope, candidates.slice(0, maxRecords), options, result);
    }
    result.clusters.sort((a, b) => b.ids.length - a.ids.length || a.ids[0] .localeCompare(b.ids[0] ));
    return result;
}
export function consolidationScore(record              )         {
    const utility = (record                   ).utility;
    return 0.6 * clamp01(utility ?? 0.5) + 0.4 * clamp01(record.importance);
}
export function splitPoints(content        )           {
    const out           = [];
    for (const m of content.matchAll(/[^。！？；;!?;\n]+[。！？；;!?;]?/g)) {
        const point = m[0].trim();
        if (point.length >= 2)
            out.push(point);
    }
    return out;
}
                                       
                      
                 
 
                                    
                       
                   
                    
                          
                   
                       
                       
                         
                               
                               
                                   
                       
                     
                        
                      
                        
                       
                        
                     
                
 
function minDefined(values                           )                     {
    let out                    ;
    for (const value of values) {
        if (typeof value !== 'number' || !Number.isFinite(value))
            continue;
        out = out === undefined ? value : Math.min(out, value);
    }
    return out;
}
function maxDefined(values                           )                     {
    let out                    ;
    for (const value of values) {
        if (typeof value !== 'number' || !Number.isFinite(value))
            continue;
        out = out === undefined ? value : Math.max(out, value);
    }
    return out;
}
function extractiveMerge(base              , others                , maxChars        )   
                    
                          
  {
    let merged = base.content.trim();
    if (merged.length > maxChars)
        merged = merged.slice(0, maxChars);
    const addedPoints           = [];
    const existing = [normalizeContent(merged)];
    outer: for (const record of others) {
        for (const point of splitPoints(record.content)) {
            const normalized = normalizeContent(point);
            if (normalized.length < 2)
                continue;
            let covered = false;
            for (const part of existing) {
                if (part.includes(normalized) || normalized.includes(part)) {
                    covered = true;
                    break;
                }
            }
            if (covered)
                continue;
            const candidate = `${merged}${POINT_SEPARATOR}${point}`;
            if (candidate.length <= maxChars) {
                merged = candidate;
                existing.push(normalized);
                addedPoints.push(point);
                continue;
            }
            const room = maxChars - merged.length - POINT_SEPARATOR.length;
            if (room >= MIN_TRUNCATED_POINT) {
                const truncated = point.slice(0, room).trim();
                if (truncated.length >= MIN_TRUNCATED_POINT) {
                    merged = `${merged}${POINT_SEPARATOR}${truncated}`;
                    existing.push(normalizeContent(truncated));
                    addedPoints.push(truncated);
                }
            }
            break outer;
        }
    }
    return { content: merged, addedPoints };
}
export function planConsolidation(cluster               , options                       = {})                           {
    const now = options.now ?? Date.now();
    const maxChars = Math.max(1, Math.floor(options.maxChars ?? DEFAULT_MAX_CHARS));
    const members = cluster.records.filter((record) => !isTombstonedRecord(record));
    if (members.length < 2)
        return null;
    const ranked = [...members].sort((a, b) => {
        const score = consolidationScore(b) - consolidationScore(a);
        if (score !== 0)
            return score;
        const generation = generationOf(b) - generationOf(a);
        if (generation !== 0)
            return generation;
        if (a.updatedAt !== b.updatedAt)
            return b.updatedAt - a.updatedAt;
        return a.id.localeCompare(b.id);
    });
    const base = ranked[0] ;
    const others = ranked.slice(1);
    const { content, addedPoints } = extractiveMerge(base, others, maxChars);
    const tags = unionTags(...members.map((record) => record.tags));
    if (!tags.some((tag) => tag.toLowerCase() === CONSOLIDATED_TAG))
        tags.push(CONSOLIDATED_TAG);
    const importance = Math.max(...members.map((record) => clamp01(record.importance)));
    const generations = members.map((record) => generationOf(record));
    const generation = Math.max(...generations) + 1;
    const ordered = [base, ...others];
    const ids = ordered.map((record) => record.id);
    const cognitive = members                     ;
    const plan                    = {
        scope: cluster.scope,
        baseId: base.id,
        content,
        addedPoints,
        tags,
        importance,
        generation,
        supersedes: ids,
        consolidatedFrom: ids,
        kind: base.kind,
        source: { ...base.source },
        cohesion: clamp01(cluster.cohesion),
        now,
    };
    const stability = maxDefined(cognitive.map((record) => record.stability));
    if (stability !== undefined)
        plan.stability = stability;
    const utility = maxDefined(cognitive.map((record) => record.utility));
    if (utility !== undefined)
        plan.utility = utility;
    const difficulty = maxDefined(cognitive.map((record) => record.difficulty));
    if (difficulty !== undefined)
        plan.difficulty = difficulty;
    const useCounts = cognitive.map((record) => record.useCount);
    if (useCounts.some((value) => typeof value === 'number' && Number.isFinite(value))) {
        plan.useCount = useCounts.reduce        ((sum, value) => sum + (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0), 0);
    }
    const lastUsedAt = maxDefined(cognitive.map((record) => record.lastUsedAt));
    if (lastUsedAt !== undefined)
        plan.lastUsedAt = lastUsedAt;
    plan.validFrom = minDefined(members.map(validFromOf));
    const untils = members.map(validUntilOf);
    if (untils.every((until) => Number.isFinite(until)))
        plan.validUntil = Math.max(...untils);
    return plan;
}
                                           
                            
                       
                          
                      
 
export function applyConsolidationPlan(store             , plan                   )                           {
    if (!plan.supersedes.includes(plan.baseId)) {
        throw new Error(`consolidation plan 的 baseId(${plan.baseId}) 不在 supersedes 里`);
    }
    const now = plan.now;
    const record                  = {
        id: newId(),
        scope: plan.scope,
        kind: plan.kind,
        content: plan.content,
        tags: [...plan.tags],
        source: { ...plan.source },
        createdAt: now,
        updatedAt: now,
        lastAccessedAt: now,
        accessCount: 0,
        importance: plan.importance,
        supersedes: plan.baseId,
        generation: plan.generation,
        consolidatedFrom: [...plan.consolidatedFrom],
    };
    if (plan.stability !== undefined)
        record.stability = plan.stability;
    if (plan.utility !== undefined)
        record.utility = plan.utility;
    if (plan.difficulty !== undefined)
        record.difficulty = plan.difficulty;
    if (plan.useCount !== undefined)
        record.useCount = plan.useCount;
    if (plan.lastUsedAt !== undefined)
        record.lastUsedAt = plan.lastUsedAt;
    if (plan.validFrom !== undefined)
        record.validFrom = plan.validFrom;
    if (plan.validUntil !== undefined)
        record.validUntil = plan.validUntil;
    const scopeStore             = store.scope(plan.scope);
    scopeStore.insert(record);
    scopeStore.embedPending.add(record.id);
    const invalidated           = [];
    const missing           = [];
    for (const id of plan.supersedes) {
        if (id === plan.baseId)
            continue;
        if (store.scopeOf(id) === undefined) {
            missing.push(id);
            continue;
        }
        store.updateMetrics(id, { validUntil: now });
        invalidated.push(id);
    }
    return { record, superseded: plan.baseId, invalidated, missing };
}


//# sourceURL=source/memory-local/src/cognitive/consolidate.ts