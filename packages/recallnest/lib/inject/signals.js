                                                                                                        
                                                                                                                        
                                 
                
                         
                  
                  
                  
                                
                 
                    
                    
 
                                    
                             
                         
                                 
                           
                    
 
                                 
                         
                           
                    
 
const DEFAULT_MAX_QUERY = 240;
const RELEASE_TAGS = new Set(['release', 'publish', 'push', '发布', '推送']);
const DEPLOY_TAGS = new Set([
    'deploy', 'deployment', 'rollback', 'restore', 'backup',
    'database', 'migration', 'migrate', 'schema', 'production', 'prod',
    '部署', '回滚', '恢复', '备份', '数据库', '迁移', '生产',
]);
const SPECIFIC_TAGS = new Set([
    'database', 'migration', 'migrate', 'schema', 'credentials', 'credential',
    'auth', 'token', 'secret', 'permission', 'security', 'destructive', 'drop', 'truncate',
    '数据库', '迁移', '凭据', '认证', '权限', '安全', '删除', '清空',
]);
function truncate(value        , max                    )         {
    const limit = Math.max(20, max ?? DEFAULT_MAX_QUERY);
    return value.replace(/\s+/g, ' ').trim().slice(0, limit);
}
const TAG_ALIASES                                    = {
    release: ['发布'],
    publish: ['发布', '推送'],
    deploy: ['部署'],
    deployment: ['部署'],
    database: ['数据库'],
    migration: ['迁移'],
    migrate: ['迁移'],
    schema: ['结构', '迁移'],
    credentials: ['凭据'],
    credential: ['凭据'],
    auth: ['认证'],
    permission: ['权限'],
    security: ['安全'],
    destructive: ['删除', '清空'],
    delete: ['删除'],
    drop: ['删除'],
    truncate: ['清空'],
    backup: ['备份'],
    restore: ['恢复'],
    rollback: ['回滚'],
    install: ['安装'],
    upgrade: ['升级'],
    production: ['生产'],
    server: ['服务器'],
    network: ['网络'],
};
function aliasesFor(tag        )           {
    const needle = tag.trim().toLowerCase();
    const out = new Set        ([needle]);
    for (const alias of TAG_ALIASES[needle] ?? [])
        out.add(alias.toLowerCase());
    for (const [key, aliases] of Object.entries(TAG_ALIASES)) {
        if (aliases.some((alias) => alias.toLowerCase() === needle))
            out.add(key);
    }
    return [...out];
}
export function textHasTag(text        , tag        )          {
    const haystack = text.toLowerCase();
    for (const needle of aliasesFor(tag)) {
        if (needle === '')
            continue;
        if (/^[a-z0-9][a-z0-9_-]*$/.test(needle)) {
            const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (new RegExp(`(^|[^a-z0-9_])${escaped}s?(?=$|[^a-z0-9_])`).test(haystack))
                return true;
        }
        else if (haystack.includes(needle)) {
            return true;
        }
    }
    return false;
}
export function matchedTag(text        , tag        )                     {
    const haystack = text.toLowerCase();
    for (const needle of aliasesFor(tag)) {
        if (needle === '')
            continue;
        if (/^[a-z0-9][a-z0-9_-]*$/.test(needle)) {
            const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (new RegExp(`(^|[^a-z0-9_])${escaped}s?(?=$|[^a-z0-9_])`).test(haystack))
                return needle;
        }
        else if (haystack.includes(needle)) {
            return needle;
        }
    }
    return undefined;
}
export function toolCallDescription(argumentsText         )                     {
    let value          = argumentsText;
    if (typeof argumentsText === 'string') {
        const text = argumentsText.trim();
        if (text === '')
            return undefined;
        try {
            value = JSON.parse(text);
        }
        catch {
            return undefined;
        }
    }
    if (!value || typeof value !== 'object')
        return undefined;
    const description = (value     
                              
     ).description;
    if (typeof description !== 'string')
        return undefined;
    const trimmed = description.replace(/\s+/g, ' ').trim();
    return trimmed === '' ? undefined : trimmed;
}
function hashKey(value        )         {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
        hash ^= value.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
}
export function detectPhase(text                    )         {
    const value = String(text ?? '').toLowerCase();
    if (/(?:npm|pnpm|yarn)\s+(?:publish|stage)|git\s+push|\brelease\b|\bpublish\b|发布|推送/.test(value))
        return 'release';
    if (/(?:deploy|rollout|kubectl|terraform\s+apply|部署)/.test(value))
        return 'deploy';
    if (/(?:implement|refactor|fix|add)\b|开发|实现|修复|新增|重构|添加/.test(value))
        return 'development';
    return 'unknown';
}
function phaseForTag(tag        , fallback        )         {
    const value = tag.toLowerCase();
    if (RELEASE_TAGS.has(value))
        return 'release';
    if (DEPLOY_TAGS.has(value))
        return 'deploy';
    return fallback;
}
function tagPriority(tag        )         {
    const value = tag.toLowerCase();
    if (RELEASE_TAGS.has(value))
        return 4;
    if (SPECIFIC_TAGS.has(value))
        return 3;
    if (DEPLOY_TAGS.has(value))
        return 2;
    return 1;
}
export function highRiskSignal(tool        , argumentsText        , options                    = {})                             {
    const tags = options.tags ?? [];
    const description = options.useToolDescription === false ? undefined : options.description;
    const haystack = `${tool} ${description ?? ''} ${argumentsText}`;
    const ordered = [...tags]
        .map((tag, index) => ({ tag, index, priority: tagPriority(tag) }))
        .sort((a, b) => b.priority - a.priority || a.index - b.index);
    for (const { tag } of ordered) {
        if (!textHasTag(haystack, tag))
            continue;
        return {
            key: `auto-tag:${tag.toLowerCase()}`,
            reason: 'before_high_risk_tool',
            query: truncate(description ?? tag, options.maxQueryChars),
            phase: phaseForTag(tag, 'unknown'),
            tool,
            tag,
            source: 'tool',
            ...(options.callId !== undefined ? { callId: options.callId } : {}),
        };
    }
    return undefined;
}
export function textTagSignal(text        , options                       
                    
  = {})                             {
    const tags = options.tags ?? [];
    const body = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (body === '')
        return undefined;
    const ordered = [...tags]
        .map((tag, index) => ({ tag, index, priority: tagPriority(tag) }))
        .sort((a, b) => b.priority - a.priority || a.index - b.index);
    for (const { tag } of ordered) {
        const hit = matchedTag(body, tag);
        if (hit === undefined)
            continue;
        const lower = body.toLowerCase();
        const at = lower.indexOf(hit);
        const start = Math.max(0, at - 80);
        const snippet = body.slice(start, Math.min(body.length, at + hit.length + 120));
        const source = options.source ?? 'text';
        return {
            key: `text-tag:${source}:${tag.toLowerCase()}`,
            reason: 'text_tag_match',
            query: truncate(`${tag} ${snippet}`, options.maxQueryChars),
            phase: phaseForTag(tag, 'unknown'),
            tag,
            source,
        };
    }
    return undefined;
}
export function visibleTextContent(content         )         {
    if (!Array.isArray(content))
        return '';
    return content
        .filter((block) => block && typeof block === 'object'
        && (block     
                           
         ).type === 'text'
        && typeof (block     
                           
         ).text === 'string')
        .map((block) => (block     
                     
     ).text)
        .join('\n')
        .trim();
}
export function assistantVisibleText(event         )                     {
    const data = (event     
                                       
                 )?.data;
    const message = data?.message     
                          
                 ;
    const text = visibleTextContent(message?.content);
    return text === '' ? undefined : text;
}
export function todoText(event         )                     {
    const data = (event     
                                       
                 )?.data;
    const todos = data?.todos;
    if (!Array.isArray(todos))
        return undefined;
    const text = todos
        .map((todo) => (todo && typeof todo === 'object' ? (todo     
                          
     ).content : undefined))
        .filter((content)                    => typeof content === 'string' && content.trim() !== '')
        .join('\n')
        .trim();
    return text === '' ? undefined : text;
}
export function commandText(event         )                     {
    const data = (event     
                                       
                 )?.data;
    const name = typeof data?.name === 'string' ? data.name : '';
    const args = typeof data?.args === 'string' ? data.args : '';
    const text = `${name} ${args}`.trim();
    return text === '' ? undefined : text;
}
export function goalText(event         )                     {
    const data = (event     
                                       
                 )?.data;
    const goal = data?.goal                                       ;
    if (!goal || typeof goal !== 'object')
        return undefined;
    const values = [goal.objective, goal.title, goal.description]
        .filter((value)                  => typeof value === 'string' && value.trim() !== '');
    return values.length > 0 ? values.join('\n') : undefined;
}
export function failureSignal(tool                    , code                    , message                    , options                 = {})                 {
    const haystack = `${code ?? ''} ${message ?? ''}`.toLowerCase();
    let errorClass                 = 'TOOL_FAILED';
    let fallbackQuery = `failure diagnostics ${tool ?? 'tool'}`;
    let phase = 'unknown';
    if (/credential|missing.*token|no.*token|unauthori[sz]ed|\be401\b|\bhttp\s*401\b|\b401\s+(?:unauthorized|unauthorised)\b|auth(?:entication)?\s+required/.test(haystack)) {
        errorClass = 'MISSING_CREDENTIAL';
        fallbackQuery = 'credentials npm publish devcred token missing';
        phase = 'release';
    }
    else if (/permission|denied|forbidden|\be403\b|\bhttp\s*403\b|\b403\s+forbidden\b|eacces|eperm/.test(haystack)) {
        errorClass = 'PERMISSION_DENIED';
        fallbackQuery = 'permission denied sandbox approval credentials';
    }
    else if (/timeout|timed\s*out|etimedout/.test(haystack)) {
        errorClass = 'TIMEOUT';
        fallbackQuery = 'timeout retry long running command';
    }
    else if (/abort|cancel|interrupt/.test(haystack)) {
        errorClass = 'ABORTED_UNKNOWN';
        fallbackQuery = 'aborted command diagnosis retry';
    }
    const description = options.description?.replace(/\s+/g, ' ').trim();
    const extra = errorClass === 'MISSING_CREDENTIAL' ? 'credentials token auth'
        : errorClass === 'PERMISSION_DENIED' ? 'permission sandbox approval'
            : errorClass === 'TIMEOUT' ? 'timeout retry'
                : errorClass === 'ABORTED_UNKNOWN' ? 'aborted retry diagnosis'
                    : 'failure diagnostics';
    const query = truncate(description !== undefined && description !== ''
        ? `${description} ${extra}`
        : fallbackQuery, options.maxQueryChars);
    const key = `tool-failure:${tool ?? 'unknown'}:${errorClass}:${hashKey(description ?? message ?? '')}`;
    return {
        key,
        reason: 'tool_failure',
        query,
        phase,
        ...(tool !== undefined ? { tool } : {}),
        errorClass,
        source: 'failure',
        ...(options.callId !== undefined ? { callId: options.callId } : {}),
    };
}
export function toolResultFailure(event         )   
                  
                     
                     
  {
    const data = (event     
                                       
                 )?.data;
    const error = data?.error     
                       
                       
                         
                 ;
    const message = data?.message     
                          
                         
                          
                          
           
                 ;
    const text = Array.isArray(message?.content)
        ? message.content.filter((block) => block?.type === 'text' && typeof block.text === 'string').map((block) => block.text          ).join(' ')
        : '';
    const code = typeof error?.code === 'string'
        ? error.code
        : typeof error?.name === 'string' ? error.name : undefined;
    return {
        ...(code !== undefined ? { code } : {}),
        ...(text !== '' ? { message: text.slice(0, 240) } : {}),
        isError: message?.isError === true || error !== undefined,
    };
}
export function memoryGetRequestsContent(args         )          {
    let parsed          = args;
    if (typeof args === 'string') {
        try {
            parsed = JSON.parse(args);
        }
        catch {
            return false;
        }
    }
    if (parsed === null || typeof parsed !== 'object')
        return false;
    const fields = (parsed     
                         
     ).fields;
    if (fields === undefined || fields === null)
        return true;
    const items = Array.isArray(fields)
        ? fields
        : typeof fields === 'string' ? fields.split(/[,\s]+/) : [];
    return items.some((item) => String(item).trim().toLowerCase() === 'content');
}
export function memoryGetResultIds(event         )           {
    const data = (event     
                                       
                 )?.data;
    const message = data?.message     
                         
                          
                          
           
                 ;
    const text = Array.isArray(message?.content)
        ? message.content.filter((block) => block?.type === 'text' && typeof block.text === 'string').map((block) => block.text          ).join('\n')
        : '';
    if (text === '')
        return [];
    const seen = new Set        ();
    const ids           = [];
    const push = (value         )       => {
        if (typeof value !== 'string' || value === '' || seen.has(value))
            return;
        seen.add(value);
        ids.push(value);
    };
    const looksJson = text.trimStart().startsWith('{') || text.trimStart().startsWith('[');
    try {
        const parsed = (looksJson ? JSON.parse(text) : undefined)     
                              
                     ;
        if (parsed === undefined)
            throw new Error('not-json');
        if (Array.isArray(parsed?.records)) {
            for (const record of parsed.records)
                push((record     
                                 
                             )?.id);
            if (ids.length > 0)
                return ids.slice(0, 50);
        }
    }
    catch { /* 纯文本结果走逐行解析，不是错误 */ }
    // 兼容被重新排版/截断的 JSON 片段：只认显式 "id":"..."，不扫正文里出现的任意 id。
    for (const fragment of text.matchAll(/"id"\s*:\s*"([0-9a-f][0-9a-f-]{7,})"/gi))
        push(fragment[1]);
    for (const line of text.split(/\r?\n/)) {
        const match = /^\[([0-9a-f][0-9a-f-]{7,})\]/i.exec(line);
        if (match !== null)
            push(match[1] );
    }
    return ids.slice(0, 50);
}
const RECORD_ID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
export function memorySaveResultIds(event         )           {
    const data = (event     
                                       
                 )?.data;
    const message = data?.message     
                         
                          
                          
           
                 ;
    const text = Array.isArray(message?.content)
        ? message.content.filter((block) => block?.type === 'text' && typeof block.text === 'string').map((block) => block.text          ).join('\n')
        : '';
    if (text === '')
        return [];
    const seen = new Set        ();
    const ids           = [];
    for (const match of text.matchAll(RECORD_ID_PATTERN)) {
        const id = match[0];
        if (seen.has(id))
            continue;
        seen.add(id);
        ids.push(id);
        if (ids.length >= 10)
            break;
    }
    return ids;
}
export class BehaviorSignalStore {
                     bySession = new Map          
                                 
                        
      ();
    note(sessionId                    , signal                )          {
        if (sessionId === undefined)
            return false;
        const key = sessionId;
        const state = this.bySession.get(key) ?? { lastKey: '' };
        if (signal.key === state.lastKey)
            return false;
        state.pending = signal;
        state.lastKey = signal.key;
        this.bySession.set(key, state);
        if (this.bySession.size > 500) {
            const oldest = this.bySession.keys().next();
            if (!oldest.done)
                this.bySession.delete(oldest.value);
        }
        return true;
    }
    take(sessionId                    )                             {
        if (sessionId === undefined)
            return undefined;
        const state = this.bySession.get(sessionId);
        if (state?.pending === undefined)
            return undefined;
        const signal = state.pending;
        state.pending = undefined;
        return signal;
    }
    clear(sessionId                    )       {
        if (sessionId === undefined)
            return;
        this.bySession.delete(sessionId);
    }
}


//# sourceURL=source/memory-inject/src/signals.ts