import { clamp01, isTombstonedRecord, normalizeContent, type CognitiveFields, type CognitiveRecord, type MemoryRecord, type MemoryStore, } from '../store.ts';
import { MERGE_THRESHOLD } from './merge.ts';
export const CONFLICT_MIN_SIMILARITY = 0.75;
export const CONFLICT_MAX_SIMILARITY = MERGE_THRESHOLD;
export const CONFLICT_HIGH_SIMILARITY = 0.85;
export interface ConflictCandidate {
    record: MemoryRecord;
    similarity: number;
}
export interface ConflictFinding {
    id: string;
    similarity: number;
}
export interface ConflictOptions {
    min?: number;
    max?: number;
    limit?: number;
}
export interface ConflictAssessment {
    conflicted: boolean;
    findings: ConflictFinding[];
    marker: {
        conflictWith: string[];
        conflictConfidence: number;
    };
    severity: 'none' | 'low' | 'medium' | 'high';
}
export function inConflictBand(similarity: number, options: ConflictOptions = {}): boolean {
    const min = clamp01(options.min ?? CONFLICT_MIN_SIMILARITY);
    const max = clamp01(options.max ?? CONFLICT_MAX_SIMILARITY);
    const sim = clamp01(similarity);
    return sim >= min && sim < max;
}
export function assessConflicts(input: {
    content: string;
    candidates: Iterable<ConflictCandidate>;
    options?: ConflictOptions;
}): ConflictAssessment {
    const options = input.options ?? {};
    const min = clamp01(options.min ?? CONFLICT_MIN_SIMILARITY);
    const max = clamp01(options.max ?? CONFLICT_MAX_SIMILARITY);
    const limit = Math.max(0, Math.floor(options.limit ?? 5));
    const incoming = normalizeContent(input.content);
    const findings: ConflictFinding[] = [];
    for (const candidate of input.candidates) {
        if (candidate.record === undefined || isTombstonedRecord(candidate.record))
            continue;
        if (!Number.isFinite(candidate.similarity))
            continue;
        const similarity = clamp01(candidate.similarity);
        if (similarity < min || similarity >= max)
            continue;
        if (normalizeContent(candidate.record.content) === incoming)
            continue;
        findings.push({ id: candidate.record.id, similarity });
    }
    findings.sort((a, b) => b.similarity - a.similarity || a.id.localeCompare(b.id));
    const kept = findings.slice(0, limit);
    return {
        conflicted: kept.length > 0,
        findings: kept,
        marker: {
            conflictWith: kept.map((f) => f.id),
            conflictConfidence: kept.length > 0 ? kept[0]!.similarity : 0,
        },
        severity: kept.length === 0 ? 'none' : kept[0]!.similarity >= CONFLICT_HIGH_SIMILARITY ? 'high' : 'low',
    };
}
export function isConflicted(record: MemoryRecord): boolean {
    const ids = (record as CognitiveRecord).conflictWith;
    return Array.isArray(ids) && ids.length > 0;
}
export function markConflict<T extends MemoryRecord>(record: T, assessment: ConflictAssessment): T {
    const target = record as T & CognitiveRecord;
    if (!assessment.conflicted) {
        clearConflict(record);
        return record;
    }
    target.conflictWith = [...assessment.marker.conflictWith];
    target.conflictConfidence = clamp01(assessment.marker.conflictConfidence);
    return record;
}
export function clearConflict(record: MemoryRecord): void {
    const target = record as CognitiveRecord;
    delete target.conflictWith;
    delete target.conflictConfidence;
}
export function conflictFields(assessment: ConflictAssessment): CognitiveFields {
    if (!assessment.conflicted)
        return {};
    return {
        conflictWith: [...assessment.marker.conflictWith],
        conflictConfidence: clamp01(assessment.marker.conflictConfidence),
    };
}
export function applyConflictMarker(store: MemoryStore, id: string, assessment: ConflictAssessment): boolean {
    const located = store.scopeOf(id);
    if (located === undefined)
        return false;
    const next = { ...located.record } as CognitiveRecord;
    if (assessment.conflicted) {
        next.conflictWith = [...assessment.marker.conflictWith];
        next.conflictConfidence = clamp01(assessment.marker.conflictConfidence);
    }
    else {
        delete next.conflictWith;
        delete next.conflictConfidence;
    }
    located.store.insert(next);
    return true;
}
export { criticalDetails, hasCriticalDetailConflict } from './claims.ts';
export { canonicalIdentifier } from '../entity-normalize.ts';
