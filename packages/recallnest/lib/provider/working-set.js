import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { noteError } from './errors.js';
import { withFileLock } from './file-lock.js';
                                  
                  
                      
                                         
 
                          
                                              
 
const FILE_NAME = 'working-set.json';
const MAX_IDS = 50;
const TTL_MS = 7 * 24 * 3600 * 1000;
export const WORKING_SET_HALF_LIFE_MS = 6 * 3600 * 1000;
export const WORKING_SET_PRIMING_BOOST = 0.25;
export function workingSetActivation(activatedAt        , now         = Date.now())         {
    if (!Number.isFinite(activatedAt) || !Number.isFinite(now))
        return 0;
    const age = Math.max(0, now - activatedAt);
    return Math.min(1, Math.max(0, 0.5 ** (age / WORKING_SET_HALF_LIFE_MS)));
}
export class WorkingSetStore {
                     file        ;
    constructor(root        ) {
        this.file = join(root, FILE_NAME);
    }
            read()                 {
        if (!existsSync(this.file))
            return { sessions: {} };
        try {
            const parsed = JSON.parse(readFileSync(this.file, 'utf8'))                  ;
            if (parsed !== null && typeof parsed === 'object' && typeof parsed.sessions === 'object')
                return { sessions: parsed.sessions };
        }
        catch (error) { noteError('source/memory-local/src/working-set.ts:read', error); }
        return { sessions: {} };
    }
            mutate(fn                                )       {
        const file = this.read();
        const now = Date.now();
        for (const [key, state] of Object.entries(file.sessions)) {
            if (now - state.updatedAt > TTL_MS)
                delete file.sessions[key];
        }
        fn(file);
        try {
            mkdirSync(dirname(this.file), { recursive: true });
            withFileLock(`${this.file}.lock`, () => {
                const tmp = `${this.file}.tmp`;
                writeFileSync(tmp, JSON.stringify(file, null, 2), 'utf8');
                renameSync(tmp, this.file);
            });
        }
        catch (error) { noteError('source/memory-local/src/working-set.ts:write', error); }
    }
    get(sessionId        )                              {
        const state = this.read().sessions[sessionId];
        if (state === undefined || Date.now() - state.updatedAt > TTL_MS)
            return undefined;
        const activatedAt                         = {};
        for (const id of state.ids) {
            const at = state.activatedAt?.[id];
            activatedAt[id] = typeof at === 'number' && Number.isFinite(at) ? at : state.updatedAt;
        }
        return { ids: [...state.ids], updatedAt: state.updatedAt, activatedAt };
    }
    set(sessionId        , ids                   )                  {
        const unique = [...new Set(ids.filter((id) => typeof id === 'string' && id !== ''))].slice(0, MAX_IDS);
        const now = Date.now();
        const activatedAt = Object.fromEntries(unique.map((id) => [id, now]));
        const state                  = { ids: unique, updatedAt: now, activatedAt };
        this.mutate((file) => {
            file.sessions[sessionId] = state;
        });
        return { ids: [...state.ids], updatedAt: state.updatedAt };
    }
    touch(sessionId        , ids                   )                  {
        const previous = this.get(sessionId);
        const clean = ids.filter((id) => typeof id === 'string' && id !== '');
        if (clean.length === 0)
            return previous ?? { ids: [], updatedAt: Date.now(), activatedAt: {} };
        const now = Date.now();
        const activatedAt = { ...(previous?.activatedAt ?? {}) };
        for (const id of clean)
            activatedAt[id] = now;
        const merged = [...new Set([...clean, ...(previous?.ids ?? [])])].slice(0, MAX_IDS);
        const state                  = {
            ids: merged,
            updatedAt: now,
            activatedAt: Object.fromEntries(merged.map((id) => [id, activatedAt[id] ?? now])),
        };
        this.mutate((file) => {
            file.sessions[sessionId] = state;
        });
        return { ids: [...state.ids], updatedAt: state.updatedAt, activatedAt: { ...state.activatedAt } };
    }
    clear(sessionId        )          {
        let removed = false;
        this.mutate((file) => {
            if (file.sessions[sessionId] !== undefined) {
                delete file.sessions[sessionId];
                removed = true;
            }
        });
        return removed;
    }
    sessions()           {
        return Object.keys(this.read().sessions);
    }
}


//# sourceURL=source/memory-local/src/working-set.ts