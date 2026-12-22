                                             
                                                        
                                                     
                                                  
                                
             
                 
                        
                     
                        
     
              
                 
                                             
  

                              
                 
                        
                      
                  
                  
                         
                 
                 
                      
                               
                                  
                       
                          
 

const injectNumber = (
    path        ,
    label        ,
    group        ,
    min        ,
    max        ,
    extra                       = {},
)              => ({
    path, scope: 'inject', kind: 'number', label, group, min, max, aiTunable: true, ...extra,
});
const injectBoolean = (
    path        ,
    label        ,
    group        ,
    extra                       = {},
)              => ({
    path, scope: 'inject', kind: 'boolean', label, group, aiTunable: true, ...extra,
});
const coreNumber = (
    path        ,
    label        ,
    group        ,
    min        ,
    max        ,
    extra                       = {},
)              => ({
    path, scope: 'core', kind: 'number', label, group, min, max, aiTunable: true, ...extra,
});
const coreBoolean = (
    path        ,
    label        ,
    group        ,
    extra                       = {},
)              => ({
    path, scope: 'core', kind: 'boolean', label, group, aiTunable: true, ...extra,
});
const coreEnum = (
    path        ,
    label        ,
    group        ,
    values                   ,
    extra                       = {},
)              => ({
    path, scope: 'core', kind: 'enum', label, group, values, aiTunable: true, ...extra,
});

const selfTuneDenied                       = {
    aiTunable: false,
    aiDenyReason: '禁止自动调参修改自身控制器配置（防递归）',
};
const routeDenied                       = {
    aiTunable: false,
    aiDenyReason: '模型路由属于人工选择，不参与自动调参',
};

