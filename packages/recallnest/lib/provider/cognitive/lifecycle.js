import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { dirname } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { contentHash, isDormantRecord, isQuarantinedRecord, isTombstonedRecord,                                                            MemoryStore, } from '../store.js';
const DAY_MS = 86400000;
export const DORMANT_AFTER_DAYS = 30;
export const DORMANT_MAX_IMPORTANCE = 0.3;
export const TOMBSTONE_RETENTION_DAYS = 30;
export const SNAPSHOT_SCHEMA = 1;
export function shouldSkipRecord(record              , options   
                             
                                
  = {})          {
    if (options.includeTombstoned !== true && isTombstonedRecord(record))
        return true;
    if (options.includeDormant !== true && isDormantRecord(record))
        return true;
    return false;
}
                                                                                                                
                                    
                             
                                
                             
                                 
                                
                 
 
export function recordInvisibility(record              , options                    = {})                                 {
    const now = options.now ?? Date.now();
    if (options.includeQuarantined !== true && isQuarantinedRecord(record))
        return 'quarantined';
    if (options.includeCandidates !== true && (record                    
                            
     ).candidate === true)
        return 'candidate';
    if (options.includeTombstoned !== true && isTombstonedRecord(record))
        return 'tombstoned';
    if (options.includeDormant !== true && isDormantRecord(record))
        return 'dormant';
    if (options.includeExpired === true)
        return undefined;
    if (record.expiredAt !== undefined && record.expiredAt < now)
        return 'expired';
    const validUntil = (record                   ).validUntil;
    if (typeof validUntil === 'number' && validUntil <= now)
        return 'invalid';
    return undefined;
}
export function isRecordVisible(record              , options                    = {})          {
    return recordInvisibility(record, options) === undefined;
}
function lastSeenAt(record              )         {
    const cognitive = record                   ;
    return Math.max(record.lastAccessedAt, typeof cognitive.restoredAt === 'number' ? cognitive.restoredAt : 0, typeof cognitive.lastUsedAt === 'number' ? cognitive.lastUsedAt : 0);
}
                                 
                       
                           
                           
                 
 
                                
                     
                    
 
function targetStores(store             , scopes                )                                       {
    if (scopes === undefined)
        return store.allScopes();
    const out                                       = [];
    for (const scope of scopes) {
        const found = store.peek(scope);
        if (found !== undefined)
            out.push(found);
    }
    return out;
}
export function markDormant(store             , options                 = {})                {
    const now = options.now ?? Date.now();
    const afterDays = Math.max(0, options.afterDays ?? DORMANT_AFTER_DAYS);
    const maxImportance = options.maxImportance ?? DORMANT_MAX_IMPORTANCE;
    const marked           = [];
    let scanned = 0;
    for (const scopeStore of targetStores(store, options.scopes)) {
        for (const record of [...scopeStore.records.values()]) {
            scanned++;
            if (isTombstonedRecord(record) || isDormantRecord(record))
                continue;
            if (record.kind === 'rule' || record.kind === 'preference')
                continue;
            if (record.importance > maxImportance)
                continue;
            if (now - lastSeenAt(record) < afterDays * DAY_MS)
                continue;
            scopeStore.insert({ ...record, dormantAt: now }                   );
            marked.push(record.id);
        }
    }
    return { marked, scanned };
}
                                         
                 
                       
                          
                           
                           
 
                                        
                       
                    
 
