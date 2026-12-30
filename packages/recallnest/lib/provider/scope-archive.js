import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { DEFAULT_CONFIG_FRESHNESS_TTL_MS, fileStamp } from './freshness.js';
import { join } from 'node:path';
export const SCOPE_ARCHIVE_VERSION = 1;
                                    
                  
                    
                       
                      
                  
                      
 
                       
                     
                      
                        
 
function cleanEntry(raw         )                                {
    if (raw === null || typeof raw !== 'object')
        return undefined;
    const item = raw                           ;
    const scope = typeof item.scope === 'string' ? item.scope.trim() : '';
    if (scope === '' || !scope.startsWith('project:'))
        return undefined;
    const archivedAt = typeof item.archivedAt === 'number' && Number.isFinite(item.archivedAt) ? item.archivedAt : Date.now();
    const createdBy = typeof item.createdBy === 'string' && item.createdBy !== '' ? item.createdBy : 'user';
    const note = typeof item.note === 'string' && item.note.trim() !== '' ? item.note.trim() : undefined;
    return {
        scope,
        kind: 'project',
        archivedAt,
        createdBy,
        ...(note !== undefined ? { note } : {}),
        ...(item.dormant === true ? { dormant: true } : {}),
    };
}
                                           
                       
                          
                 
                                     
 
export class ScopeArchiveStore {
                     dir        ;
                     file        ;
                     warn                           ;
            cache                                 ;
                     refreshTtlMs        ;
            lastCheckAt = 0;
            stamp = '';
    constructor(options                          ) {
        this.dir = join(options.root, 'archive');
        this.file = join(this.dir, 'project.json');
        this.warn = options.warn ?? ((message) => console.warn(message));
        this.refreshTtlMs = options.refreshTtlMs ?? DEFAULT_CONFIG_FRESHNESS_TTL_MS;
    }
    list()                      {
        if (this.cache !== undefined) {
            const now = Date.now();
            if (this.refreshTtlMs <= 0 || now - this.lastCheckAt >= this.refreshTtlMs) {
                this.lastCheckAt = now;
                if (fileStamp(this.file) === this.stamp)
                    return this.cache.map((entry) => ({ ...entry }));
            }
            else {
                return this.cache.map((entry) => ({ ...entry }));
            }
        }
        let entries                      = [];
        try {
            if (existsSync(this.file)) {
                const parsed = JSON.parse(readFileSync(this.file, 'utf8'))               ;
                if (Array.isArray(parsed?.entries)) {
                    for (const raw of parsed.entries) {
                        const entry = cleanEntry(raw);
                        if (entry === undefined)
                            continue;
                        if (entries.some((existing) => existing.scope === entry.scope))
                            continue;
                        entries.push(entry);
                    }
                }
            }
        }
        catch (error) {
            this.warn(`[dsh-memory-local] 忽略损坏的作用域归档 ${this.file}: ${error instanceof Error ? error.message : String(error)}`);
            entries = [];
        }
        this.cache = entries;
        this.stamp = fileStamp(this.file);
        return entries.map((entry) => ({ ...entry }));
    }
    get(scope        )                                {
        const key = typeof scope === 'string' ? scope.trim() : '';
        if (key === '')
            return undefined;
        return this.list().find((entry) => entry.scope === key);
    }
    has(scope        )          {
        return this.get(scope) !== undefined;
    }
    archive(scope        , by        , note         )                                {
        const key = typeof scope === 'string' ? scope.trim() : '';
        if (key === '' || !key.startsWith('project:'))
            return undefined;
        const entries = this.list();
        const existing = entries.find((entry) => entry.scope === key);
        if (existing !== undefined) {
            if (existing.dormant !== true)
                return existing;
            existing.dormant = undefined;
            this.write(entries);
            return { ...existing };
        }
        const entry                    = {
            scope: key,
            kind: 'project',
            archivedAt: Date.now(),
            createdBy: typeof by === 'string' && by !== '' ? by : 'user',
            ...(note !== undefined && note.trim() !== '' ? { note: note.trim() } : {}),
        };
        entries.push(entry);
        this.write(entries);
        return { ...entry };
    }
    restore(scope        )          {
        const key = typeof scope === 'string' ? scope.trim() : '';
        if (key === '')
            return false;
        const entries = this.list();
        const next = entries.filter((entry) => entry.scope !== key);
        if (next.length === entries.length)
            return false;
        this.write(next);
        return true;
    }
    reconcile(exists                            )           {
        const entries = this.list();
        if (entries.length === 0)
            return [];
        const restored           = [];
        let changed = false;
        const next                      = [];
        for (const entry of entries) {
            let present = false;
            try {
                present = exists(entry.scope) === true;
            }
            catch {
                next.push(entry);
                continue;
            }
            if (!present) {
                if (entry.dormant !== true) {
                    entry.dormant = true;
                    changed = true;
                }
                next.push(entry);
                continue;
            }
            if (entry.dormant === true) {
                restored.push(entry.scope);
                changed = true;
                continue;
            }
            next.push(entry);
        }
        if (changed)
            this.write(next);
        return restored;
    }
    invalidate()       {
        this.cache = undefined;
    }
            write(entries                     )       {
        this.cache = entries.map((entry) => ({ ...entry }));
        try {
            mkdirSync(this.dir, { recursive: true });
            const tmp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
            writeFileSync(tmp, `${JSON.stringify({
                version: SCOPE_ARCHIVE_VERSION,
                entries,
                updatedAt: Date.now(),
            }, null, 2)}\n`, 'utf8');
            renameSync(tmp, this.file);
            this.stamp = fileStamp(this.file);
            this.lastCheckAt = Date.now();
        }
        catch (error) {
            this.warn(`[dsh-memory-local] 无法写入作用域归档 ${this.file}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}


//# sourceURL=source/memory-local/src/scope-archive.ts