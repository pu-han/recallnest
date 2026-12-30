import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalizeScopeName } from './scope.js';
                                 
                 
                      
 
export class ScopeNames {
                     file        ;
            map                                ;
    constructor(file        ) {
        this.file = file;
        this.map = this.load();
    }
            load()                                 {
        try {
            if (!existsSync(this.file))
                return {};
            const raw = JSON.parse(readFileSync(this.file, 'utf8'));
            if (raw === null || typeof raw !== 'object' || Array.isArray(raw))
                return {};
            const out                                 = {};
            for (const [scope, value] of Object.entries(raw                           )) {
                const name = (value     
                                   
                        )?.name;
                if (typeof name === 'string' && name.length > 0) {
                    out[scope] = { name, updatedAt: Number((value     
                                                
                         ).updatedAt) || 0 };
                }
            }
            return out;
        }
        catch {
            return {};
        }
    }
    nameOf(scope        )                     {
        return this.map[scope]?.name;
    }
    scopeOf(name        )                     {
        const wanted = normalizeScopeName(name);
        if (!wanted.ok)
            return undefined;
        for (const [scope, entry] of Object.entries(this.map)) {
            if (entry.name === wanted.name)
                return scope;
        }
        return undefined;
    }
    claim(scope        , rawName        , now = Date.now())         {
        const normalized = normalizeScopeName(rawName);
        if (!normalized.ok)
            throw nameError('SCOPE_NAME_INVALID', normalized.message);
        const name = normalized.name;
        const holder = this.scopeOf(name);
        if (holder !== undefined && holder !== scope) {
            throw nameError('SCOPE_NAME_TAKEN', `作用域名「${name}」已被 ${holder} 使用；换一个名字，或直接用路径作用域`);
        }
        const existing = this.map[scope];
        if (existing?.name === name)
            return name;
        this.map[scope] = { name, updatedAt: now };
        this.persist();
        return name;
    }
    release(scope        )       {
        if (!(scope in this.map))
            return;
        delete this.map[scope];
        this.persist();
    }
            persist()       {
        try {
            mkdirSync(dirname(this.file), { recursive: true });
            writeFileSync(this.file, `${JSON.stringify(this.map, null, 2)}\n`, 'utf8');
        }
        catch (error) {
            console.warn(`[dsh-memory-local] 无法写入作用域别名 ${this.file}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
function nameError(code        , message        )           
                 
  {
    const error = new Error(message)             
                     
     ;
    error.code = code;
    return error;
}


//# sourceURL=source/memory-local/src/scope-names.ts