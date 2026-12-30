import { contentHash } from './lexical-index.ts';
import { ENTITY_NORMALIZATION_VERSION } from '../entity-normalize.ts';

interface EntityDoc {
    hash: number;
    entities: string[];
}

export interface EntityRecordInput {
    id?: string;
    content?: string;
    tags?: readonly string[];
}

export interface EntityIndexSnapshot {
    v: 2;
    docs: Array<[string, number, string[]]>;
}

/**
 * 每个 scope 一份的「实体 → 记录」倒排。
 *
 * 图扩展只需要 seed 的实体邻居，不需要全库两两建边；这里用 hash 对账，
 * 重启后只对变更过的记录重新抽取实体。
 */
export class EntityIndex {
    private readonly byEntity = new Map<string, Set<string>>();
    private readonly byId = new Map<string, EntityDoc>();

    get size(): number {
        return this.byId.size;
    }

    hashOf(record: EntityRecordInput): number {
        return contentHash(`${ENTITY_NORMALIZATION_VERSION}\u0000${record.content ?? ''}`, record.tags);
    }

    restore(snapshot: unknown): boolean {
        if (snapshot === null || typeof snapshot !== 'object')
            return false;
        const raw = snapshot as EntityIndexSnapshot;
        if (raw.v !== 2 || !Array.isArray(raw.docs))
            return false;
        this.clear();
        for (const entry of raw.docs) {
            if (!Array.isArray(entry) || entry.length < 3)
                continue;
            const [id, hash, entities] = entry as [string, number, string[]];
            if (typeof id !== 'string' || id === '' || !Array.isArray(entities))
                continue;
            this.upsert(id, hash, entities);
        }
        return true;
    }

    snapshot(): EntityIndexSnapshot {
        const docs: EntityIndexSnapshot['docs'] = [];
        for (const [id, doc] of this.byId)
            docs.push([id, doc.hash, [...doc.entities]]);
        return { v: 2, docs };
    }

    clear(): void {
        this.byEntity.clear();
        this.byId.clear();
    }

    upsert(id: string, hash: number, entities: readonly string[]): void {
        this.remove(id);
        const unique = [...new Set(entities.filter((key) => typeof key === 'string' && key !== ''))];
        if (unique.length === 0)
            return;
        this.byId.set(id, { hash, entities: unique });
        for (const key of unique) {
            let ids = this.byEntity.get(key);
            if (ids === undefined) {
                ids = new Set();
                this.byEntity.set(key, ids);
            }
            ids.add(id);
        }
    }

    remove(id: string): void {
        const doc = this.byId.get(id);
        if (doc === undefined)
            return;
        this.byId.delete(id);
        for (const key of doc.entities) {
            const ids = this.byEntity.get(key);
            if (ids === undefined)
                continue;
            ids.delete(id);
            if (ids.size === 0)
                this.byEntity.delete(key);
        }
    }

    neighbors(entities: Iterable<string>, limit: number): string[] {
        const seen = new Set<string>();
        for (const key of entities) {
            for (const id of this.byEntity.get(key) ?? []) {
                seen.add(id);
                if (seen.size >= limit)
                    return [...seen];
            }
        }
        return [...seen];
    }

    /** 只对 hash 变化的记录重新抽取；extract 只在需要时调用。 */
    reconcile(records: Iterable<EntityRecordInput>, extract: (record: EntityRecordInput) => readonly string[]): number {
        const seen = new Set<string>();
        let changed = 0;
        for (const record of records) {
            if (record.id === undefined || record.id === '')
                continue;
            seen.add(record.id);
            const hash = this.hashOf(record);
            const existing = this.byId.get(record.id);
            if (existing !== undefined && existing.hash === hash)
                continue;
            this.upsert(record.id, hash, extract(record));
            changed += 1;
        }
        for (const id of [...this.byId.keys()]) {
            if (!seen.has(id)) {
                this.remove(id);
                changed += 1;
            }
        }
        return changed;
    }
}
