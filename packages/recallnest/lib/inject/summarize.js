                                   
                      
                          
                       
 
const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff]/;
const SENTENCE_SPLIT_RE = /(?<=[。！？；!?;])|[\n\r]+/g;
export function splitSentences(text        )           {
    const source = String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ');
    if (source === '')
        return [];
    const parts = source.split(SENTENCE_SPLIT_RE);
    const out           = [];
    for (const part of parts) {
        const sentence = part.trim();
        if (sentence.length < 2)
            continue;
        out.push(sentence);
        if (out.length >= 120)
            break;
    }
    return out;
}
export function summaryTokens(text        )           {
    const source = String(text === null || text === undefined ? '' : text).toLowerCase();
    const tokens = new Set        ();
    for (const match of source.matchAll(/[a-z0-9][a-z0-9_.-]*/g))
        tokens.add(match[0] );
    let cjkRun = '';
    const flush = () => {
        if (cjkRun.length === 1)
            tokens.add(cjkRun);
        else
            for (let i = 0; i + 1 < cjkRun.length; i++)
                tokens.add(cjkRun.slice(i, i + 2));
        cjkRun = '';
    };
    for (const ch of source) {
        if (CJK_RE.test(ch))
            cjkRun += ch;
        else
            flush();
    }
    flush();
    return [...tokens];
}
function jaccard(a                     , b                     )         {
    if (a.size === 0 || b.size === 0)
        return 0;
    let inter = 0;
    for (const token of a)
        if (b.has(token))
            inter += 1;
    return inter / (a.size + b.size - inter);
}
                                
                  
                 
                        
                  
 
export function rankSentences(sentences                   , queryText = '')                  {
    const rows                  = sentences.map((text, index) => ({
        index,
        text,
        tokens: new Set(summaryTokens(text)),
        score: 1,
    }));
    if (rows.length === 0)
        return rows;
    const weights             = rows.map(() => rows.map(() => 0));
    for (let i = 0; i < rows.length; i++) {
        for (let j = i + 1; j < rows.length; j++) {
            const sim = jaccard(rows[i] .tokens, rows[j] .tokens);
            weights[i] [j] = sim;
            weights[j] [i] = sim;
        }
    }
    const damping = 0.85;
    const queryTokens = new Set(summaryTokens(queryText));
    let scores = rows.map(() => 1);
    for (let iteration = 0; iteration < 30; iteration++) {
        const next = rows.map((row, i) => {
            let incoming = 0;
            for (let j = 0; j < rows.length; j++) {
                if (j === i)
                    continue;
                const wji = weights[j] [i] ;
                if (wji <= 0)
                    continue;
                const outSum = weights[j] .reduce((sum, value) => sum + value, 0);
                if (outSum <= 0)
                    continue;
                incoming += (wji / outSum) * scores[j] ;
            }
            let score = (1 - damping) + damping * incoming;
            if (queryTokens.size > 0) {
                let overlap = 0;
                for (const token of row.tokens)
                    if (queryTokens.has(token))
                        overlap += 1;
                const coverage = overlap / queryTokens.size;
                score *= 1 + 6 * Math.min(1, coverage);
            }
            return score;
        });
        scores = next;
    }
    for (let i = 0; i < rows.length; i++)
        rows[i] .score = scores[i] ;
    return rows;
}
export function summarizeText(text        , options                   = {})         {
    const maxChars = Math.max(20, Math.floor(options.maxChars ?? 240));
    const maxSentences = Math.max(1, Math.min(20, Math.floor(options.maxSentences ?? 8)));
    const source = String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();
    if (source === '')
        return '';
    if (source.length <= maxChars)
        return source;
    const sentences = splitSentences(source);
    if (sentences.length <= 1)
        return source.slice(0, maxChars);
    const unique           = [];
    const seen                     = [];
    for (const sentence of sentences) {
        const tokens = new Set(summaryTokens(sentence));
        if (seen.some((existing) => jaccard(existing, tokens) >= 0.85))
            continue;
        unique.push(sentence);
        seen.push(tokens);
    }
    if (unique.length <= 1)
        return source.slice(0, maxChars);
    const ranked = rankSentences(unique, options.queryText ?? '')
        .sort((a, b) => b.score - a.score || a.index - b.index);
    const picked                  = [];
    let used = 0;
    for (const row of ranked) {
        if (picked.length >= maxSentences)
            break;
        if (used + row.text.length > maxChars && picked.length > 0)
            continue;
        picked.push(row);
        used += row.text.length;
    }
    if (picked.length === 0)
        return source.slice(0, maxChars);
    picked.sort((a, b) => a.index - b.index);
    const out = picked.map((row) => row.text).join(' ');
    return out.length > maxChars ? out.slice(0, maxChars) : out;
}
export function digestForRecall(content        , chars        , queryText = '')         {
    const normalized = String(content === null || content === undefined ? '' : content).replace(/\s+/g, ' ').trim();
    const limit = Math.max(20, Math.floor(chars));
    if (normalized.length <= limit)
        return normalized;
    const summary = summarizeText(normalized, { maxChars: limit, queryText });
    return summary === '' ? normalized.slice(0, limit) : summary;
}


//# sourceURL=source/memory-inject/src/summarize.ts