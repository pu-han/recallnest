                                 
                     
                 
                        
 
                                 
                     
                 
                        
                       
                         
 
                                     
                     
                  
                     
 
                                 
                     
 
                                
                  
 
                                     
                     
                     
                        
 
                                
                     
                     
                        
                   
 
                                     
                     
                                
                          
                   
                           
 
export const DEFAULT_AUTO_RECALL_TAGS           = [
    'release', 'publish', 'deploy', 'deployment', 'rollback', 'restore', 'backup',
    'database', 'migration', 'migrate', 'schema', 'credentials', 'credential', 'auth', 'token',
    'secret', 'login', 'permission', 'security', 'destructive', 'delete', 'drop', 'truncate',
    'install', 'upgrade', 'network', 'ssh', 'server', 'git', 'push', 'github', 'npm',
    'devcred', 'docker', 'kubectl', 'terraform', 'production', 'prod',
    '发布', '推送', '部署', '回滚', '恢复', '备份', '数据库', '迁移', '凭据', '认证',
    '权限', '安全', '删除', '清空', '安装', '升级', '网络', '服务器', '生产',
];
                                  
                     
 
                                  
                     
 
                                
                     
                   
 
                                  
                     
                                
                     
                     
                      
 
                                    
                     
                          
                        
                     
 
                                 
                     
                          
                     
                      
 
                                   
                     
                          
                       
 
                                   
                                 
                     
                  
 
                                 
                          
                           
                           
                                   
                           
                         
                                   
                         
                                   
                             
                             
                         
                             
                               
                           
                                 
 