export const INJECT_TUNABLE_SPECS                         = [
    { path: 'llm.mode', scope: 'inject', kind: 'enum', label: 'LLM 路由模式', group: 'LLM 模型选择', values: ['current', 'selected'], ...routeDenied, aiTunable: false },
    injectBoolean('recall.enabled', '启用记忆召回', '召回'),
    injectNumber('recall.topK', '每次召回条数', '召回', 1, 20, { integer: true }),
    injectNumber('recall.tokenBudget', '召回 token 预算', '召回', 50, 4000, { integer: true }),
    injectBoolean('digest.enabled', '启用会话摘要', '摘要'),
    injectNumber('digest.topK', '摘要最多条数', '摘要', 1, 30, { integer: true }),
    injectNumber('digest.tokenBudget', '摘要 token 预算', '摘要', 50, 4000, { integer: true }),
    injectNumber('digest.hintBudget', '标签索引 token 预算', '摘要', 30, 1000, { integer: true }),
    injectNumber('digest.hintMaxItems', '标签索引条数', '摘要', 1, 30, { integer: true }),
    injectBoolean('impression.enabled', '启用印象形态', '印象'),
    injectNumber('impression.chars', '每条印象字数', '印象', 40, 800, { integer: true }),
    injectBoolean('impression.dynamic', '印象动态生成', '印象'),
    injectBoolean('policy.enabled', '启用记忆使用策略', '策略'),
    injectNumber('state.ttlMs', 'state 默认有效期(毫秒)', '记忆类型', 60000, 365 * 86400000, { integer: true }),
    injectBoolean('procedures.enabled', '启用流程类记忆', '流程'),
    injectNumber('procedures.maxItems', '流程注入条数', '流程', 1, 30, { integer: true }),
    injectNumber('procedures.tokenBudget', '流程 token 预算', '流程', 50, 4000, { integer: true }),
    injectBoolean('rules.enabled', '启用硬性规则', '规则'),
    injectNumber('rules.maxItems', '规则注入条数', '规则', 1, 40, { integer: true }),
    injectNumber('rules.tokenBudget', '规则 token 预算', '规则', 50, 4000, { integer: true }),
    injectBoolean('rules.delta', '规则增量注入', '规则'),
    injectBoolean('autoRecall.enabled', '启用自动召回', '自动召回'),
    injectBoolean('autoRecall.useToolDescription', '用工具描述触发召回', '自动召回'),
    injectNumber('autoRecall.maxQueryChars', '自动召回查询长度', '自动召回', 40, 500, { integer: true }),
    injectBoolean('autoRecall.useMemoryTags', '并入记忆标签触发召回', '自动召回'),
    injectBoolean('turnEnd.enabled', '启用轮末提醒', '轮末'),
    injectBoolean('sidebar.enabled', '启用侧栏入口', '界面'),
    injectBoolean('graph.enabled', '启用图增强', '图增强'),
    injectNumber('graph.weight', '图通道融合权重', '图增强', 0.2, 1.5),
    injectBoolean('extract.enabled', '启用 LLM 自动抽取', 'LLM 自动抽取', { requires: 'llm' }),
    { path: 'extract.scope', scope: 'inject', kind: 'enum', label: '自动抽取作用域', group: 'LLM 自动抽取', values: ['project', 'global'], aiTunable: false, aiDenyReason: '作用域改变数据落点，不参与自动调参' },
    injectNumber('extract.maxItems', '每轮最多候选数', 'LLM 自动抽取', 1, 10, { integer: true, requires: 'llm' }),
    injectNumber('extract.minChars', '触发抽取的最小字数', 'LLM 自动抽取', 100, 5000, { integer: true, requires: 'llm' }),
    injectNumber('extract.maxPerDay', '每日抽取调用上限', 'LLM 自动抽取', 1, 200, { integer: true, requires: 'llm' }),
    injectBoolean('selfTune.enabled', '启用 LLM 自动调参', 'LLM 自动调参', { requires: 'llm', ...selfTuneDenied }),
    injectNumber('selfTune.intervalHours', '自动调参间隔(小时)', 'LLM 自动调参', 1, 168, { integer: true, requires: 'llm', ...selfTuneDenied }),
    injectNumber('selfTune.maxChanges', '每次最多调整项', 'LLM 自动调参', 1, 10, { integer: true, requires: 'llm', ...selfTuneDenied }),
    injectBoolean('replay.enabled', '启用 LLM 回放巩固', 'LLM 回放', { requires: 'llm' }),
    injectNumber('replay.intervalHours', '回放间隔(小时)', 'LLM 回放', 1, 168, { integer: true, requires: 'llm' }),
    injectNumber('replay.maxItems', '每次最多候选', 'LLM 回放', 1, 10, { integer: true, requires: 'llm' }),
    injectNumber('replay.batchSize', '回放取样条数', 'LLM 回放', 2, 30, { integer: true, requires: 'llm' }),
    injectBoolean('induction.enabled', '启用 LLM 归纳', 'LLM 归纳', { requires: 'llm' }),
    injectNumber('induction.intervalHours', '归纳间隔(小时)', 'LLM 归纳', 1, 168, { integer: true, requires: 'llm' }),
    injectNumber('induction.minEpisodes', '最少重复次数', 'LLM 归纳', 2, 10, { integer: true, requires: 'llm' }),
    injectNumber('induction.maxItems', '每次最多候选', 'LLM 归纳', 1, 5, { integer: true, requires: 'llm' }),
];

