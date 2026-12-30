import { extractEntities, entityNodeId } from '../analysis/entities.js';
import { typeOf } from './memory-type.js';

                                  
                
                   
                  
                     
                             
                       
                       
                         
                        
                           
 

                                
                  
                          
                    
                   
                       
                        
                                                         
                             
                                         
                          
 

                               
                         
                      
                     
                 
                                                                    
                                      
 

export const HIERARCHY_SUMMARY_TAGS                      = new Set(['daily', 'topic', 'global']);
export function isHierarchySummary(record                              )          {
    return (record.tags ?? []).some((tag) => HIERARCHY_SUMMARY_TAGS.has(String(tag).toLowerCase()));
}
export function dailyHierarchyKey(scope        , day        )         {
    return `daily:${scope}:${day}`;
}
export function topicHierarchyKey(scope        , label        )         {
    return `topic:${scope}:${label.trim().toLowerCase()}`;
}
export function globalHierarchyKey(scope        )         {
    return `global:${scope}`;
}
/** 新摘要带显式 hierarchyKey；旧数据按内容回退推导，迁移时自动补键。 */
export function deriveHierarchyKey(record   
                   
                             
                     
                           
 )                     {
    if (typeof record.hierarchyKey === 'string' && record.hierarchyKey !== '')
        return record.hierarchyKey;
    if (record.scope === undefined)
        return undefined;
    const tags = new Set((record.tags ?? []).map((tag) => String(tag).toLowerCase()));
    if (tags.has('daily')) {
        const day = (record.content ?? '').slice(0, 10);
        return /^\d{4}-\d{2}-\d{2}$/.test(day) ? dailyHierarchyKey(record.scope, day) : undefined;
    }
    if (tags.has('global'))
        return globalHierarchyKey(record.scope);
    if (tags.has('topic')) {
        const match = /^主题 · (.+?)：覆盖 \d+ 天/u.exec(record.content ?? '');
        return match === null ? undefined : topicHierarchyKey(record.scope, match[1] );
    }
    return undefined;
}

/** 收集成员里出现的敏感标签（小写归一），供摘要产物继承，避免加密标签在摘要层丢失。 */
function inheritedTags(records                                        , sensitiveTags                               )           {
    if (sensitiveTags === undefined || sensitiveTags.length === 0)
        return [];
    const wanted = new Set(sensitiveTags.map((tag) => String(tag).toLowerCase()));
    const out = new Set        ();
    for (const record of records) {
        for (const tag of record.tags ?? []) {
            const lower = String(tag).toLowerCase();
            if (wanted.has(lower))
                out.add(lower);
        }
    }
    return [...out];
}

const DAY_MS = 86400000;

export function dayKeyOf(ts        )         {
    return new Date(ts).toISOString().slice(0, 10);
}

function sentences(content        )           {
    return content
        .split(/[\n。！？!?；;]+/u)
        .map((part) => part.trim())
        .filter((part) => part.length >= 4);
}

function summarize(contents                   , maxChars        )         {
    const seen = new Set        ();
    const picked           = [];
    for (const content of contents) {
        for (const sentence of sentences(content)) {
            const key = sentence.toLowerCase();
            if (seen.has(key))
                continue;
            seen.add(key);
            picked.push(sentence);
            if (picked.join('；').length >= maxChars)
                break;
        }
        if (picked.join('；').length >= maxChars)
            break;
    }
    const text = picked.join('；');
    return text.length <= maxChars ? text : `${text.slice(0, Math.max(0, maxChars - 1))}…`;
}

/** 把同 scope、同一天的 episodic 记录压成当日摘要；不足 minEpisodes 不生成。 */
export function planDailySummaries(records                           , options               = {})                  {
    const minEpisodes = Math.max(2, options.minEpisodes ?? 3);
    const maxChars = Math.max(80, options.maxChars ?? 400);
    const now = options.now ?? Date.now();
    const maxDays = Math.max(1, options.maxDays ?? 30);
    const cutoff = now - maxDays * DAY_MS;
    const groups = new Map                                                                    ();
    for (const record of records) {
        if (record.scope === undefined || record.id === undefined || record.createdAt === undefined)
            continue;
        const eventAt = typeof record.validFrom === 'number' && Number.isFinite(record.validFrom) ? record.validFrom : record.createdAt;
        if (eventAt < cutoff)
            continue;
        if (typeOf(record) !== 'episodic')
            continue;
        const tags = (record.tags ?? []).map((tag) => String(tag).toLowerCase());
        if (tags.includes('daily') || tags.includes('topic') || tags.includes('global'))
            continue;
        const day = dayKeyOf(eventAt);
        const key = `${record.scope}\u0000${day}`;
        const group = groups.get(key) ?? { scope: record.scope, day, records: [] };
        group.records.push(record);
        groups.set(key, group);
    }
    const plans                  = [];
    for (const group of groups.values()) {
        if (group.records.length < minEpisodes)
            continue;
        const body = summarize(group.records.map((record) => record.content ?? ''), maxChars);
        if (body === '')
            continue;
        plans.push({
            scope: group.scope,
            kind: 'note',
            content: `${group.day} · ${body}`,
            tags: ['daily', ...inheritedTags(group.records, options.sensitiveTags)],
            importance: Math.min(1, Math.max(0.5, ...group.records.map((record) => record.importance ?? 0.5))),
            sourceIds: group.records.map((record) => record.id ),
            hierarchyKey: dailyHierarchyKey(group.scope, group.day),
        });
    }
    plans.sort((a, b) => a.scope.localeCompare(b.scope) || a.content.localeCompare(b.content));
    return plans;
}

