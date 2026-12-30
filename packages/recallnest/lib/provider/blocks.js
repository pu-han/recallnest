import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DEFAULT_CONFIG_FRESHNESS_TTL_MS, fileStamp } from './freshness.js';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
export const BLOCKS_VERSION = 1;
                                                 
                              
               
                      
                   
                      
                    
                        
                      
                      
                    
 
                      
                     
                  
                    
                     
 
                                   
                
                   
                      
                    
                        
                       
                       
                    
 
const MAX_BLOCKS_PER_FILE = 500;
function safeSessionName(sessionId        )         {
    const cleaned = sessionId.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);
    if (cleaned === sessionId && cleaned !== '')
        return cleaned;
    const base = cleaned === '' ? 'session' : cleaned.slice(0, 64);
    return `${base}-${createHash('sha1').update(sessionId).digest('hex').slice(0, 8)}`;
}
function workspaceFileName(workspace        )         {
    return `${createHash('sha1').update(workspace).digest('hex').slice(0, 20)}.json`;
}
function cleanText(raw         , max        )                     {
    if (typeof raw !== 'string')
        return undefined;
    const value = raw.replace(/\s+/g, ' ').trim();
    return value === '' ? undefined : value.slice(0, max);
}
function parseBlock(raw         , level            )                          {
    if (raw === null || typeof raw !== 'object')
        return undefined;
    const item = raw                           ;
    const scope = cleanText(item.scope, 512);
    const recordId = cleanText(item.recordId, 128);
    const prefix = cleanText(item.prefix, 128);
    if (scope === undefined && recordId === undefined && prefix === undefined)
        return undefined;
    const id = cleanText(item.id, 128) ?? randomUUID();
    const createdAt = typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : 0;
    return {
        id,
        level,
        ...(scope !== undefined ? { scope } : {}),
        ...(recordId !== undefined ? { recordId } : {}),
        ...(prefix !== undefined ? { prefix } : {}),
        ...(cleanText(item.recordKind, 64) !== undefined ? { recordKind: cleanText(item.recordKind, 64)  } : {}),
        createdAt,
        createdBy: cleanText(item.createdBy, 128) ?? 'agent',
        ...(cleanText(item.reason, 500) !== undefined ? { reason: cleanText(item.reason, 500)  } : {}),
    };
}
function cleanBlocks(raw         , level            )                {
    if (!Array.isArray(raw))
        return [];
    const out                = [];
    const seen = new Set        ();
    for (const item of raw) {
        const block = parseBlock(item, level);
        if (block === undefined)
            continue;
        const key = block.scope !== undefined
            ? `scope:${block.scope}`
            : `record:${block.recordId ?? block.prefix ?? ''}`;
        if (seen.has(key))
            continue;
        seen.add(key);
        out.push(block);
        if (out.length >= MAX_BLOCKS_PER_FILE)
            break;
    }
    return out;
}
                                           
                       
                 
                                     
                          
 
export class MemoryBlocksStore {
                     dir        ;
                     warn                           ;
                     cache = new Map          
                              
                      
                          
