import { createHash } from 'node:crypto';
import { noteError } from '../../memory-local/src/kernel.ts';
export type InjectEntryStatus = 'hint_injected' | 'summary_injected' | 'content_injected';
export interface InjectEntrySnapshot {
    id: string;
    status: InjectEntryStatus;
    version: number;
    at: number;
    hash?: string;
}
export interface SessionInjectSnapshot {
    sessionId: string;
    hintCount: number;
    summaryCount: number;
    contentCount: number;
    lastText: string;
    lastQuery: string;
    entries: InjectEntrySnapshot[];
}
export interface SessionStateSnapshot {
    entries: InjectEntrySnapshot[];
    digestDone: boolean;
}
export interface InjectionStateStore {
    load(): SessionStateSnapshot | undefined;
    append(entries: readonly InjectEntrySnapshot[]): void;
    markDigestDone(): void;
    evict(ids: readonly string[]): void;
    flush(): void;
    remove(): void;
    dispose(): void;
}
interface Entry {
    status: InjectEntryStatus;
    version: number;
    at: number;
    hash?: string;
}
interface SessionState {
    entries: Map<string, Entry>;
    lastText: string;
    lastQuery: string;
}
export function contentDedupeHash(content: string): string {
    return createHash('sha1').update(content.replace(/\s+/g, ' ').trim()).digest('hex');
}
const MAX_SESSIONS = 500;
const MAX_ENTRIES = 4000;
export class InjectionState {
    private readonly sessions = new Map<string, SessionState>();
    private readonly stores = new Map<string, InjectionStateStore>();
    private readonly digestDone = new Set<string>();
    attach(sessionId: string | undefined, store: InjectionStateStore): void {
        if (sessionId === undefined || this.stores.has(sessionId))
            return;
        const state = this.stateOf(sessionId);
        this.stores.set(sessionId, store);
        let snapshot: SessionStateSnapshot | undefined;
        try {
            snapshot = store.load();
        }
        catch (error) { noteError("source/memory-inject/src/state.ts", error); }
        if (snapshot !== undefined) {
            for (const entry of snapshot.entries) {
                const previous = state.entries.get(entry.id);
                if (previous === undefined || entry.at >= previous.at) {
                    state.entries.set(entry.id, { status: entry.status, version: entry.version, at: entry.at });
                }
            }
            this.trim(state, sessionId);
        }
        if (snapshot?.digestDone === true)
            this.markDigest(sessionId);
    }
    hasStore(sessionId: string | undefined): boolean {
        return sessionId !== undefined && this.stores.has(sessionId);
    }
    digestDoneOf(sessionId: string | undefined): boolean {
        return sessionId !== undefined && this.digestDone.has(sessionId);
    }
    markDigestDone(sessionId: string | undefined): void {
        if (sessionId === undefined || this.digestDone.has(sessionId))
            return;
        this.markDigest(sessionId);
        this.storeOf(sessionId)?.markDigestDone();
    }
    private markDigest(sessionId: string): void {
        this.digestDone.add(sessionId);
        if (this.digestDone.size <= MAX_SESSIONS)
            return;
        const oldest = this.digestDone.values().next();
        if (!oldest.done)
            this.digestDone.delete(oldest.value);
    }
    private stateOf(sessionId: string | undefined): SessionState {
        const key = sessionId ?? '__unknown__';
        let state = this.sessions.get(key);
        if (state === undefined) {
            state = { entries: new Map(), lastText: '', lastQuery: '' };
            this.sessions.set(key, state);
            if (this.sessions.size > MAX_SESSIONS) {
                const oldest = this.sessions.keys().next();
                if (!oldest.done) {
                    const store = this.stores.get(oldest.value);
                    if (store !== undefined) {
                        try {
                            store.dispose();
                        }
                        catch (error) { noteError("source/memory-inject/src/state.ts", error); }
                        this.stores.delete(oldest.value);
                    }
                    this.digestDone.delete(oldest.value);
                    this.sessions.delete(oldest.value);
                }
            }
        }
        return state;
    }
    private storeOf(sessionId: string | undefined): InjectionStateStore | undefined {
        return sessionId === undefined ? undefined : this.stores.get(sessionId);
    }
    markHint(sessionId: string | undefined, records: ReadonlyArray<{
        id: string;
        updatedAt: number;
    }>): void {
        const state = this.stateOf(sessionId);
        const now = Date.now();
        const changed: InjectEntrySnapshot[] = [];
        for (const record of records) {
            const previous = state.entries.get(record.id);
            if (previous?.status === 'content_injected' || previous?.status === 'summary_injected')
                continue;
            const entry = { status: 'hint_injected' as const, version: record.updatedAt, at: now };
            state.entries.set(record.id, entry);
            changed.push({ id: record.id, ...entry });
        }
        if (changed.length > 0)
            this.storeOf(sessionId)?.append(changed);
        this.trim(state, sessionId);
    }
    markSummary(sessionId: string | undefined, records: ReadonlyArray<{
        id: string;
        updatedAt: number;
    }>): void {
        const state = this.stateOf(sessionId);
        const now = Date.now();
        const changed: InjectEntrySnapshot[] = [];
        for (const record of records) {
            const previous = state.entries.get(record.id);
            if (previous?.status === 'content_injected' && previous.version === record.updatedAt)
                continue;
            if (previous?.status === 'summary_injected' && previous.version === record.updatedAt)
                continue;
            const entry = { status: 'summary_injected' as const, version: record.updatedAt, at: now };
            state.entries.set(record.id, entry);
            changed.push({ id: record.id, ...entry });
        }
        if (changed.length > 0)
            this.storeOf(sessionId)?.append(changed);
        this.trim(state, sessionId);
    }
    markContent(sessionId: string | undefined, records: ReadonlyArray<{
        id: string;
        updatedAt: number;
        content?: string;
    }>): void {
        const state = this.stateOf(sessionId);
        const now = Date.now();
        const changed: InjectEntrySnapshot[] = [];
        for (const record of records) {
            const entry = { status: 'content_injected' as const, version: record.updatedAt, at: now, ...(record.content !== undefined ? { hash: contentDedupeHash(record.content) } : {}) };
            state.entries.set(record.id, entry);
            changed.push({ id: record.id, ...entry });
        }
        if (changed.length > 0)
            this.storeOf(sessionId)?.append(changed);
        this.trim(state, sessionId);
    }
    filterNewContent<T extends {
        id: string;
        updatedAt: number;
        content?: string;
    }>(sessionId: string | undefined, records: readonly T[]): {
        fresh: T[];
        deduplicated: string[];
        updated: string[];
    } {
        const state = this.stateOf(sessionId);
        const fresh: T[] = [];
        const deduplicated: string[] = [];
        const updated: string[] = [];
        for (const record of records) {
            const entry = state.entries.get(record.id);
            const hash = record.content !== undefined ? contentDedupeHash(record.content) : undefined;
            const same = entry?.status === 'content_injected'
                && ((hash !== undefined && entry.hash !== undefined) ? entry.hash === hash : entry.version === record.updatedAt);
            if (same) {
                deduplicated.push(record.id);
                continue;
            }
            if (entry?.status === 'content_injected')
                updated.push(record.id);
            fresh.push(record);
        }
        return { fresh, deduplicated, updated };
    }
    seenInContext(sessionId: string | undefined, records: ReadonlyArray<{
        id: string;
        updatedAt: number;
    }>): Set<string> {
        const state = this.stateOf(sessionId);
        const seen = new Set<string>();
        for (const record of records) {
            const entry = state.entries.get(record.id);
            if (entry === undefined || entry.version !== record.updatedAt)
                continue;
            if (entry.status === 'content_injected' || entry.status === 'summary_injected')
                seen.add(record.id);
        }
        return seen;
    }
    lastTextOf(sessionId: string | undefined): string {
        return this.stateOf(sessionId).lastText;
    }
    setLastText(sessionId: string | undefined, text: string): void {
        this.stateOf(sessionId).lastText = text;
    }
    lastQueryOf(sessionId: string | undefined): string {
        return this.stateOf(sessionId).lastQuery;
    }
    setLastQuery(sessionId: string | undefined, query: string): void {
        this.stateOf(sessionId).lastQuery = query;
    }
    clear(sessionId: string | undefined): void {
        const key = sessionId ?? '__unknown__';
        const store = this.stores.get(key);
        if (store !== undefined) {
            try {
                store.remove();
            }
            catch (error) { noteError("source/memory-inject/src/state.ts", error); }
            this.stores.delete(key);
        }
        this.sessions.delete(key);
        this.digestDone.delete(key);
    }
    flushAll(): void {
        for (const store of this.stores.values()) {
            try {
                store.flush();
            }
            catch (error) { noteError("source/memory-inject/src/state.ts", error); }
        }
    }
    dispose(): void {
        for (const store of this.stores.values()) {
            try {
                store.dispose();
            }
            catch (error) { noteError("source/memory-inject/src/state.ts", error); }
        }
        this.stores.clear();
        this.sessions.clear();
        this.digestDone.clear();
    }
    statusOf(sessionId: string | undefined, id: string): InjectEntryStatus | 'not_seen' {
        return this.stateOf(sessionId).entries.get(id)?.status ?? 'not_seen';
    }
    snapshot(sessionId: string): SessionInjectSnapshot {
        const state = this.sessions.get(sessionId);
        if (state === undefined) {
            return { sessionId, hintCount: 0, summaryCount: 0, contentCount: 0, lastText: '', lastQuery: '', entries: [] };
        }
        const entries = [...state.entries.entries()].map(([id, entry]) => ({ id, ...entry }));
        return {
            sessionId,
            hintCount: entries.filter((entry) => entry.status === 'hint_injected').length,
            summaryCount: entries.filter((entry) => entry.status === 'summary_injected').length,
            contentCount: entries.filter((entry) => entry.status === 'content_injected').length,
            lastText: state.lastText,
            lastQuery: state.lastQuery,
            entries,
        };
    }
    private trim(state: SessionState, sessionId: string | undefined): void {
        if (state.entries.size <= MAX_ENTRIES)
            return;
        const evicted: string[] = [];
        for (const key of state.entries.keys()) {
            state.entries.delete(key);
            evicted.push(key);
            if (state.entries.size <= MAX_ENTRIES)
                break;
        }
        if (evicted.length > 0)
            this.storeOf(sessionId)?.evict(evicted);
    }
}
