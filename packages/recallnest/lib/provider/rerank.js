                               
                     
                      
                              
                   
                 
                           
                               
                         
                           
                           
                             
                              
 
export const defaultRerankConfig               = {
    enabled: true,
    timeoutMs: 1500,
    dailyBudgetTokens: 200000,
    weight: 0.6,
    topN: 10,
};
                               
                   
                   
                        
                      
                                  
               
                    
                        
 
                                
                                
                        
 
export function estimateTokens(text        )         {
    return Math.ceil(text.length / 2);
}
export class DailyBudget {
            day = '';
            used = 0;
             limit        ;
    constructor(limit        ) {
        this.limit = limit;
    }
    trySpend(n        )          {
        this.rollIfNeeded();
        if (this.used + n > this.limit)
            return false;
        this.used += n;
        return true;
    }
    get usedToday()         {
        this.rollIfNeeded();
        return this.used;
    }
            rollIfNeeded()       {
        const today = new Date().toISOString().slice(0, 10);
        if (today !== this.day) {
            this.day = today;
            this.used = 0;
        }
    }
}
export function buildRerankPrompt(query        , candidates                   )   
                   
                   
  {
    const lines = candidates.map((c, i) => `${i + 1}. [${c.id}] ${c.content.slice(0, 240)}`);
    return {
        system: '你是检索重排序器。根据与查询的相关性给每个候选记忆打分。只输出 JSON 数组，格式 [[序号, 分数], ...]，序号用候选前面的数字（如 [[1, 0.9], [2, 0.3]]），分数为 0 到 1 的小数。不要输出其他内容。',
        prompt: `查询：${query}\n\n候选记忆：\n${lines.join('\n')}`,
    };
}
export function parseRerankOutput(text        , validIds             , orderedIds                    )                      {
    const out = new Map                ();
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start < 0 || end <= start)
        return out;
    let parsed         ;
    try {
        parsed = JSON.parse(text.slice(start, end + 1));
    }
    catch {
        return out;
    }
    if (!Array.isArray(parsed))
        return out;
    for (const pair of parsed) {
        if (!Array.isArray(pair) || pair.length < 2)
            continue;
        const [id, score] = pair     
                    
                   
         ;
        let resolved                    ;
        if (typeof id === 'string' && validIds.has(id))
            resolved = id;
        else if (orderedIds !== undefined) {
            const index = typeof id === 'number'
                ? id
                : typeof id === 'string' && /^\d+$/.test(id.trim()) ? Number(id.trim()) : Number.NaN;
            if (Number.isInteger(index) && index >= 1 && index <= orderedIds.length)
                resolved = orderedIds[index - 1];
        }
        if (resolved === undefined)
            continue;
        const n = typeof score === 'number' ? score : Number(score);
        if (!Number.isFinite(n))
            continue;
        out.set(resolved, Math.min(1, Math.max(0, n)));
    }
    return out;
}
export async function rerank(opts   
                             
                      
                  
                                  
                        
                         
                                
 )                                {
    const { invoke, cfg, query, candidates, budget } = opts;
    if (!cfg.enabled || !invoke)
        return null;
    if (candidates.length < 2)
        return null;
    const batch = candidates.slice(0, cfg.topN);
    const { system, prompt } = buildRerankPrompt(query, batch);
    const est = estimateTokens(system) + estimateTokens(prompt) + 100;
    if (!budget.trySpend(est)) {
        if (opts.trace !== undefined)
            opts.trace.reason = 'budget';
        return null;
    }
    const timeout = AbortSignal.timeout(cfg.timeoutMs);
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
    let text        ;
    try {
        text = await invoke({ system, prompt, signal });
    }
    catch (error) {
        if (opts.trace !== undefined)
            opts.trace.reason = `invoke-error:${String((error                                )?.message ?? error).slice(0, 120)}`;
        return null;
    }
    const validIds = new Set(batch.map((c) => c.id));
    const scores = parseRerankOutput(text, validIds, batch.map((c) => c.id));
    if (scores.size === 0) {
        if (opts.trace !== undefined)
            opts.trace.reason = `parse-empty:${text.slice(0, 80)}`;
        return null;
    }
    return { scores, tokensSpent: est + estimateTokens(text) };
}
export function blendScores(candidates                   , outcome               , weight        )         
               
                  
   {
    const w = Math.min(1, Math.max(0, weight));
    return candidates.map((c) => {
        const llm = outcome.scores.get(c.id);
        const score = llm === undefined ? c.recallScore : (1 - w) * c.recallScore + w * llm;
        return { id: c.id, score };
    });
}


//# sourceURL=source/memory-local/src/rerank.ts