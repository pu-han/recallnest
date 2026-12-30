import { buildEventGraph, canonicalWorkspacePath, defaultScopeDescription, estimateCoverage, isAbsoluteWorkspacePath, normalizeScopeInput, noteError, queryEventTimelinePage, resolveScopeRef, subgraphOfEventGraph,                                                                                                                                } from '../provider/kernel.js';
                                              
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
                                 
                 
                        
                        
                                                 
 
                                  
               
                  
                 
                    
                   
                       
                      
                      
                       
                       
                        
                        
                        
                      
                         
                    
                        
                      
                       
                      
                         
                      
       
 
                                                             
                                                                                      
                                   
                             
                          
 
                                                                
                                                                                                                                                               
                                     
                  
                   
                    
                     
 
                                       
                           
                                 
                                                  
 
                                         
               
                  
                 
                    
                   
                       
                      
                             
 
                                   
                                 
                   
                          
                     
                                        
                   
                          
              
                                        
                   
                          
              
 
                                        
                  
                  
                         
                                                        
                     
                     
                      
                      
                            
                             
                                                                                                     
                      
                       
                                         
                      
                                           
                            
                   
                     
                        
                            
       
 
                                                     
                                  
               
                          
                   
                      
                    
                        
                      
                      
                    
 
                                  
                                                                
                              
                    
                   
                      
                     
       
                           
                        
 
                                     
                     
                    
                         
 
                                    
                  
                                                     
                  
 
                                                                                                                                                                     
                                           
                  
                                 
                             
                    
 
                                              
                                        
                                                                      
 
                                    
                                                            
                                        
                                   
                   
                      
       
                                           
                 
                       
                          
                         
                              
                            
                            
                                
          
                      
                                
                           
                                            
                            
        
                            
                               
                        
                                 
                                    
                                 
                                    
                                    
         
                          
                      
                        
      
                                     
                        
                      
       
                                          
                   
                      
                     
                          
                        
                        
                            
                           
                           
                            
                           
                          
                           
                         
                          
                           
                            
                              
        
                                
                      
                       
                       
                   
                      
                     
                        
                      
        
                                 
                       
                     
                 
                        
              
                              
                               
                             
                        
                              
                          
          
             
                              
                               
                             
                        
                              
                          
          
                           
                   
                              
                     
                                
                                
                 
                           
                              
                              
       
                       
                            
                 
                            
                               
          
                        
                        
                          
                          
                             
                           
                          
           
                              
      
                                                                               
                                                                                                                                                                                                                                                                                                      
                                                                                                                                                                                                               
                                                                                                                                                                                  
                                                                                                                                                                                                                                                                                                                                                           
                                
                                       
         
                         
                          
                          
                           
                             
                               
                               
                                   
                  
                          
                                 
                                  
                                
                            
          
      
                                                                    
                        
                        
        
                     
                     
                        
                                 
                        
         
                        
                        
                          
                          
      
                                                               
                        
                        
                          
                          
       
                                     
                          
                      
                        
                              
                           
       
                                                           
                                                                     
                      
                            
      
                                                        
                      
                      
      
                                                                                                       
                                                
                                 
                          
                                                       
           
                        
                             
                             
                                             
                                                      
                                                  
                                                                        
                                                             
                                                             
                                                             
                                               
                     
                                             
                      
                             
                                        
                             
                                
                                     
                           
                          
                                                                        
                                                
                                          
                       
                    
                                        
                        
                             
                      
                             
                                 
                                     
                                        
                    
                       
                          
                        
               
                                       
                        
       
                                                                         
                                                   
                                                            
                                              
                   
                      
                
                                   
                                                     
                      
                    
                      
                             
                     
                          
                          
                         
                             
                           
                        
                       
                                     
                                      
                                             
                                              
                                                                
                             
                             
                                                                                    
                                                                       
                                                                 
                      
                         
                          
                                 
                             
      
                                       
                        
         
                          
                        
      
                                   
                          
                        
      
                                             
                         
                        
                         
                         
       
 
                                                                           
                                 
               
                 
                         
                 
                     
                     
                    
                         
                      
                      
                      
                    
                     
                       
                        
                       
                                              
                         
                              
 
                                  
           
                   
                     
                             
                        
      
                
                     
                     
                   
                   
                    
                  
                       
 
                                     
                                                
                                                    
                          
                                                               
 
const SCOPE_DESCRIPTION = "省略=当前会话；'global'=所有项目共享；'project'=当前工作区；其他任意名称=自定义作用域"
    + "(memory_save 时不存在则自动创建；由 Agent 创建时必须同时提供 scopeDescription 说明用途)。"
    + "自定义作用域按裸名传（如 'dsh-plugin-dev'）；工具输出 / 摘要里看到的展示名 "
    + "'custom:<名字>' 会被自动归一成裸名，不用自己加前缀。"
    + "读取时可用 'all' 跨所有作用域。";
export class MemoryToolError extends Error {
             code        ;
    constructor(code        , message        ) {
        super(message);
        this.code = code;
    }
}
function svc(opts                    )                    {
    const s = opts.getService();
    if (!s)
        throw new MemoryToolError('SERVICE_UNAVAILABLE', 'memory service is not loaded; check that dsh-memory-local is enabled');
    return s;
}
function toolError(error         )                  {
    if (error instanceof MemoryToolError)
        return error;
    const code = (error     
                       
                 )?.code;
    const message = error instanceof Error ? error.message : String(error);
    return new MemoryToolError(typeof code === 'string' ? code : 'MEMORY_ERROR', message);
}
function agentOf(exec         )          {
    return (exec     
                        
                 )?.agent;
}
function sessionIdOf(agent         )                     {
    try {
        const session = (agent     
                       
                             
                          
                                 
                  
              
                     )?.session;
        const id = session?.header?.id ?? session?.id;
        return typeof id === 'string' && id !== '' ? id : undefined;
    }
    catch {
        return undefined;
    }
}
function projectKey(opts                    , service                    , agent          )              {
    const resolved = service?.projectKeyFor?.(agent);
    if (typeof resolved === 'string' && resolved.length > 0)
        return resolved               ;
    return (opts.projectScope ?? `project:${process.cwd()}`)               ;
}
function visibleScopeList(service                   , agent         )                            {
    try {
        const explicit = service.visibleScopes?.(agent);
        if (Array.isArray(explicit))
            return [...new Set(explicit)];
    }
    catch (error) { noteError("source/tool-memory/src/index.ts", error); }
    return undefined;
}
function visibilityPolicy(service                   , agent         )                                   {
    try {
        const policy = service.visibilityPolicy?.(agent);
        if (policy !== undefined && policy !== null) {
            const level                  = policy.level === 'absolute' || policy.level === 'none' ? policy.level : 'normal';
            const source = policy.source === 'explicit' || policy.source === 'inherited' || policy.source === 'default'
                ? policy.source
                : undefined;
            return {
                level,
                scopes: Array.isArray(policy.scopes) ? policy.scopes : [],
                ...(source !== undefined ? { source } : {}),
            };
        }
    }
    catch (error) { noteError("source/tool-memory/src/index.ts", error); }
    return undefined;
}
function explicitPolicy(policy                                  )          {
    return policy !== undefined && policy.source !== 'default';
}
function scopeInPolicy(policy                                  , scope        )          {
    if (policy === undefined || policy.level === 'none')
        return true;
    return policy.scopes.some((rule) => rule.scope === scope);
}
function policyRule(policy                                  , scope        )                                 {
    if (policy === undefined || policy.level === 'none')
        return undefined;
    return policy.scopes.find((item) => item.scope === scope);
}
function legacyRecordAllowed(policy                                  , scope        , kind        )          {
    if (policy === undefined || policy.level === 'none')
        return true;
    const rule = policyRule(policy, scope);
    if (rule === undefined || rule.read === false)
        return false;
    return rule.kinds === undefined || rule.kinds.length === 0 || rule.kinds.includes(kind);
}
function outsideReason(policy                                  , scope        )                   {
    return scopeInPolicy(policy, scope) ? 'kind' : 'scope';
}
                                                                                                                                       
function decisionMaker(service                   , agent         )               {
    if (agent === undefined)
        return () => undefined;
    try {
        const evaluator = service.accessEvaluator?.(agent);
        if (typeof evaluator === 'function') {
            return (action, scope, kind) => {
                try {
                    return evaluator({ scope, action, ...(kind !== undefined ? { kind } : {}) });
                }
                catch {
                    return undefined;
                }
            };
        }
    }
    catch (error) { noteError("source/tool-memory/src/index.ts", error); }
    return () => undefined;
}
function recordAllowed(decide              , policy                                  , scope        , kind        )          {
    const decision = decide('read', scope, kind);
    return decision !== undefined ? decision.allowed : legacyRecordAllowed(policy, scope, kind);
}
function recordRequestable(decide              , policy                                  , scope        , kind        )          {
    const decision = decide('read', scope, kind);
    if (decision !== undefined)
        return !decision.allowed && decision.requestable;
    return policy?.level === 'normal' && policyRule(policy, scope) === undefined;
}
function scopeWritableBy(decide              , service                   , agent         , policy                                  , scope        )          {
    const decision = decide('write', scope);
    if (decision !== undefined)
        return decision.allowed;
    return scopeWritable(service, agent, policy, scope);
}
function readDenyReason(decide              , policy                                  , scope        , kind        )                 {
    const decision = decide('read', scope, kind);
    switch (decision?.reason) {
        case 'ABSOLUTE_ISOLATION': return 'absolute';
        case 'SCOPE_DISABLED': return 'scope-disabled';
        case 'READ_DISABLED': return 'read-disabled';
        case 'KIND_NOT_ALLOWED': return 'read-disabled';
        case 'SCOPE_NOT_IN_RANGE': return policy?.level === 'absolute' ? 'absolute' : 'read-disabled';
    }
    return policy?.level === 'absolute' ? 'absolute' : 'read-disabled';
}
function withheldReasonFor(decide              , policy                                  , denied                 
                  
                 
  , verdict                             )                             {
    if (verdict !== undefined)
        return verdict.outcome === 'allowed-once' ? 'partial' : verdict.outcome;
    if (denied.length === 0)
        return undefined;
    const reasons = denied.map((item) => readDenyReason(decide, policy, item.scope, item.kind));
    if (reasons.includes('absolute'))
        return 'absolute';
    if (reasons.includes('scope-disabled'))
        return 'scope-disabled';
    return 'read-disabled';
}
function outOfScopeReason(decide              , policy                                  , denied                 
                  
                 
  )                             {
    if (denied.length === 0)
        return undefined;
    const reasons = denied.map((item) => readDenyReason(decide, policy, item.scope, item.kind));
    if (reasons.includes('absolute'))
        return 'absolute';
    if (reasons.includes('scope-disabled'))
        return 'scope-disabled';
    const hasOutOfScope = denied.some((item) => !scopeInPolicy(policy, item.scope));
    return hasOutOfScope ? 'out-of-scope' : 'read-disabled';
}
const SUPERSEDES_PARAM_DESCRIPTION = '被这条新记忆修正 / 替换掉的旧记录 id。必须传**完整 id**(36 位 UUID),不能传 memory_search / memory_list / 摘要 / 规则索引里显示的 8 位短 id;手头只有短 id 时先用 memory_get 取回 —— 它结果里每段首行的 [id] 就是完整 id。旧记录会被标记为「已修正」,默认不再出现在检索、规则和自动召回里,但 memory_get 仍能查到。'
    + '传了 supersedes 时**必须显式带 scope 参数**（不接受省略 / 默认作用域）：scope 是新记录要保存到的目标作用域，本会话必须对它拥有写权限；跨作用域修正（旧记录在别的作用域）现在支持，但目标作用域必须写权限，否则直接拒绝，不做审批。';
