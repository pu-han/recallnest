import { clamp01, type MemoryRecord } from '../store.ts';
import { extractClaims, hasCriticalDetailConflict, textTokens, type ExtractedClaims } from './claims.ts';
export { alignedDetailConflict, extractClaims, hasAlignedCriticalDetailConflict, textTokens } from './claims.ts';
export type { AlignedDetailConflict, ExtractedClaims } from './claims.ts';
export const CONTRADICTION_HIGH = 0.6;
export const CONTRADICTION_MEDIUM = 0.3;
export const NUMERIC_WEIGHT = 0.6;
export const IDENTIFIER_WEIGHT = 0.4;
export const DETAIL_WEIGHT = 0.65;
export const CRITICAL_WEIGHT = 0.35;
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
