import { daysBetween, retrievability, stabilityOf, utilityScore, type StrengthRecord } from './retention.ts';
export interface RankWeights {
    retention: number;
    utility: number;
    importance: number;
    superseded: number;
}
export const DEFAULT_RANK_WEIGHTS: Readonly<RankWeights> = {
    retention: 0.5,
    utility: 0.3,
    importance: 0.4,
    superseded: 0.3,
};
export const DEFAULT_RANK_HALF_LIFE_DAYS = 30;
export interface RankCandidate extends StrengthRecord {
    id: string;
    relevance: number;
    superseded?: boolean;
}
export interface RankBreakdown {
    relevance: number;
    retention: number;
    retentionFactor: number;
    utility: number;
    utilityFactor: number;
    importance: number;
    importanceFactor: number;
    supersededFactor: number;
    score: number;
}
export interface RankOneOptions {
    now: number;
    weights?: Partial<RankWeights>;
    halfLifeDays?: number;
}
function clamp01(value: number): number {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
function resolveWeights(weights: Partial<RankWeights> | undefined): RankWeights {
    const pick = (key: keyof RankWeights): number => {
        const value = weights?.[key];
        const fallback = DEFAULT_RANK_WEIGHTS[key];
        const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
        return Math.min(1, Math.max(0, n));
    };
    return {
        retention: pick('retention'),
        utility: pick('utility'),
        importance: pick('importance'),
        superseded: pick('superseded'),
    };
}
function retentionOf(candidate: RankCandidate, now: number, halfLifeDays: number): number {
    const anchor = candidate.lastUsedAt ?? candidate.createdAt;
    if (typeof candidate.stability === 'number' && Number.isFinite(candidate.stability) && candidate.stability > 0) {
        return retrievability(daysBetween(anchor, now), candidate.stability);
    }
    const hasContentClues = candidate.content !== undefined || candidate.kind !== undefined || candidate.accessCount !== undefined;
    if (hasContentClues)
        return retrievability(daysBetween(anchor, now), stabilityOf(candidate));
    if (anchor === undefined)
        return 1;
    const ageDays = daysBetween(anchor, now);
    return Math.pow(0.5, ageDays / Math.max(0.001, halfLifeDays));
}
export function explainCandidate(candidate: RankCandidate, opts: RankOneOptions): RankBreakdown {
    const weights = resolveWeights(opts.weights);
    const now = Number.isFinite(opts.now) ? opts.now : 0;
    const halfLifeDays = typeof opts.halfLifeDays === 'number' && Number.isFinite(opts.halfLifeDays) && opts.halfLifeDays > 0
        ? opts.halfLifeDays
        : DEFAULT_RANK_HALF_LIFE_DAYS;
    const relevance = Math.max(0, Number.isFinite(candidate.relevance) ? candidate.relevance : 0);
    const retention = retentionOf(candidate, now, halfLifeDays);
    const utility = utilityScore(candidate, now);
    const importance = clamp01(typeof candidate.importance === 'number' ? candidate.importance : 0);
    const retentionFactor = 1 - weights.retention * (1 - retention);
    const utilityFactor = 1 + weights.utility * utility;
    const importanceFactor = 1 - weights.importance * (1 - importance);
    const supersededFactor = candidate.superseded ? weights.superseded : 1;
    const score = relevance * retentionFactor * utilityFactor * importanceFactor * supersededFactor;
    return {
        relevance,
        retention,
        retentionFactor,
        utility,
        utilityFactor,
        importance,
        importanceFactor,
        supersededFactor,
        score: Number.isFinite(score) ? score : 0,
    };
}
export interface RankOptions extends RankOneOptions {
    limit?: number;
}
export interface RankedCandidate<T extends RankCandidate> {
    candidate: T;
    score: number;
    breakdown: RankBreakdown;
}
export function rankCandidates<T extends RankCandidate>(candidates: readonly T[], opts: RankOptions): RankedCandidate<T>[] {
    const limit = opts.limit === undefined
        ? candidates.length
        : Math.max(0, Math.min(candidates.length, Math.floor(Number.isFinite(opts.limit) ? opts.limit : 0)));
    const ranked: RankedCandidate<T>[] = candidates.map((candidate) => {
        const breakdown = explainCandidate(candidate, opts);
        return { candidate, score: breakdown.score, breakdown };
    });
    ranked.sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id));
    return limit >= ranked.length ? ranked : ranked.slice(0, limit);
}
