export const DEFAULT_RRF_K = 60;
export interface RrfScoreOptions {
    k?: number;
    weight?: number;
}
function finiteOr(value: number | undefined, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function resolveWeight(weight: number | undefined): number {
    return Math.max(0, finiteOr(weight, 1));
}
function resolveK(k: number | undefined): number {
    return Math.max(0, finiteOr(k, DEFAULT_RRF_K));
}
export function rrfScore(rank: number, opts: RrfScoreOptions = {}): number {
    const k = resolveK(opts.k);
    const weight = resolveWeight(opts.weight);
    const normalizedRank = Number.isFinite(rank) ? Math.max(1, Math.round(rank)) : 1;
    const score = weight / (k + normalizedRank);
    return Number.isFinite(score) ? Math.max(0, score) : 0;
}
export interface NormalizeOptions {
    min?: number;
    max?: number;
}
export function normalizeScores(scores: readonly number[], opts: NormalizeOptions = {}): number[] {
    const values = Array.isArray(scores) ? scores : [];
    if (values.length === 0)
        return [];
    const finite = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const explicitMin = typeof opts.min === 'number' && Number.isFinite(opts.min) ? opts.min : undefined;
    const explicitMax = typeof opts.max === 'number' && Number.isFinite(opts.max) ? opts.max : undefined;
    const lo = explicitMin ?? (finite.length > 0 ? Math.min(...finite) : 0);
    const hi = explicitMax ?? (finite.length > 0 ? Math.max(...finite) : 0);
    const span = hi - lo;
    return values.map((value) => {
        if (typeof value !== 'number' || !Number.isFinite(value))
            return 0;
        if (!(span > 0))
            return value > 0 ? 1 : 0;
        const normalized = (value - lo) / span;
        return Math.min(1, Math.max(0, normalized));
    });
}
export interface RankedList {
    name: string;
    ids: readonly string[];
    weight?: number;
}
export interface FusionSource {
    name: string;
    rank: number;
    weight: number;
    score: number;
}
export interface FusedHit {
    id: string;
    score: number;
    sources: FusionSource[];
}
export interface RrfOptions {
    k?: number;
    weights?: readonly number[] | Record<string, number>;
    limit?: number;
}
function compareText(a: string, b: string): number {
    if (a < b)
        return -1;
    if (a > b)
        return 1;
    return 0;
}
function weightOf(list: RankedList, index: number, weights: RrfOptions['weights']): number {
    if (Array.isArray(weights)) {
        const value = (weights as readonly number[])[index];
        return value !== undefined ? resolveWeight(value) : resolveWeight(list.weight);
    }
    if (weights !== null && typeof weights === 'object') {
        const value = (weights as Record<string, number>)[list.name];
        return value !== undefined ? resolveWeight(value) : resolveWeight(list.weight);
    }
    return resolveWeight(list.weight);
}
export function reciprocalRankFusion(lists: readonly RankedList[], opts: RrfOptions = {}): FusedHit[] {
    const k = resolveK(opts.k);
    const usable = Array.isArray(lists) ? lists : [];
    const byId = new Map<string, FusedHit>();
    for (let listIndex = 0; listIndex < usable.length; listIndex++) {
        const list = usable[listIndex];
        if (list === null || list === undefined || typeof list !== 'object')
            continue;
        const name = typeof list.name === 'string' && list.name.length > 0
            ? list.name
            : `channel${listIndex + 1}`;
        const weight = weightOf(list, listIndex, opts.weights);
        const ids = Array.isArray(list.ids) ? list.ids : [];
        const seenInList = new Set<string>();
        for (let position = 0; position < ids.length; position++) {
            const id = ids[position];
            if (typeof id !== 'string' || id.length === 0 || seenInList.has(id))
                continue;
            seenInList.add(id);
            const rank = position + 1;
            const contribution = rrfScore(rank, { k, weight });
            const hit = byId.get(id);
            if (hit === undefined) {
                byId.set(id, {
                    id,
                    score: contribution,
                    sources: [{ name, rank, weight, score: contribution }],
                });
            }
            else {
                hit.score += contribution;
                hit.sources.push({ name, rank, weight, score: contribution });
            }
        }
    }
    const hits = [...byId.values()];
    for (const hit of hits)
        hit.sources.sort((a, b) => compareText(a.name, b.name) || a.rank - b.rank);
    hits.sort((a, b) => b.score - a.score
        || bestRank(a) - bestRank(b)
        || compareText(a.id, b.id));
    const limit = opts.limit === undefined
        ? hits.length
        : Math.max(0, Math.min(hits.length, Number.isFinite(opts.limit) ? Math.floor(opts.limit) : 0));
    return limit >= hits.length ? hits : hits.slice(0, limit);
}
function bestRank(hit: FusedHit): number {
    let best = Number.POSITIVE_INFINITY;
    for (const source of hit.sources)
        best = Math.min(best, source.rank);
    return best;
}
