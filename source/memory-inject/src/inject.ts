import { estimateTokens, normalizeScopeInput, noteError } from '../../memory-local/src/kernel.ts';
import type { MemoryHit, MemoryRecord } from 'dsh-memory';
export type { MemoryHit } from 'dsh-memory';
import { escapeTemplateBraces } from './braces.ts';
import { textHasTag } from './signals.ts';
import { recordKindPrefix } from './digest.ts';
import { digestForRecall } from './summarize.ts';
import { resolveInjectionConflicts } from './conflicts.ts';
import { InjectionState } from './state.ts';
export interface InjectConfig {
    enabled: boolean;
    tokenBudget: number;
    topK: number;
    extraScopes?: string[];
}
export const defaultInjectConfig: InjectConfig = {
    enabled: true,
    tokenBudget: 500,
    topK: 5,
};
export interface InjectMemoryService {
    [key: string]: any;
    search(input: unknown): Promise<MemoryHit[]>;
  listSync?(input?: unknown): MemoryRecord[];
  list?(input?: unknown): Promise<MemoryRecord[]>;
    resolveReadScopes?(agent: unknown): string[];
    visibleScopes?(agent: unknown): string[];
    visibilityPolicy?(agent: unknown): {
        level: 'absolute' | 'normal' | 'none';
        scopes: Array<{
            scope: string;
            kinds?: string[];
        }>;
    } | undefined;
    supersededIds?(scopes?: string[]): string[];
    getByIds?(ids: string[], opts?: { trackUse?: boolean; quality?: number }): Array<{
        id: string;
        updatedAt: number;
    }>;
}
export interface SessionRegistry {
    get?(id: string): unknown;
}
export function normalizeExtraScopes(raw: readonly string[], warn: (message: string) => void = console.warn): string[] {
    const out: string[] = [];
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
export function autoRecallScopes(scopes: readonly string[] | undefined): string[] | undefined {
    if (scopes === undefined)
        return undefined;
    const out = scopes.filter((scope) => scope === 'global' || scope.startsWith('session:') || scope.startsWith('project:'));
    return out.length > 0 ? out : undefined;
}
export function resolveInjectScopes(memory: InjectMemoryService, agent: unknown, extraScopes: readonly string[], sessions: SessionRegistry | undefined): string[] | undefined {
    let explicit: string[] | undefined;
    try {
        const visible = memory.visibleScopes?.(agent);
        if (Array.isArray(visible))
            explicit = [...visible];
    }
    catch (error) { noteError("source/memory-inject/src/inject.ts", error); }
    if (explicit !== undefined)
        return explicit;
    const scopes: string[] = [];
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
        const header = (agent as {
            session?: {
                header?: {
                    parentSession?: unknown;
                    origin?: unknown;
                };
            };
        } | undefined)?.session?.header;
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
export interface InputMessageView {
    role: string;
    content: ReadonlyArray<{
        type: string;
        text?: string;
    }>;
    source?: {
        kind?: string;
    };
}
export interface PreStepView {
    messages: readonly InputMessageView[];
    signal?: AbortSignal;
    scopes?: readonly string[];
    kinds?: Record<string, readonly string[]>;
    sessionId?: string;
}
export interface PreStepDecisionView {
    messages: readonly InputMessageView[];
}
export function pickQueryText(messages: readonly InputMessageView[]): string {
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i]!;
        if (m.role !== 'user')
            continue;
        const kind = m.source?.kind;
        if (kind !== undefined && kind !== '' && kind !== 'user')
            continue;
        const text = (m.content ?? [])
            .filter((b) => b.type === 'text' && typeof b.text === 'string')
            .map((b) => b.text!)
            .join(' ')
            .trim();
        if (text)
            return text;
    }
    return '';
}
export function hasRecallMessage(messages: ReadonlyArray<InputMessageView & {
    source?: {
        kind?: string;
    };
}>, text: string): boolean {
    for (const m of messages) {
        if (m.role !== 'user')
            continue;
        if (m.source?.kind !== 'memory')
            continue;
        const joined = (m.content ?? [])
            .filter((b) => b.type === 'text' && typeof b.text === 'string')
            .map((b) => b.text!)
            .join('\n');
        if (joined === text)
            return true;
    }
    return false;
}
export interface RecallRenderOptions {
    chars?: number;
    impression?: boolean;
    sessionId?: string;
    dynamic?: boolean;
    digest?: boolean;
    queryText?: string;
    transform?: (records: readonly MemoryRecord[], sessionId?: string) => {
        records: readonly MemoryRecord[];
        droppedIds?: ReadonlySet<string>;
    };
}
export interface RecallOmission {
    id: string;
    reason: 'top_k' | 'budget' | 'hook' | 'conflict';
}
export interface RecallBlock {
    text: string;
    tokens: number;
    ids: string[];
    omitted: RecallOmission[];
}
export function renderRecallBlock(hits: MemoryHit[], cfg: InjectConfig, options: RecallRenderOptions = {}): RecallBlock | null {
    if (hits.length === 0)
        return null;
    let effectiveHits = hits;
    const droppedIds = new Set<string>();
    if (options.transform !== undefined) {
        try {
            const transformed = options.transform(hits.map((h) => h.record), options.sessionId);
            const byId = new Map(transformed.records.map((record) => [record.id, record]));
            effectiveHits = hits
                .filter((h) => byId.has(h.record.id))
                .map((h) => ({ ...h, record: byId.get(h.record.id)! }));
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
    const charsFor = (hit: MemoryHit): number => {
        if (!dynamic)
            return chars;
        const ratio = maxScore > 0 && Number.isFinite(hit.score) ? Math.max(0, Math.min(1, hit.score / maxScore)) : 1;
        return Math.max(48, Math.round(chars * (0.55 + 0.75 * ratio)));
    };
    const header = impression
        ? '以下是与你这次请求可能相关的记忆摘要：'
        : '以下是与此请求可能相关的记忆，供参考（需要正文用 memory_get；与本轮无关的用 memory_block 屏蔽，可逆、不删数据）：';
    let tokens = estimateTokens(header) + 4;
    const lines: string[] = [];
    const ids: string[] = [];
    const omitted: RecallOmission[] = [];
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
        const associated = (h as {
            graphExpanded?: boolean;
        }).graphExpanded === true ? '（联想）' : '';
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
type ConfigSource<T> = T | (() => T);
export interface RecallTriggerOptions {
    sessionId?: string;
    query?: string;
    trigger?: string;
    excludeIds?: ReadonlySet<string>;
    force?: boolean;
    tag?: string;
    requireTag?: boolean;
}
export interface RecallResult {
    text?: string;
    ids: string[];
    newlyAddedIds?: string[];
    dedupIds?: string[];
    candidates: number;
    dedupSkipped: number;
    updated: string[];
    omitted: RecallOmission[];
    query: string;
    tokens: number;
    rawHits?: number;
    tagFiltered?: number;
    supersededExcluded?: number;
    expiredExcluded?: number;
    lastTextSame?: boolean;
    retrieval: {
        ok: boolean;
        count: number;
        error?: string;
        errorCode?: string;
    };
    graphExpanded?: number;
    graphExpandedIds?: string[];
}
export class MemoryInjector {
    private readonly search: (query: string, signal?: AbortSignal, scopes?: readonly string[], kinds?: Record<string, readonly string[]>, sessionId?: string) => Promise<MemoryHit[]>;
    private readonly cfg: ConfigSource<InjectConfig>;
    private readonly renderOptions: ConfigSource<RecallRenderOptions>;
    private readonly state: InjectionState;
    private readonly workingSet?: (sessionId?: string) => MemoryRecord[];
    constructor(search: (query: string, signal?: AbortSignal, scopes?: readonly string[], kinds?: Record<string, readonly string[]>, sessionId?: string) => Promise<MemoryHit[]>, cfg: ConfigSource<InjectConfig>, renderOptions: ConfigSource<RecallRenderOptions> = {}, state: InjectionState = new InjectionState(), workingSet?: (sessionId?: string) => MemoryRecord[]) {
        this.search = search;
        this.cfg = cfg;
        this.renderOptions = renderOptions;
        this.state = state;
        this.workingSet = workingSet;
    }
    async maybeInject(input: PreStepView, _decision: PreStepDecisionView, options: RecallTriggerOptions = {}): Promise<string | undefined> {
        const result = await this.maybeInjectDetailed(input, _decision, options);
        return result?.text;
    }
    async maybeInjectDetailed(input: PreStepView, _decision: PreStepDecisionView, options: RecallTriggerOptions = {}): Promise<RecallResult | undefined> {
        const cfg = typeof this.cfg === 'function' ? this.cfg() : this.cfg;
        if (!cfg.enabled)
            return undefined;
        const query = options.query ?? pickQueryText(input.messages);
        if (!query)
            return undefined;
        const sessionId = options.sessionId ?? input.sessionId;
        let hits: MemoryHit[];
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
                    if ((record as { tombstonedAt?: number }).tombstonedAt !== undefined)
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
        const graphExpandHits = candidates.filter((hit) => (hit as {
            graphExpanded?: boolean;
        }).graphExpanded === true);
        const graphExpanded = graphExpandHits.length;
        const graphExpandedIds = graphExpandHits.slice(0, 20).map((hit) => hit.record.id);
        const base: RecallResult = {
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
            const record = freshHits.find((hit) => hit.record.id === id)!.record;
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
export function sessionIdOf(agent: unknown): string | undefined {
    const id = (agent as {
        session?: {
            id?: unknown;
        };
    } | undefined)?.session?.id;
    return typeof id === 'string' && id.length > 0 ? id : undefined;
}
const MAX_DIGESTED_SESSIONS = 500;
export class MemoryDigester {
    private readonly done = new Set<string>();
    private readonly list: (scopes: readonly string[] | undefined, agent?: unknown) => Promise<MemoryRecord[]>;
    constructor(list: (scopes: readonly string[] | undefined, agent?: unknown) => Promise<MemoryRecord[]>) {
        this.list = list;
    }
    async maybeDigest(sessionId: string | undefined, scopes: readonly string[] | undefined, render: (records: MemoryRecord[]) => string | null): Promise<string | undefined> {
        if (sessionId === undefined || this.done.has(sessionId))
            return undefined;
        let records: MemoryRecord[];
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
    async maybeDigestDetailed<T>(sessionId: string | undefined, scopes: readonly string[] | undefined, render: (records: MemoryRecord[]) => T | null): Promise<T | undefined> {
        const outcome = await this.maybeDigestOutcome(sessionId, scopes, render);
        return outcome.status === 'ok' ? outcome.value : undefined;
    }
    async maybeDigestOutcome<T>(sessionId: string | undefined, scopes: readonly string[] | undefined, render: (records: MemoryRecord[]) => T | null, agent?: unknown): Promise<{
        status: 'ok';
        value?: T;
        empty: boolean;
        candidates: number;
    } | {
        status: 'failed';
        errorCode: string;
    } | {
        status: 'skipped';
        reasonCode: 'no_session' | 'already_done';
    }> {
        if (sessionId === undefined)
            return { status: 'skipped', reasonCode: 'no_session' };
        if (this.done.has(sessionId))
            return { status: 'skipped', reasonCode: 'already_done' };
        let records: MemoryRecord[];
        try {
            records = await this.list(scopes, agent);
        }
        catch {
            return { status: 'failed', errorCode: 'source_load_failed' };
        }
        let value: T | null;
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
    private markDone(sessionId: string): void {
        this.done.add(sessionId);
        if (this.done.size > MAX_DIGESTED_SESSIONS) {
            const oldest = this.done.values().next();
            if (!oldest.done)
                this.done.delete(oldest.value);
        }
    }
    seedDone(sessionId: string | undefined): void {
        if (sessionId !== undefined)
            this.markDone(sessionId);
    }
    isDone(sessionId: string | undefined): boolean {
        return sessionId !== undefined && this.done.has(sessionId);
    }
    reset(sessionId: string | undefined): void {
        if (sessionId !== undefined)
            this.done.delete(sessionId);
    }
}
