import { noteError } from './errors.js';
import { Service,              } from '@deepseek-ai/cordis';
                                                                                                                       
import { LocalMemoryService,                        } from './index.js';
import { resolveLlmRoute } from './llm-route.js';
import { MemoryEventBus,                      } from './events.js';
                                              
import { redactSecrets } from './secrets.js';
export const name = 'dsh-memory-local';
function withLlmTimeout   (value                , timeoutMs = 8000)             {
    return new Promise   ((resolve, reject) => {
        const timer = setTimeout(() => { reject(new Error('llm catalog timeout')); }, timeoutMs);
        timer.unref?.();
        Promise.resolve(value).then((result) => {
            clearTimeout(timer);
            resolve(result);
        }, (error) => {
            clearTimeout(timer);
            reject(error);
        });
    });
}
export class CordisMemoryService extends Service {
    impl                    ;
            llmModelCheck   
                    
                                                                 
                        
                   
      = { key: '', state: 'idle', at: 0 };
    constructor(ctx         , config                    = {}) {
        super(ctx, 'memory');
        this.impl = new LocalMemoryService(config);
        this.impl.setSessionLookup((id) => {
            try {
                return (ctx.get('sessions')     
                                                     
                             )?.get?.(id);
            }
            catch {
                return undefined;
            }
        });
        this.impl.setArchivedSessionLookup(() => {
            try {
                const registry = ctx.get('workspaceRegistry')     
                                                 
                             ;
                const ids = registry?.archivedSessionIds;
                return Array.isArray(ids) ? ids.filter((id)               => typeof id === 'string') : [];
            }
            catch {
                return [];
            }
        });
        this.attachSessionLifecycle(ctx);
        this.impl.setEventBus(new MemoryEventBus(hostEventSink(ctx)));
        this.impl.setWorkspaceExistsLookup((scope) => {
            try {
                const registry = ctx.get('workspaceRegistry')     
                                                
                                       
                       
                                                              
                             ;
                if (registry === undefined)
                    return undefined;
                const path = scope.startsWith('project:') ? scope.slice('project:'.length) : '';
                if (path === '')
                    return undefined;
                if (typeof registry.resolveByPath === 'function') {
                    return registry.resolveByPath(path) !== undefined;
                }
                const list = registry.list?.();
                if (!Array.isArray(list))
                    return undefined;
                const wanted = path.replace(/[\\/]+/g, '/').replace(/\/+$/, '').toLowerCase();
                return list.some((item) => {
                    const itemPath = typeof item?.path === 'string' ? item.path : '';
                    return itemPath.replace(/[\\/]+/g, '/').replace(/\/+$/, '').toLowerCase() === wanted;
                });
            }
            catch {
                return undefined;
            }
        });
        try {
            this.impl.reconcileArchivedScopesNow();
        }
        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
        try {
            this.impl.reconcileScopes();
        }
        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
        ctx.effect(() => () => this.impl.flushSync());
        this.attachRerank(ctx);
        this.attachLlmModelValidation(ctx);
        return new Proxy(this, {
            get(target, prop, receiver) {
                if (prop in target)
                    return Reflect.get(target, prop, receiver);
                const impl = (target                       ).impl                                           ;
                const value = impl[prop];
                return typeof value === 'function' ? (value                                   ).bind(impl) : value;
            },
        })        ;
    }
            attachSessionLifecycle(ctx         )       {
        try {
            ctx.on('session/created', (session         ) => {
                try {
                    const id = liveSessionIdOf(session);
                    if (id !== undefined)
                        this.impl.ensureSessionScope(id);
                }
                catch (error) { noteError("source/memory-local/src/apply.ts", error); }
            });
        }
        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
        try {
            ctx.inject(['sessions'], (child) => {
                try {
                    const sessions = child.get('sessions')     
                                         
                                 ;
                    const list = sessions?.list?.();
                    if (!Array.isArray(list))
                        return;
                    for (const session of list) {
                        try {
                            const id = liveSessionIdOf(session);
                            if (id !== undefined)
                                this.impl.ensureSessionScope(id);
                        }
                        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
                    }
                }
                catch (error) { noteError("source/memory-local/src/apply.ts", error); }
            });
        }
        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
    }
            hostLlmSelection()   
                         
                      
                  {
        try {
            const agents = this.ctx.get('agents')     
                                          
                             
                                         
                                               
                                            
                                      
                                  
                              
                         ;
            const current = agents?.currentInitiator?.()?.model?.current?.();
            if (typeof current?.provider === 'string' && typeof current?.model === 'string')
                return { provider: current.provider, model: current.model };
        }
        catch (error) { noteError("source/memory-local/src/apply.ts:model", error); }
        try {
            const selection = (this.ctx.get('agentDefaultModel')     
                                          
                                       
                                    
                              
                         )?.currentSelection?.();
            if (typeof selection?.provider === 'string' && typeof selection?.model === 'string')
                return { provider: selection.provider, model: selection.model };
        }
        catch (error) { noteError("source/memory-local/src/apply.ts:model", error); }
        return undefined;
    }
            attachLlmModelValidation(ctx         )       {
        try {
            const unsubscribe = this.impl.subscribeCapabilities(() => { void this.validateLlmSelection(); });
            ctx.effect(() => () => unsubscribe());
            void this.validateLlmSelection();
        }
        catch (error) { noteError("source/memory-local/src/apply.ts:llm-model-validation", error); }
    }
            async validateLlmSelection()                {
        const selection = this.impl.injectSettings().llm;
        if (selection.mode !== 'selected' || selection.provider === '' || selection.model === '') {
            if (this.llmModelCheck.key !== '' || this.llmModelCheck.state !== 'idle')
                this.llmModelCheck = { key: '', state: 'idle', at: Date.now() };
            return;
        }
        const key = `${selection.provider}\u0000${selection.model}`;
        const now = Date.now();
        if (this.llmModelCheck.key === key) {
            if (this.llmModelCheck.state === 'checking' || now - this.llmModelCheck.at < 60000)
                return;
        }
        const previous = this.llmModelCheck.key === key ? this.llmModelCheck.state : 'idle';
        this.llmModelCheck = { key, state: 'checking', at: now };
        const llm = this.ctx.get('llm')     
                                                       
                     ;
        if (typeof llm?.listModels !== 'function') {
            this.llmModelCheck = { key, state: 'available', at: Date.now() };
            return;
        }
        try {
            const raw = await withLlmTimeout(Promise.resolve(llm.listModels(selection.provider)));
            const latest = this.impl.injectSettings().llm;
            const latestKey = latest.mode === 'selected' && latest.provider !== '' && latest.model !== ''
                ? `${latest.provider}\u0000${latest.model}`
                : '';
            if (latestKey !== key) {
                if (this.llmModelCheck.key === key)
                    this.llmModelCheck = { key, state: 'idle', at: Date.now() };
                return;
            }
            if (!Array.isArray(raw)) {
                this.llmModelCheck = { key, state: 'available', at: Date.now() };
                return;
            }
            const found = raw.some((model) => model !== null && typeof model === 'object'
                && (model                    ).id === selection.model);
            if (!found) {
                this.llmModelCheck = { key, state: 'unavailable', reason: 'model-unavailable', at: Date.now() };
                if (previous !== 'unavailable')
                    this.impl.refreshCapabilities('llm:model-unavailable');
            }
            else {
                this.llmModelCheck = { key, state: 'available', at: Date.now() };
                if (previous === 'unavailable')
                    this.impl.refreshCapabilities('llm:model-available');
            }
        }
        catch (error) {
            if (this.llmModelCheck.key === key)
                this.llmModelCheck = { key, state: previous === 'unavailable' ? 'unavailable' : 'idle', at: Date.now() };
            noteError("source/memory-local/src/apply.ts:llm-model-list", error);
        }
    }
    async llmCatalog()           
                           
                          
                       
                         
           
                                      
                       
                         
                                 
            
                   
                             
                          
          
                  
                             
                          
                                           
          
                    
                                         
                             
                          
          
                       
                             
                            
           
       {
        const errors         
                             
                            
           = [];
        const selection = this.impl.injectSettings().llm;
        const current = this.hostLlmSelection();
        const active = resolveLlmRoute(selection, () => current);
        const llm = this.ctx.get('llm')     
                                          
                                                       
                     ;
        const providers         
                       
                         
           = [];
        const models                        
                       
                         
                                 
            = {};
        if (llm === undefined)
            return { available: false, providers, models, selection, errors };
        if (typeof llm.listProviders === 'function') {
            try {
                const rawProviders = await withLlmTimeout(Promise.resolve(llm.listProviders()));
                if (Array.isArray(rawProviders)) {
                    for (const raw of rawProviders) {
                        if (raw === null || typeof raw !== 'object')
                            continue;
                        const id = (raw                    ).id;
                        if (typeof id !== 'string' || id === '')
                            continue;
                        const name = (raw                      ).name;
                        providers.push({ id, name: typeof name === 'string' && name !== '' ? name : id });
                    }
                }
            }
            catch (error) {
                errors.push({ provider: '', message: String((error                         )?.message ?? error) });
            }
        }
        for (const provider of providers) {
            if (typeof llm.listModels !== 'function') {
                models[provider.id] = [];
                continue;
            }
            try {
                const rawModels = await withLlmTimeout(Promise.resolve(llm.listModels(provider.id)));
                const list         
                               
                                 
                                         
                   = [];
                if (Array.isArray(rawModels)) {
                    for (const raw of rawModels) {
                        if (raw === null || typeof raw !== 'object')
                            continue;
                        const id = (raw                    ).id;
                        if (typeof id !== 'string' || id === '')
                            continue;
                        const name = (raw                      ).name;
                        const description = (raw                             ).description;
                        list.push({
                            id,
                            name: typeof name === 'string' && name !== '' ? name : id,
                            ...(typeof description === 'string' && description !== '' ? { description } : {}),
                        });
                    }
                }
                models[provider.id] = list;
            }
            catch (error) {
                models[provider.id] = [];
                errors.push({ provider: provider.id, message: String((error                         )?.message ?? error) });
            }
        }
        return {
            available: true,
            providers,
            models,
            ...(current !== undefined ? { current } : {}),
            ...(active !== undefined ? { active } : {}),
            selection,
            errors,
        };
    }
            reasoningEffortCache = new Map                            ();
            async auxiliaryReasoningEffort(provider        , model        )                              {
        const key = `${provider}\u0000${model}`;
        if (this.reasoningEffortCache.has(key))
            return this.reasoningEffortCache.get(key);
        let effort                    ;
        try {
            const llm = this.ctx.get('llm')     
                                                                                                       
                                 
                                                 
                                         
                           
                      
                   
                         ;
            if (typeof llm?.resolveModelInfo === 'function') {
                const info = await llm.resolveModelInfo(provider, model, AbortSignal.timeout(2000));
                const ids = (info?.reasoning?.efforts ?? [])
                    .map((item) => (typeof item?.id === 'string' ? item.id : undefined))
                    .filter((id)               => id !== undefined);
                if (ids.length > 0)
                    effort = ids[0];
            }
        }
        catch { /* 拿不到推理档位就沿用宿主默认 */ }
        this.reasoningEffortCache.set(key, effort);
        return effort;
    }
            attachRerank(ctx         )       {
        const llmCfg = this.impl.cfg.llm;
        const llm = ctx.get('llm')     
                                                     
                             
                              
                                   
                          
                                  
                  
               
                                          
                     ;
        const resolveMemorySelection = (    
                             
                          
                                           
                    ) => {
            return resolveLlmRoute(this.impl.injectSettings().llm, () => this.hostLlmSelection());
        };
        this.impl.setLlmCapabilityProvider(() => {
            if (!llm?.stream)
                return { available: false, reason: 'llm-unavailable', source: 'none' };
            const selection = resolveMemorySelection();
            if (selection === undefined)
                return { available: false, reason: 'no-model', source: 'current' };
            if (selection.source === 'selected' && typeof llm.listProviders === 'function') {
                try {
                    const providers = llm.listProviders();
                    if (Array.isArray(providers) && providers.length > 0
                        && !providers.some((provider) => provider !== null && typeof provider === 'object'
                            && (provider                    ).id === selection.provider)) {
                        return {
                            available: false,
                            provider: selection.provider,
                            model: selection.model,
                            source: 'selected',
                            reason: 'provider-unavailable',
                        };
                    }
                }
                catch (error) { noteError("source/memory-local/src/apply.ts:llm-providers", error); }
            }
            if (selection.source === 'selected') {
                const key = `${selection.provider}\u0000${selection.model}`;
                if (this.llmModelCheck.key === key && (this.llmModelCheck.state === 'unavailable' || this.llmModelCheck.state === 'checking')) {
                    return {
                        available: false,
                        provider: selection.provider,
                        model: selection.model,
                        source: 'selected',
                        reason: this.llmModelCheck.state === 'checking' ? 'model-checking' : 'model-unavailable',
                    };
                }
            }
            return {
                available: true,
                provider: selection.provider,
                model: selection.model,
                source: selection.source,
            };
        });
        if (!llmCfg?.enabled || !llm?.stream)
            return;
        this.impl.setLlmModelLabel(() => {
            const selection = resolveMemorySelection();
            return selection === undefined ? 'current' : `${selection.provider}/${selection.model}`;
        });
        this.impl.setLlmInvoke(async ({ system, prompt, signal }) => {
            const selection = resolveMemorySelection();
            if (selection === undefined)
                return '';
            if (!this.llmCallAllowed(selection.provider, selection.model))
                return '';
            try {
                const chunks           = [];
                const effort = await this.auxiliaryReasoningEffort(selection.provider, selection.model);
                const stream = llm.stream({
                    provider: selection.provider,
                    model: selection.model,
                    ...(effort !== undefined ? { reasoningEffort: effort } : {}),
                    system: redactSecrets(system),
                    messages: [{ role: 'user', content: [{ type: 'text', text: redactSecrets(prompt) }] }],
                    maxTokens: 1500,
                    temperature: 0,
                    signal,
                });
                for await (const chunk of stream) {
                    if (chunk.type === 'text-delta') {
                        const text = typeof chunk.text === 'string'
                            ? chunk.text
                            : typeof chunk.textDelta === 'string' ? chunk.textDelta : '';
                        if (text !== '')
                            chunks.push(text);
                    }
                    else if (chunk.type === 'finish') {
                        const kind = chunk.reason?.kind;
                        if (kind === 'error' || kind === 'aborted')
                            throw new Error(`llm-finish:${kind}`);
                    }
                }
                this.impl.noteLlmOutcome(selection.provider, selection.model, true);
                return chunks.join('');
            }
            catch (error) {
                this.impl.noteLlmOutcome(selection.provider, selection.model, false);
                throw error;
            }
        });
    }
    save(input                 )                        {
        return this.impl.save(input);
    }
    get store()              {
        return this.impl.store;
    }
    embedServerStatus()                                                      {
        return this.impl.embedServerStatus();
    }
    startEmbedServerManually()                                                             {
        return this.impl.startEmbedServerManually();
    }
    stopEmbedServerManually()                                                            {
        return this.impl.stopEmbedServerManually();
    }
    capabilities()                                                 {
        return this.impl.capabilities();
    }
    refreshCapabilities(reason         )                                                        {
        return this.impl.refreshCapabilities(reason);
    }
    markCapabilityChange(reason        )                                                         {
        return this.impl.markCapabilityChange(reason);
    }
    flushCapabilityChanges()                                                           {
        return this.impl.flushCapabilityChanges();
    }
    probeCapabilities(force = false)                                                      {
        return this.impl.probeCapabilities(force);
    }
    llmCallAllowed(provider        , model        )                                                   {
        if (this.llmModelCheck.key === `${provider}\u0000${model}`
            && (this.llmModelCheck.state === 'unavailable' || this.llmModelCheck.state === 'checking'))
            return false;
        return this.impl.llmCallAllowed(provider, model);
    }
    noteLlmOutcome(provider        , model        , ok         )                                                   {
        return this.impl.noteLlmOutcome(provider, model, ok);
    }
    tunableValues()                                                  {
        return this.impl.tunableValues();
    }
    setTunableValue(path        , value         )                                                    {
        return this.impl.setTunableValue(path, value);
    }
    subscribeCapabilities(listener                                                            )                                                          {
        return this.impl.subscribeCapabilities(listener);
    }
    installVectorBackend(override                                                            )       {
        this.impl.installVectorBackend(override ?? {});
    }
    modelsReport(force = false)                                                 {
        return this.impl.modelsReport(force);
    }
    cancelVectorInstall()       {
        this.impl.cancelVectorInstall();
    }
    uninstallVectorBackend()                                                           {
        return this.impl.uninstallVectorBackend();
    }
    wipeAllRecords()                                                   {
        return this.impl.wipeAllRecords();
    }
    restoreRecord(id        , opts    
                        
     )                                                  {
        return this.impl.restoreRecord(id, opts ?? {});
    }
    restoreValidity(id        )                                                    {
        return this.impl.restoreValidity(id);
    }
    consolidateNow()                                                   {
        return this.impl.consolidateNow();
    }
    analysisOverview()                                                     { return this.impl.analysisOverview(); }
    analysisAutoTick()                                                     { return this.impl.analysisAutoTick(); }
    analysisRunner()                                                   { return this.impl.analysisRunner(); }
    readAttachment(sha256        )                                                   { return this.impl.readAttachment(sha256); }
    attachmentFilePath(sha256        )                                                       { return this.impl.attachmentFilePath(sha256); }
    analysisLatestTask()                                                       { return this.impl.analysisLatestTask(); }
    analysisRun(input                                                   )                                                { return this.impl.analysisRun(input); }
    analysisPause()                                                  { return this.impl.analysisPause(); }
    analysisRelations(input                                                         )                                                      { return this.impl.analysisRelations(input); }
    analysisRelationAction(input                                                             )                                                           { return this.impl.analysisRelationAction(input); }
    analysisCreateRelation(input                                                             )                                                           { return this.impl.analysisCreateRelation(input); }
    analysisConflicts(input                                                         )                                                      { return this.impl.analysisConflicts(input); }
    analysisConflictAction(input                                                             )                                                           { return this.impl.analysisConflictAction(input); }
    analysisClusters()                                                     { return this.impl.analysisClusters(); }
    analysisEvolution(input                                                         )                                                      { return this.impl.analysisEvolution(input); }
    analysisPaths(input                                                    )                                                  { return this.impl.analysisPaths(input); }
    analysisGraph()                                                  { return this.impl.analysisGraph(); }
    analysisHistory(input                                                       )                                                    { return this.impl.analysisHistory(input); }
    healthReport()                                                 {
        return this.impl.healthReport();
    }
    qualitySnapshot(options                                                       )                                                    {
        return this.impl.qualitySnapshot(options);
    }
    rerankComparison(options                                                        )                                                     {
        return this.impl.rerankComparison(options);
    }
    candidateRecords()                                                     {
        return this.impl.candidateRecords();
    }
    metacognitionReport()                                                        {
        return this.impl.metacognitionReport();
    }
    readRuntimeState(key        )          {
        return this.impl.readRuntimeState(key);
    }
    eventGraph(scopes                                                  )                                               {
        return this.impl.eventGraph(scopes);
    }
    eventGraphView(input                                                      )                                                   {
        return this.impl.eventGraphView(input);
    }
    eventTimeline(query                                                     )                                                  {
        return this.impl.eventTimeline(query);
    }
    writeRuntimeState(key        , value         )       {
        this.impl.writeRuntimeState(key, value);
    }
    approveCandidate(id        )                                                     {
        return this.impl.approveCandidate(id);
    }
    rejectCandidate(id        )                                                    {
        return this.impl.rejectCandidate(id);
    }
    prospectiveRecords(input                                                          )                                                       {
        return this.impl.prospectiveRecords(input ?? {});
    }
    listConflicts()                                                  {
        return this.impl.listConflicts();
    }
    resolveConflictRecord(id        )                                                          {
        return this.impl.resolveConflictRecord(id);
    }
    autoAdjudicate(now         )                                                   {
        return this.impl.autoAdjudicate(now);
    }
    releaseQuarantine(id        )                                                      {
        return this.impl.releaseQuarantine(id);
    }
    get backupDir()         {
        return this.impl.backupDir;
    }
    listBackups()                                                {
        return this.impl.listBackups();
    }
    createBackup()                                                 {
        return this.impl.createBackup();
    }
    readBackup(name        )                                               {
        return this.impl.readBackup(name);
    }
    deleteBackup(name        )                                                 {
        return this.impl.deleteBackup(name);
    }
    restoreBackup(name        )                                                  {
        return this.impl.restoreBackup(name);
    }
    snapshotStore(file        , opts                                                     )                                                  {
        return this.impl.snapshotStore(file, opts ?? {});
    }
    restoreStore(file        , opts                                                    )                                                 {
        return this.impl.restoreStore(file, opts ?? {});
    }
    search(query             )                       {
        return this.impl.search(query);
    }
    searchForPanel(input                                                     )                                                   {
        return this.impl.searchForPanel(input);
    }
    forget(input   
                    
                       
                            
                               
     )           
                        
                      
       {
        return this.impl.forget(input);
    }
    list(input                  )                          {
        return this.impl.list(input);
    }
    getByIds(ids          , opts    
                           
     )                 {
        return this.impl.getByIds(ids, opts ?? {});
    }
    recordOutcome(ids                   , quality = 3)                                     {
        return this.impl.recordOutcome(ids, quality);
    }
    createRecord(input                                                   )                        {
        return this.impl.createRecord(input);
    }
    reviseRecord(input                                                   )                                                 {
        return this.impl.reviseRecord(input);
    }
    exportAll()                                              {
        return this.impl.exportAll();
    }
    importRecords(input         )                                                  {
        return this.impl.importRecords(input);
    }
    ruleStats()                                              {
        return this.impl.ruleStats();
    }
    listSync(input                                               )                                             {
        return this.impl.listSync(input);
    }
    reindexRecord(scope             , id        )                   {
        return this.impl.reindexRecord(scope, id);
    }
    setWorkingSet(ids                   , sessionId = 'default')                                                  {
        return this.impl.setWorkingSet(ids, sessionId);
    }
    touchWorkingSet(ids                   , sessionId = 'default')                                                    {
        return this.impl.touchWorkingSet(ids, sessionId);
    }
    workingSetIds(sessionId = 'default')           {
        return this.impl.workingSetIds(sessionId);
    }
    workingSetRecords(sessionId = 'default')                                                      {
        return this.impl.workingSetRecords(sessionId);
    }
    workingSetActivations(sessionId = 'default', now         )                                                          {
        return this.impl.workingSetActivations(sessionId, now);
    }
    clearWorkingSet(sessionId = 'default')          {
        return this.impl.clearWorkingSet(sessionId);
    }
    recordPanelAction(action        , detail                          = {})       {
        this.impl.recordPanelAction(action, detail);
    }
    panelAudit(limit = 50)                                               {
        return this.impl.panelAudit(limit);
    }
    pinRecord(id        , pinned = true)                                              {
        return this.impl.pinRecord(id, pinned);
    }
    linkMemories(input                                                   )                                                 {
        return this.impl.linkMemories(input);
    }
    linksOf(id        )                                            {
        return this.impl.linksOf(id);
    }
    timeline(input                                                = {})                                             {
        return this.impl.timeline(input);
    }
    diffRecord(id        )                                               {
        return this.impl.diffRecord(id);
    }
    repairStore(options                                                   = {})                                                {
        return this.impl.repairStore(options);
    }
    reindexAll()                                               {
        return this.impl.reindexAll();
    }
    scopeName(scope             )                     {
        return this.impl.scopeName(scope);
    }
    scopeMeta(scope             )                                              {
        return this.impl.scopeMeta(scope);
    }
    describeScope(scope             , description        , by        )                                                  {
        return this.impl.describeScope(scope, description, by);
    }
    renameScope(scope             , name                           )                                                {
        return this.impl.renameScope(scope, name);
    }
    scopeCatalog(agent         )                                                 {
        return this.impl.scopeCatalog(agent);
    }
    archiveScope(scope        , by        , note         )                                                 {
        return this.impl.archiveScope(scope, by, note);
    }
    restoreScope(scope        )                                                 {
        return this.impl.restoreScope(scope);
    }
    archivedProjectScopes()                                                          {
        return this.impl.archivedProjectScopes();
    }
    blocksFor(agent         )                                              {
        return this.impl.blocksFor(agent);
    }
    listBlocks(agent         )                                               {
        return this.impl.listBlocks(agent);
    }
    sessionBlocks(sessionId        )                                                  {
        return this.impl.sessionBlocks(sessionId);
    }
    workspaceBlocks(workspace        )                                                    {
        return this.impl.workspaceBlocks(workspace);
    }
    isScopeBlocked(agent         , scope        )          {
        return this.impl.isScopeBlocked(agent, scope);
    }
    isRecordBlocked(agent         , record   
                   
                      
     )          {
        return this.impl.isRecordBlocked(agent, record);
    }
    unblock(agent         , match                                              )                                            {
        return this.impl.unblock(agent, match);
    }
    clearBlocks(agent         , level                                                  )         {
        return this.impl.clearBlocks(agent, level);
    }
    requestBlock(agent         , input                                                   )                                                 {
        return this.impl.requestBlock(agent, input);
    }
    injectSettings()                                                   {
        return this.impl.injectSettings();
    }
    associativeRecall(input                                                         )                                                      {
        return this.impl.associativeRecall(input ?? {});
    }
    proactiveTick(options                                                     )                                                  {
        return this.impl.proactiveTick(options ?? {});
    }
    insightReport()                                                  {
        return this.impl.insightReport();
    }
    runHousekeeping(options                                                       = {})                                                    {
        return this.impl.runHousekeeping(options);
    }
    setEmbeddingProvider(provider                                                           )                                                         {
        return this.impl.setEmbeddingProvider(provider);
    }
    selfCheck()                                              {
        return this.impl.selfCheck();
    }
    coreBlocks()                                               {
        return this.impl.coreBlocks();
    }
    coreGet(slot                                              )                                            {
        return this.impl.coreGet(slot);
    }
    coreHistory(slot                                                  , limit         )                                                {
        return this.impl.coreHistory(slot, limit);
    }
    coreSet(input                                              )                                            {
        return this.impl.coreSet(input);
    }
    coreClear(slot                                                , agent          )                                              {
        return this.impl.coreClear(slot, agent);
    }
    hookSettings()                                                 {
        return this.impl.hookSettings();
    }
    updateHookSettings(patch         )                                                       {
        return this.impl.updateHookSettings(patch);
    }
    listHooks()                                              {
        return this.impl.listHooks();
    }
    getHook(id        )                                            {
        return this.impl.getHook(id);
    }
    saveHook(input                                               )                                             {
        return this.impl.saveHook(input);
    }
    deleteHook(id        )          {
        return this.impl.deleteHook(id);
    }
    approveHook(id        )          {
        return this.impl.approveHook(id);
    }
    revokeHookApproval(id        )          {
        return this.impl.revokeHookApproval(id);
    }
    hookPendingApproval(id        )          {
        return this.impl.hookPendingApproval(id);
    }
    requestHookApproval(agent         , id        , options                                                           )                                                        {
        return this.impl.requestHookApproval(agent, id, options);
    }
    runHooks(phase                                               , input                                               )                                             {
        return this.impl.runHooks(phase, input);
    }
    runHookTrial(id        , input                                                   )                                                 {
        return this.impl.runHookTrial(id, input);
    }
    parseForInject(records                                                     , sessionId         )                                                   {
        return this.impl.parseForInject(records, sessionId);
    }
    updateInjectSettings(patch         )                                                   {
        const next = this.impl.updateInjectSettings(patch);
        try {
            this.ctx.emit('memory/inject-settings', next);
        }
        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
        return next;
    }
    attachInjectAudit(sink                                                        )       {
        this.impl.attachInjectAudit(sink);
    }
    detachInjectAudit(sink          )       {
        this.impl.detachInjectAudit(sink);
    }
    injectAudit(sessionId         )                                                {
        return this.impl.injectAudit(sessionId);
    }
    injectAuditPage(query          )                                                    {
        return this.impl.injectAuditPage(query);
    }
    injectAuditStats()                                                     {
        return this.impl.injectAuditStats();
    }
    resolveReadScopes(agent         )                {
        return this.impl.resolveReadScopes(agent);
    }
    visibleScopes(agent         )                            {
        return this.impl.visibleScopes(agent);
    }
    visibilityPolicy(agent         )                                                     {
        return this.impl.visibilityPolicy(agent);
    }
    isScopeOperable(agent         , scope        )          {
        return this.impl.isScopeOperable(agent, scope);
    }
    isScopeReadable(agent         , scope        )          {
        return this.impl.isScopeReadable(agent, scope);
    }
    isScopeWritable(agent         , scope        )          {
        return this.impl.isScopeWritable(agent, scope);
    }
    authorize(agent         , request                                                )                                              {
        return this.impl.authorize(agent, request);
    }
    accessEvaluator(agent         )                                                    {
        return this.impl.accessEvaluator(agent);
    }
    workspaceKeyFor(agent         )                                                    {
        return this.impl.workspaceKeyFor(agent);
    }
    workspaceBindings(agent         )                                                      {
        return this.impl.workspaceBindings(agent);
    }
    defaultScopes(agent         )                                                  {
        return this.impl.defaultScopes(agent);
    }
    setWorkspaceBindings(agent         , scopes                   )                                                         {
        return this.impl.setWorkspaceBindings(agent, scopes);
    }
    visibleKinds(agent         , scope        )                                                 {
        return this.impl.visibleKinds(agent, scope);
    }
    isRecordVisible(agent         , scope        , kind        )          {
        return this.impl.isRecordVisible(agent, scope, kind);
    }
    sessionVisibility(sessionId        )                                                      {
        return this.impl.sessionVisibility(sessionId);
    }
    setSessionVisibility(sessionId        , config                                                           )                                                         {
        return this.impl.setSessionVisibility(sessionId, config);
    }
    takeVisibilityNotice(agent         )                                                         {
        return this.impl.takeVisibilityNotice(agent);
    }
    sessionGrants(sessionId        )                                                  {
        return this.impl.sessionGrants(sessionId);
    }
    takePermissionNotice(agent         )                                                         {
        return this.impl.takePermissionNotice(agent);
    }
    scopeKindStats()                                                   {
        return this.impl.scopeKindStats();
    }
    requestOutOfScope(agent         , input                                                        )                                                      {
        return this.impl.requestOutOfScope(agent, input);
    }
    requestScopeGrants(agent         , input                                                         )                                                       {
        return this.impl.requestScopeGrants(agent, input);
    }
    grantList(agent         )                                              {
        return this.impl.grantList(agent);
    }
    revokeGrant(sessionId        , id        )          {
        return this.impl.revokeGrant(sessionId, id);
    }
    approvalAuditList(limit         )                                                      {
        return this.impl.approvalAuditList(limit);
    }
    pendingVisibilityApprovals(sessionId         )                                                               {
        return this.impl.pendingVisibilityApprovals(sessionId);
    }
    pendingVisibilityApprovalPresence(sessionId         )                                                                      {
        return this.impl.pendingVisibilityApprovalPresence(sessionId);
    }
    answerVisibilityApproval(id        , outcome                             , allowedIds                    )          {
        return this.impl.answerVisibilityApproval(id, outcome, allowedIds);
    }
    resolveWriteScope(agent         , requested         )              {
        return this.impl.resolveWriteScope(agent, requested);
    }
    projectKeyFor(agent         )              {
        return this.impl.projectKeyFor(agent);
    }
    scopeStats()                                               {
        return this.impl.scopeStats();
    }
    scopeInventory(limit         )         {
        return this.impl.scopeInventory(limit);
    }
    discoverScopes()                                                   {
        return this.impl.discoverScopes();
    }
    knownScopes()                                                {
        return this.impl.knownScopes();
    }
}
export function apply(ctx         , config                    = {}) {
    class ScopedMemoryService extends CordisMemoryService {
        constructor(ctx2         ) {
            super(ctx2, config);
            const tools = (config     
                         
                                                                    
                                          
                  
             ).tools;
            if (tools?.projectScope !== undefined)
                this.impl.setProjectScope(tools.projectScope               );
            if (tools?.defaultScope !== undefined)
                this.impl.setDefaultScope(tools.defaultScope);
        }
    }
    ctx.plugin(ScopedMemoryService);
}
function hostEventSink(ctx         )                              {
    const emit = (ctx                
                       
     ).emit;
    if (typeof emit !== 'function')
        return undefined;
    return (name, payload) => {
        try {
            (emit                                                          ).call(ctx, name, payload);
        }
        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
    };
}
function liveSessionIdOf(session         )                     {
    const value = session     
                     
                  
                         
                             
          
                 ;
    const raw = typeof value?.id === 'string' && value.id !== ''
        ? value.id
        : value?.header?.id;
    if (typeof raw !== 'string' || raw === '')
        return undefined;
    if (value?.header?.origin === 'subagent')
        return undefined;
    return raw;
}


//# sourceURL=source/memory-local/src/apply.ts