      ();
                     refreshTtlMs        ;
            lastCheckAt = 0;
    constructor(options                          ) {
        this.dir = join(options.root, 'blocks');
        this.warn = options.warn ?? ((message) => console.warn(message));
        this.refreshTtlMs = options.refreshTtlMs ?? DEFAULT_CONFIG_FRESHNESS_TTL_MS;
    }
            fileOf(level            , key        )         {
        return level === 'session'
            ? join(this.dir, 'session', `${safeSessionName(key)}.json`)
            : join(this.dir, 'workspace', workspaceFileName(key));
    }
            cacheKey(level            , key        )         {
        return `${level}:${key}`;
    }
    list(level            , key        )                {
        if (typeof key !== 'string' || key.trim() === '')
            return [];
        const trimmed = key.trim();
        const cacheKey = this.cacheKey(level, trimmed);
        const cached = this.cache.get(cacheKey);
        const file = this.fileOf(level, trimmed);
        if (cached !== undefined) {
            const now = Date.now();
            if (this.refreshTtlMs > 0 && now - this.lastCheckAt < this.refreshTtlMs) {
                return cached.blocks.map((block) => ({ ...block }));
            }
            this.lastCheckAt = now;
            if (fileStamp(file) === cached.stamp)
                return cached.blocks.map((block) => ({ ...block }));
        }
        let blocks                = [];
        try {
            if (existsSync(file)) {
                const parsed = JSON.parse(readFileSync(file, 'utf8'))              ;
                if (typeof parsed?.key === 'string' && parsed.key === trimmed) {
                    blocks = cleanBlocks(parsed.blocks, level);
                }
            }
        }
        catch (error) {
            this.warn(`[dsh-memory-local] 忽略损坏的屏蔽文件 ${this.fileOf(level, trimmed)}: ${error instanceof Error ? error.message : String(error)}`);
            blocks = [];
        }
        this.cache.set(cacheKey, { blocks, stamp: fileStamp(file), checkedAt: Date.now() });
        return blocks.map((block) => ({ ...block }));
    }
    add(level            , key        , block                  )                {
        const current = this.list(level, key);
        const full              = {
            id: block.id ?? `blk-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`,
            level,
            ...(block.scope !== undefined ? { scope: block.scope } : {}),
            ...(block.recordId !== undefined ? { recordId: block.recordId } : {}),
            ...(block.prefix !== undefined ? { prefix: block.prefix } : {}),
            ...(block.recordKind !== undefined ? { recordKind: block.recordKind } : {}),
            createdAt: block.createdAt ?? Date.now(),
            createdBy: block.createdBy ?? 'agent',
            ...(block.reason !== undefined ? { reason: block.reason } : {}),
        };
        const rest = current.filter((item) => !sameTarget(item, full));
        return this.write(level, key, [...rest, full]);
    }
    remove(level            , key        , match   
                    
                       
                          
                        
     )                {
        const current = this.list(level, key);
        const rest = current.filter((item) => {
            if (match.id !== undefined && item.id === match.id)
                return false;
            if (match.scope !== undefined && item.scope === match.scope)
                return false;
            const target = match.recordId ?? match.prefix;
            if (target !== undefined) {
                if (item.recordId === target || item.prefix === target)
                    return false;
                if (target.length >= 8 && target.length < 36
                    && ((item.recordId ?? '').startsWith(target) || (item.prefix ?? '').startsWith(target)))
                    return false;
            }
            return true;
        });
        return this.write(level, key, rest);
    }
    clear(level            , key        )                {
        return this.write(level, key, []);
    }
    invalidate(level            , key        )       {
        this.cache.delete(this.cacheKey(level, key.trim()));
    }
            write(level            , key        , blocks               )                {
        const trimmed = typeof key === 'string' ? key.trim() : '';
        if (trimmed === '')
            return [];
        const cleaned = blocks.slice(0, MAX_BLOCKS_PER_FILE);
        const file = this.fileOf(level, trimmed);
        try {
            if (cleaned.length === 0) {
                rmSync(file, { force: true });
                this.cache.set(this.cacheKey(level, trimmed), { blocks: [], stamp: fileStamp(file), checkedAt: Date.now() });
                return [];
            }
            mkdirSync(join(this.dir, level === 'session' ? 'session' : 'workspace'), { recursive: true });
            const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
            writeFileSync(tmp, `${JSON.stringify({
                version: BLOCKS_VERSION,
                key: trimmed,
                level,
                blocks: cleaned,
                updatedAt: Date.now(),
            }, null, 2)}\n`, 'utf8');
            renameSync(tmp, file);
            this.cache.set(this.cacheKey(level, trimmed), { blocks: cleaned, stamp: fileStamp(file), checkedAt: Date.now() });
            return cleaned.map((block) => ({ ...block }));
        }
        catch (error) {
            this.warn(`[dsh-memory-local] 无法写入屏蔽文件 ${file}: ${error instanceof Error ? error.message : String(error)}`);
            return this.list(level, trimmed);
        }
    }
}
function sameTarget(a             , b             )          {
    if (a.scope !== undefined && b.scope !== undefined)
        return a.scope === b.scope;
    if (a.scope !== undefined || b.scope !== undefined)
        return false;
    return (a.recordId ?? a.prefix) === (b.recordId ?? b.prefix);
}
export function blockMatchesRecord(block             , record   
               
                  
 )          {
    if (block.scope !== undefined)
        return block.scope === record.scope;
    if (block.recordId !== undefined && block.recordId === record.id)
        return true;
    if (block.prefix !== undefined && record.id.startsWith(block.prefix))
        return true;
    return false;
}


//# sourceURL=source/memory-local/src/blocks.ts