function requireScopeForSupersedes(args          , explicit                    )       {
    if (args.supersedes === undefined || args.supersedes === '')
        return;
    const raw = args.scope?.trim();
    if (explicit === undefined || raw === undefined || raw === '') {
        throw new MemoryToolError('SUPERSEDES_SCOPE_REQUIRED', '用 supersedes 修正旧记忆时必须显式传 scope 参数（新记录要保存到的目标作用域 key），不能省略、不能依赖默认作用域；否则拒绝保存。');
    }
}
const DESCRIPTION_PARAM_DESCRIPTION = '本次调用要做什么（一句话，给用户看）。本会话「记忆范围」为普通限制时必填：审批范围外记忆时，弹窗会把它展示给用户。';
function descriptionOf(raw         )                     {
    if (typeof raw !== 'string')
        return undefined;
    const value = raw.replace(/\s+/g, ' ').trim();
    return value === '' ? undefined : value.slice(0, 500);
}
function requireDescription(service                   , agent         , raw         )       {
    if (agent === undefined)
        return;
    const policy = visibilityPolicy(service, agent);
    if (policy === undefined || policy.level !== 'normal')
        return;
    if (descriptionOf(raw) !== undefined)
        return;
    throw new MemoryToolError('DESCRIPTION_REQUIRED', '本会话「记忆范围」为普通限制：调用 memory_* 工具时必须提供 description 字段，用一句话说明这次调用要做什么（审批范围外记忆时弹窗会展示给用户）。');
}
function recordsToApprovalItems(policy                                  , records            
               
                  
                 
                    
                    
                        
                      
   )                           {
    return records.map((record) => ({
        id: record.id,
        scope: record.scope,
        kind: record.kind,
        content: record.content,
        tags: Array.isArray(record.tags) ? record.tags : [],
        importance: typeof record.importance === 'number' ? record.importance : 0,
        updatedAt: record.updatedAt,
        reason: outsideReason(policy, record.scope),
    }));
}
                           
                             
                             
 
async function askOutOfScope(service                   , agent         , policy                                  , tool        , query        , records            
               
                  
                 
                    
                    
                        
                      
   , action                             , signal              , description         )                           {
    if (records.length === 0)
        return { outcome: 'allowed-once' };
    if (typeof service.requestOutOfScope !== 'function')
        return { outcome: 'unavailable' };
    if (signal?.aborted)
        return { outcome: 'rejected' };
    try {
        const answer = await service.requestOutOfScope(agent, {
            tool,
            action,
            query,
            ...(description !== undefined ? { description } : {}),
            items: recordsToApprovalItems(policy, records),
            ...(signal !== undefined ? { signal } : {}),
        });
        const decision                   = typeof answer === 'string' ? { outcome: answer } : answer ?? { outcome: 'unavailable' };
        const outcome                  = decision.outcome === 'allowed-once' || decision.outcome === 'timeout' || decision.outcome === 'unavailable'
            ? decision.outcome
            : 'rejected';
        const ids = outcome === 'allowed-once' && Array.isArray(decision.allowedIds)
            ? new Set(decision.allowedIds.map(String))
            : undefined;
        if (ids !== undefined && ids.size === 0)
            return { outcome: 'rejected' };
        return { outcome, ...(ids !== undefined ? { allowedIds: ids } : {}) };
    }
    catch {
        return { outcome: 'unavailable' };
    }
}
function verdictAllows(verdict                 , id        )          {
    if (verdict.outcome !== 'allowed-once')
        return false;
    return verdict.allowedIds === undefined || verdict.allowedIds.has(id);
}
function visibilityError(outcome                , action                    , scope        )                  {
    const verb = action === 'write' ? '写入' : '删除';
    if (outcome === 'rejected') {
        return new MemoryToolError('VISIBILITY_REJECTED', `用户拒绝了本次${verb}请求（作用域 ${scope}，当前限制等级：普通限制），没有执行。如需${verb}，请让用户调整「记忆范围」后重试。`);
    }
    if (outcome === 'timeout') {
        return new MemoryToolError('VISIBILITY_TIMEOUT', `等待用户审批超时（5 分钟没有答复），本次${verb}没有执行（作用域 ${scope}，当前限制等级：普通限制）。`);
    }
    return new MemoryToolError('VISIBILITY_UNAVAILABLE', `当前环境无法就范围外访问发起审批，本次${verb}没有执行（作用域 ${scope}）。`);
}
function scopeWriteBlockedError(policy                                  , scope        , action                    )                  {
    const verb = action === 'write' ? '写入' : '删除';
    const rule = policyRule(policy, scope);
    if (rule !== undefined && rule.write === false) {
        return new MemoryToolError('SCOPE_READ_ONLY', `作用域 ${scope} 在本会话记忆范围里被标记为「不可写」（可读/可写按钮），本次${verb}没有执行。如需${verb}，请让用户打开该作用域的「可写」状态。`);
    }
    return new MemoryToolError('VISIBILITY_ABSOLUTE', `作用域 ${scope} 不在本会话可见范围内（限制等级：绝对限制），本次${verb}没有执行。如需${verb}，请让用户调整「记忆范围」后重试。`);
}
function blockedRecordError(policy                                  , scope        , id        )                  {
    const rule = policyRule(policy, scope);
    if (rule !== undefined && rule.write === false) {
        return new MemoryToolError('SCOPE_READ_ONLY', `记忆 ${id} 所在作用域 ${scope} 在本会话记忆范围里被标记为「不可写」，本次删除没有执行。如需删除，请让用户打开该作用域的「可写」状态。`);
    }
    return new MemoryToolError('VISIBILITY_ABSOLUTE', `记忆 ${id} 不在本会话可见范围内（限制等级：绝对限制），本次删除没有执行。如需删除，请让用户调整「记忆范围」后重试。`);
}
function blockedRecordDecisionError(decision                    , scope        , id        )                  {
    if (decision.reason === 'WRITE_DISABLED') {
        return new MemoryToolError('SCOPE_READ_ONLY', `记忆 ${id} 所在作用域 ${scope} 在本会话记忆范围里被标记为「不可写」，本次删除没有执行。如需删除，请让用户打开该作用域的「可写」状态。`);
    }
    if (decision.reason === 'SCOPE_DISABLED') {
        return new MemoryToolError('SCOPE_DISABLED', `记忆 ${id} 所在作用域 ${scope} 已被配置关闭，本次删除没有执行。`);
    }
    return new MemoryToolError('VISIBILITY_ABSOLUTE', `记忆 ${id} 不在本会话可见范围内（限制等级：绝对限制），本次删除没有执行。如需删除，请让用户调整「记忆范围」后重试。`);
}
function writeDecisionError(decision                    , scope        , action                    )                  {
    const verb = action === 'write' ? '写入' : '删除';
    if (decision.reason === 'WRITE_DISABLED') {
        return new MemoryToolError('SCOPE_READ_ONLY', `作用域 ${scope} 在本会话记忆范围里被标记为「不可写」（可读/可写按钮），本次${verb}没有执行。如需${verb}，请让用户打开该作用域的「可写」状态。`);
    }
    if (decision.reason === 'SCOPE_DISABLED') {
        return new MemoryToolError('SCOPE_DISABLED', `作用域 ${scope} 已被配置关闭，本次${verb}没有执行。`);
    }
    return new MemoryToolError('VISIBILITY_ABSOLUTE', `作用域 ${scope} 不在本会话可见范围内（限制等级：绝对限制），本次${verb}没有执行。如需${verb}，请让用户调整「记忆范围」后重试。`);
}
function scopeWritable(service                   , agent         , policy                                  , scope        )          {
    if (policy === undefined || policy.level === 'none')
        return true;
    try {
        const verdict = service.isScopeWritable?.(agent, scope) ?? service.isScopeOperable?.(agent, scope);
        if (typeof verdict === 'boolean')
            return verdict;
    }
    catch (error) { noteError("source/tool-memory/src/index.ts", error); }
    const rule = policyRule(policy, scope);
    return rule !== undefined && rule.write !== false;
}
function allKnownScopes(service                   )                {
    try {
        service.discoverScopes?.();
        return [...new Set((service.scopeStats?.() ?? []).map((item) => item.scope))];
    }
    catch {
        return [];
    }
}
function readScopes(opts                    , service                   , agent         )                {
    const explicit = visibleScopeList(service, agent);
    if (explicit !== undefined)
        return explicit;
    const provided = service.resolveReadScopes?.(agent);
    if (Array.isArray(provided) && provided.length > 0)
        return [...new Set(provided)];
    const fallback = opts.defaultScope === 'global' ? 'global' : projectKey(opts, service, agent);
    return [...new Set([fallback, 'global'])];
}
function currentSessionScope(service                   , exec         )                          {
    return service.resolveReadScopes?.(agentOf(exec))?.find((scope) => scope.startsWith('session:'));
}
function writeDefault(opts                    )                                   {
    return opts.defaultScope ?? 'session';
}
function resolveScope(opts                    , service                   , exec         , raw                    , mode                  )   
                  
                        
  {
    const normalized = normalizeScopeInput(raw);
    if (!normalized.ok)
        throw new MemoryToolError('SCOPE_INVALID', normalized.message);
    if (normalized.kind === 'global')
        return { scope: 'global' };
    const agent = agentOf(exec);
    const project = projectKey(opts, service, agent);
    const session = service.resolveReadScopes?.(agent)?.find((s) => s.startsWith('session:'));
    const refs = { project, ...(session !== undefined ? { session } : {}) };
    const resolved = resolveScopeRef(normalized, refs, {
        mode,
        defaultScope: writeDefault(opts),
        ...(service.resolveReadScopes !== undefined ? { sessionEnabled: session !== undefined } : {}),
    });
    if (!resolved.ok)
        throw new MemoryToolError(resolved.code, resolved.message);
    if (resolved.all)
        return { all: true };
    return resolved.scope !== undefined ? { scope: resolved.scope } : {};
}
                           
                         
                      
                         
                    
                   
                  
                  
                    
                        
                        
                       
                   
                   
                       
                     
                       
                        
                      
                        
                        
                              
                       
                      
                              
                      
                         
                          
 
                             
               
                  
                       
                     
                  
                   
                       
      
            
                   
                     
                             
                         
      
 
