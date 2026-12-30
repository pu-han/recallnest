import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
export const WORKSPACE_BINDINGS_VERSION = 1;
                        
                     
                        
                     
                        
 
function cleanScopes(raw         )           {
    if (!Array.isArray(raw))
        return [];
    const out           = [];
    for (const item of raw) {
        if (typeof item !== 'string')
            continue;
        const scope = item.trim();
        if (scope === '' || out.includes(scope))
            continue;
        out.push(scope);
    }
    return out;
}
function fileNameFor(workspace        )         {
    return `${createHash('sha1').update(workspace).digest('hex').slice(0, 20)}.json`;
}
                                                
                 
                                     
 
export class WorkspaceBindingsStore {
                     dir        ;
                     warn                           ;
                     cache = new Map                  ();
    constructor(options                               ) {
        this.dir = join(options.root, 'bindings');
        this.warn = options.warn ?? ((message) => console.warn(message));
    }
            fileOf(workspace        )         {
        return join(this.dir, fileNameFor(workspace));
    }
    get(workspace        )           {
        if (typeof workspace !== 'string' || workspace.trim() === '')
            return [];
        const key = workspace.trim();
        const cached = this.cache.get(key);
        if (cached !== undefined)
            return [...cached];
        let scopes           = [];
        try {
            const file = this.fileOf(key);
            if (existsSync(file)) {
                const parsed = JSON.parse(readFileSync(file, 'utf8'))                ;
                if (typeof parsed?.workspace === 'string' && parsed.workspace === key) {
                    scopes = cleanScopes(parsed.scopes);
                }
            }
        }
        catch (error) {
            this.warn(`[dsh-memory-local] 忽略损坏的工作区绑定 ${this.fileOf(key)}: ${error instanceof Error ? error.message : String(error)}`);
            scopes = [];
        }
        this.cache.set(key, scopes);
        return [...scopes];
    }
    set(workspace        , scopes                   )           {
        if (typeof workspace !== 'string' || workspace.trim() === '')
            return [];
        const key = workspace.trim();
        const cleaned = cleanScopes([...scopes]);
        try {
            const file = this.fileOf(key);
            if (cleaned.length === 0) {
                rmSync(file, { force: true });
                this.cache.set(key, []);
                return [];
            }
            mkdirSync(this.dir, { recursive: true });
            const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
            writeFileSync(tmp, `${JSON.stringify({
                version: WORKSPACE_BINDINGS_VERSION,
                workspace: key,
                scopes: cleaned,
                updatedAt: Date.now(),
            }, null, 2)}\n`, 'utf8');
            renameSync(tmp, file);
            this.cache.set(key, cleaned);
            return [...cleaned];
        }
        catch (error) {
            this.warn(`[dsh-memory-local] 无法写入工作区绑定 ${this.fileOf(key)}: ${error instanceof Error ? error.message : String(error)}`);
            return this.get(key);
        }
    }
    invalidate(workspace        )       {
        this.cache.delete(workspace.trim());
    }
}


//# sourceURL=source/memory-local/src/workspace-bindings.ts