export const CORE_TUNABLE_SPECS                         = [
    coreNumber('core.topK', '检索 topK', '检索', 1, 50, { integer: true }),
    coreNumber('core.recallN', '候选召回数量', '检索', 5, 100, { integer: true }),
    coreNumber('core.globalThreshold', 'global 召回阈值', '检索', 0, 1),
    coreNumber('core.projectThreshold', 'project 召回阈值', '检索', 0, 1),
    coreNumber('core.halfLifeDays', '时间衰减半衰期(天)', '检索', 0.5, 365),
    coreNumber('core.semanticLayerBoost', '语义层增益', '检索打分', 0, 0.2, { requires: 'vector' }),
    coreBoolean('core.typedScoring', '类型感知打分', '检索打分'),
    coreBoolean('core.strengthRanking', '强度排序', '检索打分'),
    coreBoolean('core.temporalWeighting', '时间加权', '检索打分'),
    coreNumber('core.shaping.floor', '分数下限', '检索打分', 0, 1),
    coreNumber('core.shaping.dedupeThreshold', '去重阈值', '检索打分', 0, 1),
    coreBoolean('core.shaping.mmr', 'MMR 多样性', '检索打分'),
    coreNumber('core.shaping.mmrLambda', 'MMR lambda', '检索打分', 0, 1),
    coreBoolean('core.shaping.activationField', '激活场排序', '检索打分'),
    coreBoolean('core.dualProcess.enabled', '双过程快路径', '双过程', { requires: 'vector' }),
    coreNumber('core.dualProcess.minCoverage', '快路径最低覆盖', '双过程', 0.5, 1, { requires: 'vector' }),
    coreNumber('core.dualProcess.minCandidates', '快路径最少候选', '双过程', 1, 10, { integer: true, requires: 'vector' }),
    coreBoolean('core.dualProcess.adaptive', '快路径自适应', '双过程', { requires: 'vector' }),
    coreBoolean('core.lexicalPrf.enabled', '词法 PRF', '词法检索'),
    coreNumber('core.lexicalPrf.maxTerms', 'PRF 最多扩展词', '词法检索', 1, 8, { integer: true }),
    coreNumber('core.lexicalPrf.maxDfRatio', 'PRF 最大文档频率比', '词法检索', 0, 1),
    coreNumber('core.lexicalPrf.maxDf', 'PRF 最大文档频率', '词法检索', 1, 50, { integer: true }),
    coreNumber('core.lexicalPrf.weight', 'PRF 权重', '词法检索', 0, 1),
    coreNumber('core.lexicalPrf.maxCandidates', 'PRF 扩展候选数', '词法检索', 1, 10, { integer: true }),
    coreBoolean('core.graphExpansion.enabled', '图扩展', '图扩展'),
    coreNumber('core.graphExpansion.maxPerCommunity', '每个社区最多扩展', '图扩展', 1, 10, { integer: true }),
    coreNumber('core.graphExpansion.seedCount', '图扩展种子数', '图扩展', 1, 20, { integer: true }),
    coreNumber('core.graphExpansion.limit', '图扩展上限', '图扩展', 1, 30, { integer: true }),
    coreNumber('core.graphExpansion.alpha', '图扩散 alpha', '图扩展', 0, 1),
    coreNumber('core.graphExpansion.iterations', '图扩散迭代次数', '图扩展', 1, 100, { integer: true }),
    coreNumber('core.graphExpansion.minRelative', '图扩展最小相对分', '图扩展', 0, 1),
    coreNumber('core.graphExpansion.minRecords', '图扩展最少记录', '图扩展', 1, 50, { integer: true }),
    coreNumber('core.graphExpansion.weight', '图扩展权重', '图扩展', 0, 1),
    coreBoolean('core.cognitive.mergeEnabled', '认知合并', '认知'),
    coreNumber('core.cognitive.mergeThreshold', '合并阈值', '认知', 0, 1),
    coreBoolean('core.cognitive.conflictEnabled', '冲突检测', '认知'),
    coreNumber('core.cognitive.conflictMinSimilarity', '冲突最小相似度', '认知', 0, 1),
    coreEnum('core.cognitive.conflictInvalidation', '冲突失效策略', '认知', ['aggressive', 'balanced', 'conservative']),
    coreNumber('core.cognitive.dormantAfterDays', '休眠天数', '认知', 1, 365, { integer: true }),
    coreNumber('core.cognitive.dormantMaxImportance', '休眠最大重要度', '认知', 0, 1),
    coreNumber('core.cognitive.tombstoneDays', '墓碑保留天数', '认知', 1, 365, { integer: true }),
    coreBoolean('core.cognitive.consolidationEnabled', '记忆巩固', '认知'),
    coreNumber('core.cognitive.consolidationThreshold', '巩固阈值', '认知', 0, 1),
    coreNumber('core.cognitive.consolidationMaxClusters', '巩固最大簇数', '认知', 1, 10, { integer: true }),
    coreBoolean('core.cognitive.consolidationLexicalFallback', '巩固词法回退', '认知'),
    coreNumber('core.cognitive.consolidationLexicalThreshold', '巩固词法阈值', '认知', 0, 1),
    coreBoolean('core.cognitive.arbiterEnabled', '认知仲裁器', '认知'),
    coreBoolean('core.cognitive.arbiterShadow', '仲裁器影子模式', '认知'),
    coreNumber('core.cognitive.arbiterNoopThreshold', '仲裁 noop 阈值', '认知', 0, 1),
    coreNumber('core.cognitive.arbiterUpdateThreshold', '仲裁 update 阈值', '认知', 0, 1),
    coreNumber('core.cognitive.arbiterNoveltyFloor', '仲裁新颖度下限', '认知', 0, 1),
    coreBoolean('core.cognitive.arbiterSameKindOnly', '仲裁仅同类型', '认知'),
    coreNumber('core.cognitive.arbiterMaxCandidates', '仲裁最大候选数', '认知', 1, 500, { integer: true }),
    coreBoolean('core.cognitive.hierarchy.enabled', '层级摘要', '认知'),
    coreNumber('core.cognitive.hierarchy.minEpisodesPerDay', '每日最少 episode', '认知', 1, 20, { integer: true }),
    coreNumber('core.cognitive.hierarchy.minDaysPerTopic', '主题最少天数', '认知', 1, 30, { integer: true }),
    coreNumber('core.cognitive.hierarchy.minTopicsPerGlobal', '全局最少主题数', '认知', 1, 20, { integer: true }),
    coreNumber('core.cognitive.hierarchy.maxChars', '摘要最大字数', '认知', 100, 2000, { integer: true }),
    coreNumber('core.cognitive.hierarchy.maxDays', '摘要最多天数', '认知', 1, 365, { integer: true }),
];

