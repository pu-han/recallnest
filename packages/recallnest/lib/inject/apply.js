import { canonicalWorkspacePath, evaluateTuningOutcome, normalizeInjectSettings, noteError, resolveLlmRoute,                                        } from '../provider/kernel.js';
                                                   
import { createUserMessage } from '@deepseek-ai/dsh-llm';
                                               
import { join } from 'node:path';
import { MemoryDigester, MemoryInjector, autoRecallScopes, hasRecallMessage, normalizeExtraScopes, pickQueryText, resolveInjectScopes, sessionIdOf,                                                                                              } from './inject.js';
import { renderDigest,                  } from './digest.js';
import { renderProcedureIndex } from './procedures.js';
import { renderRules,                  } from './rules.js';
import { RulesDeltaInjector } from './rules-delta.js';
import { createGuardedLlmStream } from './llm-stream.js';
import { MEMORY_TRUST_TEXT, POLICY_TEXT } from './policy.js';
import { InjectionState } from './state.js';
class CappedMap       extends Map       {
                     maxEntries        ;
    constructor(maxEntries        ) {
        super();
        this.maxEntries = maxEntries;
    }
    set(key   , value   )       {
        super.set(key, value);
        if (this.size > this.maxEntries) {
            const oldest = this.keys().next();
            if (!oldest.done)
                this.delete(oldest.value);
        }
        return this;
    }
}

import { createSessionStateStore } from './session-state-store.js';
import { InjectAuditStore, auditBudget, hashAuditText, sanitizeAuditTags, sanitizeAuditText,                                                     } from './audit.js';
import { BehaviorSignalStore, assistantVisibleText, commandText, detectPhase, failureSignal, goalText, highRiskSignal, memoryGetRequestsContent, memoryGetResultIds, memorySaveResultIds, textTagSignal, todoText, toolCallDescription, toolResultFailure, visibleTextContent,                      } from './signals.js';
import { runExtraction,                           } from './extract.js';
import { rollbackTuneChanges, runTune, tuneDue,                 } from './tune.js';
import { runReplay } from './replay.js';
import { runInduction } from './induction.js';
                                     
                      
                         
                  
                           
                          
                    
                          
                     
                            
                            
                          
      
 
                                                
                      
                          
                      
                       
                                    
                        
                       
                                      
                                                              
                                                                        
                                              
                                                     
                    
                        
      
                      
               
                                
          
                  
                                
          
      
                                                     
                                             
                                            
                                              
                  
                                            
                         
                           
                           
                                   
           
                        
                           
                                   
           
                  
                                        
                       
                        
                           
                             
           
                  
                                                                            
                                
                        
                       
                         
                                            
           
                           
      
                                                                                                
                                                                                                       
                                           
                                 
                                                                           
                        
                          
                           
                         
                    
                          
                      
                   
 
function kernelWeightsOf(memory                              )   
                                     
                                   
  {
    const values = (memory?.tunableValues?.() ?? {})                           ;
    const pick = (prefix        , keys                   )                         => {
        const out                         = {};
        for (const key of keys) {
            const value = values[`${prefix}.${key}`];
            if (typeof value === 'number' && Number.isFinite(value))
                out[key] = value;
        }
        return out;
    };
    return {
        surprise: pick('core.cognitive.kernel.surprise', ['predictionError', 'goalRelevance', 'evidenceStrength', 'threshold']),
        replay: pick('core.cognitive.kernel.replay', ['utility', 'instability', 'conflict', 'recency', 'importance']),
    };
}
const NUDGE_TEXT = '上一轮若产生了可复用的结论（决策、踩坑、流程、口径），先 memory_save 记一条再继续；' +
    '不确定是否该长期保留的，用 memory_save(candidate:true) 放进候选（不检索/不注入；autoAdjudicate 默认按置信度自动通过或拒绝）；' +
    '没有就忽略这条提醒。';
                                  
                                          
                   
                      
                         
       
 
const VISIBILITY_LEVEL_TEXT                                                  = {
    absolute: '绝对限制：可见域外的记忆一律查不到，即使工具内部命中也不会返回；范围外也写不进去。',
    normal: '普通限制：可见域外的记忆命中时默认只返回作用域清单（outOfScope 字段：名字 / 条数 / 用途，不含记忆内容），不自动弹审批；Agent 确认这些作用域确实相关后带 requestApproval=true 才向用户发起一次审批。写入 / 删除范围外同样需要审批。',
    none: '无限制：可以读写所有作用域（当前选择仅作为下次切换的偏好保留）。',
};
const VISIBILITY_LEVEL_SHORT                                                  = {
    absolute: '绝对限制',
    normal: '普通限制',
    none: '无限制',
};
                                         
                                 
                  
                                         
 
                                        
                               
                                              
                                              
                                                    
                            
                      
                                                     
       
 
