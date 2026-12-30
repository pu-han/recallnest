/** 记忆来源可信度：冲突裁决与实体分析共用同一张表。 */
export const SOURCE_CREDIBILITY                                   = {
    user: 1,
    explicit: 1,
    manual: 1,
    tool: 0.9,
    consolidation: 0.8,
    agent: 0.7,
    subagent: 0.65,
    auto: 0.5,
    import: 0.4,
};
export const DEFAULT_SOURCE_CREDIBILITY = 0.6;

export function credibilityOf(origin         )         {
    if (typeof origin === 'string' && SOURCE_CREDIBILITY[origin] !== undefined)
        return SOURCE_CREDIBILITY[origin] ;
    return DEFAULT_SOURCE_CREDIBILITY;
}


//# sourceURL=source/memory-local/src/source-credibility.ts