function resolveWorkspacePath(raw        , agent         )         {
    const value = raw.trim();
    if (value === '')
        throw new MemoryToolError('PATH_INVALID', 'path 不能为空');
    const cwd = (agent     
                   
                      
                              
              
          
                 )?.session?.header?.cwd;
    const base = typeof cwd === 'string' && cwd.length > 0 ? cwd : process.cwd();
    return canonicalWorkspacePath(isAbsoluteWorkspacePath(value) ? value : resolve(base, value));
}
export function memorySaveTool(opts                    )                                 {
    return {
        name: 'memory_save',
        description: 'Save a durable memory (fact, decision, preference, procedure, rule, state, todo) for future sessions.',
        parameters: {
            content: { type: 'string', description: 'Self-contained declarative sentence, readable without context', required: true },
            scope: { type: 'string', description: `${SCOPE_DESCRIPTION};配合 path 时表示该工作区作用域的显示名（别名）` },
            path: { type: 'string', description: '工作区目录路径；给出后写入 project:<路径>，此时 scope 用作该作用域的显示名（别名，可省略 = 用路径本身）' },
            kind: { type: 'string', enum: ['fact', 'decision', 'preference', 'procedure', 'note', 'rule', 'state', 'profile', 'reflection', 'todo'] },
            memoryType: { type: 'string', enum: ['episodic', 'semantic', 'procedural', 'preference'], description: '可选：记忆类型；缺省时按 kind/tags 推断（一般不传）' },
            tags: { type: 'array', items: { type: 'string' } },
            profile: { type: 'string', description: 'kind=profile 时的结构化元数据（JSON 字符串）：{type, topic, statement, confidence, evidence[]}。type 取值 preference/trait/habit/constraint/skill/event。' },
            reflection: { type: 'string', description: 'kind=reflection 时的候选元数据（JSON 字符串）：{status, conclusion, evidence[], preconditions[], notApplicable[], confidence, kindHint, scopeHint}。' },
            importance: { type: 'number', description: '0~1, higher = more important' },
            supersedes: { type: 'string', description: SUPERSEDES_PARAM_DESCRIPTION },
            expiresAt: { type: 'number', description: '过期时间(毫秒时间戳)。kind=state 不传时按设置里的默认 TTL(7 天)' },
            ttlMs: { type: 'number', description: '相对有效期(毫秒)。与 expiresAt 二选一，expiresAt 优先' },
            dueAt: { type: 'number', description: '前瞻记忆/待办的到期时间（毫秒时间戳）。kind=todo 时，到期或临近到期的待办会在上下文注入里优先展示' },
            episodeId: { type: 'string', description: '情景/事件分组 id：同一 episodeId 的记忆会在检索时互相补召回' },
            eventAt: { type: 'number', description: '事件发生时间（毫秒时间戳）；与记录写入时间 createdAt 分开，用于事件时间线' },
            validFrom: { type: 'number', description: '事实有效期开始（毫秒时间戳，含）' },
            validUntil: { type: 'number', description: '事实有效期结束（毫秒时间戳，不含）' },
            causes: { type: 'array', items: { type: 'string' }, description: '导致这条记忆的先行记忆 id（形成因果边，检索时互相补召回）' },
            candidate: { type: 'boolean', description: '候选记忆：先保存但不参与检索/注入；autoAdjudicate 默认开启，会按置信度（默认 ≥0.6 通过）自动批准或拒绝，也可在面板「记录 → 待确认」手动处理' },
            triggers: { type: 'array', items: { type: 'string' }, description: '流程触发词(kind=procedure)：工具名/关键词/路径；缺省用 tags' },
            scopeDescription: { type: 'string', description: '新建自定义作用域时必填：一句话说明这个作用域用来做什么（已有作用域带上它 = 更新用途）' },
            scopeRule: { type: 'string', description: '初始化时可选写一条初始规则(kind=rule)：只对新自定义作用域生效，用于约定该作用域只记录什么、不记录什么' },
            hookCode: {
                type: 'string',
                description: '给这条规则附带的校验脚本源码（0.35.0）：同步函数，按 hookPhase 在对应时机运行。'
                    + '代码存在 hooks.json，不进记忆检索；首次保存会向用户申请批准一次。'
                    + '写脚本前先加载技能 memory-hook-scripts（`skill` 工具，名字就叫 memory-hook-scripts）——它写了入口函数名、可用 API、返回约定与现成范例。',
            },
            hookPhase: {
                type: 'string',
                enum: ['before-save', 'after-save', 'before-inject'],
                description: '脚本运行时机（默认 before-save）：before-save=保存前校验，返回 {ok:false} 直接拒绝这次保存；'
                    + 'after-save=保存后观察，只能附注不阻断；before-inject=注入前解析，可改写正文或 drop 掉整条。',
            },
            hookName: { type: 'string', description: '脚本的显示名（面板与审批卡用）；缺省取内容前 24 字' },
            attachments: {
                type: 'string',
                description: '多模态附件：JSON 数组字符串（图片 png/jpg/webp/gif 或 pdf，最多 4 个、单个 ≤4MB），元素形如 {"path":"本地文件路径"} 或 {"dataUrl":"data:image/png;base64,...","name":"cat.png","caption":"可检索描述"}。caption/name 会进入词法检索；用 memory_get 加 fields:["attachments"] 取元数据。',
            },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args          , exec          )                      {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            if (typeof args.content !== 'string' || args.content.trim().length === 0) {
                throw new MemoryToolError('CONTENT_EMPTY', 'content must be a non-empty string');
            }
            if (args.importance !== undefined && (args.importance < 0 || args.importance > 1)) {
                throw new MemoryToolError('IMPORTANCE_RANGE', 'importance must be between 0 and 1');
            }
            const content = args.content.trim();
            const requested = args.scope?.trim();
            const pathArg = typeof args.path === 'string' ? args.path.trim() : '';
            let explicit                    ;
            let alias                    ;
            if (pathArg !== '') {
                if (requested !== undefined && requested !== '' && requested !== 'project') {
                    if (requested === 'global' || requested === 'session' || requested === 'all') {
                        throw new MemoryToolError('PATH_SCOPE_CONFLICT', `path 只能配合项目作用域使用,不能再指定 scope="${requested}"`);
                    }
                    alias = requested;
                }
                explicit = `project:${resolveWorkspacePath(pathArg, agent)}`;
            }
            else {
                const resolved = requested === undefined || requested === ''
                    ? undefined
                    : resolveScope(opts, service, exec, requested, 'write').scope;
                if (requested !== undefined && requested !== '' && resolved === undefined) {
                    throw new MemoryToolError('SCOPE_INVALID', 'scope could not be resolved');
                }
                explicit = resolved;
            }
            requireScopeForSupersedes(args, explicit);
            const isSupersedes = args.supersedes !== undefined && args.supersedes !== '';
            const policy = agent === undefined ? undefined : visibilityPolicy(service, agent);
            const decide = decisionMaker(service, agent);
            const level = policy?.level ?? 'none';
            const target = explicit ?? (typeof service.resolveWriteScope === 'function' ? service.resolveWriteScope(agent) : undefined);
            let approved = false;
            if (isSupersedes && level !== 'none' && target !== undefined && !scopeWritableBy(decide, service, agent, policy, target)) {
                throw new MemoryToolError('SUPERSEDES_SCOPE_NOT_WRITABLE', `用 supersedes 修正旧记忆要求当前会话对目标作用域 ${target} 已有写权限（作用域不在本会话可写范围内），本次保存没有执行。请先让用户授予该作用域写权限，或改用本会话可写的作用域。`);
            }
            if (!isSupersedes && level !== 'none' && target !== undefined && !scopeWritableBy(decide, service, agent, policy, target)) {
                const decision = decide('write', target);
                if (decision !== undefined) {
                    if (!decision.requestable)
                        throw writeDecisionError(decision, target, 'write');
                }
                else if (policyRule(policy, target) !== undefined || level === 'absolute') {
                    throw scopeWriteBlockedError(policy, target, 'write');
                }
                const draft = {
                    id: 'new-record',
                    scope: target,
                    kind: args.kind ?? 'note',
                    ...(typeof args.memoryType === 'string' && args.memoryType !== '' ? { memoryType: args.memoryType } : {}),
                    content: content,
                    tags: Array.isArray(args.tags) ? args.tags : [],
                    importance: typeof args.importance === 'number' ? args.importance : 0,
                    updatedAt: Date.now(),
                };
                const verdict = await askOutOfScope(service, agent, policy, 'memory_save', summarize(content, 80), [draft], 'write', (exec     
                                         
                             )?.signal, descriptionOf(args.description));
                if (!verdictAllows(verdict, draft.id)) {
                    throw visibilityError(verdict.outcome === 'allowed-once' ? 'rejected' : verdict.outcome, 'write', target);
                }
                approved = true;
            }
            let attachmentsInput         ;
            if (typeof args.attachments === 'string' && args.attachments.trim() !== '') {
                try {
                    const parsed = JSON.parse(args.attachments);
                    if (!Array.isArray(parsed))
                        throw new Error('attachments 需要 JSON 数组');
                    attachmentsInput = parsed;
                }
                catch (error) {
                    throw new MemoryToolError('ATTACHMENTS_INVALID', `attachments 必须是 JSON 数组字符串：${error instanceof Error ? error.message : String(error)}`);
                }
            }
            try {
                const record = await service.save({
                    ...(explicit !== undefined ? { scope: explicit } : {}),
                    ...(alias !== undefined ? { name: alias } : {}),
                    ...(agent !== undefined ? { agent } : {}),
                    ...(approved ? { visibilityApproved: true } : {}),
                    kind: args.kind ?? 'note',
                    content: content,
                    ...(args.tags ? { tags: args.tags } : {}),
                    ...(typeof args.profile === 'string' && args.profile.trim() !== '' ? { profile: args.profile } : {}),
                    ...(typeof args.reflection === 'string' && args.reflection.trim() !== '' ? { reflection: args.reflection } : {}),
                    ...(args.importance !== undefined ? { importance: args.importance } : {}),
                    ...(args.supersedes ? { supersedes: args.supersedes } : {}),
                    ...(typeof args.expiresAt === 'number' ? { expiresAt: args.expiresAt } : {}),
                    ...(typeof args.ttlMs === 'number' ? { ttlMs: args.ttlMs } : {}),
                    ...(typeof args.dueAt === 'number' ? { dueAt: args.dueAt } : {}),
                    ...(typeof args.episodeId === 'string' && args.episodeId.trim() !== '' ? { episodeId: args.episodeId.trim() } : {}),
                    ...(typeof args.eventAt === 'number' ? { eventAt: args.eventAt } : {}),
                    ...(typeof args.validFrom === 'number' ? { validFrom: args.validFrom } : {}),
                    ...(typeof args.validUntil === 'number' ? { validUntil: args.validUntil } : {}),
                    ...(Array.isArray(args.causes) ? { causes: args.causes.map(String) } : {}),
                    ...(args.candidate === true ? { candidate: true } : {}),
                    ...(Array.isArray(args.triggers) ? { triggers: args.triggers.map(String) } : {}),
                    ...(Array.isArray(attachmentsInput) ? { attachments: attachmentsInput } : {}),
                    ...(typeof args.scopeDescription === 'string' && args.scopeDescription.trim() !== ''
                        ? { scopeDescription: args.scopeDescription }
                        : {}),
                    ...(typeof args.scopeRule === 'string' && args.scopeRule.trim() !== ''
                        ? { scopeRule: args.scopeRule }
                        : {}),
                    source: { origin: 'explicit' },
                });
                let hookInfo                    ;
                const hookCode = typeof args.hookCode === 'string' ? args.hookCode.trim() : '';
                if (hookCode !== '') {
                    hookInfo = await registerHookForSave(service, agent, exec, {
                        code: hookCode,
                        phase: args.hookPhase ?? 'before-save',
                        name: typeof args.hookName === 'string' && args.hookName.trim() !== ''
                            ? args.hookName.trim()
                            : content.replace(/\s+/g, ' ').slice(0, 24),
                        ruleId: record.id,
                        scopes: [record.scope],
                        description: args.description,
                    });
                }
                let oldScope                    ;
                if (isSupersedes) {
                    try {
                        const hit = (await service.getByIds?.([args.supersedes ]))?.[0];
                        oldScope = hit?.scope;
                    }
                    catch (error) { noteError("source/tool-memory/src/index.ts", error); }
                }
                return {
                    id: record.id,
                    scope: record.scope,
                    ...(alias !== undefined ? { scopeName: alias } : {}),
                    deduped: (record                         ).deduped === true,
                    ...(isSupersedes ? { supersedes: { id: args.supersedes , ...(oldScope !== undefined ? { scope: oldScope } : {}) } } : {}),
                    ...(hookInfo !== undefined ? { hook: hookInfo } : {}),
                };
            }
            catch (error) {
                throw toolError(error);
            }
        },
    };
}
async function registerHookForSave(service                   , agent         , exec         , input   
                 
                         
                 
                   
                     
                         
 )           
               
                 
                         
                     
   {
    if (typeof service.saveHook !== 'function') {
        return { id: '', name: input.name, phase: input.phase, approval: 'unsupported' };
    }
    let hook                ;
    try {
        hook = service.saveHook({
            name: input.name,
            phase: input.phase,
            code: input.code,
            scopes: input.scopes,
            ruleId: input.ruleId,
            createdBy: 'agent',
        });
    }
    catch (error) {
        return { id: '', name: input.name, phase: input.phase, approval: `save-failed: ${toolError(error).message}` };
    }
    let approval = 'not-needed';
    if (typeof service.requestHookApproval === 'function') {
        try {
            approval = await service.requestHookApproval(agent, hook.id, {
                ...(input.description !== undefined ? { description: input.description } : {}),
                ...((exec     
                                         
                             )?.signal !== undefined
                    ? { signal: (exec     
                                                 
                         ).signal }
                    : {}),
            });
        }
        catch {
            approval = 'unavailable';
        }
    }
    return { id: hook.id, name: hook.name, phase: hook.phase, approval };
}
export const DEFAULT_SUMMARY_CHARS = 160;
export function parseAsOf(value         )                     {
    if (typeof value === 'number' && Number.isFinite(value))
        return value < 1e12 ? value * 1000 : value;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Date.parse(value);
        if (Number.isFinite(parsed))
            return parsed;
    }
    return undefined;
}
function resolveSummaryChars(value         )         {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n))
        return DEFAULT_SUMMARY_CHARS;
    return Math.min(2000, Math.max(20, Math.round(n)));
}
export function summarize(content        , chars         = DEFAULT_SUMMARY_CHARS)         {
    const flat = String(content).replace(/\s+/g, ' ').trim();
    return flat.length <= chars ? flat : `${flat.slice(0, chars)}…`;
}
function applySummaryDedupe(opts                    , exec         , records             )       {
    if (records.length === 0)
        return;
    const dedup = opts.contextDedup?.(exec);
    if (dedup === undefined)
        return;
    const seen = dedup.seen(records);
    const newlyShown              = [];
    for (const record of records) {
        if (seen.has(record.id)) {
            record.summary = '';
            record.deduped = true;
        }
        else {
            newlyShown.push(record);
        }
    }
    if (newlyShown.length > 0)
        dedup.markSummary(newlyShown);
}
                             
                  
                  
                   
                  
                                
                          
                         
                              
                      
                     
 
                            
               
                  
                  
                 
                   
                      
                    
                      
                            
                             
                           
                                            
      
 
                                       
                  
                    
                        
                         
 
                               
                                                                       
                         
                
                      
                               
      
                  
                                       
      
                                    
                                      
 
function scopeDescriptions(service                   , agent         )                      {
    const out = new Map                ();
    if (typeof service.scopeCatalog !== 'function')
        return out;
    try {
        for (const entry of service.scopeCatalog(agent)) {
            const description = typeof entry.description === 'string' ? entry.description.trim() : '';
            if (description !== '')
                out.set(entry.scope, description);
        }
    }
    catch (error) { noteError("source/tool-memory/src/index.ts", error); }
    return out;
}
export function memoryStatusTool(opts                    )            
                         
                       {
    return {
        name: 'memory_status',
        description: 'Read the current memory capability snapshot: effective three-tier mode (full / local / minimal / llm-only), vector and LLM health, active model route, per-feature availability and fallback reasons, and configuration issues. LLM-backed features default on and degrade automatically when no LLM is available. Read-only.',
        parameters: {
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(_args)                              {
            const service = svc(opts);
            if (typeof service.capabilities !== 'function')
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持能力快照（请升级 @pu-han/recallnest）'));
            return service.capabilities();
        },
    };
}
export function memorySearchTool(opts                    )                                     {
    return {
        name: 'memory_search',
        description: 'Search saved memories by keyword or meaning (lexical + local vector recall). Returns id/scope/kind/tags and a short summary; use memory_get for full content. Hits recovered by multi-hop graph expansion (not a direct keyword/vector match) are marked 联想 in the rendered output and carry graphExpanded=true. Pass explain=true to include fastPath / graphExpanded / activation breakdown, per-hit lexical/vector/graph scores and rerank rank changes, plus search diagnostics (latency, candidate counts, below-floor and dedupe drops, rerank path). Out-of-scope hits return only the list of scopes (name, hit count, purpose — no record summaries) in the outOfScope field instead of auto-raising approval; pass requestApproval=true only when those scopes are genuinely relevant.',
        parameters: {
            query: { type: 'string', required: true },
            scope: { type: 'string', description: SCOPE_DESCRIPTION },
            topK: { type: 'number', description: '1~20' },
            includeSuperseded: { type: 'boolean', description: '默认 false；true 时把已被 supersede 的旧版本也返回（历史核对）' },
            summaryChars: { type: 'number', description: `每条摘要的字数上限（默认 ${DEFAULT_SUMMARY_CHARS}，20~2000）` },
            asOf: { type: 'string', description: '双时态检索时间点（ISO 时间或毫秒时间戳）：只返回该时刻存在且成立的记忆，例如「当时我相信什么」。省略 = 当前。已物理清理的墓碑无法恢复。' },
            explain: { type: 'boolean', description: '默认 false；true 时每条命中附带 explain：双过程路径、图/时序补召回、词法/向量/图贡献、重排前后名次与激活场分解；结果同时带 diagnostics：耗时、候选数、低分淘汰数、去重合并数与重排路径。' },
            rerank: { type: 'boolean', description: '默认 true：用 LLM 重排候选（带超时/预算）；false 关闭重排，可用于延迟测量或 A/B 对照。' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
            requestApproval: { type: 'boolean', description: '默认 false：范围外命中只返回作用域清单（scope + 条数 + 用途，不含任何记忆内容），不自动弹审批；true = 立即向用户发起审批，允许的条目并入 records。确认这些作用域的用途确实与本次任务相关后再传 true。' },
        },
        async execute(args            , exec          )                        {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            if (typeof args.query !== 'string' || args.query.trim().length === 0) {
                throw new MemoryToolError('QUERY_EMPTY', 'query must be a non-empty string');
            }
            const resolved = resolveScope(opts, service, exec, args.scope, 'read');
            const policy = visibilityPolicy(service, agent);
            const decide = decisionMaker(service, agent);
            const level = policy?.level ?? 'none';
            const visible = policy !== undefined && policy.level !== 'none' ? policy.scopes.map((rule) => rule.scope) : undefined;
            const expand = explicitPolicy(policy) && level !== 'none';
            let scopes                           ;
            if (resolved.all) {
                if (visible !== undefined) {
                    scopes = [...new Set([...visible, ...allKnownScopes(service)])];
                }
                else {
                    scopes = allKnownScopes(service);
                }
            }
            else if (resolved.scope === undefined) {
                const merged = readScopes(opts, service, agent);
                scopes = expand ? [...new Set([...merged, ...allKnownScopes(service)])] : merged;
            }
            const chars = resolveSummaryChars(args.summaryChars);
            try {
                const wantedTopK = args.topK !== undefined ? Math.min(20, Math.max(1, args.topK)) : undefined;
                const asOf = parseAsOf(args.asOf);
                const searchDiagnostics                    = {};
                const searchStartedAt = Date.now();
                const hits = await service.search({
                    text: args.query,
                    ...(asOf !== undefined ? { asOf } : {}),
                    ...(agent !== undefined ? { agent } : {}),
                    ...(resolved.scope !== undefined ? { scope: resolved.scope } : {}),
                    ...(scopes !== undefined ? { scopes } : {}),
                    topK: Math.min(60, Math.max(10, (wantedTopK ?? 10) * 3)),
                    ...(args.includeSuperseded === true ? { includeSuperseded: true } : {}),
                    ...(args.explain === true ? { explain: true, diagnostics: searchDiagnostics } : {}),
                    ...(args.rerank === false ? { rerank: false } : {}),
                });
                const inside = hits.filter((hit) => recordAllowed(decide, policy, hit.record.scope, hit.record.kind));
                const outside = hits.filter((hit) => !recordAllowed(decide, policy, hit.record.scope, hit.record.kind));
                const needsApproval = outside.filter((hit) => recordRequestable(decide, policy, hit.record.scope, hit.record.kind));
                const wantsApproval = args.requestApproval === true;
                let verdict                             ;
                if (needsApproval.length > 0 && level === 'normal' && wantsApproval) {
                    verdict = await askOutOfScope(service, agent, policy, 'memory_search', args.query, needsApproval.map((hit) => hit.record), 'read', (exec     
                                             
                                 )?.signal, descriptionOf(args.description));
                }
                const approvedOutside = verdict === undefined
                    ? []
                    : verdict.outcome !== 'allowed-once'
                        ? []
                        : verdict.allowedIds === undefined
                            ? needsApproval
                            : needsApproval.filter((hit) => verdict .allowedIds .has(hit.record.id));
                const insideIds = new Set(inside.map((hit) => hit.record.id));
                const approvedOutsideIds = new Set(approvedOutside.map((hit) => hit.record.id));
                const selected = hits.filter((hit) => insideIds.has(hit.record.id) || approvedOutsideIds.has(hit.record.id));
                const coverage = estimateCoverage(selected.map((hit) => hit.score), args.query);
                const result               = {
                    ...(coverage.covered === false ? { coverage } : {}),
                    records: selected.map((h) => ({
                        id: h.record.id,
                        score: h.score,
                        scope: h.record.scope,
                        kind: h.record.kind,
                        tags: Array.isArray(h.record.tags) ? h.record.tags : [],
                        updatedAt: h.record.updatedAt,
                        summary: summarize(h.record.content, chars),
                        ...((h     
                                                    
                         ).graphExpanded === true ? { graphExpanded: true } : {}),
                        ...(args.explain === true ? {
                            explain: {
                                ...((h                           ).trace ?? {}),
                                ...((h                          ).fastPath === true ? { fastPath: true } : {}),
                                ...((h                               ).graphExpanded === true ? { graphExpanded: true } : {}),
                                ...((h                                           ).activation !== undefined
                                    ? { activation: (h                                          ).activation }
                                    : {}),
                            },
                        } : {}),
                    })),
                };
                const denied = outside.length - approvedOutside.length;
                if (denied > 0) {
                    const approvedIds = new Set(approvedOutside.map((hit) => hit.record.id));
                    const deniedRecords = outside.filter((hit) => !approvedIds.has(hit.record.id));
                    const reason = verdict !== undefined
                        ? withheldReasonFor(decide, policy, deniedRecords.map((hit) => ({ scope: hit.record.scope, kind: hit.record.kind })), verdict)
                        : outOfScopeReason(decide, policy, deniedRecords.map((hit) => ({ scope: hit.record.scope, kind: hit.record.kind })));
                    if (reason !== undefined)
                        result.withheld = { count: denied, reason };
                }
                const pendingOutside = outside.filter((hit) => !approvedOutsideIds.has(hit.record.id));
                if (pendingOutside.length > 0 && level === 'normal') {
                    const requestableIds = new Set(needsApproval.map((hit) => hit.record.id));
                    const byScope = new Map          
                                        
                                             
                      ();
                    for (const hit of pendingOutside) {
                        const entry = byScope.get(hit.record.scope) ?? { records: 0, requestable: false };
                        entry.records += 1;
                        if (requestableIds.has(hit.record.id))
                            entry.requestable = true;
                        byScope.set(hit.record.scope, entry);
                    }
                    const descriptions = scopeDescriptions(service, agent);
                    result.outOfScope = {
                        scopes: [...byScope].map(([scope, entry]) => ({
                            scope,
                            records: entry.records,
                            description: descriptions.get(scope) ?? defaultScopeDescription(scope),
                            requestable: entry.requestable,
                        })),
                    };
                }
                if (wantedTopK !== undefined)
                    result.records = result.records.slice(0, wantedTopK);
                applySummaryDedupe(opts, exec, result.records);
                if (args.explain === true) {
                    if (searchDiagnostics.latencyMs === undefined)
                        searchDiagnostics.latencyMs = Date.now() - searchStartedAt;
                    result.diagnostics = { ...searchDiagnostics, returned: result.records.length };
                    if (typeof service.capabilities === 'function') {
                        try {
                            result.capabilities = service.capabilities();
                        }
                        catch (error) {
                            noteError("source/tool-memory/src/index.ts:search-capabilities", error);
                        }
                    }
                }
                return result;
            }
            catch (error) {
                throw toolError(error);
            }
        },
    };
}
                             
                
                   
                   
                         
 
                               
                    
                  
 
export function memoryForgetTool(opts                    )                                     {
    return {
        name: 'memory_forget',
        description: 'Delete a memory by id (any scope), or all memories matching a query in one scope (default: current session).',
        parameters: {
            id: { type: 'string', description: '记录 id：完整 id 或 8 位前缀（与 memory_get 一致）' },
            query: { type: 'string', description: 'Substring match; by default only the current session scope' },
            scope: { type: 'string', description: "省略=当前会话；显式指定只删那一个作用域。'all' 不能与 query 同用(防批量误删)。" },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args            , exec          )                        {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            if (!args.id && !args.query)
                throw new MemoryToolError('TARGET_REQUIRED', 'provide id or query');
            if (args.id && args.query)
                throw new MemoryToolError('TARGET_AMBIGUOUS', 'provide id or query, not both');
            const policy = agent === undefined ? undefined : visibilityPolicy(service, agent);
            const decide = decisionMaker(service, agent);
            const level = policy?.level ?? 'none';
            const signal = (exec     
                                     
                         )?.signal;
            if (args.id) {
                let targetId = args.id;
                const wanted = targetId.trim();
                const candidates = typeof service.getByIds === 'function' ? service.getByIds([wanted]) : null;
                if (candidates !== null) {
                    const exact = candidates.find((record) => record.id === wanted);
                    if (exact === undefined && candidates.length === 0) {
                        throw new MemoryToolError('RECORD_NOT_FOUND', `id ${wanted} not found`);
                    }
                    if (exact === undefined && candidates.length > 1) {
                        throw new MemoryToolError('TARGET_AMBIGUOUS', `id ${wanted} 命中 ${candidates.length} 条记忆，请提供更长的 id 前缀`);
                    }
                    targetId = exact?.id ?? candidates[0] .id;
                }
                const matches = candidates === null ? [] : candidates.filter((record) => record.id === targetId);
                const blocked = matches.filter((record) => !scopeWritableBy(decide, service, agent, policy, record.scope));
                let approved = false;
                if (blocked.length > 0) {
                    const decision = decide('write', blocked[0] .scope);
                    if (decision !== undefined) {
                        if (!decision.requestable)
                            throw blockedRecordDecisionError(decision, blocked[0] .scope, targetId);
                    }
                    else if (level === 'absolute' || policyRule(policy, blocked[0] .scope) !== undefined) {
                        throw blockedRecordError(policy, blocked[0] .scope, targetId);
                    }
                    if (level === 'normal') {
                        const verdict = await askOutOfScope(service, agent, policy, 'memory_forget', targetId, blocked, 'delete', signal, descriptionOf(args.description));
                        if (!verdictAllows(verdict, targetId)) {
                            throw visibilityError(verdict.outcome === 'allowed-once' ? 'rejected' : verdict.outcome, 'delete', blocked[0] .scope);
                        }
                        approved = true;
                    }
                }
                try {
                    return await service.forget({
                        id: targetId,
                        ...(agent !== undefined ? { agent } : {}),
                        ...(approved ? { visibilityApproved: true } : {}),
                    });
                }
                catch (error) {
                    throw toolError(error);
                }
            }
            const resolved = resolveScope(opts, service, exec, args.scope, 'read');
            if (resolved.all) {
                throw new MemoryToolError('SCOPE_NOT_WRITABLE', "scope 'all' cannot be combined with query; name the scope you mean");
            }
            const scope = resolved.scope ?? readScopes(opts, service, agent)[0];
            let approved = false;
            if (level !== 'none' && scope !== undefined && !scopeWritableBy(decide, service, agent, policy, scope)) {
                const decision = decide('write', scope);
                if (decision !== undefined) {
                    if (!decision.requestable)
                        throw writeDecisionError(decision, scope, 'delete');
                }
                else if (policyRule(policy, scope) !== undefined || level === 'absolute') {
                    throw scopeWriteBlockedError(policy, scope, 'delete');
                }
                const verdict = await askOutOfScope(service, agent, policy, 'memory_forget', `删除 ${scope} 中匹配「${args.query}」的记忆`, [{
                        id: `query:${scope}`,
                        scope,
                        kind: 'note',
                        content: `按关键词「${args.query}」删除该作用域中匹配的记忆`,
                        tags: [],
                        importance: 0,
                        updatedAt: Date.now(),
                    }], 'delete', signal, descriptionOf(args.description));
                if (!verdictAllows(verdict, `query:${scope}`)) {
                    throw visibilityError(verdict.outcome === 'allowed-once' ? 'rejected' : verdict.outcome, 'delete', scope);
                }
                approved = true;
            }
            try {
                return await service.forget({
                    query: args.query,
                    ...(scope !== undefined ? { scope } : {}),
                    ...(agent !== undefined ? { agent } : {}),
                    ...(approved ? { visibilityApproved: true } : {}),
                });
            }
            catch (error) {
                throw toolError(error);
            }
        },
    };
}
function isoSecond(value         )                     {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return undefined;
    return new Date(value).toISOString().slice(0, 19) + 'Z';
}
function listWantsFullTime(fields                               )          {
    return Array.isArray(fields) && fields.some((field) => String(field).trim() === 'full_time');
}
                           
                   
                  
                   
                      
                         
 
                             
                    
                   
                      
                     
                          
                        
                          
                    
                              
                              
                               
          
       
                        
                      
                        
                              
                           
       
                
                      
                               
      
 
export function memoryListTool(opts                    )                                 {
    return {
        name: 'memory_list',
        description: 'List saved memories, most recently updated first.',
        parameters: {
            scope: { type: 'string', description: "省略=当前会话；'all'=所有作用域；其他值只列该作用域。" },
            kind: { type: 'string' },
            limit: { type: 'number', description: '1~200' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
            fields: {
                type: 'array',
                items: { type: 'string' },
                description: '可选字段。`full_time` = 每条记忆给出精确到秒的完整时间戳（createdAt / updatedAt / expiresAt）；不传则不带。',
            },
        },
        async execute(args          , exec          )                      {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            const resolved = resolveScope(opts, service, exec, args.scope, 'read');
            const policy = visibilityPolicy(service, agent);
            const decide = decisionMaker(service, agent);
            const level = policy?.level ?? 'none';
            const visible = policy !== undefined && policy.level !== 'none' ? policy.scopes.map((rule) => rule.scope) : undefined;
            const readable = policy !== undefined && policy.level !== 'none'
                ? policy.scopes.filter((rule) => rule.read !== false).map((rule) => rule.scope)
                : undefined;
            let scopes                           ;
            if (resolved.all) {
                if (visible !== undefined) {
                    scopes = [...new Set([...visible, ...allKnownScopes(service)])];
                }
                else {
                    scopes = allKnownScopes(service);
                }
            }
            else if (resolved.scope === undefined) {
                scopes = readScopes(opts, service, agent).slice(0, 1);
            }
            let records                       ;
            let withheld                        ;
            try {
                const limit = args.limit !== undefined ? Math.min(200, Math.max(1, args.limit)) : 50;
                const raw = await service.list({
                    ...(resolved.scope !== undefined ? { scope: resolved.scope } : {}),
                    ...(scopes !== undefined ? { scopes } : {}),
                    ...(args.kind ? { kind: args.kind } : {}),
                    limit: Math.min(200, Math.max(limit, limit * 2)),
                });
                const inside = raw.filter((record) => recordAllowed(decide, policy, record.scope, record.kind));
                const outside = raw.filter((record) => !recordAllowed(decide, policy, record.scope, record.kind));
                const needsApproval = outside.filter((record) => recordRequestable(decide, policy, record.scope, record.kind));
                let verdict                             ;
                if (needsApproval.length > 0 && level === 'normal') {
                    verdict = await askOutOfScope(service, agent, policy, 'memory_list', resolved.scope ?? args.scope ?? 'all', needsApproval, 'read', (exec     
                                             
                                 )?.signal, descriptionOf(args.description));
                }
                const approvedOutside = verdict === undefined
                    ? []
                    : verdict.outcome !== 'allowed-once'
                        ? []
                        : verdict.allowedIds === undefined
                            ? needsApproval
                            : needsApproval.filter((record) => verdict .allowedIds .has(record.id));
                const insideIds = new Set(inside.map((record) => record.id));
                const approvedOutsideIds = new Set(approvedOutside.map((record) => record.id));
                const selected = raw
                    .filter((record) => insideIds.has(record.id) || approvedOutsideIds.has(record.id))
                    .slice(0, limit);
                const wantFullTime = listWantsFullTime(args.fields);
                records = selected.map((r) => ({
                    id: r.id,
                    scope: r.scope,
                    kind: r.kind,
                    updatedAt: r.updatedAt,
                    content: r.content,
                    ...(wantFullTime
                        ? {
                            fullTime: {
                                createdAt: isoSecond(r.createdAt) ?? isoSecond(r.updatedAt) ?? '',
                                updatedAt: isoSecond(r.updatedAt) ?? '',
                                ...(r.expiresAt !== undefined && Number.isFinite(r.expiresAt)
                                    ? { expiresAt: isoSecond(r.expiresAt)  }
                                    : {}),
                            },
                        }
                        : {}),
                }));
                const denied = outside.length - approvedOutside.length;
                if (denied > 0) {
                    const approvedIdSet = new Set(approvedOutside.map((record) => record.id));
                    const deniedRecords = outside.filter((record) => !approvedIdSet.has(record.id));
                    const reason = withheldReasonFor(decide, policy, deniedRecords.map((record) => ({ scope: record.scope, kind: record.kind })), verdict);
                    if (reason !== undefined)
                        withheld = { count: denied, reason };
                }
                const dedup = opts.contextDedup?.(exec);
                if (dedup !== undefined && records.length > 0) {
                    const seen = dedup.seen(records);
                    const newlyShown                        = [];
                    records = records.map((record) => {
                        if (!seen.has(record.id)) {
                            newlyShown.push(record);
                            return record;
                        }
                        return { ...record, content: '', deduped: true };
                    });
                    if (newlyShown.length > 0)
                        dedup.markContent(newlyShown);
                }
            }
            catch (error) {
                throw toolError(error);
            }
            const statsAll = service.scopeStats?.();
            const stats = statsAll !== undefined && readable !== undefined
                ? statsAll.filter((s) => readable.includes(s.scope))
                : statsAll;
            return {
                records,
                ...(stats !== undefined ? { scopeStats: stats } : {}),
                ...(withheld !== undefined ? { withheld } : {}),
            };
        },
    };
}
                             
                                         
                                
                   
                      
                                          
                    
                   
                              
                       
                         
 
                               
                                    
                  
                    
 
                                      
                  
                         
                  
 
                                                                                                
export function memoryScopesTool(opts                    )                                         {
    return {
        name: 'memory_scopes',
        description: 'List memory scopes with their purpose and access status (metadata only, no content), request session access to out-of-scope scopes, or edit a scope\'s purpose and alias. action="edit" updates the scope description (empty = clear, falls back to the type default) and/or alias (empty = remove); the scope must be writable in this session. action="request" defaults to read-only and requires a reason; absolute restriction never grants access.',
        parameters: {
            action: { type: 'string', enum: ['list', 'request', 'edit'], description: 'list = 目录；request = 申请范围外作用域的会话权限（默认只读）；edit = 编辑某个作用域的描述 / 别名（需要该作用域可写）' },
            includeOutOfScope: { type: 'boolean', description: 'list：默认 true；false 时只列当前可见域内的作用域。' },
            limit: { type: 'number', description: 'list：1~200，默认 50' },
            scopes: {
                type: 'array',
                items: { type: 'string' },
                description: 'request：要申请的作用域，最多 5 个（一次申请多个时共用同一组 permissions）；自定义作用域传裸名，如 "dsh-plugin-dev"（"custom:dsh-plugin-dev" 会自动归一）',
            },
            permissions: {
                type: 'array',
                items: { type: 'string', enum: ['read', 'write'] },
                description: 'request：申请哪些权限，省略 = 只读；写权限必须显式加 "write"',
            },
            reason: { type: 'string', description: 'request：一句话申请理由，展示在审批卡上' },
            scope: { type: 'string', description: 'edit：要编辑的作用域键（目录里显示的那个，如 handbook / project:<路径>）。当前会话范围外时先用 action="request" 申请写权限' },
            scopeDescription: { type: 'string', description: 'edit：新的用途（一句话，最多 500 字）。空串 = 清空并回退到按类型的默认描述；与本参数一起省略 scopeName 则报错。' },
            scopeName: { type: 'string', description: 'edit：新的别名（只影响显示与引用，不改作用域键；项目 / 自定义作用域支持）。空串 = 移除别名；省略 = 这次不改别名。' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args            , exec          )                            {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            if (args.action === 'edit') {
                const rawScope = typeof args.scope === 'string' ? args.scope.trim() : '';
                if (rawScope === '')
                    throw new MemoryToolError('SCOPE_REQUIRED', 'action="edit" 需要 scope（要编辑的作用域键，目录里显示的那个）');
                const wantDescription = typeof args.scopeDescription === 'string';
                const wantName = typeof args.scopeName === 'string';
                if (!wantDescription && !wantName) {
                    throw new MemoryToolError('EDIT_NOTHING_TO_UPDATE', 'action="edit" 至少要给 scopeDescription 或 scopeName 之一（想清空用途传空串，想移除别名传空串）');
                }
                if (typeof service.describeScope !== 'function' && wantDescription) {
                    throw new MemoryToolError('SCOPES_UNAVAILABLE', '当前 provider 不支持编辑作用域用途（请升级 @pu-han/recallnest）');
                }
                if (typeof service.renameScope !== 'function' && wantName) {
                    throw new MemoryToolError('SCOPES_UNAVAILABLE', '当前 provider 不支持编辑作用域别名（请升级 @pu-han/recallnest）');
                }
                const resolved = resolveScope(opts, service, exec, rawScope, 'write');
                if (resolved.all === true) {
                    throw new MemoryToolError('SCOPE_NOT_WRITABLE', "scope 'all' cannot be edited; name one scope");
                }
                const scope = resolved.scope ?? currentSessionScope(service, exec);
                if (scope === undefined) {
                    throw new MemoryToolError('SCOPE_INVALID', `scope "${rawScope}" could not be resolved; use the concrete scope key shown by action="list"`);
                }
                const policy = visibilityPolicy(service, agent);
                const decide = decisionMaker(service, agent);
                const level = policy?.level ?? 'none';
                if (level !== 'none' && !scopeWritableBy(decide, service, agent, policy, scope)) {
                    const decision = decide('write', scope);
                    if (decision !== undefined) {
                        if (!decision.requestable)
                            throw writeDecisionError(decision, scope, 'write');
                        throw new MemoryToolError('SCOPE_NOT_WRITABLE', `作用域 ${scope} 不在本会话的可写范围内；编辑作用域信息需要写权限，先用 memory_scopes({ action: "request", scopes: ["${scope}"], permissions: ["write"] }) 申请，批准后重试。`);
                    }
                    if (policy?.level === 'normal') {
                        throw new MemoryToolError('SCOPE_NOT_WRITABLE', `作用域 ${scope} 不在本会话的可写范围内；编辑作用域信息需要写权限，先用 memory_scopes({ action: "request", scopes: ["${scope}"], permissions: ["write"] }) 申请，批准后重试。`);
                    }
                    throw scopeWriteBlockedError(policy, scope, 'write');
                }
                const description = wantDescription ? String(args.scopeDescription) : undefined;
                const name = wantName ? String(args.scopeName) : undefined;
                const by = sessionIdOf(agent) ?? 'agent';
                try {
                    const edited                      = { scope };
                    if (description !== undefined)
                        edited.description = service.describeScope (scope, description, by).description;
                    if (name !== undefined)
                        edited.name = service.renameScope (scope, name).name ?? '';
                    return edited;
                }
                catch (error) {
                    throw toolError(error);
                }
            }
            if (args.action === 'request') {
                if (typeof service.requestScopeGrants !== 'function') {
                    throw new MemoryToolError('SCOPES_UNAVAILABLE', '当前 provider 不支持作用域权限申请（请升级 @pu-han/recallnest）');
                }
                const rawScopes = Array.isArray(args.scopes)
                    ? args.scopes.map((scope) => String(scope).trim()).filter((scope) => scope !== '')
                    : [];
                if (rawScopes.length === 0) {
                    throw new MemoryToolError('REQUESTS_REQUIRED', 'action="request" 需要 scopes 数组（要申请的作用域键）');
                }
                const normalizedScopes           = [];
                for (const raw of rawScopes) {
                    const resolved = resolveScope(opts, service, exec, raw, 'read');
                    if (resolved.all === true) {
                        throw new MemoryToolError('SCOPE_NOT_WRITABLE', "scope 'all' cannot be requested; name one scope");
                    }
                    const scope = resolved.scope ?? currentSessionScope(service, exec);
                    if (scope === undefined) {
                        throw new MemoryToolError('SCOPE_INVALID', `scope "${raw}" could not be resolved; use a concrete scope name (e.g. 'dsh-plugin-dev')`);
                    }
                    if (!normalizedScopes.includes(scope))
                        normalizedScopes.push(scope);
                }
                if (normalizedScopes.length > 5) {
                    throw new MemoryToolError('REQUESTS_TOO_MANY', '一次最多申请 5 个作用域；请分批申请');
                }
                const scopes = normalizedScopes;
                const permissions = Array.isArray(args.permissions)
                    ? [...new Set(args.permissions.filter((permission)                                 => permission === 'read' || permission === 'write'))]
                    : ['read'         ];
                const requested = permissions.length > 0 ? permissions : ['read'         ];
                const requests = scopes.map((scope) => ({ scope, permissions: requested }));
                const reason = typeof args.reason === 'string' ? args.reason.trim() : '';
                try {
                    const result = await service.requestScopeGrants(agent, {
                        requests,
                        ...(reason !== '' ? { reason } : {}),
                        ...(args.description !== undefined ? { description: args.description } : {}),
                        ...(exec     
                                                 
                                     )?.signal !== undefined
                            ? { signal: (exec     
                                                         
                                 ).signal }
                            : {},
                    });
                    return {
                        results: result.results,
                        ...(result.outcome !== undefined ? { outcome: result.outcome } : {}),
                    };
                }
                catch (error) {
                    throw toolError(error);
                }
            }
            if (typeof service.scopeCatalog !== 'function') {
                throw new MemoryToolError('SCOPES_UNAVAILABLE', '当前 provider 不支持作用域目录（请升级 @pu-han/recallnest）');
            }
            let all                         ;
            try {
                all = service.scopeCatalog(agent);
            }
            catch (error) {
                throw toolError(error);
            }
            const filtered = args.includeOutOfScope === false ? all.filter((item) => item.inScope) : all;
            const limit = args.limit !== undefined ? Math.min(200, Math.max(1, args.limit)) : 50;
            return {
                scopes: filtered.slice(0, limit),
                total: filtered.length,
                omitted: Math.max(0, filtered.length - limit),
            };
        },
    };
}
export const GET_FIELDS = [
    'content',
    'summary',
    'scope',
    'kind',
    'tags',
    'importance',
    'createdAt',
    'updatedAt',
    'expiresAt',
    'validFrom',
    'validUntil',
    'triggers',
    'supersedes',
    'initial',
    'attachments',
]         ;
                                                   
export const DEFAULT_GET_FIELDS             = ['content', 'scope', 'kind', 'tags'];
                          
                  
                                 
                          
                     
                         
 
                         
               
                                       
                            
                         
                       
                      
                
                      
                               
      
 
const FIELD_BY_LOWER = new Map                  (GET_FIELDS.map((field) => [field.toLowerCase(), field]));
export function resolveGetFields(raw                   )             {
    if (raw === undefined || raw === null)
        return [...DEFAULT_GET_FIELDS];
    const items = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[,\s]+/) : null;
    if (items === null) {
        throw new MemoryToolError('FIELDS_INVALID', `fields must be an array or a comma-separated string; allowed: ${GET_FIELDS.join(', ')}`);
    }
    const fields             = [];
    const invalid           = [];
    for (const item of items) {
        const key = String(item).trim().toLowerCase();
        if (key === '')
            continue;
        const field = FIELD_BY_LOWER.get(key);
        if (field !== undefined) {
            if (!fields.includes(field))
                fields.push(field);
        }
        else if (!invalid.includes(key)) {
            invalid.push(key);
        }
    }
    if (invalid.length > 0) {
        throw new MemoryToolError('FIELDS_INVALID', `unknown field(s): ${invalid.join(', ')}; allowed: ${GET_FIELDS.join(', ')}`);
    }
    if (fields.length === 0) {
        throw new MemoryToolError('FIELDS_EMPTY', `fields 不能为空；可用：${GET_FIELDS.join(', ')}`);
    }
    return fields;
}
function pickGetFields(service   
                                                                
             , record                 , fields            , summaryChars        )            {
    const out            = { id: record.id };
    for (const field of fields) {
        switch (field) {
            case 'content':
                out.content = record.content;
                break;
            case 'summary':
                out.summary = summarize(record.content, summaryChars);
                break;
            case 'scope':
                out.scope = record.scope;
                break;
            case 'kind':
                out.kind = record.kind;
                break;
            case 'tags':
                out.tags = Array.isArray(record.tags) ? record.tags : [];
                break;
            case 'importance':
                out.importance = record.importance;
                break;
            case 'createdAt':
                out.createdAt = record.createdAt;
                break;
            case 'updatedAt':
                out.updatedAt = record.updatedAt;
                break;
            case 'expiresAt':
                if (record.expiredAt !== undefined)
                    out.expiresAt = record.expiredAt;
                break;
            case 'validFrom':
                if (record.validFrom !== undefined)
                    out.validFrom = record.validFrom;
                break;
            case 'validUntil':
                if (record.validUntil !== undefined)
                    out.validUntil = record.validUntil;
                break;
            case 'triggers':
                if (Array.isArray(record.triggers))
                    out.triggers = record.triggers;
                break;
            case 'supersedes':
                if (record.supersedes !== undefined && record.supersedes !== '')
                    out.supersedes = record.supersedes;
                break;
            case 'initial':
                if (record.initial === true)
                    out.initial = true;
                break;
            case 'attachments':
                if (Array.isArray(record.attachments) && record.attachments.length > 0)
                    out.attachments = record.attachments.map((item) => {
                        const entry = { ...item };
                        if (typeof entry.sha256 === 'string' && typeof service?.attachmentFilePath === 'function') {
                            const path = service.attachmentFilePath(entry.sha256);
                            if (path !== undefined)
                                entry.path = path;
                        }
                        return entry;
                    });
                break;
        }
    }
    return out;
}
export function memoryGetTool(opts                    )                               {
    return {
        name: 'memory_get',
        description: 'Fetch memories by id or by the 8-char id prefix shown in search/recall/digest output. Default fields: content + scope + kind + tags; pass fields to fetch only what you need (e.g. ["summary"], ["tags"], ["updatedAt"], ["attachments"]).',
        parameters: {
            ids: { type: 'array', items: { type: 'string' }, description: '记忆 id 或摘要开头的 8 位前缀,1~50 个', required: true },
            fields: {
                type: 'array',
                items: { type: 'string' },
                description: `只取这些字段，省略=${DEFAULT_GET_FIELDS.join('+')}；可选：${GET_FIELDS.join(' / ')}（id 始终返回）`,
            },
            summaryChars: { type: 'number', description: `summary 字段的字数上限（默认 ${DEFAULT_SUMMARY_CHARS}，20~2000）` },
            quality: { type: 'number', description: '本次取用的质量 1~4（1 几乎没用/记错，3 一般成功，4 非常有用）；影响该记忆的稳定性与效用，省略按 3 计。' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args         , exec          )                     {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            const ids = Array.isArray(args.ids)
                ? [...new Set(args.ids.map(String).filter((id) => id.trim() !== ''))].slice(0, 50)
                : [];
            if (ids.length === 0)
                throw toolError(new Error('ids 不能为空'));
            if (typeof service.getByIds !== 'function') {
                throw toolError(new Error('当前 provider 不支持 memory_get（请升级 @pu-han/recallnest）'));
            }
            const fields = resolveGetFields(args.fields);
            const chars = resolveSummaryChars(args.summaryChars);
            try {
                const all = service.getByIds(ids);
                const policy = visibilityPolicy(service, agent);
                const decide = decisionMaker(service, agent);
                const level = policy?.level ?? 'none';
                const inside = all.filter((record) => recordAllowed(decide, policy, record.scope, record.kind));
                const outside = all.filter((record) => !recordAllowed(decide, policy, record.scope, record.kind));
                const needsApproval = outside.filter((record) => recordRequestable(decide, policy, record.scope, record.kind));
                let verdict                             ;
                if (needsApproval.length > 0 && level === 'normal') {
                    verdict = await askOutOfScope(service, agent, policy, 'memory_get', ids.join(' '), needsApproval, 'read', (exec     
                                             
                                 )?.signal, descriptionOf(args.description));
                }
                const approvedOutside = verdict === undefined
                    ? []
                    : verdict.outcome !== 'allowed-once'
                        ? []
                        : verdict.allowedIds === undefined
                            ? needsApproval
                            : needsApproval.filter((record) => verdict .allowedIds .has(record.id));
                const insideIds = new Set(inside.map((record) => record.id));
                const approvedIds = new Set(approvedOutside.map((record) => record.id));
                const found = all.filter((record) => insideIds.has(record.id) || approvedIds.has(record.id));
                const denied = outside.length - approvedOutside.length;
                const approvedIdSet = new Set(approvedOutside.map((record) => record.id));
                const deniedRecords = outside.filter((record) => !approvedIdSet.has(record.id));
                const reason = denied > 0
                    ? withheldReasonFor(decide, policy, deniedRecords.map((record) => ({ scope: record.scope, kind: record.kind })), verdict)
                    : undefined;
                if (found.length > 0) {
                    service.getByIds(found.map((record) => record.id), {
                        trackUse: true,
                        ...(typeof args.quality === 'number' && Number.isFinite(args.quality) ? { quality: args.quality } : {}),
                    });
                }
                return {
                    records: found.map((r) => pickGetFields(service, r, fields, chars)),
                    fields,
                    missing: ids.filter((token) => !all.some((r) => r.id === token || r.id.startsWith(token))),
                    ...(reason !== undefined
                        ? { withheld: { count: denied, reason } }
                        : {}),
                };
            }
            catch (error) {
                throw toolError(error);
            }
        },
    };
}
                            
                                          
                   
                
                                    
                    
                         
 
                              
                                         
                                                                                         
                              
                     
                   
                      
                     
       
                     
                           
                  
 
const BLOCK_NOTE_SESSION = '会话级屏蔽只影响本会话（含子 Agent），随时用 memory_block({action:"unblock"}) 解除。';
const BLOCK_NOTE_WORKSPACE = '工作区级屏蔽影响该工作区所有会话（含历史与将来），需要用户审批；解除同样需要审批。';
const BLOCK_NOTE_RULE = '目标里含「硬性规则」：规则被屏蔽必须由用户确认，已提交审批。';
export function memoryBlockTool(opts                    )                                   {
    return {
        name: 'memory_block',
        description: 'Hide memories that are irrelevant to the current task so they stop appearing in search, injection and the scope catalog — without deleting anything. Use it proactively: when recall/digest keeps injecting records that clearly belong to another project or stack, block them by record id (no approval, reversible) instead of tolerating the noise or deleting them. Blocking by record id/prefix needs no approval; blocking a whole scope, a rule (kind="rule"), or anything at workspace level raises an approval dialog for the user. action="unblock" removes a block; action="list" shows the active blocks. Blocks are recoverable: the data is never touched.',
        parameters: {
            action: {
                type: 'string',
                enum: ['block', 'unblock', 'list'],
                description: 'block = 屏蔽（默认）；unblock = 解除；list = 查看当前屏蔽清单',
            },
            scope: {
                type: 'string',
                description: '要屏蔽 / 解除的作用域键（如 global / project:<路径> / session:<id> / 自定义名）。按作用域屏蔽需要用户审批。',
            },
            id: {
                type: 'string',
                description: '要屏蔽 / 解除的记录 id 或 8 位前缀。按 id 屏蔽不需要审批；但目标是规则时仍需审批。',
            },
            level: {
                type: 'string',
                enum: ['session', 'workspace'],
                description: 'session（默认）= 只影响本会话，不审批；workspace = 影响该工作区所有会话（含历史与将来），必须审批。',
            },
            reason: { type: 'string', description: '为什么屏蔽（一句话，展示在面板与审批卡上）' },
            description: { type: 'string', description: '本次调用的用途（普通限制下必填，审批弹窗会展示给用户）' },
        },
        async execute(args, exec) {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            const action = args.action ?? 'block';
            if (action === 'list') {
                const blocks = typeof service.listBlocks === 'function' ? service.listBlocks(agent) : [];
                return { action, outcome: 'listed', blocks };
            }
            if (typeof service.requestBlock !== 'function') {
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持屏蔽（请升级 @pu-han/recallnest 到 0.32.0+）'));
            }
            const level                          = args.level === 'workspace' ? 'workspace' : 'session';
            const scope = typeof args.scope === 'string' ? args.scope.trim() : '';
            const id = typeof args.id === 'string' ? args.id.trim() : '';
            if (action === 'unblock') {
                if (scope === '' && id === '') {
                    throw toolError(new MemoryToolError('TARGET_REQUIRED', 'unblock 需要 scope 或 id'));
                }
                if (typeof service.unblock !== 'function') {
                    throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持解除屏蔽（请升级 @pu-han/recallnest 到 0.32.0+）'));
                }
                const results = service.unblock(agent, {
                    ...(args.level !== undefined ? { level } : {}),
                    ...(scope !== '' ? { scope } : {}),
                    ...(id !== '' ? { recordId: id } : {}),
                });
                const removed = results.reduce((sum, item) => sum + item.removed, 0);
                const blocks = typeof service.listBlocks === 'function' ? service.listBlocks(agent) : [];
                return {
                    action,
                    outcome: removed > 0 ? 'unblocked' : 'unavailable',
                    blocks,
                    removed,
                    ...(removed === 0 ? { note: '没有找到匹配的屏蔽记录（可能已经被解除）。' } : {}),
                };
            }
            if (scope === '' && id === '') {
                throw toolError(new MemoryToolError('TARGET_REQUIRED', 'block 需要 scope 或 id：按 id 屏蔽不需要审批，按作用域屏蔽会弹审批'));
            }
            try {
                const result = await service.requestBlock(agent, {
                    ...(scope !== '' ? { scope } : {}),
                    ...(id !== '' ? { id } : {}),
                    level,
                    ...(args.reason !== undefined ? { reason: args.reason } : {}),
                    ...(args.description !== undefined ? { description: args.description } : {}),
                    tool: 'memory_block',
                    ...((exec     
                                             
                                 )?.signal !== undefined
                        ? { signal: (exec     
                                                     
                             ).signal }
                        : {}),
                });
                const notes           = [];
                if (result.outcome === 'blocked') {
                    notes.push(level === 'workspace' ? BLOCK_NOTE_WORKSPACE : BLOCK_NOTE_SESSION);
                    if (result.containsRule === true)
                        notes.push(BLOCK_NOTE_RULE);
                }
                else if (result.outcome === 'rejected') {
                    notes.push('用户拒绝了这次屏蔽；记忆保持原样。');
                }
                else if (result.outcome === 'timeout') {
                    notes.push('审批超时，屏蔽没有生效；记忆保持原样。');
                }
                else {
                    notes.push('当前环境无法发起屏蔽（缺少会话或工作区上下文）。');
                }
                return {
                    action,
                    outcome: result.outcome,
                    blocks: result.blocks,
                    ...(result.records.length > 0 ? { records: result.records } : {}),
                    ...(result.containsRule === true ? { containsRule: true } : {}),
                    note: notes.join(' '),
                };
            }
            catch (error) {
                throw toolError(error);
            }
        },
    };
}
                                                                                                                           
                            
                       
                
                  
                          
                  
                    
                      
                     
                     
                     
                         
 
                              
                       
                            
                
                         
                          
                                 
                             
      
                                 
                  
                                   
                     
 
function findHook(service                   , raw        )                 {
    const needle = raw.trim();
    if (needle === '')
        throw new MemoryToolError('HOOK_ID_REQUIRED', '需要 id：先用 action="list" 看现有钩子');
    if (typeof service.listHooks !== 'function') {
        throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持记忆钩子（请升级 @pu-han/recallnest）');
    }
    const all = service.listHooks();
    const exact = all.find((hook) => hook.id === needle);
    if (exact !== undefined)
        return exact;
    const matches = all.filter((hook) => hook.id.startsWith(needle) || hook.name === needle);
    if (matches.length === 1)
        return matches[0] ;
    if (matches.length === 0)
        throw new MemoryToolError('HOOK_NOT_FOUND', `没有找到钩子 ${needle}`);
    throw new MemoryToolError('HOOK_AMBIGUOUS', `前缀 ${needle} 命中 ${matches.length} 个钩子，请给更长的 id`);
}
const HOOKS_TOOL_DESCRIPTION = 'Manage executable memory hooks: scripts attached to rule memories that the plugin runs at a fixed phase. '
    + 'before-save validates a memory and can REJECT the save; after-save only observes; before-inject parses text before it enters context. '
    + 'Hook code lives in hooks.json and is NEVER part of memory search/list/digest. '
    + 'Deleting a hook is IRREVERSIBLE — action="delete" requires a two-step confirmation: first call without confirm to get a preview, then repeat with confirm="<hook name or id>". '
    + 'Load the `memory-hook-scripts` skill (via the `skill` tool) before writing code — it documents the entry-function names, the sandbox API, the return contract and ready-made examples.';
export function memoryHooksTool(opts                    )                                   {
    return {
        name: 'memory_hooks',
        description: HOOKS_TOOL_DESCRIPTION,
        parameters: {
            action: {
                type: 'string',
                enum: ['list', 'get', 'save', 'delete', 'approve', 'revoke-approval', 'enable', 'disable', 'run'],
                required: true,
                description: 'list=列全部（不含代码）；get=读代码；save=新建/更新；delete=删除（不可逆，**必须二次确认**：先不带 confirm 调用拿预览，再带 confirm="<钩子的 name 或 id>" 重复调用才真删）；approve=批准代码使其运行；revoke-approval=撤销批准（代码保留、变回待批准、不再运行）；enable/disable=旧别名（等同 approve/revoke-approval）；run=拿一段正文试跑（不写记忆）。',
            },
            id: { type: 'string', description: '钩子 id（或唯一前缀 / 名字）；get/delete/approve/revoke-approval/enable/disable/run 必填' },
            confirm: { type: 'string', description: 'delete 专用二次确认：值必须等于目标钩子的 name 或完整 id。删除不可逆（hooks.json 直接覆盖、无回收站），不带或写错只返回待删预览、不会删除。' },
            code: { type: 'string', description: '脚本源码（save 必填）。入口函数名与返回约定见技能 memory-hook-scripts。' },
            phase: {
                type: 'string',
                enum: ['before-save', 'after-save', 'before-inject'],
                description: '运行时机；省略 = 更新时沿用旧值，新建默认 before-save。',
            },
            name: { type: 'string', description: '显示名（面板与审批卡用）' },
            ruleId: {
                type: 'string',
                description: '可选：把钩子关联到一条规则记忆（报错时带 id，可用 memory_get 取全文）。'
                    + '**省略 = 通用钩子**（不挂任何记忆，靠 scopes/kinds/phase 与脚本里的 ctx 决定何时自动执行）。更新时省略 = 保留旧关联。',
            },
            scopes: { type: 'array', items: { type: 'string' }, description: '适用作用域键；省略 = 全部适用（更新时保留旧值）' },
            kinds: { type: 'array', items: { type: 'string' }, description: '适用记忆类型（fact/rule/...）；省略 = 全部适用' },
            content: { type: 'string', description: 'run 试跑用的正文（只跑脚本，不写记忆）' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args           , exec          )                       {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            if (typeof service.listHooks !== 'function') {
                throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持记忆钩子（请升级 @pu-han/recallnest）');
            }
            const action = args.action;
            const settings = typeof service.hookSettings === 'function' ? service.hookSettings() : undefined;
            const withApproval = (hook                )                 => typeof service.hookPendingApproval === 'function'
                ? { ...hook, pendingApproval: service.hookPendingApproval(hook.id) }
                : hook;
            if (action === 'list') {
                return {
                    action,
                    hooks: service.listHooks().map(withApproval),
                    ...(settings !== undefined ? { settings } : {}),
                };
            }
            if (action === 'get') {
                const hook = findHook(service, args.id ?? '');
                return { action, hooks: [withApproval(hook)], ...(settings !== undefined ? { settings } : {}) };
            }
            if (action === 'save') {
                const code = typeof args.code === 'string' ? args.code : '';
                if (code.trim() === '')
                    throw new MemoryToolError('HOOK_CODE_REQUIRED', 'save 需要 code（脚本源码）');
                if (typeof service.saveHook !== 'function') {
                    throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持记忆钩子（请升级 @pu-han/recallnest）');
                }
                const existing = args.id !== undefined && args.id !== '' ? findHook(service, args.id) : undefined;
                const phase = args.phase ?? existing?.phase ?? 'before-save';
                let saved                ;
                try {
                    saved = service.saveHook({
                        ...(existing !== undefined ? { id: existing.id } : {}),
                        ...(args.name !== undefined ? { name: args.name } : existing !== undefined ? { name: existing.name } : {}),
                        phase,
                        code,
                        ...(args.scopes !== undefined ? { scopes: args.scopes.map(String) } : { scopes: existing?.scopes ?? [] }),
                        ...(args.kinds !== undefined ? { kinds: args.kinds.map(String) } : { kinds: existing?.kinds ?? [] }),
                        ...(args.description !== undefined ? { description: args.description } : {}),
                        createdBy: 'agent',
                        ...(args.ruleId !== undefined
                            ? { ruleId: args.ruleId }
                            : existing?.ruleId !== undefined ? { ruleId: existing.ruleId } : {}),
                    });
                }
                catch (error) {
                    throw toolError(error);
                }
                let approval = 'not-needed';
                if (typeof service.requestHookApproval === 'function') {
                    try {
                        approval = await service.requestHookApproval(agent, saved.id, {
                            ...(args.description !== undefined ? { description: args.description } : {}),
                            ...((exec     
                                                     
                                         )?.signal !== undefined
                                ? { signal: (exec     
                                                             
                                     ).signal }
                                : {}),
                        });
                    }
                    catch {
                        approval = 'unavailable';
                    }
                }
                return {
                    action,
                    hooks: [withApproval(saved)],
                    ...(settings !== undefined ? { settings } : {}),
                    note: approvalNote(approval),
                };
            }
            if (action === 'delete') {
                const hook = findHook(service, args.id ?? '');
                if (typeof service.deleteHook !== 'function') {
                    throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持记忆钩子');
                }
                const confirmation = typeof args.confirm === 'string' ? args.confirm.trim() : '';
                const matches = confirmation !== '' && (confirmation === hook.name || confirmation === hook.id);
                if (!matches) {
                    return {
                        action,
                        hooks: [withApproval(hook)],
                        requiresConfirmation: true,
                        removed: 0,
                        note: `删除钩子「${hook.name}」是不可逆的（直接从 hooks.json 移除，没有回收站）。这是第一次确认：如确要删除，请用同样的 id 再调用一次并带上 confirm="${hook.name}"（或 confirm="${hook.id}"）；confirm 不符则不会删除。`,
                    };
                }
                const deleted = service.deleteHook(hook.id);
                return {
                    action,
                    hooks: service.listHooks().map(withApproval),
                    removed: deleted ? 1 : 0,
                    note: deleted ? `已删除钩子 ${hook.name}。` : '这个钩子已经不存在了。',
                };
            }
            if (action === 'approve') {
                const hook = findHook(service, args.id ?? '');
                if (typeof service.requestHookApproval !== 'function') {
                    throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持记忆钩子审批');
                }
                let outcome        ;
                try {
                    outcome = await service.requestHookApproval(agent, hook.id, {
                        ...(args.description !== undefined ? { description: args.description } : {}),
                        ...((exec     
                                                 
                                     )?.signal !== undefined
                            ? { signal: (exec     
                                                         
                                 ).signal }
                            : {}),
                    });
                }
                catch {
                    outcome = 'unavailable';
                }
                const fresh = typeof service.getHook === 'function' ? service.getHook(hook.id) : undefined;
                return {
                    action,
                    hooks: fresh !== undefined ? [withApproval(fresh)] : [],
                    note: approvalNote(outcome),
                };
            }
            if (action === 'revoke-approval') {
                const hook = findHook(service, args.id ?? '');
                if (typeof service.revokeHookApproval !== 'function') {
                    throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持撤销批准（请升级 @pu-han/recallnest）');
                }
                const revoked = service.revokeHookApproval(hook.id);
                const fresh = typeof service.getHook === 'function' ? service.getHook(hook.id) : undefined;
                return {
                    action,
                    hooks: fresh !== undefined ? [withApproval(fresh)] : [],
                    note: revoked
                        ? `已撤销「${hook.name}」的批准：代码保留，但变回待批准，**不会运行**。`
                        : `「${hook.name}」本来就没有批准过。`,
                };
            }
            if (action === 'enable' || action === 'disable') {
                const hook = findHook(service, args.id ?? '');
                if (action === 'disable') {
                    if (typeof service.revokeHookApproval !== 'function') {
                        throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持撤销批准（请升级 @pu-han/recallnest）');
                    }
                    const revoked = service.revokeHookApproval(hook.id);
                    const fresh = typeof service.getHook === 'function' ? service.getHook(hook.id) : undefined;
                    return {
                        action,
                        hooks: fresh !== undefined ? [withApproval(fresh)] : [],
                        note: `「停用」已更名为「撤销批准」：${revoked ? '已撤销批准，代码保留但**不会运行**。' : '本来就未批准。'}`,
                    };
                }
                if (typeof service.approveHook !== 'function') {
                    throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持批准');
                }
                service.approveHook(hook.id);
                const fresh = typeof service.getHook === 'function' ? service.getHook(hook.id) : undefined;
                return {
                    action,
                    hooks: fresh !== undefined ? [withApproval(fresh)] : [],
                    note: '「启用」已更名为「批准」：已批准这段代码，从现在起会运行。',
                };
            }
            const hook = findHook(service, args.id ?? '');
            if (typeof service.runHookTrial !== 'function') {
                throw new MemoryToolError('HOOKS_UNSUPPORTED', '当前 memory provider 不支持记忆钩子试跑（请升级 @pu-han/recallnest）');
            }
            const content = typeof args.content === 'string' && args.content.trim() !== ''
                ? args.content
                : throwErr(new MemoryToolError('HOOK_CONTENT_REQUIRED', 'run 需要 content：拿一段正文让脚本跑一次'));
            const input = {
                memory: {
                    scope: (args.scopes ?? hook.scopes)[0] ?? 'global',
                    kind: (args.kinds ?? hook.kinds)[0] ?? 'rule',
                    content,
                    tags: [],
                    importance: 0.8,
                },
                tool: 'memory_hooks',
                settings: { digestChars: 160, impressionChars: 120, recallChars: 300 },
            };
            const mine = service.runHookTrial(hook.id, input);
            const verdict = mine[0];
            const ruleRef = verdict?.hook.ruleId !== undefined && verdict.hook.ruleId !== ''
                ? `（关联规则记忆 ${verdict.hook.ruleId}，可用 memory_get 取全文）`
                : '';
            const note = verdict === undefined
                ? '脚本没有命中这次输入（作用域/类型过滤把它排除了）。'
                : verdict.error !== undefined
                    ? `脚本运行失败：${verdict.error}`
                    : verdict.ok
                        ? `脚本判定：通过。${ruleRef}`
                        : `脚本判定：不通过 —— ${verdict.message ?? '（脚本没给 message）'}${ruleRef}`;
            return { action, hooks: [withApproval(hook)], outcomes: mine, note };
        },
    };
}
function throwErr(error       )        {
    throw error;
}
function approvalNote(outcome        )         {
    switch (outcome) {
        case 'approved':
            return '用户已批准这段代码，从现在起会按这个时机运行。';
        case 'not-needed':
            return '这段代码之前已经批准过（同一份代码不会重复打扰用户）。';
        case 'rejected':
            return '用户拒绝运行这段代码：钩子已保存但**处于未批准状态，不会运行**。改脚本或让用户批准后才能生效。';
        case 'timeout':
            return '等待用户批准超时：钩子已保存但**不会运行**，需要用户批准后才生效。';
        default:
            return '当前环境无法发起代码审批：钩子已保存但**不会运行**。';
    }
}
export function memoryCoreTool(opts                    )                                                             {
    return {
        name: 'memory_core',
        description: 'Read or update the three always-in-context core memory blocks: identity (who this agent is), profile (stable facts about the user), goal (what the current work is about). These blocks are injected into every turn and are NOT searchable records — use memory_save for ordinary memories. action="get" shows the current blocks; action="set" writes a new version (empty content clears it); action="history" lists recent versions; action="restore" brings back a version by number.',
        parameters: {
            action: { type: 'string', enum: ['get', 'set', 'history', 'restore'], description: 'get（默认）/ set / history / restore' },
            slot: { type: 'string', enum: ['identity', 'profile', 'goal'], description: '要操作的槽位' },
            content: { type: 'string', description: 'set 时的正文；传空串表示清空该槽位' },
            version: { type: 'number', description: 'restore 时要恢复的版本号' },
            expectedVersion: { type: 'number', description: 'set 时的乐观并发校验：版本不匹配则拒绝' },
        },
        async execute(args, exec) {
            const service = svc(opts);
            const agent = agentOf(exec);
            const action = typeof args.action === 'string' ? args.action : 'get';
            if (typeof service.coreSet !== 'function') {
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持核心记忆块（请升级 @pu-han/recallnest）'));
            }
            if (action === 'get') {
                const blocks                  
                                    
                                    
                   = {};
                for (const [slot, block] of Object.entries(service.coreBlocks?.() ?? {})) {
                    if (block !== undefined)
                        blocks[slot] = block;
                }
                return { blocks };
            }
            const slot = String(args.slot ?? '');
            if (slot !== 'identity' && slot !== 'profile' && slot !== 'goal') {
                throw toolError(new MemoryToolError('CORE_SLOT_INVALID', 'slot 只能是 identity / profile / goal'));
            }
            if (action === 'history') {
                return { slot, versions: service.coreHistory?.(slot) ?? [] };
            }
            if (action === 'restore') {
                const version = Number(args.version);
                const versions = service.coreHistory?.(slot) ?? [];
                const target = versions.find((item) => item.version === version);
                if (target === undefined) {
                    throw toolError(new MemoryToolError('CORE_VERSION_UNKNOWN', `没有找到 ${slot} 的 v${version}`));
                }
                const state = service.coreSet({ slot, content: target.content, agent });
                return { slot, restoredFrom: version, state };
            }
            const content = typeof args.content === 'string' ? args.content : '';
            const expectedVersion = typeof args.expectedVersion === 'number' ? args.expectedVersion : undefined;
            const state = service.coreSet({ slot, content, agent, ...(expectedVersion !== undefined ? { expectedVersion } : {}) });
            return { slot, state };
        },
    };
}
export function memoryMaintainTool(opts                    )                                                             {
    return {
        name: 'memory_maintain',
        description: 'Run the memory maintenance pass now instead of waiting for the hourly timer: purge expired records, evict over-capacity ones, mark dormant records, consolidate clusters, prune empty session scopes and return the current health report. purgeTombstones=true also physically removes soft-deleted records before their retention window ends (irreversible — only use when the user asks for a clean-up).',
        parameters: {
            purgeTombstones: { type: 'boolean', description: 'true = 立即物理清除软删（墓碑）记录，不等保留期；不可恢复' },
        },
        async execute(args) {
            const service = svc(opts);
            if (typeof service.runHousekeeping !== 'function') {
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持维护接口（请升级 @pu-han/recallnest）'));
            }
            const result = service.runHousekeeping({ forcePurgeTombstones: args.purgeTombstones === true });
            return {
                purged: result.purged.length,
                evicted: result.evicted.length,
                dormant: result.dormant.length,
                archived: result.archived.length,
                tombstones: result.tombstones.length,
                consolidated: result.consolidated.length,
                prunedScopes: result.prunedScopes.length,
                attachmentsRemoved: result.attachmentsRemoved,
                ...(result.health !== undefined ? { health: result.health } : {}),
            };
        },
    };
}
async function resolveRecordId(service                   , raw         , agent          )                  {
    const wanted = typeof raw === 'string' ? raw.trim() : '';
    if (wanted === '')
        throw new MemoryToolError('TARGET_REQUIRED', 'provide a memory id');
    const candidates = typeof service.getByIds === 'function' ? service.getByIds([wanted]) : [];
    const exact = candidates.find((record) => record.id === wanted);
    if (exact !== undefined)
        return exact.id;
    if (candidates.length === 0)
        throw new MemoryToolError('RECORD_NOT_FOUND', `id ${wanted} not found`);
    if (candidates.length > 1)
        throw new MemoryToolError('TARGET_AMBIGUOUS', `id ${wanted} 命中 ${candidates.length} 条记忆，请提供更长的 id 前缀`);
    const record = candidates[0] ;
    if (agent !== undefined) {
        const policy = visibilityPolicy(service, agent);
        if (policy !== undefined && policy.level !== 'none') {
            const decide = decisionMaker(service, agent);
            if (!recordAllowed(decide, policy, record.scope, record.kind)) {
                throw new MemoryToolError(policy.level === 'absolute' ? 'VISIBILITY_ABSOLUTE' : 'VISIBILITY_APPROVAL_REQUIRED', policy.level === 'absolute'
                    ? `记录 ${record.id} 不在本会话的可见范围内（绝对隔离）`
                    : `记录 ${record.id} 不在本会话的可操作范围内，需要用户确认`);
            }
        }
    }
    return record.id;
}
export function memoryLinkTool(opts                    )                                                             {
    return {
        name: 'memory_link',
        description: '建立两条记忆之间的显式关联（related / supports / contradicts / supersedes）。显式关联会参与图增强召回，比"实体共现"更可信；重复建立同一条边是幂等的。',
        parameters: {
            from: { type: 'string', description: '起点记忆 id（完整 id 或 8 位前缀）' },
            to: { type: 'string', description: '终点记忆 id' },
            relation: { type: 'string', enum: ['related', 'supports', 'contradicts', 'supersedes', 'caused_by', 'before', 'part_of'], description: '关系类型；caused_by/before/part_of 是时序-因果边，权重高于普通关联' },
            note: { type: 'string', description: '可选说明' },
        },
        async execute(args, exec) {
            const service = svc(opts);
            if (typeof service.linkMemories !== 'function')
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持显式关联（请升级 @pu-han/recallnest）'));
            const from = await resolveRecordId(service, args.from, agentOf(exec));
            const to = await resolveRecordId(service, args.to, agentOf(exec));
            const relation = typeof args.relation === 'string' && ['related', 'supports', 'contradicts', 'supersedes', 'caused_by', 'before', 'part_of'].includes(args.relation)
                ? args.relation                                                                                              
                : 'related';
            const result = service.linkMemories({
                from,
                to,
                relation,
                ...(typeof args.note === 'string' && args.note.trim() !== '' ? { note: args.note.trim() } : {}),
            });
            return { id: result.link.id, from: result.link.from, to: result.link.to, relation: result.link.relation, created: result.created };
        },
    };
}
export function memoryTimelineTool(opts                    )                                                             {
    return {
        name: 'memory_timeline',
        description: '按时间线浏览记忆：返回某段时间内创建 / 更新 / 被修正 / 被删除的记录（最新在前）。适合回答"最近记了什么""那段时间发生了什么"。',
        parameters: {
            since: { type: 'number', description: '起始时间（毫秒时间戳）' },
            until: { type: 'number', description: '结束时间（毫秒时间戳）' },
            scopes: { type: 'array', items: { type: 'string' }, description: '限定作用域列表；省略则全部可见作用域' },
            limit: { type: 'number', description: '最多返回条数（默认 50，上限 500）' },
        },
        async execute(args, exec) {
            const service = svc(opts);
            if (typeof service.timeline !== 'function')
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持时间线（请升级 @pu-han/recallnest）'));
            const events = service.timeline({
                ...(typeof args.since === 'number' ? { since: args.since } : {}),
                ...(typeof args.until === 'number' ? { until: args.until } : {}),
                ...(Array.isArray(args.scopes) ? { scopes: args.scopes.map(String) } : {}),
                ...(typeof args.limit === 'number' ? { limit: args.limit } : {}),
                ...(agentOf(exec) !== undefined ? { agent: agentOf(exec) } : {}),
            });
            return { count: events.length, events };
        },
    };
}
export function memoryPinTool(opts                    )                                                             {
    return {
        name: 'memory_pin',
        description: '把一条记忆钉住：钉住的记录不会被容量淘汰、不会被标记休眠，用于保护关键约定与长期事实。pinned=false 取消钉住。',
        parameters: {
            id: { type: 'string', description: '记忆 id（完整 id 或 8 位前缀）' },
            pinned: { type: 'boolean', description: 'true=钉住（默认）/ false=取消' },
        },
        async execute(args, exec) {
            const service = svc(opts);
            if (typeof service.pinRecord !== 'function')
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持钉住（请升级 @pu-han/recallnest）'));
            const id = await resolveRecordId(service, args.id, agentOf(exec));
            const record = service.pinRecord(id, args.pinned !== false);
            return { id: record.id, pinned: (record                        ).pinned === true };
        },
    };
}
export function memoryDiffTool(opts                    )                                                             {
    return {
        name: 'memory_diff',
        description: '查看一条记忆的版本链：沿 supersedes 追到最早版本，返回每次修正的时间、类型、重要度、标签与正文，并给出各版本之间变化的字段。',
        parameters: {
            id: { type: 'string', description: '记忆 id（完整 id 或 8 位前缀）' },
        },
        async execute(args, exec) {
            const service = svc(opts);
            if (typeof service.diffRecord !== 'function')
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持版本对比（请升级 @pu-han/recallnest）'));
            const agent = agentOf(exec);
            const id = await resolveRecordId(service, args.id, agent);
            const result = service.diffRecord(id, agent);
            const diffs                                                         = [];
            for (let i = 1; i < result.versions.length; i += 1) {
                const before = result.versions[i - 1] ;
                const after = result.versions[i] ;
                const changed           = [];
                if (before.content !== after.content) changed.push('content');
                if (before.kind !== after.kind) changed.push('kind');
                if (before.importance !== after.importance) changed.push('importance');
                if (before.tags.join(',') !== after.tags.join(',')) changed.push('tags');
                diffs.push({ from: before.id, to: after.id, changed });
            }
            return { chain: result.chain, versions: result.versions, diffs };
        },
    };
}
export function memoryRepairTool(opts                    )                                                             {
    return {
        name: 'memory_repair',
        description: '校验并修复记忆库文件：扫描每个 JSONL 作用域文件，报告无法解析或缺少 id/content 的行；mode="fix" 时把坏行隔离到 <file>.bad-<时间戳> 并重写文件；同时校验 ledger 哈希链。默认只检查（check），不修改任何数据。',
        parameters: {
            scope: { type: 'string', description: '只处理某个作用域（global / project:<路径> / session:<id>）；省略则全库' },
            mode: { type: 'string', enum: ['check', 'fix'], description: 'check（默认，只读）/ fix（隔离坏行并重写文件）' },
        },
        async execute(args) {
            const service = svc(opts);
            if (typeof service.repairStore !== 'function') {
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持修复接口（请升级 @pu-han/recallnest）'));
            }
            const mode = args.mode === 'fix' ? 'fix' : 'check';
            const report = service.repairStore({
                mode,
                ...(typeof args.scope === 'string' && args.scope !== '' ? { scope: args.scope } : {}),
            });
            return {
                mode: report.mode,
                totalBad: report.totalBad,
                fixed: report.fixed,
                ledger: report.ledger,
                scopes: report.scopes.map((scope) => ({
                    file: scope.file,
                    ...(scope.scope !== undefined ? { scope: scope.scope } : {}),
                    lines: scope.lines,
                    valid: scope.valid,
                    bad: scope.bad,
                    rewritten: scope.rewritten,
                    ...(scope.backupFile !== undefined ? { backupFile: scope.backupFile } : {}),
                })),
            };
        },
    };
}
export function memoryInsightTool(opts                    )                                                             {
    return {
        name: 'memory_insight',
        description: 'Metacognitive self-audit: read the memory system\'s own runtime signals (recent corrections, unresolved conflicts, low-utility records, stale rules, never-retrieved memories, hook veto rate, health score) and suggest what to review. action="report" only reads; action="reflect" also saves the findings as a kind=reflection candidate, which autoAdjudicate adopts or rejects by confidence threshold (default 0.6); action="evaluate" measures hard-sample retrieval quality with LLM rerank off vs on (needs LLM) and returns Recall/nDCG/latency delta. Pair with the memory-audit and memory-curator skills when processing the findings.',
        parameters: {
            action: { type: 'string', enum: ['report', 'reflect', 'tick', 'associate', 'evaluate'], description: 'report（默认，只读）/ reflect（额外写一条反思候选）/ tick（按节律跑自省与目标提案，到点才执行）/ associate（不用查询，按核心块种子自发联想）/ evaluate（硬样本检索质量：LLM 重排关/开对照）' },
            scope: { type: 'string', description: 'reflect 时反思候选保存到哪个作用域（默认当前项目）' },
        },
        async execute(args, exec) {
            const service = svc(opts);
            if (typeof service.insightReport !== 'function') {
                throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持自省报告（请升级 @pu-han/recallnest）'));
            }
            const action = typeof args.action === 'string' ? args.action : 'report';
            if (action === 'evaluate') {
                if (typeof service.rerankComparison !== 'function') {
                    throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持检索质量评估（请升级 @pu-han/recallnest）'));
                }
                const comparison = await service.rerankComparison({ limit: 5 });
                if (comparison === undefined)
                    return { evaluated: false, reason: 'llm-unavailable', hint: 'LLM 不可用时无法做重排对照；先确认 memory_status 里 LLM 可用。' };
                return { evaluated: true, ...comparison };
            }
            if (action === 'associate') {
                if (typeof service.associativeRecall !== 'function') {
                    throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持自发联想（请升级 @pu-han/recallnest）'));
                }
                const items = await service.associativeRecall();
                const blocks = service.coreBlocks?.() ?? {};
                const hasCore = Object.values(blocks).some((block) => block !== undefined && block !== null && block.content.trim() !== '');
                const hint = items.length === 0 && !hasCore
                    ? '核心块为空：自发联想以 identity / profile / goal 为种子。可先用 memory_core 写入任意一个槽位，再让联想跑起来。'
                    : undefined;
                return { items, ...(hint !== undefined ? { hint } : {}) };
            }
            if (action === 'tick') {
                if (typeof service.proactiveTick !== 'function') {
                    throw toolError(new MemoryToolError('UNSUPPORTED', '当前 provider 不支持认知节律（请升级 @pu-han/recallnest）'));
                }
                const tick = await service.proactiveTick();
                const report = service.insightReport();
                return {
                    ...report,
                    reflected: tick.reflected,
                    proposalIds: tick.proposalIds,
                    ...(tick.reflectionId !== undefined ? { reflectionId: tick.reflectionId } : {}),
                };
            }
            const report = service.insightReport();
            if (action !== 'reflect')
                return { ...report };
            const active = report.signals.filter((signal) => signal.severity !== 'ok');
            const lines = [
                `自省报告（${new Date(report.generatedAt).toISOString().slice(0, 10)}）：共 ${report.totals.records} 条记忆。`,
                ...active.map((signal) => `- ${signal.label}：${signal.detail}`),
                ...(report.suggestions.length > 0 ? [`建议：${report.suggestions.join(' ')}`] : []),
            ];
            const wanted = typeof args.scope === 'string' && args.scope.trim() !== '' ? args.scope.trim() : 'project';
            const resolvedWrite = resolveScope(opts, service, exec, wanted, 'write').scope;
            if (resolvedWrite === undefined)
                throw new MemoryToolError('SCOPE_INVALID', '反思候选没有可写入的作用域');
            const scope = resolvedWrite;
            const saved = await service.save({
                scope,
                ...(agentOf(exec) !== undefined ? { agent: agentOf(exec) } : {}),
                kind: 'reflection',
                content: lines.join('\n'),
                importance: 0.5,
                reflection: JSON.stringify({
                    status: 'candidate',
                    conclusion: report.suggestions[0] ?? '本次自省未发现需要立即处理的问题',
                    evidence: active.map((signal) => `${signal.label}：${signal.detail}`),
                    confidence: 0.6,
                    kindHint: 'note',
                    scopeHint: scope,
                }),
            });
            return { ...report, reflectionId: saved.id, scope: saved.scope };
        },
    };
}
                             
                                  
                      
                       
                  
                
                
                      
                   
                    
                         
 
                               
                                 
                            
                                      
                                            
                          
                             
                       
                         
                          
                    
                   
                      
                        
                        
 
export function memoryEventsTool(opts                    )                                     {
    return {
        name: 'memory_events',
        description: 'Query the temporal/event graph. action=timeline (default) returns facts ordered by event time, optionally filtered by episodeId / from / to / at / causesOf; action=graph returns a bounded visible subgraph (facts, episodes, causal edges). Use limit/offset for pagination; the result includes totalMatched/hasMore/nextOffset. Only records readable in the current session are included, and memory_block is respected.',
        parameters: {
            action: { type: 'string', enum: ['timeline', 'graph'], description: 'timeline（默认）按时间查询事件；graph 返回事件 / 情景 / 因果子图' },
            scopes: { type: 'array', items: { type: 'string' }, description: '要查询的作用域；省略或 all 查询当前可见作用域' },
            episodeId: { type: 'string', description: '只看同一 episode（情景）的事件' },
            from: { type: 'number', description: '起始时间（毫秒时间戳，含）' },
            to: { type: 'number', description: '结束时间（毫秒时间戳，含）' },
            at: { type: 'number', description: '只保留该时刻有效的记忆（毫秒时间戳）' },
            causesOf: { type: 'string', description: '只返回该原因记录的后代（因果链）' },
            limit: { type: 'number', description: '1~500，默认 100' },
            offset: { type: 'number', description: '从第几条结果开始（默认 0），用于分页' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args            , exec          )                        {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            const action = args.action === 'graph' ? 'graph' : 'timeline';
            const requested = Array.isArray(args.scopes) ? args.scopes.map((scope) => String(scope).trim()).filter((scope) => scope !== '') : [];
            const all = requested.length === 0 || requested.some((scope) => scope === 'all' || scope === '*');
            const scopes = all
                ? [...new Set([...allKnownScopes(service), ...readScopes(opts, service, agent)])]
                : [...new Set(requested)];
            if (scopes.length === 0) {
                return {
                    action,
                    facts: [],
                    ...(action === 'graph' ? { episodes: [], causalEdges: [] } : {}),
                    totalFacts: 0,
                    visibleFacts: 0,
                };
            }
            try {
                let visibleGraph            ;
                let totalFacts        ;
                if (typeof service.eventGraphView === 'function') {
                    const view = await service.eventGraphView({
                        scopes: scopes                 ,
                        ...(agent !== undefined ? { agent } : {}),
                        includeExpired: true,
                        includeSuperseded: true,
                        includeDormant: true,
                    });
                    visibleGraph = view.graph;
                    totalFacts = view.total;
                }
                else {
                    const raw = await service.list({
                        scopes,
                        limit: 100000,
                        includeExpired: true,
                        includeSuperseded: true,
                        includeDormant: true,
                        ...(agent !== undefined ? { agent } : {}),
                    });
                    const decide = decisionMaker(service, agent);
                    const policy = visibilityPolicy(service, agent);
                    const visible = raw.filter((record) => {
                        if (!recordAllowed(decide, policy, record.scope, record.kind))
                            return false;
                        if (agent !== undefined && typeof service.isRecordBlocked === 'function') {
                            try {
                                if (service.isRecordBlocked(agent, { id: record.id, scope: record.scope }))
                                    return false;
                            }
                            catch (error) { noteError('source/tool-memory/src/index.ts:memory_events-block', error); }
                        }
                        return true;
                    });
                    visibleGraph = buildEventGraph(visible                                 );
                    totalFacts = raw.length;
                }
                const rawLimit = typeof args.limit === 'number' && Number.isFinite(args.limit) ? Math.floor(args.limit) : 100;
                const limit = Math.min(500, Math.max(1, rawLimit));
                const rawOffset = typeof args.offset === 'number' && Number.isFinite(args.offset) ? Math.floor(args.offset) : 0;
                const offset = Math.max(0, rawOffset);
                if (action === 'graph') {
                    const eventTime = (fact                )         => fact.eventAt ?? fact.validFrom ?? fact.recordedAt;
                    const sorted = [...visibleGraph.facts].sort((a, b) => eventTime(a) - eventTime(b) || a.id.localeCompare(b.id));
                    const limited = sorted.slice(offset, offset + limit);
                    const limitedGraph = subgraphOfEventGraph(limited);
                    const hasMore = offset + limited.length < sorted.length;
                    return {
                        action,
                        facts: limitedGraph.facts,
                        episodes: limitedGraph.episodes,
                        causalEdges: limitedGraph.causalEdges,
                        episodeCount: visibleGraph.episodes.length,
                        causalEdgeCount: visibleGraph.causalEdges.length,
                        totalFacts,
                        visibleFacts: visibleGraph.facts.length,
                        totalMatched: sorted.length,
                        offset,
                        limit,
                        hasMore,
                        ...(hasMore ? { nextOffset: offset + limit, truncated: true } : {}),
                    };
                }
                const query                                               = { limit, offset };
                if (typeof args.episodeId === 'string' && args.episodeId.trim() !== '')
                    query.episodeId = args.episodeId.trim();
                if (typeof args.from === 'number' && Number.isFinite(args.from))
                    query.from = args.from;
                if (typeof args.to === 'number' && Number.isFinite(args.to))
                    query.to = args.to;
                if (typeof args.at === 'number' && Number.isFinite(args.at))
                    query.at = args.at;
                if (typeof args.causesOf === 'string' && args.causesOf.trim() !== '')
                    query.causesOf = args.causesOf.trim();
                const page = queryEventTimelinePage(visibleGraph, query);
                return {
                    action,
                    facts: page.facts,
                    totalFacts,
                    visibleFacts: visibleGraph.facts.length,
                    totalMatched: page.total,
                    offset: page.offset,
                    limit: page.limit,
                    hasMore: page.hasMore,
                    ...(page.hasMore ? { nextOffset: page.offset + page.limit, truncated: true } : {}),
                };
            }
            catch (error) {
                throw toolError(error);
            }
        },
    };
}
                              
               
                                    
                    
                         
 
                                
               
                                   
                      
                    
 
export function memoryRestoreTool(opts                    )                                       {
    return {
        name: 'memory_restore',
        description: 'Restore a memory. mode=validity (default) clears automatic invalidation (validUntil / conflict / dormant markers) so the record is active again, but it will refuse records that remain hidden by tombstone, quarantine, candidate status, supersession, or TTL expiry and report the reason; mode=forgotten restores a tombstoned (memory_forget) record, optionally with force to bypass tombstone retention. Requires write permission in the record scope; ambiguous prefixes must be expanded to a full id. Load the memory-recovery skill before deciding how to restore.',
        parameters: {
            id: { type: 'string', required: true, description: '记忆 id 或唯一前缀；匹配多条时必须给完整 id' },
            mode: { type: 'string', enum: ['validity', 'forgotten'], description: 'validity（默认）撤销自动失效；forgotten 恢复被软删的记录' },
            force: { type: 'boolean', description: '仅 forgotten：绕过墓碑保留期 / 被新版 supersedes 的限制（谨慎）' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args             , exec          )                         {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            const rawId = typeof args.id === 'string' ? args.id.trim() : '';
            if (rawId === '')
                throw new MemoryToolError('RECORD_NOT_FOUND', 'id 不能为空');
            const mode = args.mode === 'forgotten' ? 'forgotten' : 'validity';
            if (typeof service.getByIds !== 'function')
                throw new MemoryToolError('UNSUPPORTED', '当前 provider 不支持 memory_restore（请升级 @pu-han/recallnest）');
            const matches = service.getByIds([rawId]);
            const unique = new Map(matches.map((record) => [record.id, record]));
            if (unique.size === 0)
                throw new MemoryToolError('RECORD_NOT_FOUND', `没有找到记忆 ${rawId}`);
            if (unique.size > 1)
                throw new MemoryToolError('ID_AMBIGUOUS', `前缀 ${rawId} 匹配到 ${unique.size} 条记忆，请改用完整 id`);
            const record = [...unique.values()][0] ;
            const policy = visibilityPolicy(service, agent);
            const decide = decisionMaker(service, agent);
            if (agent !== undefined && service.isScopeBlocked?.(agent, record.scope) === true)
                throw new MemoryToolError('SCOPE_BLOCKED', `作用域 ${record.scope} 已被屏蔽，不能恢复该记忆`);
            const decision = decide('write', record.scope);
            if (decision !== undefined && !decision.allowed)
                throw writeDecisionError(decision, record.scope, 'write');
            if (!scopeWritableBy(decide, service, agent, policy, record.scope))
                throw scopeWriteBlockedError(policy, record.scope, 'write');
            if (mode === 'forgotten') {
                if (typeof service.restoreRecord !== 'function')
                    throw new MemoryToolError('UNSUPPORTED', '当前 provider 不支持恢复被遗忘记录（请升级 @pu-han/recallnest）');
                const result = service.restoreRecord(record.id, { ...(args.force === true ? { force: true } : {}) });
                return { id: record.id, mode, restored: result.restored, ...(result.reason !== undefined ? { reason: result.reason } : {}) };
            }
            if (typeof service.restoreValidity !== 'function')
                throw new MemoryToolError('UNSUPPORTED', '当前 provider 不支持撤销自动失效（请升级 @pu-han/recallnest）');
            const result = service.restoreValidity(record.id);
            return { id: record.id, mode, restored: result.restored, ...(result.reason !== undefined ? { reason: result.reason } : {}) };
        },
    };
}
function resolveToolPath(agent         , raw        )         {
    const cwd = (agent     
                   
                      
                              
              
          
                 )?.session?.header?.cwd;
    return typeof cwd === 'string' && cwd.trim() !== '' ? resolve(cwd, raw) : resolve(raw);
}
                             
                 
                   
                        
                         
 
                               
                 
                    
                     
                  
                     
                       
 
export function memoryExportTool(opts                    )                                     {
    return {
        name: 'memory_export',
        description: 'Export currently visible active or dormant memories (not candidates, tombstones, superseded or expired versions) to a JSON file for migration or inspection. Writes plaintext; default refuses to overwrite an existing file. Use memory_import to import it back. Load the memory-migrate skill for migration or backup workflows.',
        parameters: {
            path: { type: 'string', required: true, description: '目标文件路径（绝对路径，或相对当前会话工作目录）；父目录会创建' },
            scope: { type: 'string', description: "省略/all=导出当前可见作用域；其他值只导出指定作用域（如 'global' / 项目作用域）" },
            overwrite: { type: 'boolean', description: '默认 false；true 时覆盖已有文件' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args            , exec          )                        {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            const rawPath = typeof args.path === 'string' ? args.path.trim() : '';
            if (rawPath === '')
                throw new MemoryToolError('EXPORT_PATH_REQUIRED', 'path 不能为空');
            const requestedScope = typeof args.scope === 'string' ? args.scope.trim() : '';
            let scopes          ;
            if (requestedScope === '' || requestedScope === 'all' || requestedScope === '*') {
                scopes = [...new Set([...allKnownScopes(service), ...readScopes(opts, service, agent)])];
            }
            else {
                const resolved = resolveScope(opts, service, exec, requestedScope, 'read');
                scopes = resolved.all
                    ? [...new Set([...allKnownScopes(service), ...readScopes(opts, service, agent)])]
                    : resolved.scope !== undefined ? [resolved.scope] : [];
            }
            try {
                const raw = scopes.length === 0 ? [] : await service.list({
                    scopes,
                    limit: 100000,
                    includeDormant: true,
                    ...(agent !== undefined ? { agent } : {}),
                });
                const decide = decisionMaker(service, agent);
                const policy = visibilityPolicy(service, agent);
                const visible = raw.filter((record) => {
                    if (!recordAllowed(decide, policy, record.scope, record.kind))
                        return false;
                    if (agent !== undefined && typeof service.isRecordBlocked === 'function') {
                        try {
                            if (service.isRecordBlocked(agent, { id: record.id, scope: record.scope }))
                                return false;
                        }
                        catch (error) { noteError('source/tool-memory/src/index.ts:memory_export-block', error); }
                    }
                    return true;
                });
                const exportedAt = Date.now();
                const records = visible.map((record) => ({
                    scope: record.scope,
                    kind: record.kind,
                    content: record.content,
                    tags: Array.isArray(record.tags) ? record.tags.map(String) : [],
                    importance: typeof record.importance === 'number' && Number.isFinite(record.importance) ? record.importance : 0.5,
                    createdAt: typeof record.createdAt === 'number' ? record.createdAt : record.updatedAt,
                    updatedAt: record.updatedAt,
                    ...(Array.isArray(record.triggers) ? { triggers: record.triggers.map(String) } : {}),
                    ...(typeof record.expiredAt === 'number' ? { expiredAt: record.expiredAt } : {}),
                    ...(record.initial === true ? { initial: true } : {}),
                    ...(typeof record.hierarchyKey === 'string' && record.hierarchyKey !== '' ? { hierarchyKey: record.hierarchyKey } : {}),
                })).sort((a, b) => a.scope.localeCompare(b.scope) || a.createdAt - b.createdAt);
                const payload = { version: 2, exportedAt, records };
                const target = resolveToolPath(agent, rawPath);
                const text = `${JSON.stringify(payload, null, 2)}\n`;
                try {
                    mkdirSync(dirname(target), { recursive: true });
                    writeFileSync(target, text, {
                        encoding: 'utf8',
                        flag: args.overwrite === true ? 'w' : 'wx',
                        mode: 0o600,
                    });
                }
                catch (error) {
                    if ((error                      )?.code === 'EEXIST')
                        throw new MemoryToolError('EXPORT_EXISTS', `目标文件已存在：${target}；确认要覆盖时传 overwrite=true`);
                    throw toolError(error);
                }
                return {
                    path: target,
                    records: records.length,
                    scopes: [...new Set(records.map((record) => record.scope))],
                    bytes: Buffer.byteLength(text, 'utf8'),
                    withheld: raw.length - visible.length,
                    exportedAt,
                };
            }
            catch (error) {
                throw toolError(error);
            }
        },
    };
}
                             
                 
                      
                         
 
                               
                    
                  
                    
                    
                    
                            
                      
                     
                      
                      
 
export function memoryImportTool(opts                    )                                     {
    return {
        name: 'memory_import',
        description: 'Import records from a JSON or JSONL file written by memory_export (or the panel export). Default is a preview only; pass confirm=true to actually import. Only records whose scope is writable in the current session are imported; blocked/invalid records are reported and skipped. Scope metadata is not imported. Load the memory-migrate skill for migration or backup workflows.',
        parameters: {
            path: { type: 'string', required: true, description: '要导入的 JSON/JSONL 文件路径（绝对路径，或相对当前会话工作目录）' },
            confirm: { type: 'boolean', description: '默认 false 只预览；确认导入时传 true' },
            description: { type: 'string', description: DESCRIPTION_PARAM_DESCRIPTION },
        },
        async execute(args            , exec          )                        {
            const service = svc(opts);
            const agent = agentOf(exec);
            requireDescription(service, agent, args.description);
            const rawPath = typeof args.path === 'string' ? args.path.trim() : '';
            if (rawPath === '')
                throw new MemoryToolError('IMPORT_PATH_REQUIRED', 'path 不能为空');
            if (typeof service.importRecords !== 'function')
                throw new MemoryToolError('UNSUPPORTED', '当前 provider 不支持导入（请升级 @pu-han/recallnest）');
            const target = resolveToolPath(agent, rawPath);
            let text        ;
            try {
                if (statSync(target).size > 64 * 1024 * 1024)
                    throw new MemoryToolError('IMPORT_TOO_LARGE', '导入文件超过 64 MB 上限');
                text = readFileSync(target, 'utf8');
            }
            catch (error) {
                if (error instanceof MemoryToolError)
                    throw error;
                throw new MemoryToolError('IMPORT_READ_FAILED', `无法读取导入文件 ${target}：${(error         )?.message ?? String(error)}`);
            }
            let parsed         ;
            try {
                parsed = JSON.parse(text);
            }
            catch {
                try {
                    const lines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '');
                    parsed = lines.map((line) => JSON.parse(line)           );
                }
                catch {
                    throw new MemoryToolError('IMPORT_INVALID', '导入文件既不是合法 JSON，也不是 JSONL');
                }
            }
            const list = Array.isArray(parsed)
                ? parsed
                : parsed !== null && typeof parsed === 'object' && Array.isArray((parsed                         ).records)
                    ? (parsed                          ).records
                    : null;
            if (list === null)
                throw new MemoryToolError('IMPORT_INVALID', '导入格式不对：需要 {version, records:[...]} 或记录数组');
            if (list.length > 5000)
                throw new MemoryToolError('IMPORT_TOO_LARGE', `一次最多导入 5000 条（收到 ${list.length} 条）`);
            const decide = decisionMaker(service, agent);
            const policy = visibilityPolicy(service, agent);
            const allowed            = [];
            const blockedScopes = new Set        ();
            let blocked = 0;
            let invalid = 0;
            for (const raw of list) {
                if (raw === null || typeof raw !== 'object') {
                    invalid += 1;
                    continue;
                }
                const scopeRaw = typeof (raw                       ).scope === 'string'
                    ? (raw                     ).scope
                    : undefined;
                const normalized = normalizeScopeInput(scopeRaw);
                if (!normalized.ok || normalized.scope === undefined) {
                    invalid += 1;
                    continue;
                }
                if (agent !== undefined && service.isScopeBlocked?.(agent, normalized.scope) === true) {
                    blockedScopes.add(normalized.scope);
                    blocked += 1;
                    continue;
                }
                if (!scopeWritableBy(decide, service, agent, policy, normalized.scope)) {
                    blockedScopes.add(normalized.scope);
                    blocked += 1;
                    continue;
                }
                allowed.push(raw);
            }
            const base = {
                total: list.length,
                planned: allowed.length,
                blocked,
                invalid,
                blockedScopes: [...blockedScopes].sort(),
            };
            if (args.confirm !== true)
                return { dryRun: true, ...base };
            const payload = Array.isArray(parsed)
                ? allowed
                : { ...(parsed                           ), records: allowed };
            const result = await service.importRecords(payload);
            return {
                dryRun: false,
                ...base,
                imported: result.imported,
                skipped: result.skipped,
                rejected: result.rejected,
                errors: result.errors,
            };
        },
    };
}
export function memoryTools(opts                    ) {
    const built = {
        memory_save: memorySaveTool(opts),
        memory_core: memoryCoreTool(opts),
        memory_insight: memoryInsightTool(opts),
        memory_maintain: memoryMaintainTool(opts),
        memory_repair: memoryRepairTool(opts),
        memory_link: memoryLinkTool(opts),
        memory_timeline: memoryTimelineTool(opts),
        memory_diff: memoryDiffTool(opts),
        memory_pin: memoryPinTool(opts),
        memory_search: memorySearchTool(opts),
        memory_status: memoryStatusTool(opts),
        memory_forget: memoryForgetTool(opts),
        memory_list: memoryListTool(opts),
        memory_scopes: memoryScopesTool(opts),
        memory_get: memoryGetTool(opts),
        memory_block: memoryBlockTool(opts),
        memory_hooks: memoryHooksTool(opts),
        memory_events: memoryEventsTool(opts),
        memory_restore: memoryRestoreTool(opts),
        memory_export: memoryExportTool(opts),
        memory_import: memoryImportTool(opts),
    };
    const wrapped = {}                ;
    for (const name of Object.keys(built)                             ) {
        const tool = built[name];
        (wrapped                           )[name] = {
            ...tool,
            async execute(args                         , exec         ) {
                requireDescription(svc(opts), agentOf(exec), args?.description);
                return (tool                                                              ).execute(args, exec);
            },
        };
    }
    return wrapped;
}


//# sourceURL=source/tool-memory/src/index.ts