function permissionText(permissions                       )         {
    const read = permissions.includes('read');
    const write = permissions.includes('write');
    if (read && write)
        return '读 + 写';
    if (write)
        return '写入 / 删除';
    return '只读';
}
function scopeListText(rules                 
                  
                     
  )         {
    return rules.length > 0
        ? rules.map((rule) => (rule.kinds !== undefined && rule.kinds.length > 0
            ? `${rule.scope}（仅 ${rule.kinds.join(' / ')}）`
            : rule.scope)).join('、')
        : '（无）';
}
export function renderPermissionNotice(input                       )         {
    const lines           = ['【记忆权限已更新】'];
    if (input.visibilityChanged) {
        if (input.visibility === null) {
            lines.push('可见范围：已恢复默认（会话 + 项目 + global 及工作区绑定的作用域，限制等级：普通限制）。');
        }
        else {
            lines.push(`可见范围：${scopeListText(input.visibility.scopes)}`);
            lines.push(`限制等级：${VISIBILITY_LEVEL_TEXT[input.visibility.level]}`);
        }
    }
    else if (input.effective !== undefined && input.effective !== null) {
        lines.push(`可见范围（未变）：${scopeListText(input.effective.scopes)}，限制等级：${VISIBILITY_LEVEL_SHORT[input.effective.level]}。`);
    }
    const changes = input.changes ?? [];
    if (changes.length > 0) {
        lines.push('本次授权变更：');
        for (const change of changes) {
            lines.push(`- ${change.event === 'granted' ? '已授予' : '已撤销'}：${change.scope}（${permissionText(change.permissions)}）`);
        }
    }
    if (input.grants !== undefined) {
        lines.push(input.grants.length > 0
            ? `当前会话授权：${input.grants.map((grant) => `${grant.scope}（${permissionText(grant.permissions)}）`).join('、')}`
            : '当前会话授权：（无）');
    }
    lines.push('请按新的权限边界工作：需要范围外信息时用 memory_scopes request 申请后再读取；被撤销的权限必须重新申请，不要绕过限制。');
    return lines.join('\n');
}
export const name = 'recallnest-inject';
export function apply(ctx         , config                     = {}) {
    const fallback = normalizeInjectSettings(config);
    const enabled = config.enabled !== false;
    const settingsOf = ()                 => {
        const memory = ctx.get('memory')                                ;
        try {
            const live = memory?.injectSettings?.();
            if (live)
                return live;
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
        return fallback;
    };
    // 优先用会话当前模型，没有会话时退回宿主默认模型。
    const hostModelFor = (sessionId            
                         
                      
                ) => {
        try {
            const agent = (ctx.get('agents')     
                                       
                             
                                         
                                               
                                            
                                      
                      
                              
                         )?.get?.(sessionId);
            const current = agent?.model?.current?.();
            if (typeof current?.provider === 'string' && typeof current?.model === 'string')
                return { provider: current.provider, model: current.model };
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts:model", error); }
        try {
            const selection = (ctx.get('agentDefaultModel')     
                                          
                                       
                                    
                  
                         )?.currentSelection?.();
            if (typeof selection?.provider === 'string' && typeof selection?.model === 'string')
                return { provider: selection.provider, model: selection.model };
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts:model", error); }
        return undefined;
    };
    const currentModelFor = (sessionId            
                         
                      
                ) => resolveLlmRoute(settingsOf().llm, () => hostModelFor(sessionId));
    const guardedLlmStream = createGuardedLlmStream(
        () => ctx.get('memory')                                ,
        () => ctx.get('llm')     
                                                                                                                      
                     ,
    );
    const recallCfg = ()               => {
        const settings = settingsOf().recall;
        return { enabled: enabled && settings.enabled, topK: settings.topK, tokenBudget: settings.tokenBudget };
    };
    const impressionCfg = ()                      => {
        const settings = settingsOf().impression;
        return {
            impression: settings.enabled,
            chars: settings.chars,
            dynamic: settings.dynamic,
            transform: (records, sid) => {
                const mem = ctx.get('memory')                                ;
                if (records.length === 0 || typeof mem?.parseForInject !== 'function')
                    return { records };
                try {
                    const parsed = mem.parseForInject(records, sid);
                    return { records: parsed.records, droppedIds: new Set(parsed.changed.filter((c) => c.option === 'dropped').map((c) => c.id)) };
                }
                catch {
                    return { records };
                }
            },
        };
    };
    const extraScopes = normalizeExtraScopes(config.extraScopes ?? []);
    const readScopesFor = (memory                     , agent         )                       => resolveInjectScopes(memory                                                        , agent, extraScopes, ctx.get?.('sessions')                               );
    const injectionState = new InjectionState();
    try {
        ctx.provide('memoryContextDedup', {
            seen(sessionId        , records                 
                           
                                  
              )              {
                return injectionState.seenInContext(sessionId, records);
            },
            markSummary(sessionId        , records                 
                           
                                  
              )       {
                injectionState.markSummary(sessionId, records);
            },
            markContent(sessionId        , records                 
                           
                                  
              )       {
                injectionState.markContent(sessionId, records);
            },
        });
    }
    catch (error) {
        console.warn(`[recallnest] 会话上下文去重服务未能注册(工具将不去重): ${error instanceof Error ? error.message : String(error)}`);
    }
    const audit = new InjectAuditStore();
    const signals = new BehaviorSignalStore();
    const callMeta = new Map          
                     
                             
      ();
    const memoryGetCalls = new Map                 ();
    const injectedBySession = new CappedMap                     (500);
    const injectedByTurn = new CappedMap                     (1000);
    const usedByTurn = new CappedMap                     (1000);
    const assistantTurns = new CappedMap                (2000);
    const feedbackApplied = new CappedMap                (2000);
    const addTurnIds = (target                                , sessionId        , turn        , ids                   )       => {
        if (ids.length === 0)
            return;
        const key = `${sessionId}|${turn}`;
        let set = target.get(key);
        if (set === undefined) {
            set = new Set();
            target.set(key, set);
        }
        for (const id of ids)
            set.add(id);
    };
    const noteInjected = (sessionId        , ids                   , turn         )       => {
        if (ids.length === 0)
            return;
        let set = injectedBySession.get(sessionId);
        if (set === undefined) {
            set = new Set();
            injectedBySession.set(sessionId, set);
        }
        for (const id of ids)
            set.add(id);
        if (turn !== undefined)
            addTurnIds(injectedByTurn, sessionId, turn, ids);
    };
    const noteUsed = (sessionId        , ids                   , turn                    )       => {
        if (turn !== undefined)
            addTurnIds(usedByTurn, sessionId, turn, ids);
    };
    const memorySaveCalls = new Set        ();
    const sessionScopes = new CappedMap                  (500);
    const sessionAutoScopes = new CappedMap                  (500);
    const signalRecallTurn = new CappedMap          
                     
                    
                     
                      
      (500);
    const tagCache = new Map          
                   
                       
      ();
    const primedSessions = new Set        ();
    const rulesCache = new CappedMap          
                   
                         
                            
      (100);
    const procedureQuery = new CappedMap                (300);
    const procedureTools = new CappedMap                  (300);
    const rulesStepStart = new CappedMap                (300);
    let systemPromptReady = false;
    let attachedMemory          = null;
    const stateConfig = config.sessionState ?? {};
    const stateEnabled = stateConfig.enabled !== false;
    let stateWarned = false;
    let onStateAttached                                           ;
    const workspaceOf = (value         )                     => {
        const nested = (value     
                       
                          
                                  
                  
              
                     )?.session?.header?.cwd;
        if (typeof nested === 'string' && nested.trim() !== '')
            return nested;
        const direct = (value     
                      
                              
              
                     )?.header?.cwd;
        return typeof direct === 'string' && direct.trim() !== '' ? direct : undefined;
    };
    const attachSessionState = (sessionId                    , workspace                    )       => {
        if (sessionId === undefined || !stateEnabled || injectionState.hasStore(sessionId))
            return;
        let root = '';
        try {
            root = stateConfig.dir !== undefined && stateConfig.dir !== ''
                ? stateConfig.dir
                : workspace !== undefined ? join(canonicalWorkspacePath(workspace), '.dsh', 'dsh-memory') : '';
        }
        catch {
            root = '';
        }
        if (root === '')
            return;
        try {
            injectionState.attach(sessionId, createSessionStateStore({
                root,
                sessionId,
                ...(stateConfig.debounceMs !== undefined ? { debounceMs: stateConfig.debounceMs } : {}),
                ...(stateConfig.maxAgeDays !== undefined ? { maxAgeDays: stateConfig.maxAgeDays } : {}),
                ...(stateConfig.maxFiles !== undefined ? { maxFiles: stateConfig.maxFiles } : {}),
            }));
            onStateAttached?.(sessionId);
        }
        catch (error) {
            if (stateWarned)
                return;
            stateWarned = true;
            console.warn(`[recallnest] 初始化会话去重状态失败: ${error instanceof Error ? error.message : String(error)}；本次退化为内存去重`);
        }
    };
    const attachAudit = (memory         )       => {
        const target = memory                                ;
        if (!target || target === attachedMemory || typeof target.attachInjectAudit !== 'function')
            return;
        try {
            target.attachInjectAudit(audit);
            attachedMemory = target;
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
    };
    try {
        ctx.effect(() => () => {
            const memory = ctx.get('memory')                                ;
            try {
                if (typeof memory?.detachInjectAudit === 'function')
                    memory.detachInjectAudit(audit);
                else
                    memory?.attachInjectAudit?.(null);
            }
            catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
            attachedMemory = null;
            audit.dispose();
            injectionState.dispose();
        }, 'dsh-memory: audit sink');
    }
    catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
    const recordAudit = (entry            )       => {
        audit.record(entry);
    };
    const promptScopesFor = (memory                  , agent         )           => {
        try {
            const explicit = memory.visibleScopes?.(agent)                        ;
            if (Array.isArray(explicit))
                return explicit;
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
        try {
            const resolved = memory.resolveReadScopes?.(agent)                        ;
            if (Array.isArray(resolved) && resolved.length > 0)
                return resolved;
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
        return ['global'];
    };
    const sameScopes = (a                   , b                   )          => a.length === b.length && a.every((scope, index) => scope === b[index]);
    const visibilityKindsFor = (memory                  , agent         )                                                => {
        try {
            const policy = memory.visibilityPolicy?.(agent);
            if (policy === undefined || policy.level === 'none')
                return undefined;
            const out                                    = {};
            for (const rule of policy.scopes) {
                if (rule.kinds !== undefined && rule.kinds.length > 0)
                    out[rule.scope] = [...rule.kinds];
            }
            return Object.keys(out).length > 0 ? out : undefined;
        }
        catch {
            return undefined;
        }
    };
    const renderRulesFor = (memory                  , scopes                   , cfg                         , agent              
                 
                            
                           
         
                  
                          
    ) => {
        try {
            const raw = memory.listSync?.({
                scopes: [...scopes],
                kind: 'rule',
                limit: 100,
                ...(agent !== undefined ? { agent } : {}),
                ...(sessionIdOf(agent) !== undefined ? { sessionId: sessionIdOf(agent)  } : {}),
            }) ?? [];
            return { ok: true, render: renderRules(withInjectHooks(memory, raw, agent), cfg) };
        }
        catch {
            return { ok: false, errorCode: 'source_load_failed' };
        }
    };
    const withInjectHooks = (memory                  , records                         , agent          )                          => {
        if (records.length === 0 || typeof memory.parseForInject !== 'function')
            return records;
        try {
            const parsed = memory.parseForInject(records, sessionIdOf(agent));
            return parsed.records;
        }
        catch {
            return records;
        }
    };
    const rememberCallMeta = (callId         , name        , description         )       => {
        if (typeof callId !== 'string' || callId === '')
            return;
        callMeta.set(callId, { name, ...(description !== undefined ? { description } : {}) });
        if (callMeta.size > 500) {
            const oldest = callMeta.keys().next();
            if (!oldest.done)
                callMeta.delete(oldest.value);
        }
    };
    const rememberMemoryGetCall = (callId         , content         )       => {
        if (typeof callId !== 'string' || callId === '')
            return;
        memoryGetCalls.set(callId, content);
        if (memoryGetCalls.size > 500) {
            const oldest = memoryGetCalls.keys().next();
            if (!oldest.done)
                memoryGetCalls.delete(oldest.value);
        }
    };
    const markMemoryGetContent = (sessionId        , memory                  , event         )       => {
        try {
            const ids = memoryGetResultIds(event);
            if (ids.length === 0 || typeof memory.getByIds !== 'function')
                return;
            const found = memory.getByIds(ids);
            if (found.length === 0)
                return;
            injectionState.markContent(sessionId, found.map((record) => ({ id: record.id, updatedAt: record.updatedAt })));
            const injected = injectedBySession.get(sessionId);
            const used = found.map((record) => record.id).filter((id) => injected?.has(id) === true);
            if (used.length > 0) {
                recordAudit({
                    kind: 'lifecycle', channel: 'lifecycle', stage: 'usage_recorded', outcome: 'success',
                    reasonCode: 'injected_then_used', sessionId,
                    selected: { contentIds: used, hintIds: [], count: used.length },
                });
            }
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
    };
    const rememberMemorySaveCall = (callId         )       => {
        if (typeof callId !== 'string' || callId === '')
            return;
        memorySaveCalls.add(callId);
        if (memorySaveCalls.size > 500) {
            const oldest = memorySaveCalls.values().next();
            if (!oldest.done)
                memorySaveCalls.delete(oldest.value);
        }
    };
    const markMemorySaveContent = (sessionId        , memory                  , event         , context   
                      
                      
                        
      = {})       => {
        try {
            const ids = memorySaveResultIds(event);
            if (ids.length === 0 || typeof memory.getByIds !== 'function')
                return;
            const found = memory.getByIds(ids);
            if (found.length === 0)
                return;
            injectionState.markContent(sessionId, found.map((record) => ({ id: record.id, updatedAt: record.updatedAt })));
            recordAudit({
                kind: 'lifecycle',
                channel: 'lifecycle',
                stage: 'content_pinned',
                outcome: 'success',
                reasonCode: 'saved_in_context',
                trigger: 'memory_save',
                sessionId,
                ...(context.callId !== undefined ? { operationId: context.callId } : {}),
                ...(context.turn !== undefined ? { turn: context.turn } : {}),
                ...(context.step !== undefined ? { step: context.step } : {}),
                selected: { contentIds: found.map((record) => record.id), hintIds: [], count: found.length },
            });
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
    };
    const handleMessageFeedback = (sessionId        , data                         , memory                  )       => {
        const item = data.item     
                                
                             
                               
                           
                     ;
        const messageId = typeof item?.messageId === 'string' ? item.messageId : undefined;
        const rating = item?.rating === 'positive' || item?.rating === 'negative' ? item.rating : undefined;
        if (messageId === undefined || rating === undefined)
            return;
        const category = typeof item?.category === 'string' ? item.category : undefined;
        if (category !== undefined && category !== 'task-result' && category !== 'instruction-following')
            return;
        const messageKey = `${sessionId}|${messageId}`;
        if (feedbackApplied.has(messageKey))
            return;
        const turn = assistantTurns.get(messageKey);
        if (turn === undefined)
            return;
        const turnKey = `${sessionId}|${turn}`;
        const used = usedByTurn.get(turnKey);
        const injected = injectedByTurn.get(turnKey);
        const ids = new Set        ();
        if (rating === 'positive') {
            for (const id of used ?? [])
                ids.add(id);
            for (const id of injected ?? [])
                ids.add(id);
        }
        else {
            for (const id of used ?? [])
                ids.add(id);
            const note = typeof item?.note === 'string' ? item.note : '';
            if (ids.size === 0 && /(?:记忆|记错|记混|忘记|忘了|没记住|memory|forgot|remember)/i.test(note)) {
                for (const id of injected ?? [])
                    ids.add(id);
            }
        }
        if (ids.size === 0)
            return;
        if (typeof memory.recordOutcome !== 'function')
            return;
        const list = [...ids].slice(0, 50);
        const quality = rating === 'positive'
            ? (category === 'task-result' ? 4 : 3)
            : (category === 'task-result' ? 1 : 2);
        memory.recordOutcome(list, quality);
        feedbackApplied.set(messageKey, rating);
        recordAudit({
            kind: 'lifecycle',
            channel: 'lifecycle',
            stage: 'outcome_recorded',
            outcome: 'success',
            reasonCode: rating === 'positive' ? 'feedback_positive' : 'feedback_negative',
            trigger: 'feedback',
            sessionId,
            selected: { contentIds: list, hintIds: [], count: list.length },
        });
    };
    const rememberProcedureTool = (sessionId        , tool        )       => {
        const recent = procedureTools.get(sessionId) ?? [];
        if (recent[recent.length - 1] === tool)
            return;
        recent.push(tool);
        if (recent.length > 12)
            recent.shift();
        procedureTools.set(sessionId, recent);
    };
    const excludedIds = (memory                     , _scopes                               )                      => {
        try {
            return new Set(memory.supersededIds?.() ?? []);
        }
        catch {
            return new Set();
        }
    };
    const scopesForSession = (sessionId        , memory                     , session         )           => {
        const known = sessionScopes.get(sessionId);
        if (known !== undefined)
            return known;
        try {
            const resolved = memory.resolveReadScopes?.({ session })                        ;
            if (Array.isArray(resolved)) {
                sessionScopes.set(sessionId, resolved);
                return resolved;
            }
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
        return [];
    };
    const autoScopesForSession = (sessionId        , memory                                 , session         , fallback                   )                       => {
        const known = sessionAutoScopes.get(sessionId);
        if (known !== undefined)
            return known;
        let resolved                      ;
        try {
            resolved = memory?.resolveReadScopes?.({ session })                        ;
        }
        catch {
            resolved = undefined;
        }
        const scopes = autoRecallScopes(resolved ?? fallback);
        if (scopes !== undefined)
            sessionAutoScopes.set(sessionId, scopes);
        return scopes;
    };
    const triggerTags = (memory                                 , sessionId        , scopes                   , auto                              )           => {
        const configured = auto.tags;
        if (!auto.useMemoryTags || !memory?.listSync)
            return configured;
        const cacheKey = `${sessionId}|${scopes.join('|')}`;
        const now = Date.now();
        const cached = tagCache.get(cacheKey);
        if (cached !== undefined && now - cached.at < 30000)
            return cached.tags;
        const tags           = [];
        const seen = new Set        ();
        const add = (tag        )       => {
            const value = tag.trim();
            const key = value.toLowerCase();
            if (value === '' || seen.has(key))
                return;
            seen.add(key);
            tags.push(value);
        };
        for (const tag of configured)
            add(tag);
        try {
            const records = memory.listSync({ scopes: [...scopes], limit: 1000, sessionId });
            for (const record of records)
                for (const tag of record.tags ?? [])
                    add(String(tag));
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
        const limited = tags.slice(0, 200);
        tagCache.set(cacheKey, { at: now, tags: limited });
        if (tagCache.size > 200) {
            const oldest = tagCache.keys().next();
            if (!oldest.done)
                tagCache.delete(oldest.value);
        }
        return limited;
    };
    const observeSignal = (sessionId        , signal                            , context   
                      
                      
      = {})       => {
        if (!signal || !signals.note(sessionId, signal))
            return;
        const query = sanitizeAuditText(signal.query);
        recordAudit({
            kind: 'signal',
            channel: 'signal',
            stage: 'signal_queued',
            outcome: 'success',
            reasonCode: 'queued',
            sessionId,
            trigger: signal.reason,
            phase: signal.phase,
            ...(context.turn !== undefined ? { turn: context.turn } : {}),
            ...(context.step !== undefined ? { step: context.step } : {}),
            ...(signal.callId !== undefined ? { operationId: signal.callId } : {}),
            ...(query !== undefined ? { query } : {}),
            signal: {
                key: signal.key,
                reason: signal.reason,
                ...(signal.errorClass ? { errorClass: signal.errorClass } : {}),
                ...(signal.tool ? { tool: signal.tool } : {}),
                ...(signal.tag ? { tag: signal.tag } : {}),
                ...(signal.source ? { source: signal.source } : {}),
                ...(signal.callId !== undefined ? { callId: signal.callId } : {}),
            },
        });
    };
    const MEMORY_TOOL_NAMES = new Set(['memory_save', 'memory_search', 'memory_status', 'memory_forget', 'memory_list', 'memory_get', 'memory_scopes', 'memory_block']);
    const rememberMemoryToolCall = (sessionId        , data                         )       => {
        const callId = typeof data.callId === 'string' ? data.callId : undefined;
        const tool = typeof data.name === 'string' ? data.name : undefined;
        if (callId === undefined || tool === undefined || !MEMORY_TOOL_NAMES.has(tool))
            return;
        const turn = typeof data.turn === 'number' ? data.turn : undefined;
        const step = typeof data.step === 'number' ? data.step : undefined;
        recordAudit({
            kind: 'signal',
            channel: 'signal',
            stage: 'tool_call',
            outcome: 'success',
            reasonCode: 'memory_tool',
            trigger: 'memory_tool',
            sessionId,
            operationId: callId,
            ...(turn !== undefined ? { turn } : {}),
            ...(step !== undefined ? { step } : {}),
            signal: { key: callId, reason: 'memory_tool', tool, source: 'tool', callId },
        });
    };
    const RECALL_DEADLINE_MS = 300;
    const injector = new MemoryInjector(async (query, signal, scopes, kinds, sessionId) => {
        const memory = ctx.get('memory')                                ;
        if (!memory?.search)
            return [];
        // 检索是每一轮的前置路径：超过预算就返回空，绝不拖住模型调用。
        const deadline = AbortSignal.timeout(RECALL_DEADLINE_MS);
        const bounded = signal === undefined ? deadline : AbortSignal.any([signal, deadline]);
        try {
            return await memory.search({
                text: query,
                signal: bounded,
                topK: recallCfg().topK,
                rewrite: false,
                rerank: false,
                ...(scopes !== undefined ? { scopes: [...scopes] } : {}),
                ...(kinds !== undefined ? { kinds } : {}),
                ...(sessionId !== undefined ? { sessionId } : {}),
            });
        }
        catch (error) {
            if ((error                     )?.name === 'AbortError' || (error                     )?.name === 'TimeoutError')
                return [];
            throw error;
        }
    }, recallCfg, impressionCfg, injectionState, (sessionId) => {
        const memory = ctx.get('memory')                         
                                                                       
                      ;
        if (memory === undefined || typeof memory.workingSetRecords !== 'function')
            return [];
        try {
            return memory.workingSetRecords(sessionId);
        }
        catch {
            return [];
        }
    });
    const digester = new MemoryDigester(async (scopes, agent) => {
        const memory = ctx.get('memory')                                ;
        if (!memory?.list)
            return [];
        const listed = await memory.list({
            ...(scopes !== undefined ? { scopes: [...scopes] } : {}),
            limit: 200,
            ...(agent !== undefined ? { agent } : {}),
            ...(sessionIdOf(agent) !== undefined ? { sessionId: sessionIdOf(agent)  } : {}),
        });
        const prospective = (memory                        
                                          
                                           
                                
                                 
         ).prospectiveRecords;
        if (typeof prospective === 'function') {
            try {
                const due = prospective.call(memory, {
                    ...(scopes !== undefined ? { scopes: [...scopes] } : {}),
                    ...(agent !== undefined ? { agent } : {}),
                });
                const seen = new Set(listed.map((record) => record.id));
                const fresh = due.filter((record) => !seen.has(record.id));
                if (fresh.length > 0)
                    return [...listed, ...fresh];
            }
            catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
        }
        return listed;
    });
    onStateAttached = (sessionId) => {
        if (injectionState.digestDoneOf(sessionId))
            digester.seedDone(sessionId);
    };
    const extractTranscripts = new Map                
                                   
                     
       ();
    const extractInFlight = new Set        ();
    let extractDayKey = '';
    let extractDayCount = 0;
    const conversationTextOf = (event         , assistant         )                     => {
        const data = (event     
                           
                     )?.data     
                       
                                  
              
                              
                     ;
        const text = visibleTextContent(assistant ? data?.message?.content : data?.content);
        return text === '' ? undefined : text;
    };
    const recordConversationText = (sessionId        , role                      , text        )       => {
        const list = extractTranscripts.get(sessionId) ?? [];
        list.push({ role, text: text.slice(0, 4000) });
        let total = list.reduce((sum, item) => sum + item.text.length, 0);
        while (list.length > 16 || total > 20000) {
            const removed = list.shift();
            if (removed === undefined)
                break;
            total -= removed.text.length;
        }
        extractTranscripts.set(sessionId, list);
    };
    const scheduleExtraction = (sessionId        , workspace                    )       => {
        const cfg = settingsOf().extract;
        const transcript = extractTranscripts.get(sessionId);
        extractTranscripts.delete(sessionId);
        if (!cfg.enabled || transcript === undefined || transcript.length === 0 || extractInFlight.has(sessionId))
            return;
        extractInFlight.add(sessionId);
        void (async () => {
            try {
                const llm = ctx.get('llm')     
                                                                  
                                      
                                      
                                  
                                          
                          
                       
                             ;
                const memory = ctx.get('memory')                                ;
                let coreGoalText                    ;
                try {
                    const blocks = memory?.coreBlocks?.()                    
                                          
                                              ;
                    if (typeof blocks?.goal?.content === 'string' && blocks.goal.content.trim() !== '')
                        coreGoalText = blocks.goal.content;
                }
                catch { /* 没有目标块时不影响抽取 */ }
                const probe = typeof memory?.search === 'function'
                    ? async ({ content, scope }   
                                        
                                      
                     ) => {
                        const hits = await memory.search ({
                            text: content, scopes: [scope], topK: 3, touch: false, rewrite: false, rerank: false,
                        }         );
                        let maxSimilarity = 0;
                        for (const hit of Array.isArray(hits) ? hits : []) {
                            const hitValue = hit     
                                              
                                                        
                                  
                                                
                             ;
                            const relevance = Number(hitValue.activation?.relevance ?? hitValue.score);
                            if (Number.isFinite(relevance) && relevance > maxSimilarity)
                                maxSimilarity = Math.min(1, Math.max(0, relevance));
                        }
                        return { maxSimilarity };
                    }
                    : undefined;
                let persistedExtractDaily                                  ;
                try {
                    const stored = memory?.readRuntimeState?.('extractDaily')     
                                         
                                        
                                 ;
                    if (typeof stored?.dayKey === 'string' && typeof stored?.count === 'number' && Number.isFinite(stored.count))
                        persistedExtractDaily = { dayKey: stored.dayKey, count: stored.count };
                }
                catch { /* 未持久化时用内存状态 */ }
                const daily                       = persistedExtractDaily ?? { dayKey: extractDayKey, count: extractDayCount };
                let sourceReliability                    ;
                try {
                    const calibration = memory.metacognitionReport?.();
                    if (calibration !== undefined && calibration.samples > 0)
                        sourceReliability = calibration.accuracy;
                }
                catch { /* 无校准时用默认证据强度 */ }
                const kernelWeights = kernelWeightsOf(memory);
                const outcome = await runExtraction({
                    cfg,
                    transcript,
                    ...(workspace !== undefined ? { workspace } : {}),
                    ...(coreGoalText !== undefined ? { goalText: coreGoalText } : {}),
                    ...(sourceReliability !== undefined ? { sourceReliability } : {}),
                    ...(Object.keys(kernelWeights.surprise).length > 0 ? { surpriseWeights: kernelWeights.surprise } : {}),
                    ...(probe !== undefined ? { probe } : {}),
                    daily,
                    ...(typeof llm?.stream === 'function'
                        ? { stream: guardedLlmStream }
                        : {}),
                    ...(typeof memory?.save === 'function'
                        ? { save: (input) => memory.save (input) }
                        : {}),
                    defaultSelection: () => currentModelFor(sessionId),
                    audit: (entry) => {
                        recordAudit({
                            kind: 'evaluation',
                            channel: 'extract',
                            stage: 'extract',
                            outcome: entry.outcome,
                            reasonCode: entry.reasonCode,
                            sessionId,
                            ...(entry.candidates !== undefined ? { candidates: entry.candidates } : {}),
                            ...(entry.selected !== undefined ? { selected: entry.selected } : {}),
                        });
                    },
                });
                extractDayKey = daily.dayKey;
                extractDayCount = daily.count;
                try { memory?.writeRuntimeState?.('extractDaily', daily); } catch (error) { noteError("source/memory-inject/src/apply.ts:extract", error); }
                if (outcome.status === 'failed')
                    noteError("source/memory-inject/src/apply.ts:extract", new Error(outcome.reasonCode));
            }
            catch (error) { noteError("source/memory-inject/src/apply.ts:extract", error); }
            finally {
                extractInFlight.delete(sessionId);
            }
        })();
    };

    let tuneInFlight = false;
    let lastTuneAt = 0;
    const maybeSelfTune = async (sessionId        )                => {
        const cfg = settingsOf().selfTune;
        if (!cfg.enabled || tuneInFlight)
            return;
        const llm = ctx.get('llm')     
                                                          
                              
                              
                          
                                  
                  
               
                     ;
        const memory = ctx.get('memory')                                ;
        if (typeof llm?.stream !== 'function' || typeof memory?.setTunableValue !== 'function' || typeof memory?.tunableValues !== 'function')
            return;
        const now = Date.now();
        let savedTune   
                            
                             
                              
                       
                                  
                                      
                            
                                         
                                          
                                          
                  
              
          = {};
        try {
            const persisted = memory.readRuntimeState?.('selfTune');
            if (persisted !== null && typeof persisted === 'object')
                savedTune = persisted                    ;
        }
        catch { /* 未持久化时用内存状态 */ }
        const qualityScoreOf = async ()                              => {
            try {
                const snapshot = await memory.qualitySnapshot?.({ limit: 8 });
                return typeof snapshot?.score === 'number' && snapshot.sampled > 0 ? snapshot.score : undefined;
            }
            catch {
                return undefined;
            }
        };
        const pending = savedTune.pending;
        if (pending !== undefined && now - pending.appliedAt >= 3600000) {
            let currentHealth   
                               
                                      
              = {};
            try {
                const report = memory.healthReport?.()     
                                   
                                          
                             ;
                if (report !== undefined)
                    currentHealth = { score: report.score, conflictRate: report.conflictRate };
            }
            catch { /* 没健康报告就不回滚 */ }
            const currentQuality = await qualityScoreOf();
            const outcome = evaluateTuningOutcome(
                { ...(pending.baseline?.healthScore !== undefined ? { healthScore: pending.baseline.healthScore } : {}), ...(pending.baseline?.conflictRate !== undefined ? { conflictRate: pending.baseline.conflictRate } : {}), ...(pending.baseline?.qualityScore !== undefined ? { qualityScore: pending.baseline.qualityScore } : {}) },
                { ...(currentHealth.score !== undefined ? { healthScore: currentHealth.score } : {}), ...(currentHealth.conflictRate !== undefined ? { conflictRate: currentHealth.conflictRate } : {}), ...(currentQuality !== undefined ? { qualityScore: currentQuality } : {}) },
            );
            if (outcome.rollback) {
                const rolledBack = rollbackTuneChanges(memory, pending.changes);
                recordAudit({ kind: 'evaluation', channel: 'tune', stage: 'tune', outcome: 'success', reasonCode: 'rolled_back', sessionId });
                try { memory.recordPanelAction?.('ai-tune-rollback', { reasons: outcome.reasons, changes: pending.changes, ...rolledBack }); } catch (error) { noteError("source/memory-inject/src/apply.ts:tune", error); }
            }
            else {
                recordAudit({ kind: 'evaluation', channel: 'tune', stage: 'tune', outcome: 'success', reasonCode: 'validated', sessionId });
                try { memory.recordPanelAction?.('ai-tune-validate', { changes: pending.changes }); } catch (error) { noteError("source/memory-inject/src/apply.ts:tune", error); }
            }
            delete savedTune.pending;
            try { memory.writeRuntimeState?.('selfTune', savedTune); } catch (error) { noteError("source/memory-inject/src/apply.ts:tune", error); }
        }
        const retryAt = typeof savedTune.retryAt === 'number' ? savedTune.retryAt : 0;
        if (retryAt > 0 && now < retryAt)
            return;
        const persistedLastAt = typeof savedTune.lastAt === 'number' ? savedTune.lastAt : 0;
        if (!tuneDue(Math.max(lastTuneAt, persistedLastAt), cfg.intervalHours, now) && retryAt === 0)
            return;
        lastTuneAt = now;
        try { memory.writeRuntimeState?.('selfTune', { ...savedTune, lastAt: now }); } catch (error) { noteError("source/memory-inject/src/apply.ts:tune", error); }
        tuneInFlight = true;
        void (async () => {
            const auditTune = (outcome                                  , reasonCode        )       => {
                try {
                    recordAudit({ kind: 'evaluation', channel: 'tune', stage: 'tune', outcome, reasonCode, sessionId });
                }
                catch { /* 审计失败不影响调参 */ }
            };
            const retryTune = ()       => {
                const failures = (typeof savedTune.failures === 'number' ? savedTune.failures : 0) + 1;
                const minutes = [5, 15, 60][Math.min(failures - 1, 2)] ?? 60;
                savedTune.failures = failures;
                savedTune.retryAt = Date.now() + minutes * 60000;
                try { memory.writeRuntimeState?.('selfTune', { ...savedTune, lastAt: now }); } catch (error) { noteError("source/memory-inject/src/apply.ts:tune", error); }
            };
            try {
                const values = (memory.tunableValues?.() ?? {})                                ;
                let availability = { llm: false, vector: false };
                try {
                    const snapshot = memory.capabilities?.();
                    availability = {
                        llm: snapshot?.llm?.available === true,
                        vector: snapshot?.vector?.available === true,
                    };
                }
                catch { /* 能力快照不可用时按不可用处理 */ }
                let health                                     ;
                try {
                    const report = memory.healthReport?.()                                       ;
                    if (report !== undefined) {
                        health = {
                            score: report.score,
                            total: report.total,
                            live: report.live,
                            conflicted: report.conflicted,
                            duplicateRate: report.duplicateRate,
                            dormantRate: report.dormantRate,
                            quarantined: report.quarantined,
                            pending: report.pending,
                        };
                    }
                }
                catch { /* health unavailable */ }
                let pendingCandidates = 0;
                try {
                    const candidates = memory.candidateRecords?.();
                    pendingCandidates = Array.isArray(candidates) ? candidates.length : 0;
                }
                catch { /* ignore */ }
                const channelOutcomes                         = {};
                const skipReasons                         = {};
                try {
                    for (const entry of audit.list()) {
                        const channel = typeof entry.channel === 'string' ? entry.channel : 'unknown';
                        const outcomeKey = `${channel}:${entry.outcome}`;
                        channelOutcomes[outcomeKey] = (channelOutcomes[outcomeKey] ?? 0) + 1;
                        if (entry.outcome === 'skipped' && typeof entry.reasonCode === 'string') {
                            const reasonKey = `${channel}:${entry.reasonCode}`;
                            skipReasons[reasonKey] = (skipReasons[reasonKey] ?? 0) + 1;
                        }
                    }
                }
                catch { /* ignore */ }
                const retrievalQuality = await qualityScoreOf();
                const input = {
                    current: values,
                    health,
                    pendingCandidates,
                    ...(retrievalQuality !== undefined ? { retrievalQuality } : {}),
                    audit: { stats: audit.stats(), channelOutcomes, skipReasons },
                    metacognition: (() => {
                        try {
                            return memory.metacognitionReport?.();
                        }
                        catch {
                            return undefined;
                        }
                    })(),
                    maxChanges: cfg.maxChanges,
                };
                const tuneOutcome = await runTune({
                    cfg: { maxChanges: cfg.maxChanges },
                    values,
                    input,
                    availability,
                    defaultSelection: () => currentModelFor(sessionId),
                    stream: guardedLlmStream,
                });
                if (tuneOutcome.status === 'skipped') {
                    auditTune('skipped', tuneOutcome.reasonCode);
                    retryTune();
                    return;
                }
                if (tuneOutcome.status === 'failed' || tuneOutcome.result === undefined) {
                    auditTune('failed', tuneOutcome.reasonCode);
                    retryTune();
                    return;
                }
                const result = tuneOutcome.result;
                if (result.changes.length === 0) {
                    try { memory.writeRuntimeState?.('selfTune', { lastAt: now }); } catch (error) { noteError("source/memory-inject/src/apply.ts:tune", error); }
                    auditTune('success', 'no_change');
                    return;
                }
                const applied               = [];
                for (const change of result.changes) {
                    let appliedResult   
                                    
                                        
                                 ;
                    try {
                        appliedResult = memory.setTunableValue?.(change.path, change.to);
                    }
                    catch (error) {
                        noteError("source/memory-inject/src/apply.ts:tune-apply", error);
                    }
                    if (appliedResult === undefined || appliedResult.ok !== true) {
                        rollbackTuneChanges(memory, applied);
                        auditTune('failed', 'apply_failed');
                        return;
                    }
                    const actual = appliedResult.value !== undefined ? appliedResult.value : change.to;
                    applied.push({ ...change, to: actual                 });
                }
                try {
                    memory.recordPanelAction?.('ai-tune', { changes: applied, summary: result.summary, rejected: result.rejected });
                }
                catch (error) { noteError("source/memory-inject/src/apply.ts:tune", error); }
                try {
                    memory.writeRuntimeState?.('selfTune', {
                        lastAt: now,
                        pending: {
                            appliedAt: now,
                            changes: applied,
                            ...(typeof health?.score === 'number' || retrievalQuality !== undefined
                                ? { baseline: { ...(typeof health?.score === 'number' ? { healthScore: health.score } : {}), ...(retrievalQuality !== undefined ? { qualityScore: retrievalQuality } : {}) } }
                                : {}),
                        },
                    });
                }
                catch (error) { noteError("source/memory-inject/src/apply.ts:tune", error); }
                auditTune('success', 'applied');
            }
            catch (error) {
                noteError("source/memory-inject/src/apply.ts:tune", error);
                auditTune('failed', 'tune_failed');
            }
            finally {
                tuneInFlight = false;
            }
        })();
    };

    let replayInFlight = false;
    let lastReplayAt = 0;
    const maybeReplay = (sessionId        , workspace                    )       => {
        const cfg = settingsOf().replay;
        if (!cfg.enabled || replayInFlight)
            return;
        const llm = ctx.get('llm')     
                                                          
                              
                              
                          
                                  
                  
               
                     ;
        const memory = ctx.get('memory')                                ;
        if (typeof llm?.stream !== 'function' || typeof memory?.save !== 'function' || typeof memory?.list !== 'function')
            return;
        const now = Date.now();
        let persistedReplayAt = 0;
        try {
            const stored = memory.readRuntimeState?.('replay')     
                                 
                         ;
            if (typeof stored?.lastAt === 'number' && Number.isFinite(stored.lastAt))
                persistedReplayAt = stored.lastAt;
        }
        catch { /* ignore */ }
        if (Math.max(lastReplayAt, persistedReplayAt) > 0 && now - Math.max(lastReplayAt, persistedReplayAt) < cfg.intervalHours * 3600000)
            return;
        lastReplayAt = now;
        try { memory.writeRuntimeState?.('replay', { lastAt: now }); } catch (error) { noteError("source/memory-inject/src/apply.ts:replay", error); }
        replayInFlight = true;
        void (async () => {
            try {
                const scopes = ['global'];
                if (workspace !== undefined) {
                    try {
                        const canonical = canonicalWorkspacePath(workspace);
                        if (canonical !== '')
                            scopes.push(`project:${canonical}`);
                    }
                    catch { /* ignore bad workspace */ }
                }
                const groups                                               = [];
                for (const scope of scopes) {
                    try {
                        const listed = await memory.list ({ scopes: [scope], limit: 200, includeCandidates: false }         );
                        if (Array.isArray(listed))
                            groups.push({ scope, records: listed });
                    }
                    catch { /* ignore scope */ }
                }
                groups.sort((a, b) => b.records.length - a.records.length);
                const group = groups[0];
                if (group === undefined || group.records.length < 2) {
                    recordAudit({ kind: 'evaluation', channel: 'replay', stage: 'replay', outcome: 'skipped', reasonCode: 'too_few', sessionId });
                    return;
                }
                const kernelReplay = kernelWeightsOf(memory).replay;
                await runReplay({
                    cfg,
                    records: group.records           ,
                    now: Date.now(),
                    scope: group.scope,
                    ...(Object.keys(kernelReplay).length > 0 ? { replayWeights: kernelReplay } : {}),
                    defaultSelection: () => currentModelFor(sessionId),
                    stream: guardedLlmStream,
                    save: (input) => memory.save (input),
                    audit: (entry) => {
                        recordAudit({
                            kind: 'evaluation',
                            channel: 'replay',
                            stage: 'replay',
                            outcome: entry.outcome,
                            reasonCode: entry.reasonCode,
                            sessionId,
                            ...(entry.candidates !== undefined ? { candidates: entry.candidates } : {}),
                            ...(entry.selected !== undefined ? { selected: entry.selected } : {}),
                        });
                    },
                });
            }
            catch (error) { noteError("source/memory-inject/src/apply.ts:replay", error); }
            finally {
                replayInFlight = false;
            }
        })();
    };
    let inductionInFlight = false;
    let lastInductionAt = 0;
    const maybeInduction = (sessionId        , workspace                    )       => {
        const cfg = settingsOf().induction;
        if (!cfg.enabled || inductionInFlight)
            return;
        const llm = ctx.get('llm')     
                                                          
                              
                              
                          
                                  
                  
               
                     ;
        const memory = ctx.get('memory')                                ;
        if (typeof llm?.stream !== 'function' || typeof memory?.save !== 'function' || typeof memory?.list !== 'function')
            return;
        const now = Date.now();
        let persistedAt = 0;
        try {
            const stored = memory.readRuntimeState?.('induction')     
                                 
                         ;
            if (typeof stored?.lastAt === 'number' && Number.isFinite(stored.lastAt))
                persistedAt = stored.lastAt;
        }
        catch { /* ignore */ }
        if (Math.max(lastInductionAt, persistedAt) > 0 && now - Math.max(lastInductionAt, persistedAt) < cfg.intervalHours * 3600000)
            return;
        lastInductionAt = now;
        try { memory.writeRuntimeState?.('induction', { lastAt: now }); } catch (error) { noteError("source/memory-inject/src/apply.ts:induction", error); }
        inductionInFlight = true;
        void (async () => {
            try {
                const scopes = ['global'];
                if (workspace !== undefined) {
                    try {
                        const canonical = canonicalWorkspacePath(workspace);
                        if (canonical !== '')
                            scopes.push(`project:${canonical}`);
                    }
                    catch { /* ignore bad workspace */ }
                }
                const groups                                               = [];
                for (const scope of scopes) {
                    try {
                        const listed = await memory.list ({ scopes: [scope], limit: 200, includeCandidates: false, includeExpired: true }         );
                        if (Array.isArray(listed))
                            groups.push({ scope, records: listed });
                    }
                    catch { /* ignore scope */ }
                }
                groups.sort((a, b) => b.records.length - a.records.length);
                const group = groups[0];
                if (group === undefined) {
                    recordAudit({ kind: 'evaluation', channel: 'induction', stage: 'induction', outcome: 'skipped', reasonCode: 'no_pattern', sessionId });
                    return;
                }
                await runInduction({
                    cfg,
                    records: group.records           ,
                    now: Date.now(),
                    scope: group.scope,
                    defaultSelection: () => currentModelFor(sessionId),
                    stream: guardedLlmStream,
                    save: (input) => memory.save (input),
                    audit: (entry) => {
                        recordAudit({
                            kind: 'evaluation',
                            channel: 'induction',
                            stage: 'induction',
                            outcome: entry.outcome,
                            reasonCode: entry.reasonCode,
                            sessionId,
                            ...(entry.candidates !== undefined ? { candidates: entry.candidates } : {}),
                            ...(entry.selected !== undefined ? { selected: entry.selected } : {}),
                        });
                    },
                });
            }
            catch (error) { noteError("source/memory-inject/src/apply.ts:induction", error); }
            finally {
                inductionInFlight = false;
            }
        })();
    };
    // 节律 tick 由 turn/end 触发，这里只做 10 分钟节流，是否到点由 proactiveTick 判断。
    let adjudicateInFlight = false;
    let lastAdjudicateAt = 0;
    const maybeAutoAdjudicate = ()       => {
        const cfg = settingsOf().autoAdjudicate;
        if (!cfg.conflicts && !cfg.candidates && !cfg.reflections)
            return;
        if (adjudicateInFlight)
            return;
        const now = Date.now();
        if (now - lastAdjudicateAt < 5 * 60_000)
            return;
        const memory = ctx.get('memory')                                ;
        if (typeof memory?.autoAdjudicate !== 'function')
            return;
        lastAdjudicateAt = now;
        adjudicateInFlight = true;
        try {
            memory.autoAdjudicate(now);
        }
        catch (error) { noteError("source/memory-inject/src/apply.ts:adjudicate", error); }
        finally { adjudicateInFlight = false; }
    };
    let proactiveTickInFlight = false;
    let lastAnalysisTickAt = 0;
    const maybeAnalysisAuto = ()       => {
        const now = Date.now();
        const mem = ctx.get('memory')                                ;
        const values = (mem?.tunableValues?.() ?? {})                           ;
        const minutes = typeof values['core.analysis.autoRunIntervalMinutes'] === 'number' ? values['core.analysis.autoRunIntervalMinutes']           : 15;
        const interval = Math.max(1, minutes) * 60000;
        if (now - lastAnalysisTickAt < interval)
            return;
        lastAnalysisTickAt = now;
        try {
            mem?.analysisAutoTick?.();
        }
        catch (error) { noteError('source/memory-inject/src/apply.ts:analysis-auto', error); }
    };
    let lastProactiveCheckAt = 0;
    const maybeProactiveTick = ()       => {
        if (proactiveTickInFlight)
            return;
        const now = Date.now();
        if (now - lastProactiveCheckAt < 10 * 60_000)
            return;
        lastProactiveCheckAt = now;
        const memory = ctx.get('memory')                                ;
        if (typeof memory?.proactiveTick !== 'function')
            return;
        proactiveTickInFlight = true;
        void (async () => {
            try {
                await memory.proactiveTick();
            }
            catch (error) { noteError("source/memory-inject/src/apply.ts:proactive", error); }
            finally { proactiveTickInFlight = false; }
        })();
    };
    const rulesDelta = new RulesDeltaInjector();
    try {
        ctx.on('session/event', (session         , event         ) => {
            try {
                const sessionId = (session     
                                 
                             )?.id;
                if (typeof sessionId !== 'string' || sessionId === '')
                    return;
                const type = (event     
                                   
                             )?.type;
                const data = (event     
                                                   
                             )?.data ?? {};
                const memory = ctx.get('memory')                                ;
                if (memory)
                    attachAudit(memory);
                attachSessionState(sessionId, workspaceOf(session));
                if (type === 'user/message' || type === 'assistant/message') {
                    const text = conversationTextOf(event, type === 'assistant/message');
                    if (text !== undefined)
                        recordConversationText(sessionId, type === 'assistant/message' ? 'assistant' : 'user', text);
                    if (type === 'assistant/message') {
                        const message = data.message     
                                         
                                     ;
                        const messageId = typeof message?.id === 'string' ? message.id : undefined;
                        const turn = typeof data.turn === 'number' ? data.turn : undefined;
                        if (messageId !== undefined && turn !== undefined)
                            assistantTurns.set(`${sessionId}|${messageId}`, turn);
                    }
                }
                if (type === 'turn/end')
                    scheduleExtraction(sessionId, workspaceOf(session));
                if (type === 'turn/end')
                    void maybeSelfTune(sessionId);
                if (type === 'turn/end')
                    maybeReplay(sessionId, workspaceOf(session));
                if (type === 'turn/end')
                    maybeInduction(sessionId, workspaceOf(session));
                if (type === 'turn/end')
                    maybeProactiveTick();
                if (type === 'turn/end')
                    maybeAutoAdjudicate();
                if (type === 'turn/end')
                    maybeAnalysisAuto();
                if (type === 'tool/call')
                    rememberMemoryToolCall(sessionId, data);
                if (type === 'compaction/start' || type === 'compaction/end') {
                    recordAudit({
                        kind: 'lifecycle', channel: 'lifecycle', stage: 'compaction',
                        outcome: 'success', reasonCode: 'context_compacted', sessionId,
                    });
                    injectionState.clear(sessionId);
                    signals.clear(sessionId);
                    signalRecallTurn.delete(sessionId);
                    digester.reset(sessionId);
                    sessionScopes.delete(sessionId);
                    sessionAutoScopes.delete(sessionId);
                    rulesCache.delete(sessionId);
                    rulesStepStart.delete(sessionId);
                    procedureQuery.delete(sessionId);
                    procedureTools.delete(sessionId);
                    for (const key of tagCache.keys())
                        if (key.startsWith(`${sessionId}|`))
                            tagCache.delete(key);
                    callMeta.clear();
                    memoryGetCalls.clear();
                    memorySaveCalls.clear();
                    return;
                }
                if (type === 'tool/call' && data.name === 'memory_get') {
                    rememberMemoryGetCall(data.callId, memoryGetRequestsContent(data.arguments));
                }
                else if (type === 'tool/call' && data.name === 'memory_save') {
                    rememberMemorySaveCall(data.callId);
                }
                else if (type === 'tool/result') {
                    const callId = (data.message     
                                  
                                             
                          
                                 )?.source?.callId;
                    if (typeof callId === 'string') {
                        const memoryGetCall = memoryGetCalls.get(callId);
                        memoryGetCalls.delete(callId);
                        const isError = toolResultFailure(event).isError;
                        if (memoryGetCall !== undefined && memory !== undefined && !isError) {
                            const turn = typeof data.turn === 'number' ? data.turn : undefined;
                            if (memoryGetCall)
                                markMemoryGetContent(sessionId, memory, event);
                            const usedIds = memoryGetResultIds(event);
                            noteUsed(sessionId, usedIds, turn);
                            if (usedIds.length > 0 && typeof memory.touchWorkingSet === 'function') {
                                try {
                                    memory.touchWorkingSet(usedIds, sessionId);
                                }
                                catch (error) { noteError("source/memory-inject/src/apply.ts:working-set", error); }
                            }
                        }
                        if (memorySaveCalls.delete(callId) && memory !== undefined && !isError) {
                            const turn = typeof data.turn === 'number' ? data.turn : undefined;
                            const step = typeof data.step === 'number' ? data.step : undefined;
                            markMemorySaveContent(sessionId, memory, event, {
                                callId,
                                ...(turn !== undefined ? { turn } : {}),
                                ...(step !== undefined ? { step } : {}),
                            });
                        }
                    }
                }
                if (type === 'feedback/message-put') {
                    if (memory !== undefined)
                        handleMessageFeedback(sessionId, data, memory);
                    return;
                }
                const settings = enabled ? settingsOf() : undefined;
                const auto = settings?.autoRecall;
                if (!auto?.enabled)
                    return;
                const allScopes = scopesForSession(sessionId, memory                       , session);
                const scopes = autoScopesForSession(sessionId, memory                                  , session, allScopes);
                if (scopes === undefined)
                    return;
                const tags = triggerTags(memory                                   , sessionId, scopes, auto);
                if (type === 'tool/call') {
                    const tool = typeof data.name === 'string' ? data.name : 'tool';
                    rememberProcedureTool(sessionId, tool);
                    const callId = typeof data.callId === 'string' ? data.callId : undefined;
                    const args = typeof data.arguments === 'string'
                        ? data.arguments
                        : (() => { try {
                            return JSON.stringify(data.arguments ?? '');
                        }
                        catch {
                            return '';
                        } })();
                    const rawDescription = toolCallDescription(data.arguments);
                    const description = auto.useToolDescription ? rawDescription : undefined;
                    rememberCallMeta(data.callId, tool, description);
                    const turn = typeof data.turn === 'number' ? data.turn : undefined;
                    const step = typeof data.step === 'number' ? data.step : undefined;
                    if (!MEMORY_TOOL_NAMES.has(tool) && rawDescription !== undefined && rawDescription !== '') {
                        observeSignal(sessionId, highRiskSignal(tool, args, {
                            tags,
                            ...(description !== undefined ? { description } : {}),
                            ...(callId !== undefined ? { callId } : {}),
                            useToolDescription: auto.useToolDescription,
                            maxQueryChars: auto.maxQueryChars,
                        }), {
                            ...(turn !== undefined ? { turn } : {}),
                            ...(step !== undefined ? { step } : {}),
                        });
                    }
                    return;
                }
                if (type === 'tool/result') {
                    const failure = toolResultFailure(event);
                    if (!failure.isError)
                        return;
                    const message = data.message     
                                  
                                             
                          
                                 ;
                    const callId = message?.source?.callId;
                    const meta = typeof callId === 'string' ? callMeta.get(callId) : undefined;
                    const description = auto.useToolDescription ? meta?.description : undefined;
                    const turn = typeof data.turn === 'number' ? data.turn : undefined;
                    const step = typeof data.step === 'number' ? data.step : undefined;
                    observeSignal(sessionId, failureSignal(meta?.name, failure.code, failure.message, {
                        ...(description !== undefined ? { description } : {}),
                        ...(typeof callId === 'string' ? { callId } : {}),
                        maxQueryChars: auto.maxQueryChars,
                    }), {
                        ...(turn !== undefined ? { turn } : {}),
                        ...(step !== undefined ? { step } : {}),
                    });
                    return;
                }
                if (type === 'assistant/message' || type === 'todo/write' || type === 'command/run' || type === 'goal/change') {
                    const text = type === 'assistant/message' ? assistantVisibleText(event)
                        : type === 'todo/write' ? todoText(event)
                            : type === 'command/run' ? commandText(event)
                                : goalText(event);
                    const source = type === 'assistant/message' ? 'assistant'
                        : type === 'todo/write' ? 'todo'
                            : type === 'command/run' ? 'command' : 'goal';
                    observeSignal(sessionId, text === undefined ? undefined : textTagSignal(text, {
                        tags,
                        source,
                        maxQueryChars: auto.maxQueryChars,
                    }));
                    return;
                }
            }
            catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
        });
    }
    catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
    ctx.inject(['systemPrompt'], (scoped         ) => {
        const systemPrompt = (scoped     
                            
                                                   
              
         ).systemPrompt;
        if (!systemPrompt?.section)
            return;
        try {
            systemPrompt.section({
                name: 'memory:core',
                order: 640,
                text: () => {
                    if (!enabled)
                        return '';
                    const memory = ctx.get('memory')     
                                                                                            
                                            
                                            
                            
                                 ;
                    const blocks = memory?.coreBlocks?.();
                    if (blocks === undefined)
                        return '';
                    const labels         
                                                        
                              
                       = [
                        ['identity', '身份'],
                        ['profile', '用户'],
                        ['goal', '当前目标'],
                    ];
                    const lines           = [];
                    for (const [slot, label] of labels) {
                        const block = blocks[slot];
                        const text = block?.content.trim() ?? '';
                        if (text === '')
                            continue;
                        lines.push(`${label}（v${block?.version ?? 1}）：${text.replace(/\s+/g, ' ')}`);
                    }
                    if (lines.length === 0)
                        return '';
                    return ['## 核心记忆块（每步常驻；用 memory_core 维护）', ...lines].join('\n');
                },
            });
            systemPrompt.section({
                name: 'memory:policy',
                order: 650,
                text: () => (enabled && settingsOf().policy.enabled ? POLICY_TEXT : ''),
            });
            systemPrompt.section({
                name: 'memory:trust',
                order: 651,
                text: () => (enabled ? MEMORY_TRUST_TEXT : ''),
            });
            systemPrompt.section({
                name: 'memory:rules',
                order: 660,
                text: (context   
                                    
                 ) => {
                    if (!enabled || !settingsOf().rules.enabled)
                        return '';
                    const memory = ctx.get('memory')                                ;
                    if (!memory?.listSync)
                        return '';
                    const scopes = promptScopesFor(memory, context?.agent);
                    const sessionId = sessionIdOf(context?.agent);
                    const started = sessionId === undefined ? undefined : rulesStepStart.get(sessionId);
                    const cached = sessionId === undefined ? undefined : rulesCache.get(sessionId);
                    if (cached !== undefined && started !== undefined && cached.at >= started && sameScopes(cached.scopes, scopes)) {
                        return cached.render.text;
                    }
                    const rendered = renderRulesFor(memory, scopes, settingsOf().rules, context?.agent);
                    if (!rendered.ok)
                        return '';
                    if (sessionId !== undefined)
                        rulesCache.set(sessionId, { at: Date.now(), scopes, render: rendered.render });
                    return rendered.render.text;
                },
            });
            systemPrompt.section({
                name: 'memory:procedures',
                order: 655,
                text: (context   
                                    
                 ) => {
                    if (!enabled || !settingsOf().procedures.enabled)
                        return '';
                    const memory = ctx.get('memory')                                ;
                    if (!memory?.listSync)
                        return '';
                    const scopes = promptScopesFor(memory, context?.agent);
                    const sessionId = sessionIdOf(context?.agent);
                    let records                 = [];
                    try {
                        records = memory.listSync({
                            scopes: [...scopes],
                            kind: 'procedure',
                            limit: 200,
                            ...(context?.agent !== undefined ? { agent: context.agent } : {}),
                            ...(sessionId !== undefined ? { sessionId } : {}),
                        });
                    }
                    catch {
                        return '';
                    }
                    const rendered = renderProcedureIndex(records, settingsOf().procedures, {
                        ...(sessionId !== undefined && procedureQuery.has(sessionId) ? { query: procedureQuery.get(sessionId) } : {}),
                        ...(sessionId !== undefined && procedureTools.has(sessionId) ? { tools: procedureTools.get(sessionId) } : {}),
                        projectScopes: scopes.filter((scope) => scope.startsWith('project:')),
                    });
                    return rendered?.text ?? '';
                },
            });
            systemPromptReady = true;
        }
        catch {
            systemPromptReady = false;
        }
    });
    // 提醒必须按会话隔离：同一进程里可能同时跑多个会话与子代理。
    const multiStepSessions = new Set        ();
    ctx.on('agent/turn-stopping', () => {
        injectionState.flushAll();
    });
    ctx.on('agent/pre-step', async (input, next) => {
        const decision = await next();
        if (!decision || decision.kind === 'reject' || input.signal?.aborted)
            return decision;
        const memory = ctx.get('memory')                                ;
        if (!memory)
            return decision;
        attachAudit(memory);
        const agent = (input     
                            
         ).agent;
        const step = (input     
                          
         ).step ?? 1;
        const turnValue = (input     
                           
         ).turn;
        const turn = typeof turnValue === 'number' && Number.isFinite(turnValue) ? turnValue : undefined;
        const stepStartedAt = Date.now();
        const sessionId = sessionIdOf(agent);
        if (sessionId !== undefined && step >= 2 && enabled && settingsOf().turnEnd.enabled) {
            multiStepSessions.add(sessionId);
            if (multiStepSessions.size > 500) {
                const oldest = multiStepSessions.values().next();
                if (!oldest.done)
                    multiStepSessions.delete(oldest.value);
            }
        }
        attachSessionState(sessionId, workspaceOf(agent));
        if (sessionId !== undefined)
            rulesStepStart.set(sessionId, stepStartedAt);
        const scopes = readScopesFor(memory                                  , agent);
        const visibleKinds = visibilityKindsFor(memory                                  , agent);
        const visibilityNotice = memory.takeVisibilityNotice?.(agent);
        const permissionNotice = memory.takePermissionNotice?.(agent);
        const permissionChanges = (permissionNotice?.changes ?? [])
            .filter((change) => change !== null && change !== undefined && typeof change.scope === 'string' && change.scope !== '')
            .map((change) => ({
            event: change.event === 'revoked' ? 'revoked'          : 'granted'         ,
            scope: String(change.scope),
            permissions: (Array.isArray(change.permissions) ? change.permissions : [])
                .filter((permission)                                 => permission === 'read' || permission === 'write'),
        }));
        const permissionGrants = (permissionNotice?.grants ?? [])
            .filter((grant) => grant !== null && grant !== undefined && typeof grant.scope === 'string' && grant.scope !== '')
            .map((grant) => ({
            scope: String(grant.scope),
            permissions: (Array.isArray(grant.permissions) ? grant.permissions : [])
                .filter((permission)                                 => permission === 'read' || permission === 'write'),
        }));
        if (sessionId !== undefined && scopes !== undefined)
            sessionScopes.set(sessionId, [...scopes]);
        let autoScopes                      ;
        try {
            autoScopes = autoRecallScopes(memory.resolveReadScopes?.(agent)                        );
        }
        catch {
            autoScopes = undefined;
        }
        if (autoScopes === undefined)
            autoScopes = autoRecallScopes(scopes);
        if (sessionId !== undefined && autoScopes !== undefined)
            sessionAutoScopes.set(sessionId, [...autoScopes]);
        const exclude = excludedIds(memory                                  , scopes);
        const excludeAuto = excludedIds(memory                                  , autoScopes);
        const signal = sessionId === undefined ? undefined : signals.take(sessionId);
        let usableSignal = autoScopes === undefined ? undefined : signal;
        const turnKey = turn ?? step;
        const userQuery = pickQueryText(input.messages         );
        if (sessionId !== undefined && userQuery !== '')
            procedureQuery.set(sessionId, userQuery);
        const phase = detectPhase(userQuery);
        const userQueryField = sanitizeAuditText(userQuery);
        const auditBase = (channel              , extra            )             => ({
            ...(sessionId !== undefined ? { sessionId } : {}),
            ...(turn !== undefined ? { turn } : {}),
            ...(step !== undefined ? { step } : {}),
            phase,
            channel,
            ...extra,
        });
        if (!enabled) {
            if (step === 1) {
                recordAudit(auditBase('lifecycle', {
                    kind: 'lifecycle', stage: 'disabled', outcome: 'skipped', reasonCode: 'injection_disabled',
                }));
            }
            return decision;
        }
        const settings = settingsOf();
        let signalDropReason                    ;
        if (usableSignal !== undefined && sessionId !== undefined) {
            const used = signalRecallTurn.get(sessionId);
            if (used !== undefined && used.turn === turnKey) {
                signalDropReason = used.tag !== undefined && usableSignal.tag !== undefined && used.tag === usableSignal.tag
                    ? 'same_tag'
                    : used.query === usableSignal.query ? 'same_query' : 'turn_capped';
                usableSignal = undefined;
            }
        }
        const staged               = [];
        const parts           = [];
        const messageChannels = new Set              ();
        const stage = (entry            )       => { staged.push(entry); };
        if (visibilityNotice !== undefined || permissionChanges.length > 0) {
            let effective                                    ;
            try {
                const policy = memory.visibilityPolicy?.(agent);
                if (policy !== undefined && policy !== null) {
                    const level = policy.level === 'absolute' || policy.level === 'none' ? policy.level : 'normal';
                    const rules = Array.isArray(policy.scopes)
                        ? policy.scopes.flatMap((rule) => (rule !== null && rule !== undefined && typeof rule.scope === 'string' && rule.scope !== ''
                            ? [{ scope: rule.scope, ...(Array.isArray(rule.kinds) && rule.kinds.length > 0 ? { kinds: rule.kinds.map(String) } : {}) }]
                            : []))
                        : [];
                    effective = { level, scopes: rules };
                }
            }
            catch {
                effective = undefined;
            }
            const noticeText = renderPermissionNotice({
                visibilityChanged: visibilityNotice !== undefined,
                visibility: visibilityNotice?.config ?? null,
                ...(effective !== undefined ? { effective } : {}),
                ...(permissionChanges.length > 0 ? { changes: permissionChanges } : {}),
                ...(permissionNotice?.grants !== undefined ? { grants: permissionGrants } : {}),
            });
            parts.push(noticeText);
            messageChannels.add('policy');
            stage(auditBase('policy', {
                kind: 'evaluation', stage: 'rendered', outcome: 'success', reasonCode: 'permission_changed',
                delivery: { status: 'unknown', appended: null, textChars: noticeText.length, textHash: hashAuditText(noticeText) },
            }));
        }
        if (signal !== undefined && usableSignal === undefined) {
            recordAudit(auditBase('signal', {
                kind: 'signal', stage: 'signal_dropped', outcome: 'skipped',
                reasonCode: signalDropReason ?? 'auto_scope_unavailable',
                trigger: signal.reason, phase: signal.phase,
                ...(signal.callId !== undefined ? { operationId: signal.callId } : {}),
                signal: {
                    key: signal.key,
                    reason: signal.reason,
                    ...(signal.tag ? { tag: signal.tag } : {}),
                    ...(signal.tool ? { tool: signal.tool } : {}),
                    ...(signal.callId !== undefined ? { callId: signal.callId } : {}),
                },
            }));
        }
        if (usableSignal !== undefined) {
            recordAudit(auditBase('signal', {
                kind: 'signal', stage: 'signal_consumed', outcome: 'success', reasonCode: 'consumed',
                trigger: usableSignal.reason, phase: usableSignal.phase,
                ...(usableSignal.callId !== undefined ? { operationId: usableSignal.callId } : {}),
                signal: {
                    key: usableSignal.key,
                    reason: usableSignal.reason,
                    ...(usableSignal.tag ? { tag: usableSignal.tag } : {}),
                    ...(usableSignal.tool ? { tool: usableSignal.tool } : {}),
                    ...(usableSignal.errorClass ? { errorClass: usableSignal.errorClass } : {}),
                    ...(usableSignal.source ? { source: usableSignal.source } : {}),
                    ...(usableSignal.callId !== undefined ? { callId: usableSignal.callId } : {}),
                },
            }));
        }
        if (step === 1 && settings.rules.enabled) {
            if (settings.rules.delta === false) {
                stage(auditBase('rules_delta', {
                    kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'disabled',
                }));
            }
            else {
                const delta = rulesDelta.maybeInjectDetailed(agent, memory, settings.rules);
                if (delta.text !== undefined) {
                    parts.push(delta.text);
                    messageChannels.add('rules_delta');
                    if (sessionId !== undefined && delta.injectedEntries !== undefined)
                        noteInjected(sessionId, delta.injectedEntries.map((entry) => entry.id), turn);
                    if (sessionId !== undefined && delta.injectedEntries !== undefined) {
                        injectionState.markContent(sessionId, delta.injectedEntries);
                    }
                    stage(auditBase('rules_delta', {
                        kind: 'evaluation', stage: 'rendered', outcome: 'success', reasonCode: 'delta_rendered',
                        selected: { contentIds: delta.changes.map((change) => change.id), hintIds: [], count: delta.records.length },
                        budgets: { rules_delta: auditBudget(Math.max(settings.rules.tokenBudget, 600), delta.tokens ?? 0) },
                        limits: { maxItems: settings.rules.maxItems, budgets: { rules: settings.rules.tokenBudget } },
                    }));
                }
                else {
                    stage(auditBase('rules_delta', {
                        kind: 'evaluation', stage: 'skipped', outcome: 'skipped',
                        reasonCode: delta.changes.length === 0 ? 'no_changes' : 'nothing_to_render',
                    }));
                }
            }
        }
        if (step === 1) {
            if (!settings.turnEnd.enabled) {
                if (sessionId !== undefined)
                    multiStepSessions.delete(sessionId);
                stage(auditBase('nudge', { kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'disabled' }));
            }
            else if (sessionId !== undefined && multiStepSessions.delete(sessionId)) {
                parts.push(NUDGE_TEXT);
                messageChannels.add('nudge');
                stage(auditBase('nudge', {
                    kind: 'evaluation', stage: 'rendered', outcome: 'success', reasonCode: 'turn_end',
                    delivery: { status: 'unknown', appended: null, textChars: NUDGE_TEXT.length, textHash: hashAuditText(NUDGE_TEXT) },
                }));
            }
            else {
                stage(auditBase('nudge', { kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'not_due' }));
            }
        }
        if (settings.digest.enabled) {
            let digestStats                         ;
            const outcome = await digester.maybeDigestOutcome(sessionId, scopes, (records) => {
                const rendered = renderDigest(withInjectHooks(memory, records, agent), settings.digest);
                digestStats = rendered?.stats;
                return rendered;
            }, agent);
            if (sessionId !== undefined && outcome.status !== 'skipped')
                injectionState.markDigestDone(sessionId);
            if (outcome.status === 'failed') {
                stage(auditBase('digest', {
                    kind: 'evaluation', stage: 'source_load', outcome: 'failed', reasonCode: outcome.errorCode,
                    trigger: 'turn_start',
                    sourceLoad: { ok: false, errorCode: outcome.errorCode },
                    error: { stage: 'source_load', code: outcome.errorCode },
                }));
            }
            else if (outcome.status === 'ok' && outcome.empty) {
                stage(auditBase('digest', {
                    kind: 'evaluation', stage: 'source_load', outcome: 'skipped', reasonCode: 'no_candidates',
                    trigger: 'turn_start',
                    candidates: outcome.candidates,
                    sourceLoad: { ok: true, count: outcome.candidates },
                    limits: { topK: settings.digest.topK, budgets: { digest: settings.digest.tokenBudget, hints: settings.digest.hintBudget } },
                }));
            }
            else if (outcome.status === 'ok' && outcome.value !== undefined && digestStats !== undefined) {
                if (sessionId !== undefined) {
                    injectionState.markContent(sessionId, digestStats.bodyEntries);
                    injectionState.markHint(sessionId, digestStats.hintEntries);
                    noteInjected(sessionId, [...digestStats.bodyEntries, ...digestStats.hintEntries].map((entry) => entry.id), turn);
                }
                parts.push(outcome.value.text);
                messageChannels.add('digest');
                stage(auditBase('digest', {
                    kind: 'evaluation', stage: 'rendered', outcome: digestStats.omitted.length > 0 ? 'partial' : 'success',
                    reasonCode: digestStats.omitted.length > 0 ? 'rendered_partial' : 'rendered',
                    trigger: 'turn_start',
                    candidates: digestStats.candidates,
                    selected: {
                        contentIds: digestStats.bodyIds,
                        hintIds: digestStats.hintIds,
                        count: digestStats.bodyIds.length,
                    },
                    omitted: digestStats.omitted.map((entry) => ({
                        id: entry.id,
                        reason: entry.reason,
                        ...(entry.kind !== undefined ? { kind: entry.kind } : {}),
                        ...(entry.tags !== undefined ? { tags: sanitizeAuditTags(entry.tags) } : {}),
                    })),
                    budgets: {
                        digest: auditBudget(settings.digest.tokenBudget, outcome.value.tokens),
                        hints: auditBudget(settings.digest.hintBudget, digestStats.hint.tokens),
                    },
                    sourceLoad: { ok: true, count: digestStats.candidates },
                    limits: { topK: settings.digest.topK, budgets: { digest: settings.digest.tokenBudget, hints: settings.digest.hintBudget } },
                    scopes: scopes !== undefined ? [...scopes] : undefined,
                }));
            }
        }
        else if (step === 1) {
            stage(auditBase('digest', { kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'disabled' }));
        }
        if (step === 1 && sessionId !== undefined && settings.digest.enabled && !primedSessions.has(sessionId)) {
            primedSessions.add(sessionId);
            if (primedSessions.size > 500)
                primedSessions.clear();
            const associate = (memory                        
                                              
                                  
                                   
                                     
                               
                                    
                                  
                    
             ).associativeRecall;
            if (typeof associate === 'function') {
                try {
                    const items = await associate.call(memory, { limit: 3 });
                    if (items.length > 0) {
                        parts.push([
                            '## 可能相关（没有查询，由当前目标与画像触发的联想）',
                            ...items.map((item) => `- ${String(item.content ?? '').replace(/\s+/g, ' ').slice(0, 100)}`),
                        ].join('\n'));
                    }
                }
                catch (error) { noteError("source/memory-inject/src/apply.ts", error); }
            }
        }
        if (step === 1) {
            if (!settings.rules.enabled) {
                stage(auditBase('rules', { kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'disabled' }));
            }
            else if (!systemPromptReady) {
                stage(auditBase('rules', { kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'system_prompt_unavailable' }));
            }
            else {
                const promptScopes = promptScopesFor(memory, agent);
                const rendered = renderRulesFor(memory, promptScopes, settings.rules, agent);
                if (!rendered.ok) {
                    stage(auditBase('rules', {
                        kind: 'evaluation', stage: 'source_load', outcome: 'failed', reasonCode: rendered.errorCode,
                        scopes: promptScopes,
                        error: { stage: 'source_load', code: rendered.errorCode },
                    }));
                }
                else {
                    if (sessionId !== undefined)
                        rulesCache.set(sessionId, { at: Date.now(), scopes: promptScopes, render: rendered.render });
                    if (sessionId !== undefined && rendered.render.stats.injectedEntries.length > 0) {
                        injectionState.markContent(sessionId, rendered.render.stats.injectedEntries);
                        noteInjected(sessionId, rendered.render.stats.injectedEntries.map((entry) => entry.id), turn);
                    }
                    const rulesStats = rendered.render.stats;
                    const rulesOutcome = rulesStats.candidates === 0 ? 'skipped' : rulesStats.injected === 0 ? 'partial' : 'success';
                    const rulesReason = rulesStats.candidates === 0 ? 'no_candidates' : rulesStats.injected === 0 ? 'all_omitted' : 'system_prompt_shared_render';
                    stage(auditBase('rules', {
                        kind: 'evaluation', stage: 'rendered', outcome: rulesOutcome, reasonCode: rulesReason,
                        scopes: promptScopes,
                        candidates: rulesStats.candidates,
                        selected: {
                            contentIds: rulesStats.injectedIds,
                            hintIds: [],
                            count: rulesStats.injected,
                        },
                        omitted: rulesStats.omitted.map((entry) => ({ id: entry.id, reason: entry.reason })),
                        budgets: { rules: auditBudget(settings.rules.tokenBudget, rendered.render.tokens) },
                        limits: { maxItems: settings.rules.maxItems, budgets: { rules: settings.rules.tokenBudget } },
                        rules: {
                            active: rulesStats.active,
                            injected: rulesStats.injected,
                            mandatory: rulesStats.mandatory,
                            mandatoryInjected: rulesStats.mandatoryInjected,
                            mandatoryOmitted: rulesStats.mandatoryOmitted,
                            injectedIds: rulesStats.injectedIds,
                            omittedIds: rulesStats.omittedIds,
                        },
                        delivery: { status: 'unknown', appended: null, textChars: rendered.render.text.length, textHash: hashAuditText(rendered.render.text) },
                    }));
                }
            }
        }
        if (step === 1) {
            if (settings.policy.enabled) {
                stage(auditBase('policy', {
                    kind: 'evaluation', stage: 'system_prompt', outcome: 'success', reasonCode: 'constant_text',
                    delivery: { status: 'unknown', appended: null, textChars: POLICY_TEXT.length, textHash: hashAuditText(POLICY_TEXT) },
                }));
            }
            else {
                stage(auditBase('policy', { kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'disabled' }));
            }
        }
        const skipNormalRecall = usableSignal === undefined && step > 1 && sessionId !== undefined
            && userQuery !== '' && injectionState.lastQueryOf(sessionId) === userQuery;
        if (!settings.recall.enabled) {
            if (step === 1) {
                stage(auditBase('recall', {
                    kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'disabled',
                    ...(userQueryField !== undefined ? { query: userQueryField } : {}),
                }));
            }
        }
        else if (usableSignal === undefined && userQuery === '') {
            stage(auditBase('recall', {
                kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'no_query',
            }));
        }
        else if (skipNormalRecall) {
            stage(auditBase('recall', {
                kind: 'evaluation', stage: 'skipped', outcome: 'skipped', reasonCode: 'same_query_dedup',
                ...(userQueryField !== undefined ? { query: userQueryField } : {}),
            }));
        }
        else {
            const recallScopes = usableSignal === undefined ? scopes : autoScopes;
            const recallExclude = usableSignal === undefined ? exclude : excludeAuto;
            if (usableSignal !== undefined && sessionId !== undefined) {
                signalRecallTurn.set(sessionId, {
                    turn: turnKey,
                    key: usableSignal.key,
                    ...(usableSignal.tag !== undefined ? { tag: usableSignal.tag } : {}),
                    query: usableSignal.query,
                });
            }
            const recall = await injector.maybeInjectDetailed({
                messages: input.messages         ,
                signal: input.signal,
                ...(recallScopes !== undefined ? { scopes: recallScopes } : {}),
                ...(visibleKinds !== undefined ? { kinds: visibleKinds } : {}),
                ...(sessionId !== undefined ? { sessionId } : {}),
            }, { messages: decision.messages          }, {
                ...(sessionId !== undefined ? { sessionId } : {}),
                ...(usableSignal !== undefined ? { query: usableSignal.query, trigger: usableSignal.reason, force: true } : { trigger: 'turn_start' }),
                ...(usableSignal?.tag ? { tag: usableSignal.tag, requireTag: true } : {}),
                excludeIds: recallExclude,
            });
            if (recall?.text) {
                parts.push(recall.text);
                messageChannels.add('recall');
                if (sessionId !== undefined) {
                    noteInjected(sessionId, recall.ids, turn);
                    if (recall.ids.length > 0 && (typeof memory.touchWorkingSet === 'function' || typeof memory.setWorkingSet === 'function')) {
                        try {
                            if (typeof memory.touchWorkingSet === 'function') {
                                memory.touchWorkingSet(recall.ids, sessionId);
                            }
                            else {
                                const previous = typeof memory.workingSetIds === 'function'
                                    ? memory.workingSetIds(sessionId)
                                    : [];
                                const merged = [...new Set([...recall.ids, ...(Array.isArray(previous) ? previous : [])])].slice(0, 50);
                                memory.setWorkingSet(merged, sessionId);
                            }
                        }
                        catch (error) { noteError("source/memory-inject/src/apply.ts:working-set", error); }
                    }
                }
            }
            if (recall !== undefined) {
                const queryField = sanitizeAuditText(recall.query);
                const omitted = recall.omitted.map((entry) => ({ id: entry.id, reason: entry.reason }));
                const failed = !recall.retrieval.ok;
                const outcome = failed ? 'failed'
                    : recall.text !== undefined ? (omitted.length > 0 ? 'partial' : 'success')
                        : omitted.length > 0 ? 'partial' : 'skipped';
                const reasonCode = failed ? 'retrieval_failed'
                    : recall.text !== undefined ? (omitted.length > 0 ? 'injected_partial' : 'injected')
                        : omitted.length > 0 ? 'all_omitted'
                            : recall.dedupSkipped > 0 ? 'deduped'
                                : 'no_candidates';
                stage(auditBase('recall', {
                    kind: 'evaluation', stage: 'searched', outcome, reasonCode,
                    trigger: usableSignal?.reason ?? 'turn_start',
                    ...(usableSignal !== undefined ? { phase: usableSignal.phase } : {}),
                    ...(usableSignal?.callId !== undefined ? { operationId: usableSignal.callId } : {}),
                    ...(queryField !== undefined ? { query: queryField } : {}),
                    candidates: recall.candidates,
                    ...(recall.graphExpanded !== undefined && recall.graphExpanded > 0
                        ? {
                            graph: {
                                expanded: recall.graphExpanded,
                                ...(recall.graphExpandedIds !== undefined && recall.graphExpandedIds.length > 0
                                    ? { ids: recall.graphExpandedIds }
                                    : {}),
                            },
                        }
                        : {}),
                    filter: {
                        rawHits: recall.rawHits ?? recall.retrieval.count,
                        tagFiltered: recall.tagFiltered ?? 0,
                        supersededExcluded: recall.supersededExcluded ?? 0,
                        candidates: recall.candidates,
                    },
                    selected: {
                        contentIds: recall.ids,
                        hintIds: [],
                        newlyAddedIds: recall.newlyAddedIds ?? [],
                        count: recall.ids.length,
                    },
                    omitted,
                    dedup: {
                        skipped: recall.dedupSkipped,
                        updated: recall.updated.length,
                        lastTextSame: recall.lastTextSame === true,
                        ...(recall.dedupIds !== undefined ? { ids: recall.dedupIds } : {}),
                    },
                    budgets: { recall: auditBudget(settings.recall.tokenBudget, recall.tokens) },
                    retrieval: {
                        ok: recall.retrieval.ok,
                        count: recall.retrieval.count,
                        ...(recall.retrieval.errorCode !== undefined ? { errorCode: recall.retrieval.errorCode } : {}),
                    },
                    ...(recallScopes !== undefined ? { scopes: [...recallScopes] } : {}),
                    limits: { topK: settings.recall.topK, maxQueryChars: settings.autoRecall.maxQueryChars },
                    ...(usableSignal !== undefined
                        ? { signal: { key: usableSignal.key, reason: usableSignal.reason, ...(usableSignal.errorClass ? { errorClass: usableSignal.errorClass } : {}), ...(usableSignal.tool ? { tool: usableSignal.tool } : {}), ...(usableSignal.tag ? { tag: usableSignal.tag } : {}), ...(usableSignal.source ? { source: usableSignal.source } : {}), ...(usableSignal.callId ? { callId: usableSignal.callId } : {}) } }
                        : {}),
                }));
            }
        }
        const text = parts.join('\n\n');
        const channels = [...messageChannels];
        const writeDelivery = (status                                                                      , appended                , suppressedBy                                  )       => {
            for (const entry of staged)
                audit.record(entry);
            if (staged.length === 0 && text === '')
                return;
            const outcome = status === 'appended' ? 'success'
                : status === 'rejected' ? 'failed'
                    : status === 'unknown' ? 'unknown' : 'skipped';
            recordAudit({
                ...(sessionId !== undefined ? { sessionId } : {}),
                step,
                kind: 'delivery',
                channel: 'lifecycle',
                stage: status === 'unknown' ? 'delivery_prepared' : 'delivery',
                outcome,
                reasonCode: status === 'appended' ? 'appended'
                    : status === 'suppressed' ? 'duplicate_message'
                        : status === 'rejected' ? 'malformed_message'
                            : status === 'unknown' ? 'prepared' : 'empty',
                ...(channels.length > 0 ? { channels } : {}),
                delivery: {
                    status,
                    appended,
                    ...(suppressedBy !== undefined ? { suppressedBy } : {}),
                    ...(text !== '' ? { textChars: text.length, textHash: hashAuditText(text) } : {}),
                },
            });
        };
        if (!text) {
            writeDelivery('not_attempted', false, 'empty');
            return decision;
        }
        if (hasRecallMessage(decision.messages         , text)) {
            writeDelivery('suppressed', false, 'dedup');
            return decision;
        }
        const message = createUserMessage({
            content: [{ type: 'text', text }],
            source: { kind: 'memory', form: 'recall' },
        });
        if (!isWellFormedMessage(message)) {
            writeDelivery('rejected', false, 'malformed');
            return decision;
        }
        writeDelivery('unknown', null);
        return { ...decision, messages: [...decision.messages, message] };
    }, { prepend: true });
}
const VALID_BLOCK_TYPES = new Set(['text', 'reasoning', 'image', 'file', 'tool-call', 'tool-addition', 'tool-removal']);
function isWellFormedMessage(message         )          {
    const m = message     
                     
                       
                          
                         
                 ;
    if (!m || typeof m.id !== 'string' || typeof m.role !== 'string')
        return false;
    if (!Array.isArray(m.content) || m.content.length === 0)
        return false;
    if (!m.content.every((block) => typeof (block     
                       
     )?.type === 'string' && VALID_BLOCK_TYPES.has((block     
                     
     ).type)))
        return false;
    const source = m.source     
                       
                 ;
    return typeof source?.kind === 'string';
}


//# sourceURL=source/memory-inject/src/apply.ts