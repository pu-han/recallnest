import type { MemoryHit } from 'dsh-memory';
export interface ConflictResolution {
    kept: MemoryHit[];
    dropped: string[];
}
interface ConflictRecord {
    id: string;
    importance?: number;
    updatedAt?: number;
    conflictWith?: unknown;
}
function conflictIdsOf(record: ConflictRecord): string[] {
    if (!Array.isArray(record.conflictWith))
        return [];
    return record.conflictWith.filter((id): id is string => typeof id === 'string' && id !== '');
}
function compareConflict(a: ConflictRecord, b: ConflictRecord): number {
    const aImp = typeof a.importance === 'number' && Number.isFinite(a.importance) ? a.importance : 0;
    const bImp = typeof b.importance === 'number' && Number.isFinite(b.importance) ? b.importance : 0;
    if (aImp !== bImp)
        return aImp - bImp;
    const aAt = typeof a.updatedAt === 'number' && Number.isFinite(a.updatedAt) ? a.updatedAt : 0;
    const bAt = typeof b.updatedAt === 'number' && Number.isFinite(b.updatedAt) ? b.updatedAt : 0;
    if (aAt !== bAt)
        return aAt - bAt;
    return b.id.localeCompare(a.id);
}
export function resolveInjectionConflicts(hits: readonly MemoryHit[]): ConflictResolution {
    if (!Array.isArray(hits) || hits.length < 2)
        return { kept: [...(hits ?? [])], dropped: [] };
    const dropped = new Set<string>();
    const records: ConflictRecord[] = [];
    for (const hit of hits) {
        const rec = hit?.record as ConflictRecord | undefined;
        if (rec === undefined)
            continue;
        records.push({ id: rec.id, importance: rec.importance, updatedAt: rec.updatedAt, conflictWith: rec.conflictWith });
    }
    for (const record of records) {
        for (const otherId of conflictIdsOf(record)) {
            if (otherId === record.id)
                continue;
            const other = records.find((candidate) => candidate.id === otherId);
            if (other === undefined)
                continue;
            const winner = compareConflict(record, other) > 0 ? record.id : other.id;
            const loser = winner === record.id ? other.id : record.id;
            dropped.add(loser);
        }
    }
    const droppedList: string[] = [];
    const kept: MemoryHit[] = [];
    for (const hit of hits) {
        const id = hit?.record?.id;
        if (typeof id === 'string' && dropped.has(id)) {
            droppedList.push(id);
            continue;
        }
        kept.push(hit);
    }
    return { kept, dropped: droppedList };
}