export const DEFAULT_STATE_TTL_MS = 7 * 86400000;
export const defaultInjectSettings                 = {
    llm: { mode: 'current', provider: '', model: '' },
    graph: { enabled: true, weight: 0.8 },
    extract: { enabled: false, scope: 'project', maxItems: 3, minChars: 300, maxPerDay: 20 },
    selfTune: { enabled: false, intervalHours: 24, maxChanges: 5 },
    replay: { enabled: false, intervalHours: 24, maxItems: 3, batchSize: 8 },
    induction: { enabled: false, intervalHours: 24, minEpisodes: 3, maxItems: 2 },
    recall: { enabled: true, topK: 5, tokenBudget: 500 },
    digest: { enabled: true, topK: 8, tokenBudget: 800, hintBudget: 160, hintMaxItems: 6 },
    impression: { enabled: true, chars: 120, dynamic: true },
    policy: { enabled: true },
    state: { ttlMs: DEFAULT_STATE_TTL_MS },
    procedures: { enabled: true, maxItems: 10, tokenBudget: 500 },
    rules: { enabled: true, maxItems: 10, tokenBudget: 300, delta: true },
    autoRecall: {
        enabled: true,
        useToolDescription: true,
        maxQueryChars: 240,
        tags: DEFAULT_AUTO_RECALL_TAGS,
        useMemoryTags: true,
    },
    turnEnd: { enabled: true },
    sidebar: { enabled: true },
};
const clampInt = (value         , min        , max        , fallback        )         => {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n))
        return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
};
const bool = (value         , fallback         )          => typeof value === 'boolean' ? value : fallback;
export function normalizeInjectSettings(raw         , base                 = defaultInjectSettings)                 {
    let r = (raw && typeof raw === 'object' ? raw : {})                           ;
    const legacy = r     
                          
                       
                              
     ;
    if (legacy.enabled !== undefined || legacy.topK !== undefined || legacy.tokenBudget !== undefined) {
        r = {
            ...r,
            recall: {
                ...(legacy.enabled !== undefined ? { enabled: legacy.enabled } : {}),
                ...(legacy.topK !== undefined ? { topK: legacy.topK } : {}),
                ...(legacy.tokenBudget !== undefined ? { tokenBudget: legacy.tokenBudget } : {}),
                ...((r.recall && typeof r.recall === 'object' ? r.recall : {})                           ),
            },
        };
    }
    const clampNumber = (value         , min        , max        , fallback        )         => {
        if (typeof value !== 'number' || !Number.isFinite(value))
            return fallback;
        return Math.min(max, Math.max(min, value));
    };
    const section = (key                      )                          => {
        const value = r[key];
        return (value && typeof value === 'object' ? value : {})                           ;
    };
    const recall = section('recall');
    const llm = section('llm');
    const digest = section('digest');
    const impression = section('impression');
    const policy = section('policy');
    const state = section('state');
    const procedures = section('procedures');
    const rules = section('rules');
    const autoRecall = section('autoRecall');
    const turnEnd = section('turnEnd');
    const sidebar = section('sidebar');
    const extract = section('extract');
    const selfTune = section('selfTune');
    const replay = section('replay');
    const induction = section('induction');
    const legacyStateTtl = (r     
                             
     ).stateTtlMs;
    const stateTtlInput = state.ttlMs ?? legacyStateTtl;
    const rawTags = Array.isArray(autoRecall.tags) ? autoRecall.tags : base.autoRecall.tags;
    const normalizedTags           = [];
    const seenTags = new Set        ();
    for (const raw of rawTags.slice(0, 60)) {
        if (typeof raw !== 'string')
            continue;
        const tag = raw.trim();
        if (tag === '')
            continue;
        const key = tag.toLowerCase();
        if (seenTags.has(key))
            continue;
        seenTags.add(key);
        normalizedTags.push(tag);
    }
    return {
        llm: (() => {
            const provider = typeof llm.provider === 'string' ? llm.provider.trim().slice(0, 200) : base.llm.provider;
            const model = typeof llm.model === 'string' ? llm.model.trim().slice(0, 200) : base.llm.model;
            return {
                mode: llm.mode === 'selected' && provider !== '' && model !== '' ? 'selected' : 'current',
                provider,
                model,
            };
        })(),
        recall: {
            enabled: bool(recall.enabled, base.recall.enabled),
            topK: clampInt(recall.topK, 1, 20, base.recall.topK),
            tokenBudget: clampInt(recall.tokenBudget, 50, 4000, base.recall.tokenBudget),
        },
        digest: {
            enabled: bool(digest.enabled, base.digest.enabled),
            topK: clampInt(digest.topK, 1, 30, base.digest.topK),
            tokenBudget: clampInt(digest.tokenBudget, 50, 4000, base.digest.tokenBudget),
            hintBudget: clampInt(digest.hintBudget, 30, 1000, base.digest.hintBudget),
            hintMaxItems: clampInt(digest.hintMaxItems, 1, 30, base.digest.hintMaxItems),
        },
        impression: {
            enabled: bool(impression.enabled, base.impression.enabled),
            chars: clampInt(impression.chars, 40, 800, base.impression.chars),
            dynamic: bool(impression.dynamic, base.impression.dynamic),
        },
        policy: { enabled: bool(policy.enabled, base.policy.enabled) },
        state: {
            ttlMs: clampInt(stateTtlInput, 60000, 365 * 86400000, base.state.ttlMs),
        },
        procedures: {
            enabled: bool(procedures.enabled, base.procedures.enabled),
            maxItems: clampInt(procedures.maxItems, 1, 30, base.procedures.maxItems),
            tokenBudget: clampInt(procedures.tokenBudget, 50, 4000, base.procedures.tokenBudget),
        },
        rules: {
            enabled: bool(rules.enabled, base.rules.enabled),
            maxItems: clampInt(rules.maxItems, 1, 40, base.rules.maxItems),
            tokenBudget: clampInt(rules.tokenBudget, 50, 4000, base.rules.tokenBudget),
            delta: bool(rules.delta, base.rules.delta),
        },
        autoRecall: {
            enabled: bool(autoRecall.enabled, base.autoRecall.enabled),
            useToolDescription: bool(autoRecall.useToolDescription, base.autoRecall.useToolDescription),
            maxQueryChars: clampInt(autoRecall.maxQueryChars, 40, 500, base.autoRecall.maxQueryChars),
            tags: normalizedTags,
            useMemoryTags: bool(autoRecall.useMemoryTags, base.autoRecall.useMemoryTags),
        },
        turnEnd: { enabled: bool(turnEnd.enabled, base.turnEnd.enabled) },
        graph: {
            enabled: bool(section('graph').enabled, base.graph.enabled),
            weight: clampNumber(section('graph').weight, 0.2, 1.5, base.graph.weight),
        },
        sidebar: { enabled: bool(sidebar.enabled, base.sidebar.enabled) },
        extract: {
            enabled: bool(extract.enabled, base.extract.enabled),
            scope: extract.scope === 'global' || (extract.scope === undefined && base.extract.scope === 'global') ? 'global' : 'project',
            maxItems: clampInt(extract.maxItems, 1, 10, base.extract.maxItems),
            minChars: clampInt(extract.minChars, 100, 5000, base.extract.minChars),
            maxPerDay: clampInt(extract.maxPerDay, 1, 200, base.extract.maxPerDay),
        },
        selfTune: {
            enabled: bool(selfTune.enabled, base.selfTune.enabled),
            intervalHours: clampInt(selfTune.intervalHours, 1, 168, base.selfTune.intervalHours),
            maxChanges: clampInt(selfTune.maxChanges, 1, 10, base.selfTune.maxChanges),
        },
        replay: {
            enabled: bool(replay.enabled, base.replay.enabled),
            intervalHours: clampInt(replay.intervalHours, 1, 168, base.replay.intervalHours),
            maxItems: clampInt(replay.maxItems, 1, 10, base.replay.maxItems),
            batchSize: clampInt(replay.batchSize, 2, 30, base.replay.batchSize),
        },
        induction: {
            enabled: bool(induction.enabled, base.induction.enabled),
            intervalHours: clampInt(induction.intervalHours, 1, 168, base.induction.intervalHours),
            minEpisodes: clampInt(induction.minEpisodes, 2, 10, base.induction.minEpisodes),
            maxItems: clampInt(induction.maxItems, 1, 5, base.induction.maxItems),
        },
    };
}
export function mergeInjectSettings(current                , patch         )                 {
    const p = (patch && typeof patch === 'object' ? patch : {})                           ;
    const merged                          = { ...current };
    for (const key of Object.keys(defaultInjectSettings)                               ) {
        if (p[key] && typeof p[key] === 'object')
            merged[key] = { ...current[key], ...(p[key]                           ) };
    }
    return normalizeInjectSettings(merged, current);
}


//# sourceURL=source/memory-local/src/inject-settings.ts