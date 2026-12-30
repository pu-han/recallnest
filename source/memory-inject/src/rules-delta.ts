import type { MemoryRecord } from 'dsh-memory';
import { latestSystemText, renderRulesDelta, ruleLine, seenRuleLines, type HistoryMessageView, } from './rules.ts';
import { sessionIdOf } from './inject.ts';
import type { RulesSettings } from '../../memory-local/src/kernel.ts';
export interface DerivedHistorySource {
    deriveMessages?(): unknown;
}
export interface RulesScopeSource {
    resolveReadScopes?(agent: unknown): unknown;
    listSync?(input: {
        scopes?: string[];
        kind?: string;
        limit?: number;
    }): MemoryRecord[];
}
const MAX_TRACKED_SESSIONS = 500;
export function derivedHistoryOf(agent: unknown): HistoryMessageView[] | undefined {
    try {
        const session = (agent as {
            session?: DerivedHistorySource;
        } | undefined)?.session;
        const derive = session?.deriveMessages;
        if (typeof derive !== 'function')
            return undefined;
        const history = derive.call(session);
        return Array.isArray(history) ? (history as HistoryMessageView[]) : undefined;
    }
    catch {
        return undefined;
    }
}
export interface RulesDeltaOutcome {
    text?: string;
    records: MemoryRecord[];
    changes: Array<{
        id: string;
        reason: 'new' | 'edited';
    }>;
    tokens?: number;
    injectedEntries?: Array<{
        id: string;
        updatedAt: number;
    }>;
}
export class RulesDeltaInjector {
    private readonly baselines = new Map<string, Map<string, string>>();
    maybeInject(agent: unknown, memory: RulesScopeSource, cfg: RulesSettings): string | undefined {
        return this.maybeInjectDetailed(agent, memory, cfg).text;
    }
    maybeInjectDetailed(agent: unknown, memory: RulesScopeSource, cfg: RulesSettings): RulesDeltaOutcome {
        const history = derivedHistoryOf(agent);
        if (history === undefined || latestSystemText(history) === undefined)
            return { records: [], changes: [] };
        let scopes: string[] = ['global'];
        try {
            const resolved = memory.resolveReadScopes?.(agent);
            if (Array.isArray(resolved) && resolved.length > 0)
                scopes = resolved as string[];
        }
        catch {
            scopes = ['global'];
        }
        let records: MemoryRecord[];
        try {
            records = memory.listSync?.({ scopes, kind: 'rule', limit: 100 }) ?? [];
        }
        catch {
            return { records: [], changes: [] };
        }
        const sessionId = sessionIdOf(agent);
        const seen = seenRuleLines(history);
        const baseline = (sessionId === undefined ? undefined : this.baselines.get(sessionId)) ?? seedBaseline(records, seen);
        const changes: Array<{
            id: string;
            reason: 'new' | 'edited';
        }> = [];
        const unseen = records.filter((record) => {
            const line = ruleLine(record);
            const before = baseline.get(record.id);
            const changed = before !== undefined ? before !== line : !seen.has(line);
            if (changed)
                changes.push({ id: record.id, reason: before !== undefined ? 'edited' : 'new' });
            return changed;
        });
        if (sessionId !== undefined)
            this.remember(sessionId, records);
        const rendered = renderRulesDelta(unseen, cfg);
        const text = rendered.text === '' ? undefined : rendered.text;
        return {
            ...(text !== undefined ? { text } : {}),
            records: unseen,
            changes,
            ...(text !== undefined ? { tokens: rendered.tokens } : {}),
            ...(text !== undefined ? { injectedEntries: rendered.stats.injectedEntries } : {}),
        };
    }
    private remember(sessionId: string, records: readonly MemoryRecord[]): void {
        const snapshot = new Map<string, string>();
        for (const record of records)
            snapshot.set(record.id, ruleLine(record));
        this.baselines.delete(sessionId);
        this.baselines.set(sessionId, snapshot);
        if (this.baselines.size > MAX_TRACKED_SESSIONS) {
            const oldest = this.baselines.keys().next();
            if (!oldest.done)
                this.baselines.delete(oldest.value);
        }
    }
}
function seedBaseline(records: readonly MemoryRecord[], seen: ReadonlySet<string>): Map<string, string> {
    const baseline = new Map<string, string>();
    for (const record of records) {
        const line = ruleLine(record);
        if (seen.has(line))
            baseline.set(record.id, line);
    }
    return baseline;
}