export function archiveLowValue(store             , options                         = {})                        {
    const now = options.now ?? Date.now();
    const staleDays = Math.max(1, options.staleDays ?? 14);
    const utilityBelow = options.utilityBelow ?? 0.3;
    const maxImportance = options.maxImportance ?? 0.5;
    const archived           = [];
    let scanned = 0;
    for (const scopeStore of targetStores(store, options.scopes)) {
        for (const record of [...scopeStore.records.values()]) {
            scanned++;
            if (isTombstonedRecord(record) || isDormantRecord(record))
                continue;
            const cognitive = record                       
                                    
                                 
                                      
             ;
            if (cognitive.candidate === true || cognitive.pinned === true)
                continue;
            if (record.kind === 'rule' || record.kind === 'preference')
                continue;
            if (record.importance > maxImportance)
                continue;
            const used = Number(cognitive.accessCount ?? 0);
            if (Number.isFinite(used) && used > 0)
                continue;
            const utility = cognitive.utility;
            if (typeof utility !== 'number' || !Number.isFinite(utility) || utility >= utilityBelow)
                continue;
            if (now - record.updatedAt < staleDays * DAY_MS)
                continue;
            scopeStore.insert({ ...record, dormantAt: now, dormantReason: 'low-value' }                   );
            archived.push(record.id);
        }
    }
    return { archived, scanned };
}
                               
                
                             
                                                        
 
export function revive(store             , id        , options   
                 
  = {})               {
    const located = store.scopeOf(id);
    if (located === undefined)
        return { ok: false, reason: 'not-found' };
    const record = located.record                   ;
    if (isTombstonedRecord(record))
        return { ok: false, reason: 'tombstoned' };
    if (!isDormantRecord(record))
        return { ok: false, reason: 'not-dormant' };
    const now = options.now ?? Date.now();
    const next                  = { ...record, lastAccessedAt: now, restoredAt: now };
    delete next.dormantAt;
    delete next.dormantReason;
    located.store.insert(next);
    return { ok: true, record: next };
}
                                   
                  
                    
                 
 
                                  
                
                             
                                                
 
export function tombstone(store             , id        , options                   = {})                  {
    const located = store.scopeOf(id);
    if (located === undefined)
        return { ok: false, reason: 'not-found' };
    const record = located.record                   ;
    if (isTombstonedRecord(record))
        return { ok: true, record, reason: 'already-tombstoned' };
    const now = options.now ?? Date.now();
    const days = Math.max(0, options.days ?? TOMBSTONE_RETENTION_DAYS);
    const next                  = {
        ...record,
        tombstonedAt: now,
        tombstoneExpiresAt: now + days * DAY_MS,
    };
    if (options.reason !== undefined) {
        ;
        (next                       
                                     
         ).tombstoneReason = String(options.reason);
    }
    located.store.insert(next);
    return { ok: true, record: next };
}
                                 
                 
                    
 
                                
                
                             
                                                                       
 
export function restore(store             , id        , options                 = {})                {
    const located = store.scopeOf(id);
    if (located === undefined)
        return { ok: false, reason: 'not-found' };
    const record = located.record                   ;
    if (!isTombstonedRecord(record))
        return { ok: false, reason: 'not-tombstoned' };
    const now = options.now ?? Date.now();
    if (options.force !== true) {
        const expiresAt = record.tombstoneExpiresAt;
        if (typeof expiresAt === 'number' && expiresAt <= now)
            return { ok: false, reason: 'expired' };
        for (const other of located.store.records.values()) {
            if (other.id === id)
                continue;
            if (other.supersedes === id && !isTombstonedRecord(other))
                return { ok: false, reason: 'superseded' };
        }
    }
    const next                  = { ...record, restoredAt: now };
    delete next.tombstonedAt;
    delete next.tombstoneExpiresAt;
    located.store.insert(next);
    return { ok: true, record: next };
}
                                         
                 
                           
                    
 
export function purgeTombstones(store             , options                         = {})           {
    const now = options.now ?? Date.now();
    const removed           = [];
    for (const scopeStore of targetStores(store, options.scopes)) {
        for (const record of [...scopeStore.records.values()]) {
            const cognitive = record                   ;
            if (!isTombstonedRecord(record))
                continue;
            const expiresAt = cognitive.tombstoneExpiresAt;
            const expired = typeof expiresAt === 'number' && expiresAt <= now;
            if (options.force !== true && !expired)
                continue;
            if (scopeStore.remove(record.id))
                removed.push(record.id);
        }
    }
    return removed;
}
                                  
                           
                                
                   
                 
 
                                 
                 
                          
                    
                  
                     
 
                        
                        
                      
                          
                    
 
