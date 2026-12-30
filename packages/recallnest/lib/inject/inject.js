import { estimateTokens, normalizeScopeInput, noteError } from '../provider/kernel.js';
                                                          
                                            
import { escapeTemplateBraces } from './braces.js';
import { textHasTag } from './signals.js';
import { recordKindPrefix } from './digest.js';
import { digestForRecall } from './summarize.js';
import { resolveInjectionConflicts } from './conflicts.js';
import { InjectionState } from './state.js';
                               
                     
                        
                 
                           
 
export const defaultInjectConfig               = {
    enabled: true,
    tokenBudget: 500,
    topK: 5,
};
                                      
                       
                                                 
                                             
                                                  
                                                 
                                             
                                        
                                              
                       
                          
                             
           
                  
                                                
                                                                                      
                   
                          
       
 
                                  
                              
 
export function normalizeExtraScopes(raw                   , warn                            = console.warn)           {
    const out           = [];
    for (const item of raw) {
        const normalized = normalizeScopeInput(item);
        if (!normalized.ok) {
            warn(`[dsh-memory-inject] 忽略非法的 inject.extraScopes 项 ${JSON.stringify(item)}: ${normalized.message}`);
            continue;
        }
        if (normalized.scope !== undefined && !out.includes(normalized.scope))
            out.push(normalized.scope);
    }
    return out;
}
export function autoRecallScopes(scopes                               )                       {
    if (scopes === undefined)
        return undefined;
    const out = scopes.filter((scope) => scope === 'global' || scope.startsWith('session:') || scope.startsWith('project:'));
    return out.length > 0 ? out : undefined;
}
export function resolveInjectScopes(memory                     , agent         , extraScopes                   , sessions                             )                       {
    let explicit                      ;
    try {
        const visible = memory.visibleScopes?.(agent);
        if (Array.isArray(visible))
            explicit = [...visible];
    }
    catch (error) { noteError("source/memory-inject/src/inject.ts", error); }
    if (explicit !== undefined)
        return explicit;
    const scopes           = [];
    try {
        for (const scope of memory.resolveReadScopes?.(agent) ?? []) {
            if (!scopes.includes(scope))
                scopes.push(scope);
        }
    }
    catch (error) { noteError("source/memory-inject/src/inject.ts", error); }
    for (const scope of extraScopes)
        if (!scopes.includes(scope))
            scopes.push(scope);
    try {
        const header = (agent     
                       
                          
                                            
                                     
                  
              
                     )?.session?.header;
        const parent = typeof header?.parentSession === 'string' ? header.parentSession : undefined;
        if (parent !== undefined && header?.origin !== 'subagent') {
            if (sessions?.get?.(parent) !== undefined) {
                const scope = `session:${parent}`;
                if (!scopes.includes(scope))
                    scopes.push(scope);
            }
        }
    }
    catch (error) { noteError("source/memory-inject/src/inject.ts", error); }
    return scopes.length > 0 ? scopes : undefined;
}
                                   
                 
                            
                     
                      
       
              
                      
      
 
                              
                                          
                         
                               
                                              
                       
 
                                      
                                          
 
export function pickQueryText(messages                             )         {
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i] ;
        if (m.role !== 'user')
            continue;
        const kind = m.source?.kind;
        if (kind !== undefined && kind !== '' && kind !== 'user')
            continue;
        const text = (m.content ?? [])
            .filter((b) => b.type === 'text' && typeof b.text === 'string')
            .map((b) => b.text )
            .join(' ')
            .trim();
        if (text)
            return text;
    }
    return '';
}
export function hasRecallMessage(messages                                    
              
                      
      
  , text        )          {
    for (const m of messages) {
        if (m.role !== 'user')
            continue;
        if (m.source?.kind !== 'memory')
            continue;
        const joined = (m.content ?? [])
            .filter((b) => b.type === 'text' && typeof b.text === 'string')
            .map((b) => b.text )
            .join('\n');
        if (joined === text)
            return true;
    }
    return false;
}
                                      
                   
                         
                       
                      
                     
                       
                                                                           
                                         
                                         
      
 
                                 
               
                                                     
 
                              
                 
                   
                  
                              
 
export function renderRecallBlock(hits             , cfg              , options                      = {})                     {
    if (hits.length === 0)
        return null;
    let effectiveHits = hits;
    const droppedIds = new Set        ();
    if (options.transform !== undefined) {
        try {
            const transformed = options.transform(hits.map((h) => h.record), options.sessionId);
            const byId = new Map(transformed.records.map((record) => [record.id, record]));
            effectiveHits = hits
                .filter((h) => byId.has(h.record.id))
                .map((h) => ({ ...h, record: byId.get(h.record.id)  }));
            for (const id of transformed.droppedIds ?? [])
                droppedIds.add(id);
            if (transformed.droppedIds === undefined) {
                for (const h of hits)
                    if (!byId.has(h.record.id))
                        droppedIds.add(h.record.id);
            }
        }
        catch (error) { noteError("source/memory-inject/src/inject.ts", error); }
    }
    const conflictResolution = resolveInjectionConflicts(effectiveHits);
    effectiveHits = conflictResolution.kept;
    const impression = options.impression === true;
    const chars = impression ? (options.chars ?? 120) : 300;
    const maxScore = effectiveHits.reduce((max, h) => (Number.isFinite(h.score) && h.score > max ? h.score : max), 0);
    const dynamic = options.dynamic !== false;
    const charsFor = (hit           )         => {
        if (!dynamic)
            return chars;
        const ratio = maxScore > 0 && Number.isFinite(hit.score) ? Math.max(0, Math.min(1, hit.score / maxScore)) : 1;
        return Math.max(48, Math.round(chars * (0.55 + 0.75 * ratio)));
    };
    const header = impression
        ? '以下是与你这次请求可能相关的记忆摘要：'
        : '以下是与此请求可能相关的记忆，供参考（需要正文用 memory_get；与本轮无关的用 memory_block 屏蔽，可逆、不删数据）：';
    let tokens = estimateTokens(header) + 4;
    const lines           = [];
    const ids           = [];
    const omitted                   = [];
    let budgetExhausted = false;
    for (const h of hits) {
        if (droppedIds.has(h.record.id))
            omitted.push({ id: h.record.id, reason: 'hook' });
    }
    for (const id of conflictResolution.dropped)
        omitted.push({ id, reason: 'conflict' });
    for (const [index, h] of effectiveHits.entries()) {
        if (index >= cfg.topK) {
            omitted.push({ id: h.record.id, reason: 'top_k' });
            continue;
        }
        if (budgetExhausted) {
            omitted.push({ id: h.record.id, reason: 'budget' });
            continue;
        }
        const cap = charsFor(h);
        const shown = options.digest === false
            ? h.record.content.replace(/\s+/g, ' ').slice(0, cap)
            : digestForRecall(h.record.content, cap, options.queryText ?? '');
        const associated = (h     
                                    
         ).graphExpanded === true ? '（联想）' : '';
        const line = `- ${h.record.id.slice(0, 8)} ${recordKindPrefix(h.record)}${shown}${associated}`;
        const cost = estimateTokens(line) + 1;
        if (tokens + cost > cfg.tokenBudget) {
            budgetExhausted = true;
            omitted.push({ id: h.record.id, reason: 'budget' });
            continue;
        }
        lines.push(line);
        ids.push(h.record.id);
        tokens += cost;
    }
    if (lines.length === 0) {
        return { text: '', tokens: 0, ids: [], omitted };
    }
    return { text: escapeTemplateBraces(`${header}\n${lines.join('\n')}`), tokens, ids, omitted };
}
                                     
                                       
                       
                   
                     
                                     
                    
                 
                         
 
                               
                  
                  
                             
                        
                       
                         
                      
                              
                  
                   
                     
                         
                                
                             
                           
                
                    
                      
                       
                           
      
                           
                                
 
