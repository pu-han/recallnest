import { normalizeInjectTunable } from './tunables.js';

                                 
                     
                 
                        
 
                                 
                     
                 
                        
                       
                         
 
                                     
                     
                  
                     
 
                                 
                     
 
                                
                  
 
                                     
                     
                     
                        
 
                                
                     
                     
                        
                   
 
                                     
                     
                                
                          
                   
                           
 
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
    extract: { enabled: true, scope: 'project', maxItems: 3, minChars: 300, maxPerDay: 20 },
    selfTune: { enabled: true, intervalHours: 24, maxChanges: 5 },
    replay: { enabled: true, intervalHours: 24, maxItems: 3, batchSize: 8 },
    induction: { enabled: true, intervalHours: 24, minEpisodes: 3, maxItems: 2 },
    autoAdjudicate: { conflicts: true, candidates: true, reflections: true, llmArbitration: true, minConfidence: 0.6 },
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
const tunableNumber = (path        , value         , fallback        )         => {
    const normalized = normalizeInjectTunable(path, value, fallback);
    return typeof normalized === 'number' ? normalized : fallback;
};
const tunableBoolean = (path        , value         , fallback         )          => {
    const normalized = normalizeInjectTunable(path, value, fallback);
    return typeof normalized === 'boolean' ? normalized : fallback;
};
const tunableEnum =                   (path        , value         , fallback   )    => {
    const normalized = normalizeInjectTunable(path, value, fallback);
    return typeof normalized === 'string' ? normalized      : fallback;
};
const tunableString = (path        , value         , fallback        )         => {
    const normalized = normalizeInjectTunable(path, value, fallback);
    return typeof normalized === 'string' ? normalized : fallback;
};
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
    const autoAdjudicate = section('autoAdjudicate');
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
            const provider = tunableString('llm.provider', llm.provider, base.llm.provider);
            const model = tunableString('llm.model', llm.model, base.llm.model);
            return {
                mode: llm.mode === 'selected' && provider !== '' && model !== '' ? 'selected' : 'current',
                provider,
                model,
            };
        })(),
        recall: {
            enabled: tunableBoolean('recall.enabled', recall.enabled, base.recall.enabled),
            topK: tunableNumber('recall.topK', recall.topK, base.recall.topK),
            tokenBudget: tunableNumber('recall.tokenBudget', recall.tokenBudget, base.recall.tokenBudget),
        },
        digest: {
            enabled: tunableBoolean('digest.enabled', digest.enabled, base.digest.enabled),
            topK: tunableNumber('digest.topK', digest.topK, base.digest.topK),
            tokenBudget: tunableNumber('digest.tokenBudget', digest.tokenBudget, base.digest.tokenBudget),
            hintBudget: tunableNumber('digest.hintBudget', digest.hintBudget, base.digest.hintBudget),
            hintMaxItems: tunableNumber('digest.hintMaxItems', digest.hintMaxItems, base.digest.hintMaxItems),
        },
        impression: {
            enabled: tunableBoolean('impression.enabled', impression.enabled, base.impression.enabled),
            chars: tunableNumber('impression.chars', impression.chars, base.impression.chars),
            dynamic: tunableBoolean('impression.dynamic', impression.dynamic, base.impression.dynamic),
        },
        policy: { enabled: tunableBoolean('policy.enabled', policy.enabled, base.policy.enabled) },
        state: {
            ttlMs: tunableNumber('state.ttlMs', stateTtlInput, base.state.ttlMs),
        },
        procedures: {
            enabled: tunableBoolean('procedures.enabled', procedures.enabled, base.procedures.enabled),
            maxItems: tunableNumber('procedures.maxItems', procedures.maxItems, base.procedures.maxItems),
            tokenBudget: tunableNumber('procedures.tokenBudget', procedures.tokenBudget, base.procedures.tokenBudget),
        },
        rules: {
            enabled: tunableBoolean('rules.enabled', rules.enabled, base.rules.enabled),
            maxItems: tunableNumber('rules.maxItems', rules.maxItems, base.rules.maxItems),
            tokenBudget: tunableNumber('rules.tokenBudget', rules.tokenBudget, base.rules.tokenBudget),
            delta: tunableBoolean('rules.delta', rules.delta, base.rules.delta),
        },
        autoRecall: {
            enabled: tunableBoolean('autoRecall.enabled', autoRecall.enabled, base.autoRecall.enabled),
            useToolDescription: tunableBoolean('autoRecall.useToolDescription', autoRecall.useToolDescription, base.autoRecall.useToolDescription),
            maxQueryChars: tunableNumber('autoRecall.maxQueryChars', autoRecall.maxQueryChars, base.autoRecall.maxQueryChars),
            tags: normalizedTags,
            useMemoryTags: tunableBoolean('autoRecall.useMemoryTags', autoRecall.useMemoryTags, base.autoRecall.useMemoryTags),
        },
        turnEnd: { enabled: tunableBoolean('turnEnd.enabled', turnEnd.enabled, base.turnEnd.enabled) },
        graph: {
            enabled: tunableBoolean('graph.enabled', section('graph').enabled, base.graph.enabled),
            weight: tunableNumber('graph.weight', section('graph').weight, base.graph.weight),
        },
        sidebar: { enabled: tunableBoolean('sidebar.enabled', sidebar.enabled, base.sidebar.enabled) },
        extract: {
            enabled: tunableBoolean('extract.enabled', extract.enabled, base.extract.enabled),
            scope: tunableEnum('extract.scope', extract.scope, base.extract.scope === 'global' ? 'global' : 'project'),
            maxItems: tunableNumber('extract.maxItems', extract.maxItems, base.extract.maxItems),
            minChars: tunableNumber('extract.minChars', extract.minChars, base.extract.minChars),
            maxPerDay: tunableNumber('extract.maxPerDay', extract.maxPerDay, base.extract.maxPerDay),
        },
        selfTune: {
            enabled: tunableBoolean('selfTune.enabled', selfTune.enabled, base.selfTune.enabled),
            intervalHours: tunableNumber('selfTune.intervalHours', selfTune.intervalHours, base.selfTune.intervalHours),
            maxChanges: tunableNumber('selfTune.maxChanges', selfTune.maxChanges, base.selfTune.maxChanges),
        },
        replay: {
            enabled: tunableBoolean('replay.enabled', replay.enabled, base.replay.enabled),
            intervalHours: tunableNumber('replay.intervalHours', replay.intervalHours, base.replay.intervalHours),
            maxItems: tunableNumber('replay.maxItems', replay.maxItems, base.replay.maxItems),
            batchSize: tunableNumber('replay.batchSize', replay.batchSize, base.replay.batchSize),
        },
        induction: {
            enabled: tunableBoolean('induction.enabled', induction.enabled, base.induction.enabled),
            intervalHours: tunableNumber('induction.intervalHours', induction.intervalHours, base.induction.intervalHours),
            minEpisodes: tunableNumber('induction.minEpisodes', induction.minEpisodes, base.induction.minEpisodes),
            maxItems: tunableNumber('induction.maxItems', induction.maxItems, base.induction.maxItems),
        },
        autoAdjudicate: {
            conflicts: tunableBoolean('autoAdjudicate.conflicts', autoAdjudicate.conflicts, base.autoAdjudicate.conflicts),
            candidates: tunableBoolean('autoAdjudicate.candidates', autoAdjudicate.candidates, base.autoAdjudicate.candidates),
            reflections: tunableBoolean('autoAdjudicate.reflections', autoAdjudicate.reflections, base.autoAdjudicate.reflections),
            llmArbitration: tunableBoolean('autoAdjudicate.llmArbitration', autoAdjudicate.llmArbitration, base.autoAdjudicate.llmArbitration),
            minConfidence: tunableNumber('autoAdjudicate.minConfidence', autoAdjudicate.minConfidence, base.autoAdjudicate.minConfidence),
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