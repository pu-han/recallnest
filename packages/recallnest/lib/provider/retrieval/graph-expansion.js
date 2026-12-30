import { noteError } from '../errors.js';
import { extractEntities,             } from '../analysis/entities.js';
                              
               
                    
                             
                        
                   
 
                                   
                                                
                    
                                  
                                           
            
                        
                         
                      
      
 
                                  
                   
                           
                       
 
                                    
               
                  
                     
 
const MAX_ENTITIES_PER_RECORD = 24;
const ENTITY_EDGE_SCALE = 0.6;
export const ENTITY_EDGE_PRIORITY                                   = {
    url: 1.25,
    path: 1.15,
    version: 1.1,
    ip: 1.1,
    port: 1.1,
    tool: 1.0,
    identifier: 0.95,
    date: 0.9,
    arch: 0.9,
    os: 0.9,
    tag: 0.8,
};
const SUPERSEDES_EDGE_WEIGHT = 0.9;
const MAX_EDGES_PER_RECORD = 24;
export function buildAssociationGraph(records                        , options   
                                  
                                                            
                                                                  
  = {})                   {
    const adjacency = new Map                             ();
    const entityDf = new Map                ();
    const maxEntities = Math.min(options.maxEntitiesPerRecord ?? MAX_ENTITIES_PER_RECORD, MAX_ENTITIES_PER_RECORD);
    const sorted = [...records]
        .filter((r) => r !== null && typeof r === 'object' && typeof r.id === 'string' && r.id !== '')
        .sort((a, b) => a.id.localeCompare(b.id));
    const addEdge = (a        , b        , weight        )       => {
        if (a === b || !(weight > 0))
            return;
        let left = adjacency.get(a);
        if (left === undefined) {
            left = new Map                ();
            adjacency.set(a, left);
        }
        let right = adjacency.get(b);
        if (right === undefined) {
            right = new Map                ();
            adjacency.set(b, right);
        }
        const previous = left.get(b);
        if (previous !== undefined && previous >= weight)
            return;
        left.set(b, weight);
        right.set(a, weight);
    };
    const known = new Set(sorted.map((record) => record.id));
    for (const edge of options.extraEdges ?? []) {
        const [from, to, weight] = edge;
        if (!known.has(from) || !known.has(to))
            continue;
        if (weight > 0)
            addEdge(from, to, Math.max(weight, 1.5));
    }
    const entityToRecords = new Map                  ();
    const recordWeights = new Map                             ();
    for (const record of sorted) {
        const entities = options.entitiesOf !== undefined
            ? options.entitiesOf(record)
            : extractEntities(record.content, {
                ...(record.tags !== undefined ? { tags: [...record.tags] } : {}),
            });
        const picked = entities.slice(0, maxEntities);
        const weights = new Map                ();
        for (const entity of picked) {
            const key = entityNodeKey(entity);
            if (!weights.has(key))
                weights.set(key, entity.weight);
            const hits = entityToRecords.get(key) ?? [];
            hits.push(record.id);
            entityToRecords.set(key, hits);
        }
        recordWeights.set(record.id, weights);
    }
    for (const [key, ids] of entityToRecords)
        entityDf.set(key, new Set(ids).size);
    const totalRecords = sorted.length;
    const maxDf = Math.max(8, Math.floor(totalRecords * 0.5));
    for (const [key, ids] of [...entityToRecords.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        const df = entityDf.get(key) ?? 0;
        if (df < 2 || df > maxDf)
            continue;
        const idf = Math.log(1 + totalRecords / df);
        const unique = [...new Set(ids)].sort();
        if (unique.length < 2)
            continue;
        const perRecord = unique.map((id) => recordWeights.get(id)?.get(key) ?? 1);
        const type = key.slice(0, Math.max(0, key.indexOf(':')));
        const priority = ENTITY_EDGE_PRIORITY[type] ?? 1;
        for (let i = 0; i < unique.length; i++) {
            const a = unique[i] ;
            const wa = perRecord[i] ;
            for (let j = i + 1; j < unique.length; j++) {
                const b = unique[j] ;
                const wb = perRecord[j] ;
                const weight = ENTITY_EDGE_SCALE * Math.sqrt(Math.max(0, wa) * Math.max(0, wb)) * idf * priority;
                addEdge(a, b, weight);
            }
        }
    }
    for (const record of sorted) {
        if (typeof record.supersedes !== 'string' || record.supersedes === '')
            continue;
        if (!recordWeights.has(record.supersedes))
            continue;
        addEdge(record.id, record.supersedes, SUPERSEDES_EDGE_WEIGHT);
    }
    let edgeCount = 0;
    for (const [node, neighbors] of adjacency) {
        const trimmed = [...neighbors.entries()]
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .slice(0, MAX_EDGES_PER_RECORD);
        adjacency.set(node, new Map(trimmed));
        edgeCount += trimmed.length;
    }
    const entityToRecordsSorted = new Map                  ();
    for (const [key, ids] of entityToRecords)
        entityToRecordsSorted.set(key, [...new Set(ids)].sort());
    return {
        adjacency,
        nodes: sorted.map((r) => r.id),
        entityDf,
        entityToRecords: entityToRecordsSorted,
        stats: { records: sorted.length, entities: entityDf.size, edges: edgeCount / 2 },
    };
}
export function canonicalEntityKey(entity   
                 
                       
 )         {
    const type = String(entity.type);
    let value = String(entity.normalized);
    if (type === 'path') {
        value = value.replace(/\\/g, '/').replace(/\/{2,}/g, '/');
        if (value.length > 1)
            value = value.replace(/\/+$/, '');
    }
    else if (type === 'url') {
        try {
            const url = new URL(value);
            url.hash = '';
            let out = url.toString();
            if (out.length > 1 && out.endsWith('/'))
                out = out.slice(0, -1);
            value = out;
        }
        catch (error) { noteError("source/memory-local/src/retrieval/graph-expansion.ts", error); }
    }
    else if (type === 'version') {
        value = value.toLowerCase().replace(/^v(?=\d)/, '');
    }
    else if (type === 'tag' || type === 'os' || type === 'arch') {
        value = value.toLowerCase();
    }
    return `${type}:${value}`;
}
function entityNodeKey(entity   
                 
                       
 )         {
    return canonicalEntityKey(entity);
}
export function detectCommunities(graph                  , options   
                           
  = {})                      {
    const labels = new Map                ();
    for (const id of graph.nodes)
        labels.set(id, id);
    const maxIterations = Math.max(1, Math.min(50, Math.floor(options.maxIterations ?? 12)));
    const nodes = [...graph.nodes].sort();
    for (let iteration = 0; iteration < maxIterations; iteration++) {
        let changed = false;
        for (const node of nodes) {
            const neighbours = graph.adjacency.get(node);
            if (neighbours === undefined || neighbours.size === 0)
                continue;
            const weightByLabel = new Map                ();
            for (const [neighbour, weight] of neighbours) {
                if (!(weight > 0))
                    continue;
                const label = labels.get(neighbour) ?? neighbour;
                weightByLabel.set(label, (weightByLabel.get(label) ?? 0) + weight);
            }
            const current = labels.get(node) ?? node;
            let bestLabel = current;
            let bestWeight = weightByLabel.get(current) ?? 0;
            const ranked = [...weightByLabel.entries()]
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
            for (const [label, weight] of ranked) {
                if (weight > bestWeight + 1e-12) {
                    bestWeight = weight;
                    bestLabel = label;
                }
            }
            if (bestLabel !== current) {
                labels.set(node, bestLabel);
                changed = true;
            }
        }
        if (!changed)
            break;
    }
    return labels;
}
export function personalizedPageRank(graph                  , seeds                          
           
          
                                , options                  = {})                      {
    const alpha = clampNumber(options.alpha ?? 0.85, 0, 0.99);
    const maxIterations = Math.max(1, Math.min(Math.floor(options.maxIterations ?? 24), 100));
    const tolerance = Math.max(0, options.tolerance ?? 1e-6);
    const nodes = graph.nodes;
    if (nodes.length === 0)
        return new Map();
    const seedEntries         
               
              
       = [];
    const seen = new Set        ();
    const seedSource = seeds instanceof Map ? [...seeds.entries()] : [...seeds];
    for (const [id, weight] of seedSource) {
        if (typeof id !== 'string' || seen.has(id))
            continue;
        if (!graph.adjacency.has(id) && !nodes.includes(id))
            continue;
        if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0)
            continue;
        seen.add(id);
        seedEntries.push([id, weight]);
    }
    if (seedEntries.length === 0)
        return new Map();
    const seedTotal = seedEntries.reduce((sum, [, w]) => sum + w, 0);
    const personalization = new Map                (seedEntries.map(([id, w]) => [id, w / seedTotal]));
    const outDegree = new Map                ();
    for (const node of nodes) {
        let deg = 0;
        for (const w of graph.adjacency.get(node)?.values() ?? [])
            deg += w;
        outDegree.set(node, deg);
    }
    let score = new Map                (personalization);
    for (let iter = 0; iter < maxIterations; iter++) {
        const next = new Map                ();
        let dangling = 0;
        for (const node of nodes) {
            const s = score.get(node) ?? 0;
            const deg = outDegree.get(node) ?? 0;
            if (deg <= 0) {
                dangling += s;
                continue;
            }
            const neighbors = graph.adjacency.get(node);
            if (neighbors === undefined)
                continue;
            for (const [target, weight] of neighbors) {
                next.set(target, (next.get(target) ?? 0) + (alpha * s * weight) / deg);
            }
        }
        if (dangling > 0) {
            for (const [id, p] of personalization)
                next.set(id, (next.get(id) ?? 0) + alpha * dangling * p);
        }
        for (const [id, p] of personalization)
            next.set(id, (next.get(id) ?? 0) + (1 - alpha) * p);
        let diff = 0;
        for (const node of nodes)
            diff += Math.abs((next.get(node) ?? 0) - (score.get(node) ?? 0));
        score = next;
        if (diff < tolerance)
            break;
    }
    return score;
}
export function queryEntitySeeds(queryText        , graph                  )         
           
          
   {
    if (typeof queryText !== 'string' || queryText.trim() === '')
        return [];
    const entities = extractEntities(queryText, { maxEntities: MAX_ENTITIES_PER_RECORD });
    const total = graph.nodes.length;
    if (total === 0)
        return [];
    const weights = new Map                ();
    for (const entity of entities) {
        const key = entityNodeKey(entity);
        const ids = graph.entityToRecords.get(key);
        if (ids === undefined || ids.length === 0)
            continue;
        const df = graph.entityDf.get(key) ?? ids.length;
        const idf = Math.log(1 + total / Math.max(1, df));
        const weight = Math.max(0, entity.weight) * idf;
        if (!(weight > 0))
            continue;
        for (const id of ids)
            weights.set(id, Math.max(weights.get(id) ?? 0, weight));
    }
    return [...weights.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
export function graphWeightFactor(profile   
                        
                           
 )         {
    const code = clampNumber(profile.codeSignal ?? 0, 0, 1);
    const natural = clampNumber(profile.naturalSignal ?? 0, 0, 1);
    const factor = 0.62 + 0.48 * natural - 0.32 * code;
    return clampNumber(factor, 0.5, 1.05);
}
                                       
                        
                       
                    
                  
                      
                        
 
                                  
                      
                  
                        
                        
 
export function adaptiveExpansionBudget(input                      )                  {
    const seedBase = Math.min(12, Math.max(2, Math.floor(input.seedCount) + (input.deficit > 0 ? 2 : 0)));
    let limit = Math.min(20, Math.max(0, Math.floor(input.limit) + (input.deficit > 0 ? 4 : 0)));
    let minRelative = Math.min(1, Math.max(0, input.deficit > 0 ? input.minRelative * 0.75 : input.minRelative));
    const smallGraph = input.recordCount < Math.max(1, Math.floor(input.minRecords)) * 4;
    let seedCount = seedBase;
    if (smallGraph) {
        seedCount = Math.min(seedBase, 4);
        limit = Math.min(limit, 3);
        minRelative = Math.min(1, minRelative * 1.5);
    }
    if (input.deficit <= 0)
        limit = Math.min(limit, 2);
    return { seedCount, limit, minRelative, smallGraph };
}
export function pickGraphExpansion(input   
                                     
                                
                   
                         
                         
                 
                                            
                                 
      
 )                      {
    const avoid = input.avoid ?? new Set        ();
    const limit = Math.max(0, Math.min(Math.floor(input.limit ?? 8), 50));
    const minRelative = clampNumber(input.minRelative ?? 0.08, 0, 1);
    const minAbsolute = Math.max(0, input.minAbsolute ?? 1e-4);
    const communityLabels = input.community?.labels;
    const maxPerCommunity = Math.max(1, Math.floor(input.community?.maxPerCommunity ?? 3));
    const hits         
                   
                      
       = [];
    let maxScore = 0;
    for (const [id, score] of input.ppr) {
        if (typeof score !== 'number' || !Number.isFinite(score) || score <= 0)
            continue;
        if (score > maxScore)
            maxScore = score;
        if (avoid.has(id))
            continue;
        if (score < minAbsolute)
            continue;
        hits.push({ id, score });
    }
    if (maxScore <= 0)
        return [];
    const floor = maxScore * minRelative;
    const ranked = hits
        .filter((hit) => hit.score >= floor)
        .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    const picked         
                   
                      
       = [];
    const perCommunity = new Map                ();
    for (const hit of ranked) {
        if (picked.length >= limit)
            break;
        if (communityLabels !== undefined) {
            const label = communityLabels.get(hit.id) ?? hit.id;
            const used = perCommunity.get(label) ?? 0;
            if (used >= maxPerCommunity)
                continue;
            perCommunity.set(label, used + 1);
        }
        picked.push(hit);
    }
    return picked.map((hit) => ({ id: hit.id, score: hit.score, relative: hit.score / maxScore }));
}
function clampNumber(value        , min        , max        )         {
    if (!Number.isFinite(value))
        return min;
    return Math.max(min, Math.min(max, value));
}


//# sourceURL=source/memory-local/src/retrieval/graph-expansion.ts