import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DEFAULT_CONFIG_FRESHNESS_TTL_MS, fileStamp } from './freshness.js';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
export const VISIBILITY_VERSION = 3;
                                                             
                                 
                  
                   
                    
                     
 
                                          
                             
                           
 
                                                
                       
                          
                 
                                     
 
                            
                     
                     
                    
                        
 
function safeName(sessionId        )         {
    const cleaned = sessionId.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);
    if (cleaned === sessionId && cleaned !== '')
        return cleaned;
    const base = cleaned === '' ? 'session' : cleaned.slice(0, 64);
    return `${base}-${createHash('sha1').update(sessionId).digest('hex').slice(0, 8)}`;
}
function cleanStrings(raw         )                       {
    if (!Array.isArray(raw))
        return undefined;
    const out           = [];
    for (const item of raw) {
        if (typeof item !== 'string')
            continue;
        const value = item.trim();
        if (value === '' || out.includes(value))
            continue;
        out.push(value);
    }
    return out.length > 0 ? out : undefined;
}
function cleanLevel(raw         , fallback                  = 'absolute')                  {
    return raw === 'absolute' || raw === 'normal' || raw === 'none' ? raw : fallback;
}
export function cleanVisibilityRules(raw         )                               {
    if (!Array.isArray(raw))
        return undefined;
    const out                   = [];
    for (const item of raw) {
        if (typeof item === 'string') {
            const scope = item.trim();
            if (scope !== '' && !out.some((rule) => rule.scope === scope))
                out.push({ scope });
            continue;
        }
        if (item === null || typeof item !== 'object')
            continue;
        const scopeRaw = (item     
                            
         ).scope;
        if (typeof scopeRaw !== 'string')
            continue;
        const scope = scopeRaw.trim();
        if (scope === '' || out.some((rule) => rule.scope === scope))
            continue;
        const rule                 = { scope };
        if ((item     
                           
         ).read === false)
            rule.read = false;
        if ((item     
                            
         ).write === false)
            rule.write = false;
        const kinds = cleanStrings((item     
                            
         ).kinds);
        if (kinds !== undefined)
            rule.kinds = kinds;
        out.push(rule);
    }
    return out.length > 0 ? out : undefined;
}
function cloneConfig(config                         )                          {
    return {
        level: config.level,
        scopes: config.scopes.map((rule) => ({
            scope: rule.scope,
            ...(rule.read === false ? { read: false } : {}),
            ...(rule.write === false ? { write: false } : {}),
            ...(rule.kinds === undefined ? {} : { kinds: [...rule.kinds] }),
        })),
    };
}
export class SessionVisibilityStore {
                     dir        ;
                     warn                           ;
                     cache = new Map          
                                               
                      
                          
      ();
                     refreshTtlMs        ;
            lastCheckAt = 0;
    constructor(options                               ) {
        this.dir = join(options.root, 'visibility');
        this.warn = options.warn ?? ((message) => console.warn(message));
        this.refreshTtlMs = options.refreshTtlMs ?? DEFAULT_CONFIG_FRESHNESS_TTL_MS;
    }
            fileOf(sessionId        )         {
        return join(this.dir, `${safeName(sessionId)}.json`);
    }
    get(sessionId        )                                      {
        if (sessionId === '')
            return undefined;
        const file = this.fileOf(sessionId);
        const cached = this.cache.get(sessionId);
        if (cached !== undefined) {
            const now = Date.now();
            if (this.refreshTtlMs <= 0 || now - this.lastCheckAt >= this.refreshTtlMs) {
                this.lastCheckAt = now;
                if (fileStamp(file) === cached.stamp)
                    return cached.config === null ? undefined : cloneConfig(cached.config);
            }
            else {
                return cached.config === null ? undefined : cloneConfig(cached.config);
            }
        }
        let config                                     ;
        try {
            if (existsSync(file)) {
                const parsed = JSON.parse(readFileSync(file, 'utf8'))                    ;
                const rules = cleanVisibilityRules(parsed?.scopes);
                if (rules !== undefined) {
                    config = { scopes: rules, level: cleanLevel(parsed?.level, 'absolute') };
                }
            }
        }
        catch (error) {
            this.warn(`[dsh-memory-local] 忽略损坏的会话可见范围 ${this.fileOf(sessionId)}: ${error instanceof Error ? error.message : String(error)}`);
            config = undefined;
        }
        this.cache.set(sessionId, { config: config ?? null, stamp: fileStamp(file), checkedAt: Date.now() });
        return config === undefined ? undefined : cloneConfig(config);
    }
    set(sessionId        , config                                )                                 {
        if (sessionId === '')
            return null;
        const scopes = config === null ? undefined : cleanVisibilityRules(config.scopes);
        if (config === null || scopes === undefined) {
            try {
                const file = this.fileOf(sessionId);
                rmSync(file, { force: true });
                this.cache.set(sessionId, { config: null, stamp: fileStamp(file), checkedAt: Date.now() });
                return null;
            }
            catch (error) {
                this.warn(`[dsh-memory-local] 无法清除会话可见范围 ${this.fileOf(sessionId)}: ${error instanceof Error ? error.message : String(error)}`);
                return this.cache.get(sessionId)?.config ?? null;
            }
        }
        const cleaned                          = { scopes, level: cleanLevel(config.level, 'normal') };
        try {
            const file = this.fileOf(sessionId);
            mkdirSync(this.dir, { recursive: true });
            const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
            writeFileSync(tmp, `${JSON.stringify({
                version: VISIBILITY_VERSION,
                scopes: cleaned.scopes,
                level: cleaned.level,
                updatedAt: Date.now(),
            }, null, 2)}\n`, 'utf8');
            renameSync(tmp, file);
            this.cache.set(sessionId, { config: cloneConfig(cleaned), stamp: fileStamp(file), checkedAt: Date.now() });
            return cloneConfig(cleaned);
        }
        catch (error) {
            this.warn(`[dsh-memory-local] 无法写入会话可见范围 ${this.fileOf(sessionId)}: ${error instanceof Error ? error.message : String(error)}`);
            const previous = this.cache.get(sessionId)?.config ?? null;
            return previous === null ? null : cloneConfig(previous);
        }
    }
    invalidate(sessionId        )       {
        this.cache.delete(sessionId);
    }
}


//# sourceURL=source/memory-local/src/session-visibility.ts