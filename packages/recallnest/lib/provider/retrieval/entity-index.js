import { contentHash } from './lexical-index.js';
import { ENTITY_NORMALIZATION_VERSION } from '../entity-normalize.js';

                     
                 
                       
 

                                    
                
                     
                             
 

                                      
         
                                            
 

/**
 * 每个 scope 一份的「实体 → 记录」倒排。
 *
 * 图扩展只需要 seed 的实体邻居，不需要全库两两建边；这里用 hash 对账，
 * 重启后只对变更过的记录重新抽取实体。
 */
export class EntityIndex {
                     byEntity = new Map                     ();
                     byId = new Map                   ();

    get size()         {
        return this.byId.size;
    }

    hashOf(record                   )         {
        return contentHash(`${ENTITY_NORMALIZATION_VERSION}\u0000${record.content ?? ''}`, record.tags);
    }

    restore(snapshot         )          {
        if (snapshot === null || typeof snapshot !== 'object')
            return false;
        const raw = snapshot                       ;
        if (raw.v !== 2 || !Array.isArray(raw.docs))
            return false;
        this.clear();
        for (const entry of raw.docs) {
            if (!Array.isArray(entry) || entry.length < 3)
                continue;
            const [id, hash, entities] = entry                              ;
            if (typeof id !== 'string' || id === '' || !Array.isArray(entities))
                continue;
            this.upsert(id, hash, entities);
        }
        return true;
    }

    snapshot()                      {
        const docs                              = [];
        for (const [id, doc] of this.byId)
            docs.push([id, doc.hash, [...doc.entities]]);
        return { v: 2, docs };
    }

    clear()       {
        this.byEntity.clear();
        this.byId.clear();
    }

    upsert(id        , hash        , entities                   )       {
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

    remove(id        )       {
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

    neighbors(entities                  , limit        )           {
        const seen = new Set        ();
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
    reconcile(records                             , extract                                                  )         {
        const seen = new Set        ();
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


//# sourceURL=source/memory-local/src/retrieval/entity-index.ts