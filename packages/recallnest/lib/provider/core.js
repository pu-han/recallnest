import { noteError } from './errors.js';
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
                                                       
export const CORE_SLOTS                      = ['identity', 'profile', 'goal'];
export const CORE_SLOT_TOKEN_LIMITS                                     = {
    identity: 55,
    profile: 150,
    goal: 40,
};
export const CORE_HISTORY_LIMIT = 20;
                                          
                                
                             
                             
                               
                                   
 
                           
                        
                                                             
                                                                              
 
const EMPTY           = { version: 1, slots: {}, history: {} };
export function isCoreSlot(value         )                    {
    return typeof value === 'string' && (CORE_SLOTS                     ).includes(value);
}
export function estimateCoreTokens(text        )         {
    if (text === '')
        return 0;
    let cjk = 0;
    let other = 0;
    for (const ch of text) {
        const cp = ch.codePointAt(0) ?? 0;
        const isCjk = (cp >= 0x2e80 && cp <= 0x9fff)
            || (cp >= 0xf900 && cp <= 0xfaff)
            || (cp >= 0xff00 && cp <= 0xffef)
            || (cp >= 0x3000 && cp <= 0x303f);
        if (isCjk)
            cjk += 1;
        else
            other += 1;
    }
    return Math.ceil(cjk + other / 3.2);
}
export function sanitizeCoreContent(content        )         {
    return content
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
        .replace(/\u200b|\u200c|\u200d|\ufeff/g, '')
        .replace(/\{\{/g, '{ {')
        .trim();
}
export class CoreMemoryStore {
                     file        ;
            state          ;
    constructor(storeDir        ) {
        this.file = join(storeDir, 'core.json');
        this.state = this.load();
    }
            load()           {
        if (!existsSync(this.file))
            return EMPTY;
        try {
            const raw = JSON.parse(readFileSync(this.file, 'utf8').replace(/^\uFEFF/, ''))                     ;
            if (raw.version !== 1 || typeof raw.slots !== 'object' || raw.slots === null)
                return EMPTY;
            return { version: 1, slots: raw.slots, history: raw.history ?? {} };
        }
        catch {
            return EMPTY;
        }
    }
            persist()       {
        mkdirSync(join(this.file, '..'), { recursive: true });
        const tmp = `${this.file}.${process.pid}.tmp`;
        const fd = openSync(tmp, 'w');
        try {
            writeFileSync(fd, `${JSON.stringify(this.state, null, 2)}\n`, 'utf8');
            try {
                fsyncSync(fd);
            }
            catch (error) { noteError("source/memory-local/src/core.ts", error); }
        }
        finally {
            closeSync(fd);
        }
        renameSync(tmp, this.file);
    }
    snapshot()           {
        return this.state;
    }
    replaceAll(raw         )          {
        if (raw === null || typeof raw !== 'object')
            return false;
        const candidate = raw                     ;
        if (candidate.version !== 1 || typeof candidate.slots !== 'object' || candidate.slots === null)
            return false;
        this.state = { version: 1, slots: candidate.slots, history: candidate.history ?? {} };
        this.persist();
        return true;
    }
    get(slot          )                            {
        return this.state.slots[slot];
    }
    blocks()                                                        {
        return {
            identity: this.state.slots.identity,
            profile: this.state.slots.profile,
            goal: this.state.slots.goal,
        };
    }
    history(slot          , limit = CORE_HISTORY_LIMIT)                               {
        const items = this.state.history[slot] ?? [];
        return items.slice(-limit);
    }
    set(slot          , content        , writer            , expectedVersion         )                {
        const previous = this.state.slots[slot];
        if (expectedVersion !== undefined && previous !== undefined && previous.version !== expectedVersion) {
            throw new CoreVersionConflict(slot, previous.version, expectedVersion);
        }
        const next                = {
            content,
            version: (previous?.version ?? 0) + 1,
            updatedAt: Date.now(),
            updatedBy: writer,
        };
        const history = [...(this.state.history[slot] ?? []), next].slice(-CORE_HISTORY_LIMIT);
        this.state = {
            version: 1,
            slots: { ...this.state.slots, [slot]: next },
            history: { ...this.state.history, [slot]: history },
        };
        this.persist();
        return next;
    }
}
export class CoreVersionConflict extends Error {
             code = 'CORE_VERSION_CONFLICT';
             slot          ;
             actual        ;
             expected        ;
    constructor(slot          , actual        , expected        ) {
        super(`核心块 ${slot} 版本冲突：当前 v${actual}，期望 v${expected}`);
        this.slot = slot;
        this.actual = actual;
        this.expected = expected;
    }
}
export class CoreContentInvalid extends Error {
             code = 'CORE_TEXT_INVALID';
             slot          ;
             reason        ;
    constructor(slot          , reason        ) {
        super(`核心块 ${slot} 内容不合法：${reason}`);
        this.slot = slot;
        this.reason = reason;
    }
}
export function validateCoreContent(slot          , content        )       {
    if (content === '')
        return;
    const limit = CORE_SLOT_TOKEN_LIMITS[slot];
    const tokens = estimateCoreTokens(content);
    if (tokens > limit)
        throw new CoreContentInvalid(slot, `约 ${tokens} token，超过上限 ${limit}`);
    if (content.length > 2000)
        throw new CoreContentInvalid(slot, '正文过长');
}


//# sourceURL=source/memory-local/src/core.ts