function snapshotScopes(store             )                {
    const seen = new Set             ();
    const out                = [];
    for (const scopeStore of store.allScopes()) {
        if (seen.has(scopeStore.scope))
            continue;
        seen.add(scopeStore.scope);
        out.push(scopeStore.scope);
    }
    for (const scope of store.loadDiscovered()) {
        if (seen.has(scope))
            continue;
        seen.add(scope);
        out.push(scope);
    }
    return out;
}
export function snapshot(store             , file        , options                  = {})                 {
    const now = options.now ?? Date.now();
    const gzipped = options.gzip !== false;
    const scopes = options.scopes ?? snapshotScopes(store);
    const recordLines           = [];
    const usedScopes                = [];
    for (const scope of scopes) {
        const scopeStore = store.peek(scope);
        if (scopeStore === undefined)
            continue;
        let count = 0;
        for (const record of scopeStore.records.values()) {
            if (options.includeTombstoned !== true && isTombstonedRecord(record))
                continue;
            recordLines.push(JSON.stringify(record));
            count++;
        }
        if (count > 0)
            usedScopes.push(scope);
    }
    const meta               = {
        '#snapshot': SNAPSHOT_SCHEMA,
        createdAt: now,
        scopes: usedScopes,
        records: recordLines.length,
    };
    const text = `${[JSON.stringify(meta), ...recordLines].join('\n')}\n`;
    const payload = gzipped ? gzipSync(Buffer.from(text, 'utf8')) : Buffer.from(text, 'utf8');
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${now}.tmp`;
    writeFileSync(tmp, payload);
    renameSync(tmp, file);
    return { file, scopes: usedScopes, records: recordLines.length, bytes: payload.byteLength, gzipped };
}
                                         
                              
                        
                     
 
                                        
                     
                    
                          
 
function looksGzipped(raw        )          {
    return raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b;
}
export function restoreSnapshot(store             , file        , options                         = {})                        {
    const raw = readFileSync(file);
    const text = (looksGzipped(raw) ? gunzipSync(raw) : raw).toString('utf8');
    const result                        = { imported: 0, skipped: 0, scopes: [] };
    const usedScopes = new Set             ();
    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        let parsed         ;
        try {
            parsed = JSON.parse(trimmed);
        }
        catch {
            result.skipped++;
            continue;
        }
        if (parsed === null || typeof parsed !== 'object') {
            result.skipped++;
            continue;
        }
        const obj = parsed                           ;
        if (typeof obj['#snapshot'] === 'number') {
            const version = obj['#snapshot'];
            if (version > SNAPSHOT_SCHEMA) {
                throw new Error(`snapshot schema ${String(version)} 高于当前支持的 ${SNAPSHOT_SCHEMA}（请升级后再导入）`);
            }
            continue;
        }
        if (typeof obj.id !== 'string' || obj.id === '' || typeof obj.content !== 'string' || typeof obj.scope !== 'string' || obj.scope === '') {
            result.skipped++;
            continue;
        }
        const record = obj                           ;
        const scope = options.targetScope ?? record.scope;
        const scopeStore = store.scope(scope);
        if (record.id !== '' && scopeStore.records.has(record.id)) {
            if (options.overwrite !== true) {
                result.skipped++;
                continue;
            }
        }
        if (options.dedupe !== false) {
            const hash = contentHash(scope, record.content);
            let duplicate = false;
            for (const existing of scopeStore.records.values()) {
                if (existing.id === record.id)
                    continue;
                if (contentHash(existing.scope, existing.content) === hash) {
                    duplicate = true;
                    break;
                }
            }
            if (duplicate) {
                result.skipped++;
                continue;
            }
        }
        scopeStore.insert({ ...record, scope }                   );
        result.imported++;
        usedScopes.add(scope);
    }
    result.scopes = [...usedScopes];
    return result;
}


//# sourceURL=source/memory-local/src/cognitive/lifecycle.ts