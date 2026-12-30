function clampString(value: unknown): string {
    return typeof value === 'string' ? value.trim() : '';
}
export interface EventGraphRecord {
    id?: string;
    content?: string;
    kind?: string;
    scope?: string;
    episodeId?: unknown;
    eventAt?: unknown;
    createdAt?: number;
    validFrom?: unknown;
    validUntil?: unknown;
    causes?: unknown;
    supersedes?: unknown;
    derivedFrom?: unknown;
    importance?: number;
    tags?: unknown;
    [key: string]: unknown;
}
export interface EventGraphFact {
    id: string;
    content: string;
    kind: string;
    scope?: string;
    episodeId?: string;
    eventAt?: number;
    recordedAt: number;
    validFrom?: number;
    validUntil?: number;
    causes: string[];
    importance?: number;
}
export interface EventGraphEpisode {
    id: string;
    factIds: string[];
    eventIds: string[];
    startAt: number;
    endAt: number;
}
export interface EventGraphCausalEdge {
    from: string;
    to: string;
}
export interface EventGraph {
    facts: EventGraphFact[];
    episodes: EventGraphEpisode[];
    causalEdges: EventGraphCausalEdge[];
}
function finiteNumber(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
export function buildEventGraph(records: readonly EventGraphRecord[]): EventGraph {
    const facts: EventGraphFact[] = [];
    for (const record of records) {
        const id = typeof record.id === 'string' ? record.id : '';
        if (id === '')
            continue;
        const causes = Array.isArray(record.causes) ? [...new Set(record.causes.filter((item): item is string => typeof item === 'string' && item !== ''))] : [];
        const supersedes = clampString(record.supersedes);
        if (supersedes !== '' && supersedes !== id && !causes.includes(supersedes))
            causes.push(supersedes);
        if (Array.isArray(record.derivedFrom)) {
            for (const item of record.derivedFrom) {
                if (typeof item === 'string' && item !== '' && item !== id && !causes.includes(item))
                    causes.push(item);
            }
        }
        const episodeIdRaw = clampString(record.episodeId);
        const eventAt = finiteNumber(record.eventAt);
        const validFrom = finiteNumber(record.validFrom);
        const validUntil = finiteNumber(record.validUntil);
        const recordedAt = finiteNumber(record.createdAt) ?? 0;
        const scopeLabel = typeof record.scope === 'string' && record.scope !== '' ? record.scope : 'scope';
        const episodeId = episodeIdRaw !== ''
            ? episodeIdRaw
            : `auto:${scopeLabel}:${recordedAt > 0 ? new Date(recordedAt).toISOString().slice(0, 10) : 'unknown'}`;
        facts.push({
            id,
            content: typeof record.content === 'string' ? record.content : '',
            kind: typeof record.kind === 'string' ? record.kind : 'note',
            scope: typeof record.scope === 'string' ? record.scope : undefined,
            episodeId,
            ...(eventAt !== undefined ? { eventAt } : {}),
            recordedAt,
            ...(validFrom !== undefined ? { validFrom } : {}),
            ...(validUntil !== undefined ? { validUntil } : {}),
            causes,
            ...(finiteNumber(record.importance) !== undefined ? { importance: finiteNumber(record.importance) } : {}),
        });
    }
    const episodes = new Map<string, EventGraphEpisode>();
    for (const fact of facts) {
        if (fact.episodeId === undefined)
            continue;
        const time = fact.eventAt ?? fact.validFrom ?? fact.recordedAt;
        const episode = episodes.get(fact.episodeId) ?? {
            id: fact.episodeId, factIds: [], eventIds: [], startAt: time, endAt: time,
        };
        episode.factIds.push(fact.id);
        if (fact.eventAt !== undefined)
            episode.eventIds.push(fact.id);
        episode.startAt = Math.min(episode.startAt, time);
        episode.endAt = Math.max(episode.endAt, time);
        episodes.set(fact.episodeId, episode);
    }
    const known = new Set(facts.map((fact) => fact.id));
    const causalEdges: EventGraphCausalEdge[] = [];
    for (const fact of facts) {
        for (const cause of fact.causes) {
            if (known.has(cause) && cause !== fact.id)
                causalEdges.push({ from: cause, to: fact.id });
        }
    }
    return {
        facts,
        episodes: [...episodes.values()].sort((a, b) => a.startAt - b.startAt || a.id.localeCompare(b.id)),
        causalEdges,
    };
}
export function subgraphOfEventGraph(facts: readonly EventGraphFact[]): EventGraph {
    const selected = [...facts];
    const ids = new Set(selected.map((fact) => fact.id));
    const episodes = new Map<string, EventGraphEpisode>();
    for (const fact of selected) {
        if (fact.episodeId === undefined)
            continue;
        const time = fact.eventAt ?? fact.validFrom ?? fact.recordedAt;
        const episode = episodes.get(fact.episodeId) ?? {
            id: fact.episodeId, factIds: [], eventIds: [], startAt: time, endAt: time,
        };
        episode.factIds.push(fact.id);
        if (fact.eventAt !== undefined)
            episode.eventIds.push(fact.id);
        episode.startAt = Math.min(episode.startAt, time);
        episode.endAt = Math.max(episode.endAt, time);
        episodes.set(fact.episodeId, episode);
    }
    const causalEdges: EventGraphCausalEdge[] = [];
    for (const fact of selected) {
        for (const cause of fact.causes) {
            if (ids.has(cause) && cause !== fact.id)
                causalEdges.push({ from: cause, to: fact.id });
        }
    }
    return {
        facts: selected,
        episodes: [...episodes.values()].sort((a, b) => a.startAt - b.startAt || a.id.localeCompare(b.id)),
        causalEdges,
    };
}
export function isTemporallyValid(fact: Pick<EventGraphFact, 'validFrom' | 'validUntil'>, at: number): boolean {
    if (fact.validFrom !== undefined && at < fact.validFrom)
        return false;
    if (fact.validUntil !== undefined && at >= fact.validUntil)
        return false;
    return true;
}
export function causalDescendants(graph: EventGraph, causeId: string, limit = 50): EventGraphFact[] {
    const byId = new Map(graph.facts.map((fact) => [fact.id, fact]));
    const children = new Map<string, string[]>();
    for (const edge of graph.causalEdges) {
        const list = children.get(edge.from) ?? [];
        list.push(edge.to);
        children.set(edge.from, list);
    }
    const seen = new Set<string>([causeId]);
    const queue = [causeId];
    const found: EventGraphFact[] = [];
    while (queue.length > 0 && found.length < limit) {
        const current = queue.shift()!;
        for (const next of children.get(current) ?? []) {
            if (seen.has(next))
                continue;
            seen.add(next);
            const fact = byId.get(next);
            if (fact !== undefined)
                found.push(fact);
            queue.push(next);
        }
    }
    return found;
}
export function queryEventTimeline(graph: EventGraph, query: {
    episodeId?: string;
    from?: number;
    to?: number;
    at?: number;
    causesOf?: string;
    limit?: number;
} = {}): EventGraphFact[] {
    const limit = Math.max(0, Math.min(500, Math.floor(Number.isFinite(query.limit) ? (query.limit as number) : 100)));
    return filterEventTimeline(graph, query, Math.max(1, query.limit ?? 50)).slice(0, limit);
}
function filterEventTimeline(graph: EventGraph, query: {
    episodeId?: string;
    from?: number;
    to?: number;
    at?: number;
    causesOf?: string;
    limit?: number;
}, causeLimit: number): EventGraphFact[] {
    let facts = graph.facts;
    if (query.causesOf !== undefined)
        facts = causalDescendants(graph, query.causesOf, causeLimit);
    if (query.episodeId !== undefined)
        facts = facts.filter((fact) => fact.episodeId === query.episodeId);
    if (query.at !== undefined)
        facts = facts.filter((fact) => isTemporallyValid(fact, query.at as number));
    if (query.from !== undefined || query.to !== undefined) {
        facts = facts.filter((fact) => {
            const time = fact.eventAt ?? fact.validFrom ?? fact.recordedAt;
            if (query.from !== undefined && time < query.from)
                return false;
            if (query.to !== undefined && time > query.to)
                return false;
            return true;
        });
    }
    return [...facts].sort((a, b) => (a.eventAt ?? a.validFrom ?? a.recordedAt) - (b.eventAt ?? b.validFrom ?? b.recordedAt) || a.id.localeCompare(b.id));
}
export interface EventTimelinePage {
    facts: EventGraphFact[];
    total: number;
    offset: number;
    limit: number;
    hasMore: boolean;
}
export function queryEventTimelinePage(graph: EventGraph, query: {
    episodeId?: string;
    from?: number;
    to?: number;
    at?: number;
    causesOf?: string;
    offset?: number;
    limit?: number;
} = {}): EventTimelinePage {
    const offset = Math.max(0, Math.floor(Number.isFinite(query.offset) ? (query.offset as number) : 0));
    const limit = Math.max(0, Math.min(500, Math.floor(Number.isFinite(query.limit) ? (query.limit as number) : 100)));
    const facts = filterEventTimeline(graph, query, Math.max(1, graph.facts.length));
    const page = facts.slice(offset, offset + limit);
    return {
        facts: page,
        total: facts.length,
        offset,
        limit,
        hasMore: offset + page.length < facts.length,
    };
}
