                            
                  
                                
                              
 
                               
                  
                      
                           
                    
 
                             
              
                    
                      
                
                    
                             
 
function uniqueIds(ids                   )           {
    const out           = [];
    const seen = new Set        ();
    for (const id of ids) {
        if (typeof id !== 'string' || id.length === 0 || seen.has(id))
            continue;
        seen.add(id);
        out.push(id);
    }
    return out;
}
function clampK(k        )         {
    if (Number.isNaN(k))
        return 0;
    if (!Number.isFinite(k))
        return Number.MAX_SAFE_INTEGER;
    return Math.max(0, Math.floor(k));
}
function hitsAtK(ranked                   , relevant                     , k        )         {
    let hit = 0;
    for (const id of uniqueIds(ranked).slice(0, k))
        if (relevant.has(id))
            hit += 1;
    return hit;
}
export function recallAtK(ranked                   , relevant                   , k = 10)         {
    const rel = new Set(uniqueIds(relevant));
    if (rel.size === 0)
        return 0;
    return hitsAtK(ranked, rel, clampK(k)) / rel.size;
}
export function reciprocalRank(ranked                   , relevant                   , k = Number.POSITIVE_INFINITY)         {
    const rel = new Set(uniqueIds(relevant));
    if (rel.size === 0)
        return 0;
    const top = uniqueIds(ranked).slice(0, clampK(k));
    for (let i = 0; i < top.length; i++) {
        if (rel.has(top[i] ))
            return 1 / (i + 1);
    }
    return 0;
}
export function dcgAtK(gains                   , k = 10)         {
    const depth = Math.min(clampK(k), gains.length);
    let sum = 0;
    for (let i = 0; i < depth; i++) {
        const gain = gains[i] ;
        if (!(gain > 0))
            continue;
        sum += (Math.pow(2, gain) - 1) / Math.log2(i + 2);
    }
    return sum;
}
export function ndcgAtK(ranked                   , relevant                   , k = 10)         {
    const rel = new Set(uniqueIds(relevant));
    if (rel.size === 0)
        return 0;
    const depth = clampK(k);
    const gains = uniqueIds(ranked).slice(0, depth).map((id) => (rel.has(id) ? 1 : 0));
    const ideal = new Array        (Math.min(rel.size, depth)).fill(1);
    const idcg = dcgAtK(ideal, depth);
    return idcg === 0 ? 0 : dcgAtK(gains, depth) / idcg;
}
export function evaluateQuery(query           , k = 10)               {
    const depth = clampK(k);
    return {
        query: query.query,
        recallAtK: recallAtK(query.ranked, query.relevant, depth),
        reciprocalRank: reciprocalRank(query.ranked, query.relevant, depth),
        ndcgAtK: ndcgAtK(query.ranked, query.relevant, depth),
    };
}
export function evaluate(queries                      , k = 10)             {
    const depth = clampK(k);
    const perQuery = queries.map((query) => evaluateQuery(query, depth));
    const mean = (pick                               )         => perQuery.length === 0 ? 0 : perQuery.reduce((sum, row) => sum + pick(row), 0) / perQuery.length;
    return {
        k: depth,
        queries: perQuery.length,
        recallAtK: mean((row) => row.recallAtK),
        mrr: mean((row) => row.reciprocalRank),
        ndcgAtK: mean((row) => row.ndcgAtK),
        perQuery,
    };
}
function csvField(value        )         {
    return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
function fixed(value        )         {
    return (Number.isFinite(value) ? value : 0).toFixed(6);
}
export function toCsv(report            )         {
    const header = ['query', `recall@${report.k}`, 'rr', `ndcg@${report.k}`].join(',');
    const rows = report.perQuery.map((row) => [
        csvField(row.query),
        fixed(row.recallAtK),
        fixed(row.reciprocalRank),
        fixed(row.ndcgAtK),
    ].join(','));
    rows.push([
        csvField('__aggregate__'),
        fixed(report.recallAtK),
        fixed(report.mrr),
        fixed(report.ndcgAtK),
    ].join(','));
    return `${[header, ...rows].join('\n')}\n`;
}


//# sourceURL=source/memory-local/src/retrieval/eval.ts