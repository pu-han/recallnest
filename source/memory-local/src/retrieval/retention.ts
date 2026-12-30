import { difficultyDelta, parseMemoryType, stabilityMultiplier, type MemoryType } from '../cognitive/memory-type.ts';
export const RETENTION_SCALE = 9;
export const MIN_STABILITY_DAYS = 0.1;
export const MAX_STABILITY_DAYS = 36500;
export const DEFAULT_KIND = 'fact';
export const KIND_STABILITY_DAYS: Readonly<Record<string, number>> = {
    preference: 8,
    rule: 8,
    decision: 4,
    procedure: 5,
    fact: 3,
    note: 1.5,
    state: 0.5,
};
export const FALLBACK_STABILITY_DAYS = KIND_STABILITY_DAYS[DEFAULT_KIND]!;
export const LENGTH_STABILITY_SCALE = 200;
export const LENGTH_STABILITY_GAIN = 0.12;
export const KIND_DIFFICULTY: Readonly<Record<string, number>> = {
    rule: 0.25,
    preference: 0.3,
    fact: 0.35,
    decision: 0.45,
    procedure: 0.5,
    note: 0.55,
    state: 0.75,
};
export const FALLBACK_DIFFICULTY = KIND_DIFFICULTY[DEFAULT_KIND]!;
export const LENGTH_DIFFICULTY_SCALE = 300;
export const LENGTH_DIFFICULTY_MAX = 0.2;
export type RecallQuality = 1 | 2 | 3 | 4;
export const DEFAULT_QUALITY: RecallQuality = 3;
export const GROWTH_FACTOR = 1.2;
export const GROWTH_POWER = 0.1544;
export const SPACING_EXP = 1.0651;
export const MAX_GROWTH = 3;
export const LAPSE_MULTIPLIER = 0.3;
export const QUALITY_EASE: Readonly<Record<RecallQuality, number>> = { 1: 0, 2: 0.5, 3: 1, 4: 1.4 };
export const QUALITY_REWARD: Readonly<Record<RecallQuality, number>> = { 1: 0, 2: 0.35, 3: 0.75, 4: 1 };
export const QUALITY_DIFFICULTY_DELTA: Readonly<Record<RecallQuality, number>> = {
    1: 0.15,
    2: 0.05,
    3: -0.03,
    4: -0.12,
};
export const UTILITY_ALPHA = 0.25;
export const UTILITY_HALF_LIFE_DAYS = 30;
export const USE_COUNT_HALF = 2;
export const UTILITY_UPLIFT_WEIGHT = 0.3;
export const IMPORTANCE_FLOOR = 0.5;
const DAY_MS = 86400000;
function finiteOr(value: number | undefined, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function clamp01(value: number): number {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
function charCount(text: string): number {
    return typeof text === 'string' ? [...text].length : 0;
}
export function daysBetween(from: number | undefined, now: number): number {
    const a = finiteOr(from, now);
    const elapsed = finiteOr(now, a) - a;
    return elapsed > 0 ? elapsed / DAY_MS : 0;
}
export function initialStability(content: string, kind: string = DEFAULT_KIND, type?: MemoryType): number {
    const prior = KIND_STABILITY_DAYS[kind] ?? FALLBACK_STABILITY_DAYS;
    const chars = charCount(content);
    const lengthPenalty = 1 + LENGTH_STABILITY_GAIN * Math.log2(1 + chars / LENGTH_STABILITY_SCALE);
    const typed = type === undefined ? prior : prior * stabilityMultiplier(type);
    return Math.min(MAX_STABILITY_DAYS, Math.max(MIN_STABILITY_DAYS, typed / lengthPenalty));
}
export function initialDifficulty(content: string, kind: string = DEFAULT_KIND, type?: MemoryType): number {
    const prior = KIND_DIFFICULTY[kind] ?? FALLBACK_DIFFICULTY;
    const chars = charCount(content);
    const lengthTerm = LENGTH_DIFFICULTY_MAX * (1 - Math.exp(-chars / LENGTH_DIFFICULTY_SCALE));
    return clamp01(prior + lengthTerm + (type === undefined ? 0 : difficultyDelta(type)));
}
export function retrievability(elapsedDays: number, stability: number): number {
    const t = elapsedDays === Number.POSITIVE_INFINITY
        ? Number.POSITIVE_INFINITY
        : Math.max(0, finiteOr(elapsedDays, 0));
    const s = Math.min(MAX_STABILITY_DAYS, Math.max(MIN_STABILITY_DAYS, finiteOr(stability, FALLBACK_STABILITY_DAYS)));
    return 1 / (1 + t / (RETENTION_SCALE * s));
}
export interface StrengthFields {
    stability?: number;
    difficulty?: number;
    utility?: number;
    useCount?: number;
    lastUsedAt?: number;
}
export interface StrengthRecord extends StrengthFields {
    content?: string;
    kind?: string;
    memoryType?: string;
    importance?: number;
    accessCount?: number;
    createdAt?: number;
    updatedAt?: number;
}
export const ACCESS_STABILITY_GAIN = 0.5;
export function stabilityOf(record: StrengthRecord): number {
    const explicit = record.stability;
    if (typeof explicit === 'number' && Number.isFinite(explicit) && explicit > 0) {
        return Math.min(MAX_STABILITY_DAYS, Math.max(MIN_STABILITY_DAYS, explicit));
    }
    const base = initialStability(record.content ?? '', record.kind ?? DEFAULT_KIND, parseMemoryType(record.memoryType));
    const uses = Math.max(0, finiteOr(record.accessCount, 0));
    const grown = base * (1 + ACCESS_STABILITY_GAIN * Math.log1p(uses));
    const difficulty = record.difficulty;
    const penalty = difficulty === undefined ? 1 : 1 - 0.5 * clamp01(difficulty);
    return Math.min(MAX_STABILITY_DAYS, Math.max(MIN_STABILITY_DAYS, grown * penalty));
}
export function retrievabilityOf(record: StrengthRecord, now: number): number {
    const anchor = record.lastUsedAt ?? record.createdAt;
    return retrievability(daysBetween(anchor, now), stabilityOf(record));
}
export function utilityScore(record: StrengthRecord, now: number): number {
    const u = clamp01(finiteOr(record.utility, 0));
    if (u <= 0)
        return 0;
    const uses = Math.max(0, finiteOr(record.useCount, 0));
    const confidence = 1 - Math.pow(0.5, uses / USE_COUNT_HALF);
    const decay = Math.pow(0.5, daysBetween(record.lastUsedAt ?? record.createdAt, now) / UTILITY_HALF_LIFE_DAYS);
    return clamp01(u * confidence * decay);
}
export function utilityUplift(record: StrengthRecord, now: number, weight: number = UTILITY_UPLIFT_WEIGHT): number {
    return 1 + Math.max(0, finiteOr(weight, 0)) * utilityScore(record, now);
}
export function importanceFactor(importance: number | undefined): number {
    return IMPORTANCE_FLOOR + (1 - IMPORTANCE_FLOOR) * clamp01(finiteOr(importance, 0));
}
export interface StrengthUpdateResult {
    stability: number;
    difficulty: number;
    utility: number;
    useCount: number;
    lastUsedAt: number;
}
export function normalizeQuality(quality: number | undefined): RecallQuality {
    if (typeof quality !== 'number' || !Number.isFinite(quality))
        return DEFAULT_QUALITY;
    const rounded = Math.round(quality);
    if (rounded <= 1)
        return 1;
    if (rounded === 2)
        return 2;
    if (rounded === 3)
        return 3;
    return 4;
}
export function updateAfterUse(state: StrengthFields, quality: number | undefined, now: number): StrengthUpdateResult {
    const q = normalizeQuality(quality);
    const stability = Math.min(MAX_STABILITY_DAYS, Math.max(MIN_STABILITY_DAYS, finiteOr(state.stability, FALLBACK_STABILITY_DAYS)));
    const difficulty = clamp01(finiteOr(state.difficulty, FALLBACK_DIFFICULTY));
    const elapsed = daysBetween(state.lastUsedAt, now);
    const retention = retrievability(elapsed, stability);
    const previousUtility = clamp01(finiteOr(state.utility, 0));
    const previousUses = Math.max(0, finiteOr(state.useCount, 0));
    let nextStability: number;
    if (q === 1) {
        nextStability = stability * LAPSE_MULTIPLIER;
    }
    else {
        const difficulty10 = 1 + 9 * difficulty;
        const growth = GROWTH_FACTOR
            * (11 - difficulty10)
            * Math.pow(stability, -GROWTH_POWER)
            * (Math.exp(SPACING_EXP * (1 - retention)) - 1)
            * QUALITY_EASE[q];
        nextStability = stability * (1 + Math.min(MAX_GROWTH, Math.max(0, growth)));
    }
    const utility = (1 - UTILITY_ALPHA) * previousUtility + UTILITY_ALPHA * QUALITY_REWARD[q];
    const useCount = q === 1 ? previousUses : previousUses + 1;
    const anchor = typeof now === 'number' && Number.isFinite(now) ? now : finiteOr(state.lastUsedAt, 0);
    return {
        stability: Math.min(MAX_STABILITY_DAYS, Math.max(MIN_STABILITY_DAYS, nextStability)),
        difficulty: clamp01(difficulty + QUALITY_DIFFICULTY_DELTA[q]),
        utility: clamp01(utility),
        useCount,
        lastUsedAt: anchor,
    };
}
export function initialStrength(content: string, kind: string, createdAt: number = Date.now()): StrengthUpdateResult {
    return {
        stability: initialStability(content, kind),
        difficulty: initialDifficulty(content, kind),
        utility: 0,
        useCount: 0,
        lastUsedAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    };
}
export interface StrengthBreakdown {
    retention: number;
    utility: number;
    utilityUplift: number;
    importance: number;
    stability: number;
    score: number;
}
export function strengthBreakdown(record: StrengthRecord, now: number, opts: {
    utilityWeight?: number;
} = {}): StrengthBreakdown {
    const retention = retrievabilityOf(record, now);
    const utility = utilityScore(record, now);
    const uplift = 1 + Math.max(0, finiteOr(opts.utilityWeight, UTILITY_UPLIFT_WEIGHT)) * utility;
    const importance = importanceFactor(record.importance);
    return {
        retention,
        utility,
        utilityUplift: uplift,
        importance,
        stability: stabilityOf(record),
        score: retention * uplift * importance,
    };
}
export function recordStrength(record: StrengthRecord, now: number, opts: {
    utilityWeight?: number;
} = {}): number {
    return strengthBreakdown(record, now, opts).score;
}
