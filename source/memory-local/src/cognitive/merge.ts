import { clamp01, generationOf, newId, normalizeContent, isTombstonedRecord, type CognitiveRecord, type MemoryRecord, type MemorySaveInput, } from '../store.ts';
export const MERGE_THRESHOLD = 0.92;
export interface IncomingMemory {
    content: string;
    tags?: string[];
    importance?: number;
    kind?: MemoryRecord['kind'];
    source?: MemoryRecord['source'];
    triggers?: string[];
    initial?: boolean;
}
export interface MergeRequest {
    incoming: IncomingMemory;
    existing: MemoryRecord;
    similarity: number;
    threshold?: number;
    mergedContent?: string;
    now?: number;
}
export type MergeAction = 'refresh' | 'merge' | 'keep';
export type MergeReason = 'identical-content' | 'semantic-duplicate' | 'below-threshold';
export interface MergePlan {
    action: MergeAction;
    reason: MergeReason;
    similarity: number;
    threshold: number;
    record?: CognitiveRecord;
    supersedes?: string;
    generation?: number;
    refreshId?: string;
    tags: string[];
    importance: number;
}
export function unionTags(...lists: Array<readonly string[] | undefined | null>): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const list of lists) {
        if (!Array.isArray(list))
            continue;
        for (const raw of list) {
            const tag = String(raw);
            if (tag === '' || seen.has(tag))
                continue;
            seen.add(tag);
            out.push(tag);
        }
    }
    return out;
}
function metaOf(record: MemoryRecord): {
    triggers?: string[];
    initial?: boolean;
} {
    const rec = record as MemoryRecord & {
        triggers?: unknown;
        initial?: unknown;
    };
    return {
        triggers: Array.isArray(rec.triggers) ? rec.triggers.map(String) : undefined,
        initial: rec.initial === true,
    };
}
export function planMerge(request: MergeRequest): MergePlan {
    const threshold = clamp01(request.threshold ?? MERGE_THRESHOLD);
    const similarity = clamp01(request.similarity);
    const now = request.now ?? Date.now();
    const incoming = request.incoming;
    const existing = request.existing;
    const tags = unionTags(existing.tags, incoming.tags);
    const importance = Math.max(clamp01(existing.importance), clamp01(incoming.importance ?? existing.importance));
    if (normalizeContent(incoming.content) === normalizeContent(existing.content)) {
        return {
            action: 'refresh',
            reason: 'identical-content',
            similarity,
            threshold,
            refreshId: existing.id,
            tags,
            importance,
        };
    }
    if (similarity < threshold) {
        return {
            action: 'keep',
            reason: 'below-threshold',
            similarity,
            threshold,
            tags,
            importance,
        };
    }
    const content = (request.mergedContent !== undefined ? request.mergedContent : incoming.content).trim();
    const oldMeta = metaOf(existing);
    const record: CognitiveRecord = {
        id: newId(),
        scope: existing.scope,
        kind: (incoming.kind ?? existing.kind) as MemoryRecord['kind'],
        content: content !== '' ? content : existing.content,
        tags,
        source: { ...existing.source, ...incoming.source },
        createdAt: now,
        updatedAt: now,
        lastAccessedAt: now,
        accessCount: 0,
        importance,
        supersedes: existing.id,
        generation: generationOf(existing) + 1,
    };
    const triggers = unionTags(oldMeta.triggers, incoming.triggers);
    if (triggers.length > 0)
        (record as CognitiveRecord & {
            triggers?: string[];
        }).triggers = triggers;
    if (oldMeta.initial === true || incoming.initial === true) {
        ;
        (record as CognitiveRecord & {
            initial?: boolean;
        }).initial = true;
    }
    if (existing.expiredAt !== undefined && existing.expiredAt > now)
        record.expiredAt = existing.expiredAt;
    return {
        action: 'merge',
        reason: 'semantic-duplicate',
        similarity,
        threshold,
        record,
        supersedes: existing.id,
        generation: record.generation,
        tags,
        importance,
    };
}
export function planMergeAgainst(request: Omit<MergeRequest, 'existing' | 'similarity'>, candidates: Iterable<{
    record: MemoryRecord;
    similarity: number;
}>): MergePlan | null {
    const threshold = clamp01(request.threshold ?? MERGE_THRESHOLD);
    let best: {
        record: MemoryRecord;
        similarity: number;
    } | undefined;
    for (const candidate of candidates) {
        if (candidate.record === undefined)
            continue;
        if (isTombstonedRecord(candidate.record))
            continue;
        if (!Number.isFinite(candidate.similarity))
            continue;
        if (candidate.similarity < threshold)
            continue;
        if (best === undefined || candidate.similarity > best.similarity)
            best = candidate;
    }
    if (best === undefined)
        return null;
    return planMerge({ ...request, existing: best.record, similarity: best.similarity, threshold });
}
export function planNearDuplicateMerge(keep: MemoryRecord, drop: MemoryRecord, similarity: number, options: {
    threshold?: number;
    mergedContent?: string;
    now?: number;
} = {}): MergePlan | null {
    if (keep.id === drop.id)
        return null;
    const threshold = clamp01(options.threshold ?? MERGE_THRESHOLD);
    const sim = clamp01(similarity);
    if (sim < threshold)
        return null;
    const previous = typeof keep.supersedes === 'string' && keep.supersedes !== '' ? keep.supersedes : undefined;
    if (previous !== undefined && previous !== drop.id)
        return null;
    const now = options.now ?? Date.now();
    const tags = unionTags(keep.tags, drop.tags);
    const importance = Math.max(clamp01(keep.importance), clamp01(drop.importance));
    const record: CognitiveRecord = {
        ...keep,
        tags,
        importance,
        supersedes: drop.id,
        generation: Math.max(generationOf(keep), generationOf(drop)) + 1,
        updatedAt: now,
        lastAccessedAt: now,
    };
    const mergedContent = options.mergedContent?.trim();
    if (mergedContent !== undefined && mergedContent !== '')
        record.content = mergedContent;
    delete record.dormantAt;
    delete record.conflictWith;
    delete record.conflictConfidence;
    return {
        action: 'merge',
        reason: 'semantic-duplicate',
        similarity: sim,
        threshold,
        record,
        supersedes: drop.id,
        generation: record.generation,
        tags,
        importance,
    };
}
export function mergePlanToSaveInput(plan: MergePlan): MemorySaveInput | null {
    if (plan.action !== 'merge' || plan.record === undefined)
        return null;
    const record = plan.record;
    const triggers = (record as CognitiveRecord & {
        triggers?: string[];
    }).triggers;
    return {
        scope: record.scope,
        kind: record.kind,
        content: record.content,
        tags: [...record.tags],
        source: record.source,
        importance: record.importance,
        supersedes: record.supersedes,
        generation: record.generation,
        ...(record.expiredAt !== undefined ? { expiredAt: record.expiredAt } : {}),
        ...(Array.isArray(triggers) ? { triggers: [...triggers] } : {}),
        ...((record as CognitiveRecord & {
            initial?: boolean;
        }).initial === true ? { initial: true } : {}),
    } as MemorySaveInput;
}
