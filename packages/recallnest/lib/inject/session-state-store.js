import { noteError } from '../provider/kernel.js';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
                                                                                                 
const STATUS_CODE                                                = {
    hint_injected: 1,
    content_injected: 2,
    summary_injected: 3,
};
const STATUS_BY_CODE                                                = {
    1: 'hint_injected',
    2: 'content_injected',
    3: 'summary_injected',
};
const SNAPSHOT_VERSION = 1;
const DEFAULT_DEBOUNCE_MS = 250;
const DEFAULT_MAX_AGE_DAYS = 30;
const DEFAULT_MAX_FILES = 1000;
const DEFAULT_COMPACT_MIN_LINES = 200;
const DEFAULT_COMPACT_MAX_BYTES = 512 * 1024;
const DAY_MS = 86400000;
const prunedRoots = new Set        ();
                                           
                 
                      
                        
                        
                      
                             
                             
                       
                                     
 
export function createSessionStateStore(options                          )                      {
    return new JsonlSessionStateStore(options);
}
                  
           
           
           
          
  
                    
               
               
                    
                 
 
function encodeEntry(entry                     )            {
    return [entry.id, STATUS_CODE[entry.status], entry.version, entry.at];
}
function decodeEntry(raw         )                                  {
    if (!Array.isArray(raw) || raw.length < 4)
        return undefined;
    const [id, code, version, at] = raw             ;
    if (typeof id !== 'string' || id === '')
        return undefined;
    const status = typeof code === 'number' ? STATUS_BY_CODE[code] : undefined;
    if (status === undefined || typeof version !== 'number' || typeof at !== 'number')
        return undefined;
    return { id, status, version, at };
}
function safeName(sessionId        )         {
    const cleaned = sessionId.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);
    if (cleaned === sessionId && cleaned !== '')
        return cleaned;
    const base = cleaned === '' ? 'session' : cleaned.slice(0, 64);
    return `${base}-${createHash('sha1').update(sessionId).digest('hex').slice(0, 8)}`;
}
class JsonlSessionStateStore                                {
                     dir        ;
                     file        ;
                     debounceMs        ;
                     maxAgeDays        ;
                     maxFiles        ;
                     compactMinLines        ;
                     compactMaxBytes        ;
                     now              ;
                     warn                           ;
                     entries = new Map                             ();
                     pending = new Map                             ();
                     deleted = new Set        ();
            digestDone = false;
            pendingDigestDone = false;
            lines = 0;
            bytes = 0;
            timer                                           ;
            loaded = false;
            disabled = false;
            warned = false;
    constructor(options                          ) {
        this.dir = join(options.root, 'sessions');
        this.file = join(this.dir, `${safeName(options.sessionId)}.jsonl`);
        this.debounceMs = Math.max(0, options.debounceMs ?? DEFAULT_DEBOUNCE_MS);
        this.maxAgeDays = Math.max(1, options.maxAgeDays ?? DEFAULT_MAX_AGE_DAYS);
        this.maxFiles = Math.max(1, options.maxFiles ?? DEFAULT_MAX_FILES);
        this.compactMinLines = Math.max(10, options.compactMinLines ?? DEFAULT_COMPACT_MIN_LINES);
        this.compactMaxBytes = Math.max(4096, options.compactMaxBytes ?? DEFAULT_COMPACT_MAX_BYTES);
        this.now = options.now ?? Date.now;
        this.warn = options.warn ?? ((message) => console.warn(message));
    }
    load()                                   {
        if (this.loaded)
            return this.snapshot();
        this.loaded = true;
        this.prune();
        try {
            if (!existsSync(this.file))
                return undefined;
            const text = readFileSync(this.file, 'utf8');
            if (text.trim() === '')
                return undefined;
            const entries = new Map                             ();
            let lines = 0;
            for (const line of text.split('\n')) {
                const trimmed = line.trim();
                if (trimmed === '')
                    continue;
                lines += 1;
                let wire          ;
                try {
                    wire = JSON.parse(trimmed)            ;
                }
                catch {
                    continue;
                }
                if (wire.v === SNAPSHOT_VERSION) {
                    entries.clear();
                    this.digestDone = wire.d === 1;
                }
                else if (wire.d === 1) {
                    this.digestDone = true;
                }
                if (Array.isArray(wire.e)) {
                    for (const raw of wire.e) {
                        const entry = decodeEntry(raw);
                        if (entry !== undefined)
                            entries.set(entry.id, entry);
                    }
                }
                if (Array.isArray(wire.x)) {
                    for (const id of wire.x) {
                        if (typeof id === 'string')
                            entries.delete(id);
                    }
                }
            }
            for (const [id, entry] of entries)
                this.entries.set(id, entry);
            this.lines = lines;
            this.bytes = Buffer.byteLength(text);
            return this.snapshot();
        }
        catch (error) {
            this.disable('读取会话去重状态失败', error);
            return undefined;
        }
    }
    append(entries                                )       {
        if (this.disabled)
            return;
        this.load();
        for (const entry of entries) {
            this.entries.set(entry.id, entry);
            this.pending.set(entry.id, entry);
        }
        if (this.pending.size === 0)
            return;
        this.schedule();
    }
    markDigestDone()       {
        if (this.disabled)
            return;
        this.load();
        if (this.digestDone && !this.pendingDigestDone)
            return;
        this.digestDone = true;
        this.pendingDigestDone = true;
        this.schedule();
    }
    evict(ids                   )       {
        let changed = false;
        for (const id of ids) {
            if (!this.entries.has(id) && !this.pending.has(id))
                continue;
            this.entries.delete(id);
            this.pending.delete(id);
            this.deleted.add(id);
            changed = true;
        }
        if (changed && !this.disabled)
            this.schedule();
    }
    flush()       {
        this.stopTimer();
        if (this.disabled)
            return;
        if (this.pending.size === 0 && !this.pendingDigestDone && this.deleted.size === 0)
            return;
        try {
            this.ensureDir();
            if (!existsSync(this.file) || this.lines === 0) {
                this.compact();
                return;
            }
            const line           = {
                ...(this.pendingDigestDone ? { d: 1 } : {}),
                ...(this.pending.size > 0 ? { e: [...this.pending.values()].map(encodeEntry) } : {}),
                ...(this.deleted.size > 0 ? { x: [...this.deleted] } : {}),
            };
            const text = `${JSON.stringify(line)}\n`;
            appendFileSync(this.file, text, 'utf8');
            this.lines += 1;
            this.bytes += Buffer.byteLength(text);
            this.clearPending();
            if (this.needCompact())
                this.compact();
        }
        catch (error) {
            this.disable('写入会话去重状态失败', error);
        }
    }
    remove()       {
        this.stopTimer();
        this.pending.clear();
        this.pendingDigestDone = false;
        this.digestDone = false;
        this.entries.clear();
        this.lines = 0;
        this.bytes = 0;
        this.loaded = false;
        try {
            rmSync(this.file, { force: true });
            rmSync(`${this.file}.tmp`, { force: true });
        }
        catch (error) { noteError("source/memory-inject/src/session-state-store.ts", error); }
    }
    dispose()       {
        this.flush();
        this.stopTimer();
    }
            snapshot()                       {
        return { entries: [...this.entries.values()], digestDone: this.digestDone };
    }
            schedule()       {
        if (this.timer !== undefined)
            return;
        this.timer = setTimeout(() => {
            this.timer = undefined;
            this.flush();
        }, this.debounceMs);
        (this.timer     
                               
         ).unref?.();
    }
            stopTimer()       {
        if (this.timer === undefined)
            return;
        clearTimeout(this.timer);
        this.timer = undefined;
    }
            clearPending()       {
        this.pending.clear();
        this.pendingDigestDone = false;
        this.deleted.clear();
    }
            needCompact()          {
        const lineLimit = Math.max(this.compactMinLines, this.entries.size * 2);
        return this.lines >= lineLimit || this.bytes >= this.compactMaxBytes;
    }
            compact()       {
        this.ensureDir();
        const line           = {
            v: SNAPSHOT_VERSION,
            ...(this.digestDone ? { d: 1 } : {}),
            e: [...this.entries.values()].map(encodeEntry),
        };
        const text = `${JSON.stringify(line)}\n`;
        const tmp = `${this.file}.tmp`;
        writeFileSync(tmp, text, 'utf8');
        renameSync(tmp, this.file);
        this.clearPending();
        this.lines = 1;
        this.bytes = Buffer.byteLength(text);
    }
            ensureDir()       {
        if (!existsSync(this.dir))
            mkdirSync(this.dir, { recursive: true });
    }
            prune()       {
        if (prunedRoots.has(this.dir))
            return;
        prunedRoots.add(this.dir);
        if (!existsSync(this.dir))
            return;
        try {
            const cutoff = this.now() - this.maxAgeDays * DAY_MS;
            const current = this.file.slice(this.dir.length + 1);
            const kept         
                             
                              
               = [];
            for (const name of readdirSync(this.dir)) {
                if (!name.endsWith('.jsonl') || name === current)
                    continue;
                const path = join(this.dir, name);
                let mtime = 0;
                try {
                    mtime = statSync(path).mtimeMs;
                }
                catch {
                    continue;
                }
                if (mtime < cutoff)
                    rmSync(path, { force: true });
                else
                    kept.push({ path, mtime });
            }
            const over = kept.length - (this.maxFiles - 1);
            if (over > 0) {
                kept.sort((a, b) => a.mtime - b.mtime);
                for (const item of kept.slice(0, over))
                    rmSync(item.path, { force: true });
            }
        }
        catch (error) {
            this.disable('清理旧会话去重状态失败', error);
        }
    }
            disable(what        , error         )       {
        this.disabled = true;
        if (this.warned)
            return;
        this.warned = true;
        this.warn(`[dsh-memory] ${what}: ${error instanceof Error ? error.message : String(error)}；本次退化为内存去重`);
    }
}


//# sourceURL=source/memory-inject/src/session-state-store.ts