/** 主题摘要之上再压一层全局摘要，形成日 → 主题 → 全局的树状层级。 */
export function planGlobalSummaries(topics                          , options                                                                                = {})                  {
    const minTopics = Math.max(2, options.minTopics ?? 2);
    const maxChars = Math.max(120, options.maxChars ?? 400);
    const groups = new Map                                                                        ();
    for (const [index, plan] of topics.entries()) {
        const group = groups.get(plan.scope) ?? { scope: plan.scope, entries: [], indexes: [] };
        group.entries.push(plan);
        group.indexes.push(index);
        groups.set(plan.scope, group);
    }
    const plans                  = [];
    for (const group of groups.values()) {
        if (group.entries.length < minTopics)
            continue;
        const body = summarize(group.entries.map((entry) => entry.content), maxChars);
        if (body === '')
            continue;
        plans.push({
            scope: group.scope,
            kind: 'fact',
            content: `全局 · 覆盖 ${group.entries.length} 个主题 —— ${body}`,
            tags: ['global', 'raptor', 'consolidated', ...inheritedTags(group.entries, options.sensitiveTags)],
            importance: Math.min(1, Math.max(0.7, ...group.entries.map((entry) => entry.importance))),
            sourceIds: [],
            sourceIndexes: [...new Set(group.indexes)].sort((a, b) => a - b),
            hierarchyKey: globalHierarchyKey(group.scope),
        });
    }
    plans.sort((a, b) => a.scope.localeCompare(b.scope) || a.content.localeCompare(b.content));
    return plans;
}

/** 把跨天出现的同一实体聚成主题摘要；不足 minDays 不生成。 */
export function planTopicSummaries(daily                          , options                                                                             = {})                  {
    const minDays = Math.max(2, options.minDays ?? 2);
    const maxChars = Math.max(120, options.maxChars ?? 400);
    const groups = new Map                                                                                                                          ();
    for (const [index, plan] of daily.entries()) {
        for (const entity of extractEntities(plan.content)) {
            if (entity.type !== 'tool' && entity.type !== 'identifier' && entity.type !== 'tag')
                continue;
            const key = `${plan.scope}\u0000${entityNodeId(entity.type, entity.normalized)}`;
            const group = groups.get(key) ?? { scope: plan.scope, entity: entity.normalized, label: entity.label, entries: [], indexes: [], days: new Set() };
            group.entries.push(plan);
            group.indexes.push(index);
            const day = plan.content.slice(0, 10);
            group.days.add(day);
            groups.set(key, group);
        }
    }
    const plans                  = [];
    for (const group of groups.values()) {
        if (group.days.size < minDays)
            continue;
        const body = summarize(group.entries.map((entry) => entry.content.replace(/^\d{4}-\d{2}-\d{2} · /u, '')), maxChars);
        if (body === '')
            continue;
        plans.push({
            scope: group.scope,
            kind: 'fact',
            content: `主题 · ${group.label}：覆盖 ${group.days.size} 天 —— ${body}`,
            tags: ['topic', 'consolidated', ...inheritedTags(group.entries, options.sensitiveTags)],
            importance: Math.min(1, Math.max(0.6, ...group.entries.map((entry) => entry.importance))),
            sourceIds: [],
            sourceIndexes: [...new Set(group.indexes)].sort((a, b) => a - b),
            hierarchyKey: topicHierarchyKey(group.scope, group.label),
        });
    }
    plans.sort((a, b) => a.scope.localeCompare(b.scope) || a.content.localeCompare(b.content));
    return plans;
}


//# sourceURL=source/memory-local/src/cognitive/hierarchy.ts