                                                                             
                                
                        
                       
                             
 
const PROCEDURAL = ['怎么', '如何', '步骤', '流程', '命令', '配置', '搭建', '安装', '刷机', '修复', '排查', '怎么做'];
const TEMPORAL = ['什么时候', '最近', '上次', '时间', '日期', '几号', '多久', '之前', '后来', '哪天'];
const IDENTITY = ['是什么', '叫什么', '是谁', '哪个', '哪台', '型号', '名称', '怎么称呼'];
const ENTITY_PATTERNS           = [
    /(?<![\w\/])(?:\/[\w.\-@]+){2,}\/?/g,
    /\b[\w.\-]+\.(?:sh|py|mjs|js|ts|json|ya?ml|toml|md|gz|txt|elf|apk|img)\b/g,
    /\bv?\d+\.\d+(?:\.\d+){0,2}\b/g,
    /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/g,
    /\b(?:[A-Z]{2,}[0-9]{2,}[A-Z0-9]*|[A-Z]{1,3}\d{3,})\b/g,
    /\b\d{1,3}(?:\.\d{1,3}){3}\b/g,
    /\b[a-z][a-z0-9]*(?:-[a-z0-9]+){1,4}\b/g,
];
export function analyzeQuery(text        )                {
    const lower = text.toLowerCase();
    const intent              = PROCEDURAL.some((word) => text.includes(word)) || /\b(how|steps?|commands?)\b/.test(lower)
        ? 'procedural'
        : TEMPORAL.some((word) => text.includes(word)) || /\b(when|last|recent|date)\b/.test(lower)
            ? 'temporal'
            : IDENTITY.some((word) => text.includes(word)) || /\b(what|which|who)\b/.test(lower)
                ? 'identity'
                : 'factual';
    const entities           = [];
    const seen = new Set        ();
    for (const pattern of ENTITY_PATTERNS) {
        for (const match of text.matchAll(pattern)) {
            const raw = (match[0] ?? '').trim();
            if (raw.length < 3)
                continue;
            const key = raw.toLowerCase();
            if (seen.has(key))
                continue;
            seen.add(key);
            entities.push(raw);
        }
    }
    const kindsPreferred = intent === 'procedural'
        ? ['procedure', 'rule']
        : intent === 'temporal'
            ? ['state', 'decision']
            : intent === 'identity'
                ? ['fact', 'profile']
                : ['fact', 'decision', 'note'];
    return { intent, entities, kindsPreferred };
}
export function entityBoost(text        , entities                   )         {
    if (entities.length === 0)
        return 1;
    const haystack = text.toLowerCase();
    let hits = 0;
    for (const entity of entities) {
        if (haystack.includes(entity.toLowerCase()))
            hits += 1;
    }
    return 1 + Math.min(0.5, hits * 0.2);
}
export function intentBoost(kind        , kindsPreferred                   )         {
    return kindsPreferred.includes(kind) ? 1.1 : 1;
}


//# sourceURL=source/memory-local/src/retrieval/query-understanding.ts