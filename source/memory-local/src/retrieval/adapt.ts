import type { ScopeKind } from '../scope.ts';
import { tokenize } from '../scoring.ts';
export type QueryClass = 'short' | 'medium' | 'long';
export const SHORT_QUERY_TOKENS = 8;
export const LONG_QUERY_TOKENS = 24;
export interface QueryProfile {
    text: string;
    chars: number;
    words: number;
    tokens: number;
    uniqueTokens: number;
    class: QueryClass;
}
export function classifyQuery(tokens: number, shortTokens: number = SHORT_QUERY_TOKENS, longTokens: number = LONG_QUERY_TOKENS): QueryClass {
    if (!(tokens > 0))
        return 'short';
    if (tokens <= shortTokens)
        return 'short';
    if (tokens >= longTokens)
        return 'long';
    return 'medium';
}
export function profileQuery(text: string): QueryProfile {
    const tokens = tokenize(text);
    const words = text.trim().length === 0 ? 0 : text.trim().split(/\s+/).length;
    return {
        text,
        chars: [...text].length,
        words,
        tokens: tokens.length,
        uniqueTokens: new Set(tokens).size,
        class: classifyQuery(tokens.length),
    };
}
export const DEFAULT_SHORT_RELAX = 0.05;
export const DEFAULT_LONG_TIGHTEN = 0.1;
export const MIN_ADAPTIVE_THRESHOLD = 0.02;
export const MAX_ADAPTIVE_THRESHOLD = 0.9;
export interface AdaptiveThresholdOptions {
    base: number;
    relax?: number;
    tighten?: number;
    min?: number;
    max?: number;
    shortTokens?: number;
    longTokens?: number;
}
export function adaptiveThreshold(text: string, opts: AdaptiveThresholdOptions): number {
    const { tokens } = profileQuery(text);
    const short = opts.shortTokens ?? SHORT_QUERY_TOKENS;
    const long = opts.longTokens ?? LONG_QUERY_TOKENS;
    const relax = Math.max(0, opts.relax ?? DEFAULT_SHORT_RELAX);
    const tighten = Math.max(0, opts.tighten ?? DEFAULT_LONG_TIGHTEN);
    const min = opts.min ?? MIN_ADAPTIVE_THRESHOLD;
    const max = opts.max ?? MAX_ADAPTIVE_THRESHOLD;
    let delta: number;
    if (tokens <= short) {
        delta = -relax;
    }
    else if (tokens >= long || long <= short) {
        delta = tighten;
    }
    else {
        const ratio = (tokens - short) / (long - short);
        delta = -relax + ratio * (relax + tighten);
    }
    return Math.min(max, Math.max(min, opts.base + delta));
}
export function scopeThresholdBase(scope: string, opts: {
    globalThreshold?: number;
    projectThreshold?: number;
} = {}): number {
    return kindOfScope(scope) === 'global'
        ? (opts.globalThreshold ?? 0.12)
        : (opts.projectThreshold ?? 0.1);
}
export interface AdaptiveScopeThresholdOptions {
    globalThreshold?: number;
    projectThreshold?: number;
    relax?: number;
    tighten?: number;
    min?: number;
    max?: number;
    shortTokens?: number;
    longTokens?: number;
}
export function adaptiveScopeThreshold(text: string, scope: string, opts: AdaptiveScopeThresholdOptions = {}): number {
    const adaptive: AdaptiveThresholdOptions = { base: scopeThresholdBase(scope, opts) };
    if (opts.relax !== undefined)
        adaptive.relax = opts.relax;
    if (opts.tighten !== undefined)
        adaptive.tighten = opts.tighten;
    if (opts.min !== undefined)
        adaptive.min = opts.min;
    if (opts.max !== undefined)
        adaptive.max = opts.max;
    if (opts.shortTokens !== undefined)
        adaptive.shortTokens = opts.shortTokens;
    if (opts.longTokens !== undefined)
        adaptive.longTokens = opts.longTokens;
    return adaptiveThreshold(text, adaptive);
}
function kindOfScope(scope: string): ScopeKind {
    if (scope === 'global')
        return 'global';
    if (scope.startsWith('project:'))
        return 'project';
    if (scope.startsWith('session:'))
        return 'session';
    return 'custom';
}
export const DEFAULT_GLOBAL_THRESHOLD = 0.12;
export const DEFAULT_PROJECT_THRESHOLD = 0.1;
export interface ScopeCalibrationOptions {
    globalThreshold?: number;
    projectThreshold?: number;
    reference?: ScopeKind;
    scales?: Partial<Record<ScopeKind, number>>;
    offsets?: Partial<Record<ScopeKind, number>>;
}
export interface ScopeCalibration {
    readonly reference: ScopeKind;
    readonly globalThreshold: number;
    readonly projectThreshold: number;
    scale(scope: string): number;
    offset(scope: string): number;
    apply(score: number, scope: string): number;
}
export function createScopeCalibration(opts: ScopeCalibrationOptions = {}): ScopeCalibration {
    const globalThreshold = opts.globalThreshold ?? DEFAULT_GLOBAL_THRESHOLD;
    const projectThreshold = opts.projectThreshold ?? DEFAULT_PROJECT_THRESHOLD;
    const reference: ScopeKind = opts.reference ?? 'project';
    const thresholdOf = (kind: ScopeKind): number => (kind === 'global' ? globalThreshold : projectThreshold);
    const referenceThreshold = thresholdOf(reference);
    const derived: Record<ScopeKind, number> = {
        global: thresholdOf('global') > 0 ? referenceThreshold / thresholdOf('global') : 1,
        project: thresholdOf('project') > 0 ? referenceThreshold / thresholdOf('project') : 1,
        session: thresholdOf('session') > 0 ? referenceThreshold / thresholdOf('session') : 1,
        custom: thresholdOf('custom') > 0 ? referenceThreshold / thresholdOf('custom') : 1,
    };
    const offsets: Partial<Record<ScopeKind, number>> = opts.offsets ?? {};
    return {
        reference,
        globalThreshold,
        projectThreshold,
        scale: (scope) => opts.scales?.[kindOfScope(scope)] ?? derived[kindOfScope(scope)] ?? 1,
        offset: (scope) => offsets[kindOfScope(scope)] ?? 0,
        apply: (score, scope) => score * (opts.scales?.[kindOfScope(scope)] ?? derived[kindOfScope(scope)] ?? 1)
            + (offsets[kindOfScope(scope)] ?? 0),
    };
}
export const DEFAULT_SCOPE_CALIBRATION: ScopeCalibration = createScopeCalibration();
export function calibrateScore(score: number, scope: string, cal: ScopeCalibration = DEFAULT_SCOPE_CALIBRATION): number {
    return cal.apply(score, scope);
}
export function calibrateHits<T extends {
    score: number;
}>(hits: readonly T[], scopeOf: (hit: T) => string, cal: ScopeCalibration = DEFAULT_SCOPE_CALIBRATION): T[] {
    return hits.map((hit) => ({ ...hit, score: cal.apply(hit.score, scopeOf(hit)) }));
}
