import { noteError } from './errors.ts';
import { Service, type Context } from '@deepseek-ai/cordis';
import type { MemoryHit, MemoryListInput, MemoryQuery, MemoryRecord, MemorySaveInput, MemoryScope, } from 'dsh-memory';
import { LocalMemoryService, type MemoryLocalConfig } from './index.ts';
import { resolveLlmRoute } from './llm-route.ts';
import { MemoryEventBus, type MemoryEventSink } from './events.ts';
import type { MemoryStore } from './store.ts';
import { redactSecrets } from './secrets.ts';
export const name = 'dsh-memory-local';
function withLlmTimeout<T>(value: Promise<T> | T, timeoutMs = 8000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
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
    impl: LocalMemoryService;
    private llmModelCheck: {
        key: string;
        state: 'idle' | 'checking' | 'available' | 'unavailable';
        reason?: string;
        at: number;
    } = { key: '', state: 'idle', at: 0 };
    constructor(ctx: Context, config: MemoryLocalConfig = {}) {
        super(ctx, 'memory');
        this.impl = new LocalMemoryService(config);
        this.impl.setSessionLookup((id) => {
            try {
                return (ctx.get('sessions') as {
                    get?(sessionId: string): unknown;
                } | undefined)?.get?.(id);
            }
            catch {
                return undefined;
            }
        });
        this.impl.setArchivedSessionLookup(() => {
            try {
                const registry = ctx.get('workspaceRegistry') as {
                    archivedSessionIds?: unknown;
                } | undefined;
                const ids = registry?.archivedSessionIds;
                return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
            }
            catch {
                return [];
            }
        });
        this.attachSessionLifecycle(ctx);
        this.impl.setEventBus(new MemoryEventBus(hostEventSink(ctx)));
        this.impl.setWorkspaceExistsLookup((scope) => {
            try {
                const registry = ctx.get('workspaceRegistry') as {
                    list?: () => ReadonlyArray<{
                        path?: unknown;
                    }>;
                    resolveByPath?: (path: string) => unknown;
                } | undefined;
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
                const impl = (target as CordisMemoryService).impl as unknown as Record<PropertyKey, unknown>;
                const value = impl[prop];
                return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(impl) : value;
            },
        }) as this;
    }
    private attachSessionLifecycle(ctx: Context): void {
        try {
            ctx.on('session/created', (session: unknown) => {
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
                    const sessions = child.get('sessions') as {
                        list?(): unknown;
                    } | undefined;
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
    private hostLlmSelection(): {
        provider: string;
        model: string;
    } | undefined {
        try {
            const agents = this.ctx.get('agents') as {
                currentInitiator?: () => {
                    model?: {
                        current?: () => {
                            provider?: unknown;
                            model?: unknown;
                        } | undefined;
                    } | undefined;
                } | undefined;
            } | undefined;
            const current = agents?.currentInitiator?.()?.model?.current?.();
            if (typeof current?.provider === 'string' && typeof current?.model === 'string')
                return { provider: current.provider, model: current.model };
        }
        catch (error) { noteError("source/memory-local/src/apply.ts:model", error); }
        try {
            const selection = (this.ctx.get('agentDefaultModel') as {
                currentSelection?: () => {
                    provider?: unknown;
                    model?: unknown;
                } | undefined;
            } | undefined)?.currentSelection?.();
            if (typeof selection?.provider === 'string' && typeof selection?.model === 'string')
                return { provider: selection.provider, model: selection.model };
        }
        catch (error) { noteError("source/memory-local/src/apply.ts:model", error); }
        return undefined;
    }
    private attachLlmModelValidation(ctx: Context): void {
        try {
            const unsubscribe = this.impl.subscribeCapabilities(() => { void this.validateLlmSelection(); });
            ctx.effect(() => () => unsubscribe());
            void this.validateLlmSelection();
        }
        catch (error) { noteError("source/memory-local/src/apply.ts:llm-model-validation", error); }
    }
    private async validateLlmSelection(): Promise<void> {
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
        const llm = this.ctx.get('llm') as {
            listModels?: (provider: string) => unknown;
        } | undefined;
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
                && (model as { id?: unknown }).id === selection.model);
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
    async llmCatalog(): Promise<{
        available: boolean;
        providers: Array<{
            id: string;
            name: string;
        }>;
        models: Record<string, Array<{
            id: string;
            name: string;
            description?: string;
        }>>;
        current?: {
            provider: string;
            model: string;
        };
        active?: {
            provider: string;
            model: string;
            source: 'current' | 'selected';
        };
        selection: {
            mode: 'current' | 'selected';
            provider: string;
            model: string;
        };
        errors: Array<{
            provider: string;
            message: string;
        }>;
    }> {
        const errors: Array<{
            provider: string;
            message: string;
        }> = [];
        const selection = this.impl.injectSettings().llm;
        const current = this.hostLlmSelection();
        const active = resolveLlmRoute(selection, () => current);
        const llm = this.ctx.get('llm') as {
            listProviders?: () => unknown;
            listModels?: (provider: string) => unknown;
        } | undefined;
        const providers: Array<{
            id: string;
            name: string;
        }> = [];
        const models: Record<string, Array<{
            id: string;
            name: string;
            description?: string;
        }>> = {};
        if (llm === undefined)
            return { available: false, providers, models, selection, errors };
        if (typeof llm.listProviders === 'function') {
            try {
                const rawProviders = await withLlmTimeout(Promise.resolve(llm.listProviders()));
                if (Array.isArray(rawProviders)) {
                    for (const raw of rawProviders) {
                        if (raw === null || typeof raw !== 'object')
                            continue;
                        const id = (raw as { id?: unknown }).id;
                        if (typeof id !== 'string' || id === '')
                            continue;
                        const name = (raw as { name?: unknown }).name;
                        providers.push({ id, name: typeof name === 'string' && name !== '' ? name : id });
                    }
                }
            }
            catch (error) {
                errors.push({ provider: '', message: String((error as { message?: unknown })?.message ?? error) });
            }
        }
        for (const provider of providers) {
            if (typeof llm.listModels !== 'function') {
                models[provider.id] = [];
                continue;
            }
            try {
                const rawModels = await withLlmTimeout(Promise.resolve(llm.listModels(provider.id)));
                const list: Array<{
                    id: string;
                    name: string;
                    description?: string;
                }> = [];
                if (Array.isArray(rawModels)) {
                    for (const raw of rawModels) {
                        if (raw === null || typeof raw !== 'object')
                            continue;
                        const id = (raw as { id?: unknown }).id;
                        if (typeof id !== 'string' || id === '')
                            continue;
                        const name = (raw as { name?: unknown }).name;
                        const description = (raw as { description?: unknown }).description;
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
                errors.push({ provider: provider.id, message: String((error as { message?: unknown })?.message ?? error) });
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
    private reasoningEffortCache = new Map<string, string | undefined>();
    private async auxiliaryReasoningEffort(provider: string, model: string): Promise<string | undefined> {
        const key = `${provider}\u0000${model}`;
        if (this.reasoningEffortCache.has(key))
            return this.reasoningEffortCache.get(key);
        let effort: string | undefined;
        try {
            const llm = this.ctx.get('llm') as {
                resolveModelInfo?: (provider: string, model: string, signal?: AbortSignal) => Promise<{
                    reasoning?: {
                        efforts?: ReadonlyArray<{
                            id?: unknown;
                        }>;
                    };
                }>;
            } | undefined;
            if (typeof llm?.resolveModelInfo === 'function') {
                const info = await llm.resolveModelInfo(provider, model, AbortSignal.timeout(2000));
                const ids = (info?.reasoning?.efforts ?? [])
                    .map((item) => (typeof item?.id === 'string' ? item.id : undefined))
                    .filter((id): id is string => id !== undefined);
                if (ids.length > 0)
                    effort = ids[0];
            }
        }
        catch { /* 拿不到推理档位就沿用宿主默认 */ }
        this.reasoningEffortCache.set(key, effort);
        return effort;
    }
    private attachRerank(ctx: Context): void {
        const llmCfg = this.impl.cfg.llm;
        const llm = ctx.get('llm') as {
            stream(options: unknown): AsyncIterable<{
                type: string;
                text?: string;
                textDelta?: string;
                reason?: {
                    kind?: string;
                };
            }>;
            listProviders?: () => unknown;
        } | undefined;
        const resolveMemorySelection = (): {
            provider: string;
            model: string;
            source: 'current' | 'selected';
        } | undefined => {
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
                            && (provider as { id?: unknown }).id === selection.provider)) {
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
                const chunks: string[] = [];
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
    save(input: MemorySaveInput): Promise<MemoryRecord> {
        return this.impl.save(input);
    }
    get store(): MemoryStore {
        return this.impl.store;
    }
    embedServerStatus(): ReturnType<LocalMemoryService['embedServerStatus']> {
        return this.impl.embedServerStatus();
    }
    startEmbedServerManually(): ReturnType<LocalMemoryService['startEmbedServerManually']> {
        return this.impl.startEmbedServerManually();
    }
    stopEmbedServerManually(): ReturnType<LocalMemoryService['stopEmbedServerManually']> {
        return this.impl.stopEmbedServerManually();
    }
    capabilities(): ReturnType<LocalMemoryService['capabilities']> {
        return this.impl.capabilities();
    }
    refreshCapabilities(reason?: string): ReturnType<LocalMemoryService['refreshCapabilities']> {
        return this.impl.refreshCapabilities(reason);
    }
    markCapabilityChange(reason: string): ReturnType<LocalMemoryService['markCapabilityChange']> {
        return this.impl.markCapabilityChange(reason);
    }
    flushCapabilityChanges(): ReturnType<LocalMemoryService['flushCapabilityChanges']> {
        return this.impl.flushCapabilityChanges();
    }
    probeCapabilities(force = false): ReturnType<LocalMemoryService['probeCapabilities']> {
        return this.impl.probeCapabilities(force);
    }
    llmCallAllowed(provider: string, model: string): ReturnType<LocalMemoryService['llmCallAllowed']> {
        if (this.llmModelCheck.key === `${provider}\u0000${model}`
            && (this.llmModelCheck.state === 'unavailable' || this.llmModelCheck.state === 'checking'))
            return false;
        return this.impl.llmCallAllowed(provider, model);
    }
    noteLlmOutcome(provider: string, model: string, ok: boolean): ReturnType<LocalMemoryService['noteLlmOutcome']> {
        return this.impl.noteLlmOutcome(provider, model, ok);
    }
    tunableValues(): ReturnType<LocalMemoryService['tunableValues']> {
        return this.impl.tunableValues();
    }
    setTunableValue(path: string, value: unknown): ReturnType<LocalMemoryService['setTunableValue']> {
        return this.impl.setTunableValue(path, value);
    }
    subscribeCapabilities(listener: Parameters<LocalMemoryService['subscribeCapabilities']>[0]): ReturnType<LocalMemoryService['subscribeCapabilities']> {
        return this.impl.subscribeCapabilities(listener);
    }
    installVectorBackend(override?: Parameters<LocalMemoryService['installVectorBackend']>[0]): void {
        this.impl.installVectorBackend(override ?? {});
    }
    modelsReport(force = false): ReturnType<LocalMemoryService['modelsReport']> {
        return this.impl.modelsReport(force);
    }
    cancelVectorInstall(): void {
        this.impl.cancelVectorInstall();
    }
    uninstallVectorBackend(): ReturnType<LocalMemoryService['uninstallVectorBackend']> {
        return this.impl.uninstallVectorBackend();
    }
    wipeAllRecords(): ReturnType<LocalMemoryService['wipeAllRecords']> {
        return this.impl.wipeAllRecords();
    }
    restoreRecord(id: string, opts?: {
        force?: boolean;
    }): ReturnType<LocalMemoryService['restoreRecord']> {
        return this.impl.restoreRecord(id, opts ?? {});
    }
    restoreValidity(id: string): ReturnType<LocalMemoryService['restoreValidity']> {
        return this.impl.restoreValidity(id);
    }
    consolidateNow(): ReturnType<LocalMemoryService['consolidateNow']> {
        return this.impl.consolidateNow();
    }
    analysisOverview(): ReturnType<LocalMemoryService['analysisOverview']> { return this.impl.analysisOverview(); }
    analysisAutoTick(): ReturnType<LocalMemoryService['analysisAutoTick']> { return this.impl.analysisAutoTick(); }
    analysisRunner(): ReturnType<LocalMemoryService['analysisRunner']> { return this.impl.analysisRunner(); }
    readAttachment(sha256: string): ReturnType<LocalMemoryService['readAttachment']> { return this.impl.readAttachment(sha256); }
    attachmentFilePath(sha256: string): ReturnType<LocalMemoryService['attachmentFilePath']> { return this.impl.attachmentFilePath(sha256); }
    analysisLatestTask(): ReturnType<LocalMemoryService['analysisLatestTask']> { return this.impl.analysisLatestTask(); }
    analysisRun(input?: Parameters<LocalMemoryService['analysisRun']>[0]): ReturnType<LocalMemoryService['analysisRun']> { return this.impl.analysisRun(input); }
    analysisPause(): ReturnType<LocalMemoryService['analysisPause']> { return this.impl.analysisPause(); }
    analysisRelations(input?: Parameters<LocalMemoryService['analysisRelations']>[0]): ReturnType<LocalMemoryService['analysisRelations']> { return this.impl.analysisRelations(input); }
    analysisRelationAction(input: Parameters<LocalMemoryService['analysisRelationAction']>[0]): ReturnType<LocalMemoryService['analysisRelationAction']> { return this.impl.analysisRelationAction(input); }
    analysisCreateRelation(input: Parameters<LocalMemoryService['analysisCreateRelation']>[0]): ReturnType<LocalMemoryService['analysisCreateRelation']> { return this.impl.analysisCreateRelation(input); }
    analysisConflicts(input?: Parameters<LocalMemoryService['analysisConflicts']>[0]): ReturnType<LocalMemoryService['analysisConflicts']> { return this.impl.analysisConflicts(input); }
    analysisConflictAction(input: Parameters<LocalMemoryService['analysisConflictAction']>[0]): ReturnType<LocalMemoryService['analysisConflictAction']> { return this.impl.analysisConflictAction(input); }
    analysisClusters(): ReturnType<LocalMemoryService['analysisClusters']> { return this.impl.analysisClusters(); }
    analysisEvolution(input?: Parameters<LocalMemoryService['analysisEvolution']>[0]): ReturnType<LocalMemoryService['analysisEvolution']> { return this.impl.analysisEvolution(input); }
    analysisPaths(input: Parameters<LocalMemoryService['analysisPaths']>[0]): ReturnType<LocalMemoryService['analysisPaths']> { return this.impl.analysisPaths(input); }
    analysisGraph(): ReturnType<LocalMemoryService['analysisGraph']> { return this.impl.analysisGraph(); }
    analysisHistory(input?: Parameters<LocalMemoryService['analysisHistory']>[0]): ReturnType<LocalMemoryService['analysisHistory']> { return this.impl.analysisHistory(input); }
    healthReport(): ReturnType<LocalMemoryService['healthReport']> {
        return this.impl.healthReport();
    }
    qualitySnapshot(options?: Parameters<LocalMemoryService['qualitySnapshot']>[0]): ReturnType<LocalMemoryService['qualitySnapshot']> {
        return this.impl.qualitySnapshot(options);
    }
    rerankComparison(options?: Parameters<LocalMemoryService['rerankComparison']>[0]): ReturnType<LocalMemoryService['rerankComparison']> {
        return this.impl.rerankComparison(options);
    }
    candidateRecords(): ReturnType<LocalMemoryService['candidateRecords']> {
        return this.impl.candidateRecords();
    }
    metacognitionReport(): ReturnType<LocalMemoryService['metacognitionReport']> {
        return this.impl.metacognitionReport();
    }
    readRuntimeState(key: string): unknown {
        return this.impl.readRuntimeState(key);
    }
    eventGraph(scopes?: Parameters<LocalMemoryService['eventGraph']>[0]): ReturnType<LocalMemoryService['eventGraph']> {
        return this.impl.eventGraph(scopes);
    }
    eventGraphView(input?: Parameters<LocalMemoryService['eventGraphView']>[0]): ReturnType<LocalMemoryService['eventGraphView']> {
        return this.impl.eventGraphView(input);
    }
    eventTimeline(query?: Parameters<LocalMemoryService['eventTimeline']>[0]): ReturnType<LocalMemoryService['eventTimeline']> {
        return this.impl.eventTimeline(query);
    }
    writeRuntimeState(key: string, value: unknown): void {
        this.impl.writeRuntimeState(key, value);
    }
    approveCandidate(id: string): ReturnType<LocalMemoryService['approveCandidate']> {
        return this.impl.approveCandidate(id);
    }
    rejectCandidate(id: string): ReturnType<LocalMemoryService['rejectCandidate']> {
        return this.impl.rejectCandidate(id);
    }
    prospectiveRecords(input?: Parameters<LocalMemoryService['prospectiveRecords']>[0]): ReturnType<LocalMemoryService['prospectiveRecords']> {
        return this.impl.prospectiveRecords(input ?? {});
    }
    listConflicts(): ReturnType<LocalMemoryService['listConflicts']> {
        return this.impl.listConflicts();
    }
    resolveConflictRecord(id: string): ReturnType<LocalMemoryService['resolveConflictRecord']> {
        return this.impl.resolveConflictRecord(id);
    }
    autoAdjudicate(now?: number): ReturnType<LocalMemoryService['autoAdjudicate']> {
        return this.impl.autoAdjudicate(now);
    }
    releaseQuarantine(id: string): ReturnType<LocalMemoryService['releaseQuarantine']> {
        return this.impl.releaseQuarantine(id);
    }
    get backupDir(): string {
        return this.impl.backupDir;
    }
    listBackups(): ReturnType<LocalMemoryService['listBackups']> {
        return this.impl.listBackups();
    }
    createBackup(): ReturnType<LocalMemoryService['createBackup']> {
        return this.impl.createBackup();
    }
    readBackup(name: string): ReturnType<LocalMemoryService['readBackup']> {
        return this.impl.readBackup(name);
    }
    deleteBackup(name: string): ReturnType<LocalMemoryService['deleteBackup']> {
        return this.impl.deleteBackup(name);
    }
    restoreBackup(name: string): ReturnType<LocalMemoryService['restoreBackup']> {
        return this.impl.restoreBackup(name);
    }
    snapshotStore(file: string, opts?: Parameters<LocalMemoryService['snapshotStore']>[1]): ReturnType<LocalMemoryService['snapshotStore']> {
        return this.impl.snapshotStore(file, opts ?? {});
    }
    restoreStore(file: string, opts?: Parameters<LocalMemoryService['restoreStore']>[1]): ReturnType<LocalMemoryService['restoreStore']> {
        return this.impl.restoreStore(file, opts ?? {});
    }
    search(query: MemoryQuery): Promise<MemoryHit[]> {
        return this.impl.search(query);
    }
    searchForPanel(input: Parameters<LocalMemoryService['searchForPanel']>[0]): ReturnType<LocalMemoryService['searchForPanel']> {
        return this.impl.searchForPanel(input);
    }
    forget(input: {
        id?: string;
        query?: string;
        scope?: MemoryScope;
        scopes?: MemoryScope[];
    }): Promise<{
        removed: number;
        ids: string[];
    }> {
        return this.impl.forget(input);
    }
    list(input?: MemoryListInput): Promise<MemoryRecord[]> {
        return this.impl.list(input);
    }
    getByIds(ids: string[], opts?: {
        trackUse?: boolean;
    }): MemoryRecord[] {
        return this.impl.getByIds(ids, opts ?? {});
    }
    recordOutcome(ids: readonly string[], quality = 3): { updated: number; ids: string[] } {
        return this.impl.recordOutcome(ids, quality);
    }
    createRecord(input: Parameters<LocalMemoryService['createRecord']>[0]): Promise<MemoryRecord> {
        return this.impl.createRecord(input);
    }
    reviseRecord(input: Parameters<LocalMemoryService['reviseRecord']>[0]): ReturnType<LocalMemoryService['reviseRecord']> {
        return this.impl.reviseRecord(input);
    }
    exportAll(): ReturnType<LocalMemoryService['exportAll']> {
        return this.impl.exportAll();
    }
    importRecords(input: unknown): ReturnType<LocalMemoryService['importRecords']> {
        return this.impl.importRecords(input);
    }
    ruleStats(): ReturnType<LocalMemoryService['ruleStats']> {
        return this.impl.ruleStats();
    }
    listSync(input: Parameters<LocalMemoryService['listSync']>[0]): ReturnType<LocalMemoryService['listSync']> {
        return this.impl.listSync(input);
    }
    reindexRecord(scope: MemoryScope, id: string): Promise<boolean> {
        return this.impl.reindexRecord(scope, id);
    }
    setWorkingSet(ids: readonly string[], sessionId = 'default'): ReturnType<LocalMemoryService['setWorkingSet']> {
        return this.impl.setWorkingSet(ids, sessionId);
    }
    touchWorkingSet(ids: readonly string[], sessionId = 'default'): ReturnType<LocalMemoryService['touchWorkingSet']> {
        return this.impl.touchWorkingSet(ids, sessionId);
    }
    workingSetIds(sessionId = 'default'): string[] {
        return this.impl.workingSetIds(sessionId);
    }
    workingSetRecords(sessionId = 'default'): ReturnType<LocalMemoryService['workingSetRecords']> {
        return this.impl.workingSetRecords(sessionId);
    }
    workingSetActivations(sessionId = 'default', now?: number): ReturnType<LocalMemoryService['workingSetActivations']> {
        return this.impl.workingSetActivations(sessionId, now);
    }
    clearWorkingSet(sessionId = 'default'): boolean {
        return this.impl.clearWorkingSet(sessionId);
    }
    recordPanelAction(action: string, detail: Record<string, unknown> = {}): void {
        this.impl.recordPanelAction(action, detail);
    }
    panelAudit(limit = 50): ReturnType<LocalMemoryService['panelAudit']> {
        return this.impl.panelAudit(limit);
    }
    pinRecord(id: string, pinned = true): ReturnType<LocalMemoryService['pinRecord']> {
        return this.impl.pinRecord(id, pinned);
    }
    linkMemories(input: Parameters<LocalMemoryService['linkMemories']>[0]): ReturnType<LocalMemoryService['linkMemories']> {
        return this.impl.linkMemories(input);
    }
    linksOf(id: string): ReturnType<LocalMemoryService['linksOf']> {
        return this.impl.linksOf(id);
    }
    timeline(input: Parameters<LocalMemoryService['timeline']>[0] = {}): ReturnType<LocalMemoryService['timeline']> {
        return this.impl.timeline(input);
    }
    diffRecord(id: string): ReturnType<LocalMemoryService['diffRecord']> {
        return this.impl.diffRecord(id);
    }
    repairStore(options: Parameters<LocalMemoryService['repairStore']>[0] = {}): ReturnType<LocalMemoryService['repairStore']> {
        return this.impl.repairStore(options);
    }
    reindexAll(): ReturnType<LocalMemoryService['reindexAll']> {
        return this.impl.reindexAll();
    }
    scopeName(scope: MemoryScope): string | undefined {
        return this.impl.scopeName(scope);
    }
    scopeMeta(scope: MemoryScope): ReturnType<LocalMemoryService['scopeMeta']> {
        return this.impl.scopeMeta(scope);
    }
    describeScope(scope: MemoryScope, description: string, by: string): ReturnType<LocalMemoryService['describeScope']> {
        return this.impl.describeScope(scope, description, by);
    }
    renameScope(scope: MemoryScope, name: string | undefined | null): ReturnType<LocalMemoryService['renameScope']> {
        return this.impl.renameScope(scope, name);
    }
    scopeCatalog(agent: unknown): ReturnType<LocalMemoryService['scopeCatalog']> {
        return this.impl.scopeCatalog(agent);
    }
    archiveScope(scope: string, by: string, note?: string): ReturnType<LocalMemoryService['archiveScope']> {
        return this.impl.archiveScope(scope, by, note);
    }
    restoreScope(scope: string): ReturnType<LocalMemoryService['restoreScope']> {
        return this.impl.restoreScope(scope);
    }
    archivedProjectScopes(): ReturnType<LocalMemoryService['archivedProjectScopes']> {
        return this.impl.archivedProjectScopes();
    }
    blocksFor(agent: unknown): ReturnType<LocalMemoryService['blocksFor']> {
        return this.impl.blocksFor(agent);
    }
    listBlocks(agent: unknown): ReturnType<LocalMemoryService['listBlocks']> {
        return this.impl.listBlocks(agent);
    }
    sessionBlocks(sessionId: string): ReturnType<LocalMemoryService['sessionBlocks']> {
        return this.impl.sessionBlocks(sessionId);
    }
    workspaceBlocks(workspace: string): ReturnType<LocalMemoryService['workspaceBlocks']> {
        return this.impl.workspaceBlocks(workspace);
    }
    isScopeBlocked(agent: unknown, scope: string): boolean {
        return this.impl.isScopeBlocked(agent, scope);
    }
    isRecordBlocked(agent: unknown, record: {
        id: string;
        scope: string;
    }): boolean {
        return this.impl.isRecordBlocked(agent, record);
    }
    unblock(agent: unknown, match: Parameters<LocalMemoryService['unblock']>[1]): ReturnType<LocalMemoryService['unblock']> {
        return this.impl.unblock(agent, match);
    }
    clearBlocks(agent: unknown, level: Parameters<LocalMemoryService['clearBlocks']>[1]): number {
        return this.impl.clearBlocks(agent, level);
    }
    requestBlock(agent: unknown, input: Parameters<LocalMemoryService['requestBlock']>[1]): ReturnType<LocalMemoryService['requestBlock']> {
        return this.impl.requestBlock(agent, input);
    }
    injectSettings(): ReturnType<LocalMemoryService['injectSettings']> {
        return this.impl.injectSettings();
    }
    associativeRecall(input?: Parameters<LocalMemoryService['associativeRecall']>[0]): ReturnType<LocalMemoryService['associativeRecall']> {
        return this.impl.associativeRecall(input ?? {});
    }
    proactiveTick(options?: Parameters<LocalMemoryService['proactiveTick']>[0]): ReturnType<LocalMemoryService['proactiveTick']> {
        return this.impl.proactiveTick(options ?? {});
    }
    insightReport(): ReturnType<LocalMemoryService['insightReport']> {
        return this.impl.insightReport();
    }
    runHousekeeping(options: Parameters<LocalMemoryService['runHousekeeping']>[0] = {}): ReturnType<LocalMemoryService['runHousekeeping']> {
        return this.impl.runHousekeeping(options);
    }
    setEmbeddingProvider(provider: Parameters<LocalMemoryService['setEmbeddingProvider']>[0]): ReturnType<LocalMemoryService['setEmbeddingProvider']> {
        return this.impl.setEmbeddingProvider(provider);
    }
    selfCheck(): ReturnType<LocalMemoryService['selfCheck']> {
        return this.impl.selfCheck();
    }
    coreBlocks(): ReturnType<LocalMemoryService['coreBlocks']> {
        return this.impl.coreBlocks();
    }
    coreGet(slot: Parameters<LocalMemoryService['coreGet']>[0]): ReturnType<LocalMemoryService['coreGet']> {
        return this.impl.coreGet(slot);
    }
    coreHistory(slot: Parameters<LocalMemoryService['coreHistory']>[0], limit?: number): ReturnType<LocalMemoryService['coreHistory']> {
        return this.impl.coreHistory(slot, limit);
    }
    coreSet(input: Parameters<LocalMemoryService['coreSet']>[0]): ReturnType<LocalMemoryService['coreSet']> {
        return this.impl.coreSet(input);
    }
    coreClear(slot: Parameters<LocalMemoryService['coreClear']>[0], agent?: unknown): ReturnType<LocalMemoryService['coreClear']> {
        return this.impl.coreClear(slot, agent);
    }
    hookSettings(): ReturnType<LocalMemoryService['hookSettings']> {
        return this.impl.hookSettings();
    }
    updateHookSettings(patch: unknown): ReturnType<LocalMemoryService['updateHookSettings']> {
        return this.impl.updateHookSettings(patch);
    }
    listHooks(): ReturnType<LocalMemoryService['listHooks']> {
        return this.impl.listHooks();
    }
    getHook(id: string): ReturnType<LocalMemoryService['getHook']> {
        return this.impl.getHook(id);
    }
    saveHook(input: Parameters<LocalMemoryService['saveHook']>[0]): ReturnType<LocalMemoryService['saveHook']> {
        return this.impl.saveHook(input);
    }
    deleteHook(id: string): boolean {
        return this.impl.deleteHook(id);
    }
    approveHook(id: string): boolean {
        return this.impl.approveHook(id);
    }
    revokeHookApproval(id: string): boolean {
        return this.impl.revokeHookApproval(id);
    }
    hookPendingApproval(id: string): boolean {
        return this.impl.hookPendingApproval(id);
    }
    requestHookApproval(agent: unknown, id: string, options?: Parameters<LocalMemoryService['requestHookApproval']>[2]): ReturnType<LocalMemoryService['requestHookApproval']> {
        return this.impl.requestHookApproval(agent, id, options);
    }
    runHooks(phase: Parameters<LocalMemoryService['runHooks']>[0], input: Parameters<LocalMemoryService['runHooks']>[1]): ReturnType<LocalMemoryService['runHooks']> {
        return this.impl.runHooks(phase, input);
    }
    runHookTrial(id: string, input: Parameters<LocalMemoryService['runHookTrial']>[1]): ReturnType<LocalMemoryService['runHookTrial']> {
        return this.impl.runHookTrial(id, input);
    }
    parseForInject(records: Parameters<LocalMemoryService['parseForInject']>[0], sessionId?: string): ReturnType<LocalMemoryService['parseForInject']> {
        return this.impl.parseForInject(records, sessionId);
    }
    updateInjectSettings(patch: unknown): ReturnType<LocalMemoryService['injectSettings']> {
        const next = this.impl.updateInjectSettings(patch);
        try {
            this.ctx.emit('memory/inject-settings', next);
        }
        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
        return next;
    }
    attachInjectAudit(sink: Parameters<LocalMemoryService['attachInjectAudit']>[0]): void {
        this.impl.attachInjectAudit(sink);
    }
    detachInjectAudit(sink?: unknown): void {
        this.impl.detachInjectAudit(sink);
    }
    injectAudit(sessionId?: string): ReturnType<LocalMemoryService['injectAudit']> {
        return this.impl.injectAudit(sessionId);
    }
    injectAuditPage(query?: unknown): ReturnType<LocalMemoryService['injectAuditPage']> {
        return this.impl.injectAuditPage(query);
    }
    injectAuditStats(): ReturnType<LocalMemoryService['injectAuditStats']> {
        return this.impl.injectAuditStats();
    }
    resolveReadScopes(agent: unknown): MemoryScope[] {
        return this.impl.resolveReadScopes(agent);
    }
    visibleScopes(agent: unknown): MemoryScope[] | undefined {
        return this.impl.visibleScopes(agent);
    }
    visibilityPolicy(agent: unknown): ReturnType<LocalMemoryService['visibilityPolicy']> {
        return this.impl.visibilityPolicy(agent);
    }
    isScopeOperable(agent: unknown, scope: string): boolean {
        return this.impl.isScopeOperable(agent, scope);
    }
    isScopeReadable(agent: unknown, scope: string): boolean {
        return this.impl.isScopeReadable(agent, scope);
    }
    isScopeWritable(agent: unknown, scope: string): boolean {
        return this.impl.isScopeWritable(agent, scope);
    }
    authorize(agent: unknown, request: Parameters<LocalMemoryService['authorize']>[1]): ReturnType<LocalMemoryService['authorize']> {
        return this.impl.authorize(agent, request);
    }
    accessEvaluator(agent: unknown): ReturnType<LocalMemoryService['accessEvaluator']> {
        return this.impl.accessEvaluator(agent);
    }
    workspaceKeyFor(agent: unknown): ReturnType<LocalMemoryService['workspaceKeyFor']> {
        return this.impl.workspaceKeyFor(agent);
    }
    workspaceBindings(agent: unknown): ReturnType<LocalMemoryService['workspaceBindings']> {
        return this.impl.workspaceBindings(agent);
    }
    defaultScopes(agent: unknown): ReturnType<LocalMemoryService['defaultScopes']> {
        return this.impl.defaultScopes(agent);
    }
    setWorkspaceBindings(agent: unknown, scopes: readonly string[]): ReturnType<LocalMemoryService['setWorkspaceBindings']> {
        return this.impl.setWorkspaceBindings(agent, scopes);
    }
    visibleKinds(agent: unknown, scope: string): ReturnType<LocalMemoryService['visibleKinds']> {
        return this.impl.visibleKinds(agent, scope);
    }
    isRecordVisible(agent: unknown, scope: string, kind: string): boolean {
        return this.impl.isRecordVisible(agent, scope, kind);
    }
    sessionVisibility(sessionId: string): ReturnType<LocalMemoryService['sessionVisibility']> {
        return this.impl.sessionVisibility(sessionId);
    }
    setSessionVisibility(sessionId: string, config: Parameters<LocalMemoryService['setSessionVisibility']>[1]): ReturnType<LocalMemoryService['setSessionVisibility']> {
        return this.impl.setSessionVisibility(sessionId, config);
    }
    takeVisibilityNotice(agent: unknown): ReturnType<LocalMemoryService['takeVisibilityNotice']> {
        return this.impl.takeVisibilityNotice(agent);
    }
    sessionGrants(sessionId: string): ReturnType<LocalMemoryService['sessionGrants']> {
        return this.impl.sessionGrants(sessionId);
    }
    takePermissionNotice(agent: unknown): ReturnType<LocalMemoryService['takePermissionNotice']> {
        return this.impl.takePermissionNotice(agent);
    }
    scopeKindStats(): ReturnType<LocalMemoryService['scopeKindStats']> {
        return this.impl.scopeKindStats();
    }
    requestOutOfScope(agent: unknown, input: Parameters<LocalMemoryService['requestOutOfScope']>[1]): ReturnType<LocalMemoryService['requestOutOfScope']> {
        return this.impl.requestOutOfScope(agent, input);
    }
    requestScopeGrants(agent: unknown, input: Parameters<LocalMemoryService['requestScopeGrants']>[1]): ReturnType<LocalMemoryService['requestScopeGrants']> {
        return this.impl.requestScopeGrants(agent, input);
    }
    grantList(agent: unknown): ReturnType<LocalMemoryService['grantList']> {
        return this.impl.grantList(agent);
    }
    revokeGrant(sessionId: string, id: string): boolean {
        return this.impl.revokeGrant(sessionId, id);
    }
    approvalAuditList(limit?: number): ReturnType<LocalMemoryService['approvalAuditList']> {
        return this.impl.approvalAuditList(limit);
    }
    pendingVisibilityApprovals(sessionId?: string): ReturnType<LocalMemoryService['pendingVisibilityApprovals']> {
        return this.impl.pendingVisibilityApprovals(sessionId);
    }
    pendingVisibilityApprovalPresence(sessionId?: string): ReturnType<LocalMemoryService['pendingVisibilityApprovalPresence']> {
        return this.impl.pendingVisibilityApprovalPresence(sessionId);
    }
    answerVisibilityApproval(id: string, outcome: 'allowed-once' | 'rejected', allowedIds?: readonly string[]): boolean {
        return this.impl.answerVisibilityApproval(id, outcome, allowedIds);
    }
    resolveWriteScope(agent: unknown, requested?: string): MemoryScope {
        return this.impl.resolveWriteScope(agent, requested);
    }
    projectKeyFor(agent: unknown): MemoryScope {
        return this.impl.projectKeyFor(agent);
    }
    scopeStats(): ReturnType<LocalMemoryService['scopeStats']> {
        return this.impl.scopeStats();
    }
    scopeInventory(limit?: number): string {
        return this.impl.scopeInventory(limit);
    }
    discoverScopes(): ReturnType<LocalMemoryService['discoverScopes']> {
        return this.impl.discoverScopes();
    }
    knownScopes(): ReturnType<LocalMemoryService['knownScopes']> {
        return this.impl.knownScopes();
    }
}
export function apply(ctx: Context, config: MemoryLocalConfig = {}) {
    class ScopedMemoryService extends CordisMemoryService {
        constructor(ctx2: Context) {
            super(ctx2, config);
            const tools = (config as {
                tools?: {
                    defaultScope?: 'session' | 'project' | 'global';
                    projectScope?: string;
                };
            }).tools;
            if (tools?.projectScope !== undefined)
                this.impl.setProjectScope(tools.projectScope as MemoryScope);
            if (tools?.defaultScope !== undefined)
                this.impl.setDefaultScope(tools.defaultScope);
        }
    }
    ctx.plugin(ScopedMemoryService);
}
function hostEventSink(ctx: Context): MemoryEventSink | undefined {
    const emit = (ctx as unknown as {
        emit?: unknown;
    }).emit;
    if (typeof emit !== 'function')
        return undefined;
    return (name, payload) => {
        try {
            (emit as (this: Context, event: string, value: unknown) => void).call(ctx, name, payload);
        }
        catch (error) { noteError("source/memory-local/src/apply.ts", error); }
    };
}
function liveSessionIdOf(session: unknown): string | undefined {
    const value = session as {
        id?: unknown;
        header?: {
            id?: unknown;
            origin?: unknown;
        };
    } | undefined;
    const raw = typeof value?.id === 'string' && value.id !== ''
        ? value.id
        : value?.header?.id;
    if (typeof raw !== 'string' || raw === '')
        return undefined;
    if (value?.header?.origin === 'subagent')
        return undefined;
    return raw;
}
