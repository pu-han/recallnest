import { tokenize } from '../scoring.ts';
export const DEFAULT_BM25_K1 = 1.2;
export const DEFAULT_BM25_B = 0.75;
export const DEFAULT_CONTENT_WEIGHT = 1;
export const DEFAULT_TAGS_WEIGHT = 1.5;
export type Bm25FieldText = string | readonly string[];
export interface Bm25DocInput {
    id: string;
    content: Bm25FieldText;
    tags?: Bm25FieldText;
}
export interface Bm25Options {
    k1?: number;
    b?: number;
    contentWeight?: number;
    tagsWeight?: number;
}
export interface ResolvedBm25Options {
    k1: number;
    b: number;
    contentWeight: number;
    tagsWeight: number;
}
export interface Bm25DocStats {
    id: string;
    length: number;
    termFreq: Map<string, number>;
}
export interface Bm25Index extends ResolvedBm25Options {
    n: number;
    df: Map<string, number>;
    avgLength: number;
    docs: Map<string, Bm25DocStats>;
}
export interface Bm25Hit {
    id: string;
    score: number;
}
function clamp(value: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, value));
}
function finiteOr(value: number | undefined, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function weightOr(value: number | undefined, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value))
        return fallback;
    return Math.max(0, value);
}
function resolveOptions(opts: Bm25Options = {}): ResolvedBm25Options {
    return {
        k1: Math.max(0, finiteOr(opts.k1, DEFAULT_BM25_K1)),
        b: clamp(finiteOr(opts.b, DEFAULT_BM25_B), 0, 1),
        contentWeight: weightOr(opts.contentWeight, DEFAULT_CONTENT_WEIGHT),
        tagsWeight: weightOr(opts.tagsWeight, DEFAULT_TAGS_WEIGHT),
    };
}
function fieldTokens(field: Bm25FieldText | undefined): string[] {
    if (typeof field === 'string')
        return tokenize(field);
    if (!Array.isArray(field))
        return [];
    const tokens: string[] = [];
    for (const token of field as readonly string[]) {
        if (typeof token === 'string' && token.length > 0)
            tokens.push(token);
    }
    return tokens;
}
export function buildBm25Docs(docs: readonly Bm25DocInput[], opts: Bm25Options = {}): Bm25Index {
    const resolved = resolveOptions(opts);
    const byId = new Map<string, Bm25DocStats>();
    for (const doc of docs ?? []) {
        if (doc === null || doc === undefined)
            continue;
        if (typeof doc.id !== 'string' || doc.id.length === 0)
            continue;
        const contentTokens = fieldTokens(doc.content);
        const tagsTokens = fieldTokens(doc.tags);
        const termFreq = new Map<string, number>();
        const accumulate = (tokens: readonly string[], fieldWeight: number): void => {
            if (!(fieldWeight > 0))
                return;
            for (const token of tokens)
                termFreq.set(token, (termFreq.get(token) ?? 0) + fieldWeight);
        };
        accumulate(contentTokens, resolved.contentWeight);
        accumulate(tagsTokens, resolved.tagsWeight);
        const length = resolved.contentWeight * contentTokens.length
            + resolved.tagsWeight * tagsTokens.length;
        byId.set(doc.id, { id: doc.id, length, termFreq });
    }
    const df = new Map<string, number>();
    let totalLength = 0;
    for (const doc of byId.values()) {
        totalLength += doc.length;
        for (const token of doc.termFreq.keys())
            df.set(token, (df.get(token) ?? 0) + 1);
    }
    return {
        n: byId.size,
        df,
        avgLength: byId.size > 0 ? totalLength / byId.size : 0,
        docs: byId,
        ...resolved,
    };
}
export function bm25Idf(df: number, n: number): number {
    if (!(n > 0) || !Number.isFinite(n))
        return 0;
    const freq = clamp(Number.isFinite(df) ? df : 0, 0, n);
    const idf = Math.log(1 + (n - freq + 0.5) / (freq + 0.5));
    return Number.isFinite(idf) ? Math.max(0, idf) : 0;
}
export function bm25Score(queryTokens: readonly string[], doc: Bm25DocStats | null | undefined, index: Bm25Index | null | undefined): number {
    if (doc === null || doc === undefined || index === null || index === undefined)
        return 0;
    if (!(index.n > 0))
        return 0;
    const seen = new Set<string>();
    let score = 0;
    for (const token of queryTokens ?? []) {
        if (typeof token !== 'string' || token.length === 0 || seen.has(token))
            continue;
        seen.add(token);
        const tf = doc.termFreq.get(token) ?? 0;
        if (!(tf > 0))
            continue;
        const idf = bm25Idf(index.df.get(token) ?? 0, index.n);
        if (!(idf > 0))
            continue;
        const lengthNorm = index.avgLength > 0 && Number.isFinite(doc.length)
            ? 1 - index.b + index.b * (doc.length / index.avgLength)
            : 1;
        const denominator = tf + index.k1 * lengthNorm;
        if (!(denominator > 0))
            continue;
        score += (idf * (tf * (index.k1 + 1))) / denominator;
    }
    return Number.isFinite(score) ? Math.max(0, score) : 0;
}
function compareIds(a: string, b: string): number {
    if (a < b)
        return -1;
    if (a > b)
        return 1;
    return 0;
}
export function rankByBm25(queryTokens: readonly string[], index: Bm25Index | null | undefined, limit?: number): Bm25Hit[] {
    if (index === null || index === undefined || !(index.n > 0))
        return [];
    const hits: Bm25Hit[] = [];
    for (const doc of index.docs.values()) {
        const score = bm25Score(queryTokens, doc, index);
        if (score > 0)
            hits.push({ id: doc.id, score });
    }
    hits.sort((a, b) => b.score - a.score || compareIds(a.id, b.id));
    const cap = limit === undefined
        ? hits.length
        : Math.max(0, Math.min(hits.length, Number.isFinite(limit) ? Math.floor(limit) : 0));
    return cap >= hits.length ? hits : hits.slice(0, cap);
}
