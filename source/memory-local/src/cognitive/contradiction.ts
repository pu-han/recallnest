import { clamp01, normalizeContent, type MemoryRecord } from '../store.ts';
import { hasCriticalDetailConflict, canonicalIdentifier } from './conflict.ts';
export const CONTRADICTION_HIGH = 0.6;
export const CONTRADICTION_MEDIUM = 0.3;
export const NUMERIC_WEIGHT = 0.6;
export const IDENTIFIER_WEIGHT = 0.4;
export const DETAIL_WEIGHT = 0.65;
export const CRITICAL_WEIGHT = 0.35;
const STOP_WORDS = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have', 'has',
    'not', 'but', 'you', 'your', 'can', 'will', 'all', 'any', 'our', 'out', 'use', 'only',
]);
const BYTE_UNITS: Record<string, number> = {
    b: 1, kb: 1000, mb: 1000 ** 2, gb: 1000 ** 3, tb: 1000 ** 4,
    kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4,
};
export interface ExtractedClaims {
    numbers: number[];
    paths: string[];
    identifiers: string[];
}
export interface NumericDifferenceDetail {
    left: number;
    right: number | null;
    rate: number;
}
export interface ClaimComparison {
    left: ExtractedClaims;
    right: ExtractedClaims;
    numericRate: number;
    identifierRate: number;
    numericDiffs: NumericDifferenceDetail[];
    identifiersMissing: string[];
    identifiersExtra: string[];
    pathsMissing: string[];
    pathsExtra: string[];
    details: string[];
    differs: boolean;
}
export interface ContradictionAssessment {
    confidence: number;
    level: 'low' | 'medium' | 'high';
    similarity: number;
    signals: {
        numeric: number;
        identifier: number;
        detail: number;
        criticalDetailConflict: boolean;
    };
    comparison: ClaimComparison;
}
export function extractClaims(content: string): ExtractedClaims {
    const numbers: number[] = [];
    const seenNumbers = new Set<number>();
    for (const m of content.matchAll(/-?\d+(?:[.,]\d+)*/g)) {
        const value = Number(m[0].replace(/,/g, ''));
        if (!Number.isFinite(value) || seenNumbers.has(value))
            continue;
        seenNumbers.add(value);
        numbers.push(value);
    }
    const paths: string[] = [];
    const seenPaths = new Set<string>();
    for (const m of content.matchAll(/(?:\/[\w.\-]+){2,}|https?:\/\/\S+|[A-Za-z]:\\[^\s]+/g)) {
        if (seenPaths.has(m[0]))
            continue;
        seenPaths.add(m[0]);
        paths.push(m[0]);
    }
    const identifiers: string[] = [];
    const seenIds = new Set<string>();
    for (const m of content.toLowerCase().matchAll(/[a-z][a-z0-9_+.\-]{2,}/g)) {
        const token = canonicalIdentifier(m[0]);
        if (STOP_WORDS.has(token) || seenIds.has(token))
            continue;
        seenIds.add(token);
        identifiers.push(token);
    }
    return { numbers, paths, identifiers };
}
function pairNumbers(left: number[], right: number[]): NumericDifferenceDetail[] {
    const a = [...left].sort((x, y) => x - y);
    const b = [...right].sort((x, y) => x - y);
    const out: NumericDifferenceDetail[] = [];
    const size = Math.max(a.length, b.length);
    for (let i = 0; i < size; i++) {
        const x = a[i];
        const y = b[i];
        if (x === undefined) {
            out.push({ left: NaN, right: y!, rate: 1 });
            continue;
        }
        if (y === undefined) {
            out.push({ left: x, right: null, rate: 1 });
            continue;
        }
        if (x === y) {
            out.push({ left: x, right: y, rate: 0 });
            continue;
        }
        const max = Math.max(Math.abs(x), Math.abs(y));
        out.push({ left: x, right: y, rate: max === 0 ? 1 : Math.abs(x - y) / max });
    }
    return out;
}
export function numericDifferenceRate(left: number[], right: number[]): number {
    if (left.length === 0 && right.length === 0)
        return 0;
    const diffs = pairNumbers(left, right);
    if (diffs.length === 0)
        return 0;
    let sum = 0;
    for (const diff of diffs)
        sum += diff.rate === 0 ? 0 : 0.5 + 0.5 * diff.rate;
    return clamp01(sum / diffs.length);
}
export function identifierDifferenceRate(left: readonly string[], right: readonly string[]): number {
    const a = new Set(left);
    const b = new Set(right);
    const union = new Set([...a, ...b]);
    if (union.size === 0)
        return 0;
    let differ = 0;
    for (const token of union)
        if (!a.has(token) || !b.has(token))
            differ++;
    return clamp01(differ / union.size);
}
function onlyIn(source: readonly string[], other: ReadonlySet<string>): string[] {
    return source.filter((token) => !other.has(token));
}
function formatRate(rate: number): string {
    if (rate <= 0)
        return '0%';
    if (rate < 0.001)
        return '<0.1%';
    return `${(rate * 100).toFixed(1)}%`;
}
function formatNumber(value: number): string {
    if (!Number.isFinite(value))
        return '?';
    if (Number.isInteger(value))
        return String(value);
    return String(Number(value.toFixed(4)));
}
export function compareClaims(leftContent: string, rightContent: string): ClaimComparison {
    const left = extractClaims(leftContent);
    const right = extractClaims(rightContent);
    const numericDiffs = pairNumbers(left.numbers, right.numbers);
    const numericRate = numericDifferenceRate(left.numbers, right.numbers);
    const leftIds = new Set([...left.identifiers, ...left.paths]);
    const rightIds = new Set([...right.identifiers, ...right.paths]);
    const leftIdList = [...left.identifiers, ...left.paths];
    const rightIdList = [...right.identifiers, ...right.paths];
    const identifiersMissing = onlyIn(leftIdList, rightIds);
    const identifiersExtra = onlyIn(rightIdList, leftIds);
    const pathsMissing = onlyIn(left.paths, new Set(right.paths));
    const pathsExtra = onlyIn(right.paths, new Set(left.paths));
    const identifierRate = identifierDifferenceRate(leftIdList, rightIdList);
    const details: string[] = [];
    for (const diff of numericDiffs) {
        if (diff.rate === 0)
            continue;
        if (diff.right === null)
            details.push(`数值 ${formatNumber(diff.left)} 在新陈述中缺失`);
        else if (!Number.isFinite(diff.left))
            details.push(`新增数值 ${formatNumber(diff.right)}`);
        else
            details.push(`数值 ${formatNumber(diff.left)} → ${formatNumber(diff.right)}（差异率 ${formatRate(diff.rate)}）`);
    }
    if (identifiersMissing.length > 0)
        details.push(`标识符/路径缺失: ${identifiersMissing.join(', ')}`);
    if (identifiersExtra.length > 0)
        details.push(`标识符/路径新增: ${identifiersExtra.join(', ')}`);
    const differs = numericRate > 0 || identifierRate > 0;
    return {
        left,
        right,
        numericRate,
        identifierRate,
        numericDiffs,
        identifiersMissing,
        identifiersExtra,
        pathsMissing,
        pathsExtra,
        details,
        differs,
    };
}
export function contradictionLevel(confidence: number): 'low' | 'medium' | 'high' {
    const value = clamp01(confidence);
    if (value >= CONTRADICTION_HIGH)
        return 'high';
    if (value >= CONTRADICTION_MEDIUM)
        return 'medium';
    return 'low';
}
export function textTokens(text: string): string[] {
    const normalized = normalizeContent(text);
    const tokens = new Set<string>();
    for (const m of normalized.matchAll(/[a-z0-9_.\-/]+/g))
        tokens.add(m[0]);
    const cjk = normalized.replace(/[^\u3400-\u9fff]/g, '');
    if (cjk.length === 1)
        tokens.add(cjk);
    for (let i = 0; i + 1 < cjk.length; i++)
        tokens.add(cjk.slice(i, i + 2));
    return [...tokens];
}
export function lexicalSimilarity(a: string, b: string): number {
    const left = new Set(textTokens(a));
    const right = new Set(textTokens(b));
    if (left.size === 0 || right.size === 0)
        return 0;
    let inter = 0;
    for (const token of left)
        if (right.has(token))
            inter++;
    const union = left.size + right.size - inter;
    return union === 0 ? 0 : clamp01(inter / union);
}
export interface ContradictionOptions {
    similarity?: number;
}
export function assessContradiction(leftContent: string, rightContent: string, options: ContradictionOptions = {}): ContradictionAssessment {
    const similarity = options.similarity !== undefined && Number.isFinite(options.similarity)
        ? clamp01(options.similarity)
        : lexicalSimilarity(leftContent, rightContent);
    const comparison = compareClaims(leftContent, rightContent);
    const detail = clamp01(NUMERIC_WEIGHT * comparison.numericRate + IDENTIFIER_WEIGHT * comparison.identifierRate);
    const criticalDetailConflict = hasCriticalDetailConflict(leftContent, rightContent);
    const confidence = clamp01(similarity * (DETAIL_WEIGHT * detail + CRITICAL_WEIGHT * (criticalDetailConflict ? 1 : 0)));
    return {
        confidence,
        level: contradictionLevel(confidence),
        similarity,
        signals: {
            numeric: comparison.numericRate,
            identifier: comparison.identifierRate,
            detail,
            criticalDetailConflict,
        },
        comparison,
    };
}
export function assessRecordContradiction(a: MemoryRecord, b: MemoryRecord, options: ContradictionOptions = {}): ContradictionAssessment {
    return assessContradiction(a.content, b.content, options);
}