export class MemoryInjector {
                     search                                                                                                                                                          ;
                     cfg                            ;
                     renderOptions                                   ;
                     state                ;
                     workingSet                                         ;
    constructor(search                                                                                                                                                          , cfg                            , renderOptions                                    = {}, state                 = new InjectionState(), workingSet                                         ) {
        this.search = search;
        this.cfg = cfg;
        this.renderOptions = renderOptions;
        this.state = state;
        this.workingSet = workingSet;
    }
    async maybeInject(input             , _decision                     , options                       = {})                              {
        const result = await this.maybeInjectDetailed(input, _decision, options);
        return result?.text;
    }
    async maybeInjectDetailed(input             , _decision                     , options                       = {})                                    {
        const cfg = typeof this.cfg === 'function' ? this.cfg() : this.cfg;
        if (!cfg.enabled)
            return undefined;
        const query = options.query ?? pickQueryText(input.messages);
        if (!query)
            return undefined;
        const sessionId = options.sessionId ?? input.sessionId;
        let hits             ;
        try {
            hits = await this.search(query, input.signal, input.scopes, input.kinds, sessionId);
        }
        catch {
            return {
                ids: [], candidates: 0, dedupSkipped: 0, updated: [], omitted: [], query,
                tokens: 0, rawHits: 0, tagFiltered: 0, supersededExcluded: 0, graphExpanded: 0,
                retrieval: { ok: false, count: 0, error: 'retrieval_failed', errorCode: 'retrieval_failed' },
            };
        }
        const now = Date.now();
        const retrieved = hits;
        hits = hits.filter((hit) => !(hit.record.expiredAt !== undefined && hit.record.expiredAt < now));
        const expiredExcluded = retrieved.length - hits.length;
        if (this.workingSet !== undefined) {
            try {
                const allowedScopes = input.scopes === undefined ? undefined : new Set(input.scopes);
                const allowedKinds = input.kinds;
                const pinned = (this.workingSet(sessionId) ?? []).filter((record) => {
                    if (allowedScopes !== undefined && !allowedScopes.has(record.scope))
                        return false;
                    if (allowedKinds !== undefined) {
                        const kinds = allowedKinds[record.scope];
                        if (kinds !== undefined && !kinds.includes(record.kind))
                            return false;
                    }
                    if (record.expiredAt !== undefined && record.expiredAt < now)
                        return false;
                    if ((record                             ).tombstonedAt !== undefined)
                        return false;
                    return true;
                });
                if (pinned.length > 0) {
                    const present = new Set(hits.map((hit) => hit.record.id));
                    const extra = pinned
                        .filter((record) => !present.has(record.id))
                        .map((record) => ({ record, score: 1 }));
                    if (extra.length > 0)
                        hits = [...extra, ...hits];
                }
            }
            catch (error) { noteError('source/memory-inject/src/inject.ts:working-set', error); }
        }
        this.state.setLastQuery(sessionId, query);
        const requiredTag = options.requireTag === true && typeof options.tag === 'string' && options.tag.trim() !== ''
            ? options.tag.trim()
            : '';
        const taggedHits = requiredTag === ''
            ? hits
            : hits.filter((hit) => (hit.record.tags ?? []).some((tag) => textHasTag(String(tag), requiredTag)));
        const tagFiltered = hits.length - taggedHits.length;
        const seenIds = options.excludeIds;
        const candidates = seenIds === undefined ? taggedHits : taggedHits.filter((hit) => !seenIds.has(hit.record.id));
        const supersededExcluded = taggedHits.length - candidates.length;
        const { fresh, deduplicated, updated } = this.state.filterNewContent(sessionId, candidates.map((hit) => ({ id: hit.record.id, updatedAt: hit.record.updatedAt, content: hit.record.content })));
        const freshIds = new Set(fresh.map((record) => record.id));
        const freshHits = candidates.filter((hit) => freshIds.has(hit.record.id));
        const optionsForRender = typeof this.renderOptions === 'function' ? this.renderOptions() : this.renderOptions;
        const block = renderRecallBlock(freshHits, cfg, { ...optionsForRender, sessionId, queryText: query });
        const graphExpandHits = candidates.filter((hit) => (hit     
                                    
         ).graphExpanded === true);
        const graphExpanded = graphExpandHits.length;
        const graphExpandedIds = graphExpandHits.slice(0, 20).map((hit) => hit.record.id);
        const base               = {
            ids: [], candidates: candidates.length, dedupSkipped: deduplicated.length, updated, omitted: [], query,
            ...(graphExpanded > 0 ? { graphExpanded } : {}),
            ...(graphExpandedIds.length > 0 ? { graphExpandedIds } : {}),
            dedupIds: deduplicated,
            tokens: 0, rawHits: hits.length, tagFiltered, supersededExcluded, expiredExcluded,
            retrieval: { ok: true, count: hits.length },
        };
        if (!block)
            return base;
        if (block.text === '') {
            return { ...base, omitted: block.omitted };
        }
        if (block.text === this.state.lastTextOf(sessionId)) {
            return {
                ...base,
                ids: block.ids,
                newlyAddedIds: [],
                dedupIds: [...deduplicated, ...block.ids],
                omitted: block.omitted,
                tokens: block.tokens,
                dedupSkipped: deduplicated.length + block.ids.length,
                lastTextSame: true,
            };
        }
        this.state.markContent(sessionId, block.ids.map((id) => {
            const record = freshHits.find((hit) => hit.record.id === id) .record;
            return { id, updatedAt: record.updatedAt, content: record.content };
        }));
        this.state.setLastText(sessionId, block.text);
        this.state.setLastQuery(sessionId, query);
        return {
            ...base,
            text: block.text,
            ids: block.ids,
            newlyAddedIds: block.ids,
            dedupIds: deduplicated,
            omitted: block.omitted,
            tokens: block.tokens,
            lastTextSame: false,
        };
    }
}
export function sessionIdOf(agent         )                     {
    const id = (agent     
                   
                         
          
                 )?.session?.id;
    return typeof id === 'string' && id.length > 0 ? id : undefined;
}
const MAX_DIGESTED_SESSIONS = 500;
export class MemoryDigester {
                     done = new Set        ();
                     list                                                                                     ;
    constructor(list                                                                                     ) {
        this.list = list;
    }
    async maybeDigest(sessionId                    , scopes                               , render                                            )                              {
        if (sessionId === undefined || this.done.has(sessionId))
            return undefined;
        let records                ;
        try {
            records = await this.list(scopes);
        }
        catch {
            return undefined;
        }
        const value = render(records) ?? undefined;
        this.markDone(sessionId);
        return value;
    }
    async maybeDigestDetailed   (sessionId                    , scopes                               , render                                       )                         {
        const outcome = await this.maybeDigestOutcome(sessionId, scopes, render);
        return outcome.status === 'ok' ? outcome.value : undefined;
    }
    async maybeDigestOutcome   (sessionId                    , scopes                               , render                                       , agent          )           
                     
                  
                       
                           
         
                         
                          
         
                          
                                                  
       {
        if (sessionId === undefined)
            return { status: 'skipped', reasonCode: 'no_session' };
        if (this.done.has(sessionId))
            return { status: 'skipped', reasonCode: 'already_done' };
        let records                ;
        try {
            records = await this.list(scopes, agent);
        }
        catch {
            return { status: 'failed', errorCode: 'source_load_failed' };
        }
        let value          ;
        try {
            value = render(records);
        }
        catch {
            return { status: 'failed', errorCode: 'render_failed' };
        }
        this.markDone(sessionId);
        return {
            status: 'ok',
            ...(value !== null && value !== undefined ? { value } : {}),
            empty: value === null || value === undefined,
            candidates: records.length,
        };
    }
            markDone(sessionId        )       {
        this.done.add(sessionId);
        if (this.done.size > MAX_DIGESTED_SESSIONS) {
            const oldest = this.done.values().next();
            if (!oldest.done)
                this.done.delete(oldest.value);
        }
    }
    seedDone(sessionId                    )       {
        if (sessionId !== undefined)
            this.markDone(sessionId);
    }
    isDone(sessionId                    )          {
        return sessionId !== undefined && this.done.has(sessionId);
    }
    reset(sessionId                    )       {
        if (sessionId !== undefined)
            this.done.delete(sessionId);
    }
}


//# sourceURL=source/memory-inject/src/inject.ts