export const TUNE_REGISTRY                         = [...INJECT_TUNABLE_SPECS, ...CORE_TUNABLE_SPECS];
const BY_PATH = new Map(TUNE_REGISTRY.map((spec) => [spec.path, spec]));

export function getTunableSpec(path        )                          {
    return BY_PATH.get(path);
}

export function validateTunableValue(spec             , value         )                           {
    if (spec.kind === 'boolean')
        return typeof value === 'boolean' ? value : undefined;
    if (spec.kind === 'enum')
        return typeof value === 'string' && spec.values?.includes(value) ? value : undefined;
    if (typeof value !== 'number' || !Number.isFinite(value))
        return undefined;
    const clamped = Math.min(spec.max ?? value, Math.max(spec.min ?? value, value));
    return spec.integer === true ? Math.round(clamped) : clamped;
}

export function normalizeInjectTunable(path        , raw         , fallback                           )                            {
    const spec = getTunableSpec(path);
    if (spec === undefined)
        return fallback;
    if (spec.kind === 'boolean')
        return typeof raw === 'boolean' ? raw : fallback;
    if (spec.kind === 'enum')
        return typeof raw === 'string' && spec.values?.includes(raw) ? raw : fallback;
    const number = typeof raw === 'number'
        ? raw
        : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : Number.NaN;
    if (!Number.isFinite(number))
        return fallback;
    const clamped = Math.min(spec.max ?? number, Math.max(spec.min ?? number, number));
    return spec.integer === true ? Math.round(clamped) : clamped;
}

export function getAtPath(root         , path        )          {
    let current          = root;
    for (const segment of path.split('.')) {
        if (current === null || typeof current !== 'object')
            return undefined;
        current = (current                           )[segment];
    }
    return current;
}

export function setAtPath(root                         , path        , value              )          {
    const segments = path.split('.');
    if (segments.length === 0)
        return false;
    let current                          = root;
    for (const segment of segments.slice(0, -1)) {
        const next = current[segment];
        if (next === null || typeof next !== 'object' || Array.isArray(next))
            return false;
        current = next                           ;
    }
    const leaf = segments.at(-1);
    if (leaf === undefined || !(leaf in current))
        return false;
    current[leaf] = value;
    return true;
}

export const CORE_TUNING_FILE = 'core-tuning.json';


//# sourceURL=source/memory-local/src/tunables.ts