export interface AlignedDetailConflict {
    conflicted: boolean;
    numeric: boolean;
    path: boolean;
    identifier: boolean;
    similarity: number;
}

interface AlignedDetailToken {
    kind: 'num' | 'path' | 'id';
    value: string;
}

function splitClaimSentences(content: string): string[] {
    return content
        .split(/[\n。！？；;!?]+/u)
        .map((part) => part.trim())
        .filter((part) => part !== '');
}

function scanAlignedDetails(sentence: string): {
    frame: string;
    tokens: AlignedDetailToken[];
} {
    const pattern = /(https?:\/\/[^\s]+)|((?:\/[\w.\-]+){2,})|([A-Za-z]:\\[^\s]+)|(-?\d+(?:[.,]\d+)*)|([A-Za-z][a-z0-9_+.\-]{2,})/g;
    const tokens: AlignedDetailToken[] = [];
    let frame = '';
    let last = 0;
    for (const match of sentence.matchAll(pattern)) {
        const index = match.index ?? 0;
        if (index < last)
            continue;
        const raw = match[0];
        let kind: AlignedDetailToken['kind'];
        let value: string;
        let consumed = raw.length;
        if (match[1] !== undefined || match[2] !== undefined || match[3] !== undefined) {
            kind = 'path';
            value = raw;
        }
        else if (match[4] !== undefined) {
            kind = 'num';
            value = raw.replace(/,/g, '');
            const unitMatch = /^\s*(TiB|GiB|MiB|KiB|TB|GB|MB|KB|B)\b/i.exec(sentence.slice(index + raw.length));
            if (unitMatch !== null) {
                const unit = BYTE_UNITS[unitMatch[1]!.toLowerCase()];
                const numeric = Number(value);
                if (unit !== undefined && Number.isFinite(numeric)) {
                    value = `bytes:${Math.round(numeric * unit)}`;
                    consumed += unitMatch[0].length;
                }
            }
        }
        else {
            const id = raw.toLowerCase();
            if (STOP_WORDS.has(id)) {
                frame += sentence.slice(last, index) + raw;
                last = index + raw.length;
                continue;
            }
            kind = 'id';
            value = id;
        }
        frame += sentence.slice(last, index) + `<${kind}>`;
        tokens.push({ kind, value });
        last = index + consumed;
    }
    frame += sentence.slice(last);
    return { frame, tokens };
}

function frameJaccard(left: string, right: string): number {
    const a = new Set(textTokens(left));
    const b = new Set(textTokens(right));
    if (a.size === 0 || b.size === 0)
        return 0;
    let common = 0;
    for (const token of a)
        if (b.has(token))
            common++;
    return clamp01(common / (a.size + b.size - common));
}

/** 只比较同一句式里同位置的关键细节；互补记录里多出来的字段不算冲突。 */
export function alignedDetailConflict(leftContent: string, rightContent: string, options: {
    frameSimilarity?: number;
} = {}): AlignedDetailConflict {
    const threshold = clamp01(options.frameSimilarity ?? 0.6);
    const leftSentences = splitClaimSentences(leftContent);
    const rightSentences = splitClaimSentences(rightContent);
    const out: AlignedDetailConflict = { conflicted: false, numeric: false, path: false, identifier: false, similarity: 0 };
    for (const leftSentence of leftSentences) {
        const left = scanAlignedDetails(leftSentence);
        if (left.tokens.length === 0)
            continue;
        for (const rightSentence of rightSentences) {
            const right = scanAlignedDetails(rightSentence);
            if (right.tokens.length !== left.tokens.length)
                continue;
            const similarity = frameJaccard(left.frame, right.frame);
            if (similarity < threshold)
                continue;
            let differs = false;
            for (let index = 0; index < left.tokens.length; index++) {
                const a = left.tokens[index]!;
                const b = right.tokens[index]!;
                if (a.kind === b.kind && a.value === b.value)
                    continue;
                differs = true;
                if (a.kind === 'num' || b.kind === 'num')
                    out.numeric = true;
                if (a.kind === 'path' || b.kind === 'path')
                    out.path = true;
                if (a.kind === 'id' || b.kind === 'id')
                    out.identifier = true;
            }
            if (!differs)
                continue;
            out.conflicted = true;
            if (similarity > out.similarity)
                out.similarity = similarity;
        }
    }
    out.similarity = Number(out.similarity.toFixed(4));
    return out;
}

export function hasAlignedCriticalDetailConflict(leftContent: string, rightContent: string): boolean {
    return alignedDetailConflict(leftContent, rightContent).conflicted;
}
