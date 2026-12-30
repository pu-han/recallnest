import { noteError } from './errors.js';
import { LexicalIndex } from './retrieval/lexical-index.js';
import { parseMemoryType,                 } from './cognitive/memory-type.js';
import { appendFileSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash, randomUUID } from 'node:crypto';
import { decryptContent, encryptContent } from './security.js';
import { Buffer } from 'node:buffer';
import { dirname, join } from 'node:path';
                                                                             
                                                                             
                                                
                                   
                                   
                                          
 
function fileExists(file        )          {
    try {
        return statSync(file).isFile();
    }
    catch {
        return false;
    }
}
export function scopeFileName(scope             )         {
    if (scope === 'global')
        return 'global.jsonl';
    const hash = createHash('sha1').update(scope).digest('hex');
    return join('projects', `${hash}.jsonl`);
}
export function isCustomScopeKey(scope             )          {
    return scope !== 'global' && !scope.startsWith('project:') && !scope.startsWith('session:');
}
export function firstScopeInFile(file        )                     {
    let text        ;
    try {
        text = readFileSync(file, 'utf8');
    }
    catch {
        return null;
    }
    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        try {
            const rec = JSON.parse(trimmed)     
                                
             ;
            if (typeof rec.scope === 'string' && rec.scope)
                return rec.scope               ;
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
    }
    return null;
}
export function normalizeContent(content        )         {
    return content.replace(/\s+/g, ' ').trim().toLowerCase();
}
export function contentHash(scope             , content        )         {
    return createHash('sha1').update(`${scope}::${normalizeContent(content)}`).digest('hex');
}
export function contentOnlyHash(content        )         {
    return createHash('sha1').update(normalizeContent(content)).digest('hex');
}
export function newId()         {
    return randomUUID();
}
                                  
                        
                            
                                
                       
                           
                          
                                
                        
                       
                        
                     
                      
                        
                       
                        
                                
                            
                           
                                 
 
                                                             
export function generationOf(record              )         {
    const value = (record                   ).generation;
    return typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}
export function isDormantRecord(record              )          {
    return (record                   ).dormantAt !== undefined;
}
export function isQuarantinedRecord(record              )          {
    return (record                   ).quarantinedAt !== undefined;
}
export function isTombstonedRecord(record              )          {
    return (record                   ).tombstonedAt !== undefined;
}
export function clamp01(value         )         {
    const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    return Math.min(1, Math.max(0, n));
}
export function cosineSimilarity(a                   , b                   )         {
    const n = Math.min(a.length, b.length);
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < n; i++) {
        const x = a[i] ;
        const y = b[i] ;
        dot += x * y;
        na += x * x;
        nb += y * y;
    }
    if (na === 0 || nb === 0)
        return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
                             
                         
                       
 
                                 
                   
                      
                                  
                             
                                
 
                                
              
              
                       
                   
                    
 
                                       
                   
                        
                             
 
                               
               
                       
                              
                           
                    
                      
                      
                       
 
                          
               
                       
                   
                            
                      
 
const LOCK_TIMEOUT_MS = 15000;
const LOCK_STALE_MS = 10000;
function sleepSync(ms        )       {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function processAlive(pid        )          {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (err) {
        return (err                         ).code === 'EPERM';
    }
}
function breakStaleLock(lockPath        )          {
    let age        ;
    try {
        age = Date.now() - statSync(lockPath).mtimeMs;
    }
    catch {
        return true;
    }
    let pid = 0;
    try {
        pid = Number.parseInt(readFileSync(lockPath, 'utf8').trim(), 10);
    }
    catch {
        pid = 0;
    }
    if (pid > 0) {
        if (processAlive(pid))
            return false;
        try {
            rmSync(lockPath, { force: true });
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
        return true;
    }
    if (age > LOCK_STALE_MS) {
        try {
            rmSync(lockPath, { force: true });
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
        return true;
    }
    return false;
}
const heldLocks = new Map                ();
function withScopeLock   (lockPath        , fn         , onWarn                      )    {
    const depth = heldLocks.get(lockPath);
    if (depth !== undefined) {
        heldLocks.set(lockPath, depth + 1);
        try {
            return fn();
        }
        finally {
            const left = (heldLocks.get(lockPath) ?? 1) - 1;
            if (left <= 0)
                heldLocks.delete(lockPath);
            else
                heldLocks.set(lockPath, left);
        }
    }
    mkdirSync(dirname(lockPath), { recursive: true });
    let fd                = null;
    let delay = 2;
    const deadline = Date.now() + LOCK_TIMEOUT_MS;
    while (fd === null) {
        try {
            fd = openSync(lockPath, 'wx');
        }
        catch (err) {
            const code = (err                         ).code;
            if (code === 'EEXIST' || ((code === 'EPERM' || code === 'EACCES') && existsSync(lockPath))) {
                const broke = breakStaleLock(lockPath);
                if (broke && !existsSync(lockPath))
                    continue;
                if (Date.now() >= deadline) {
                    onWarn?.(`store: lock ${lockPath} timed out after ${LOCK_TIMEOUT_MS}ms; writing without it`);
                    return fn();
                }
                if (!broke) {
                    sleepSync(delay);
                    delay = Math.min(delay * 2, 50);
                }
            }
            else {
                throw err;
            }
        }
    }
    try {
        writeFileSync(fd, String(process.pid), 'utf8');
    }
    catch (error) { noteError("source/memory-local/src/store.ts", error); }
    heldLocks.set(lockPath, 1);
    try {
        return fn();
    }
    finally {
        heldLocks.delete(lockPath);
        try {
            closeSync(fd);
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
        try {
            rmSync(lockPath, { force: true });
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
    }
}
function tmpPathFor(file        )         {
    return `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
}
function serializeRecord(record              , encryptKey                    , encryptTags                   , encryptAll = false)         {
    const locked = record                                          ;
    if (typeof locked.contentEnc === 'string' && locked.contentEnc !== '')
        return JSON.stringify({ ...record, contentEnc: locked.contentEnc });
    if (encryptKey === undefined || typeof record.content !== 'string' || record.content === '')
        return JSON.stringify(record);
    const tags = Array.isArray(record.tags) ? record.tags.map(String) : [];
    if (!encryptAll && !tags.some((tag) => encryptTags.includes(tag)))
        return JSON.stringify(record);
    const { content, ...rest } = record;
    return JSON.stringify({ ...rest, content: '', contentEnc: encryptContent(encryptKey, content) });
}
function writeJsonlAtomic(file        , records                           , encryptKey         , encryptTags                    = ['secret'], encryptAll = false)       {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = tmpPathFor(file);
    const lines = [...records.values()].map((r) => serializeRecord(r, encryptKey, encryptTags, encryptAll));
    const data = lines.length ? `${lines.join('\n')}\n` : '';
    const fd = openSync(tmp, 'w');
    try {
        writeFileSync(fd, data, 'utf8');
        try {
            fsyncSync(fd);
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
    }
    finally {
        closeSync(fd);
    }
    renameSync(tmp, file);
    try {
        const dirFd = openSync(dirname(file), 'r');
        try {
            fsyncSync(dirFd);
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
        finally {
            closeSync(dirFd);
        }
    }
    catch (error) { noteError("source/memory-local/src/store.ts", error); }
}
function stampOf(file        )         {
    try {
        const st = statSync(file);
        return `${st.mtimeMs}:${st.size}`;
    }
    catch {
        return 'missing';
    }
}
function readRecords(file        , scope             , onWarn                      , decryptKey         , strict = false, stats                    )                            {
    const out = new Map                      ();
    let text        ;
    try {
        text = readFileSync(file, 'utf8');
    }
    catch (err) {
        const code = (err                         ).code;
        if (code !== 'ENOENT') {
            if (strict)
                throw err;
            onWarn?.(`store: cannot read ${file}: ${(err         ).message}`);
        }
        return out;
    }
    let lineNo = 0;
    let dataLines = 0;
    for (const line of text.split('\n')) {
        lineNo++;
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        dataLines += 1;
        try {
            const rec = JSON.parse(trimmed)                                          ;
            if (typeof rec.contentEnc === 'string' && rec.contentEnc !== '') {
                const plain = decryptKey === undefined ? undefined : decryptContent(decryptKey, rec.contentEnc);
                if (plain !== undefined)
                    delete rec.contentEnc;
                rec.content = plain ?? '[已加密，缺少密钥]';
            }
            if (!rec || typeof rec.id !== 'string' || typeof rec.content !== 'string' || typeof rec.scope !== 'string') {
                throw new Error('bad shape');
            }
            if (rec.scope !== scope)
                continue;
            out.set(rec.id, rec);
        }
        catch {
            onWarn?.(`store: skipping malformed ${file}:${lineNo}`);
        }
    }
    if (stats !== undefined)
        stats.lines = dataLines;
    return out;
}
const LEX_SNAPSHOT_MIN = 500;

function eventGraphShape(record                          )         {
    if (record === undefined)
        return '';
    return JSON.stringify([
        record.id, record.scope, record.kind, record.content,
        record.episodeId, record.eventAt, record.createdAt,
        record.validFrom, record.validUntil, record.causes, record.importance,
    ]);
}

export class ScopeStore {
             scope             ;
             records = new Map                      ();
             lex = new LexicalIndex();
             vectors = new Map                      ();
             embedPending = new Set        ();
             upserts = new Map                      ();
             deletes = new Set        ();
    version = 0;
    structureVersion = 0;
    linkVersion = 0;
    eventVersion = 0;
    vectorsDirty = false;
             file        ;
    stamp = '';
    checkedAt = 0;
            vecFile        ;
            events                  ;
            vecIdentity = '';
            vecDiskIds = new Set        ();
            vecDuplicateAppends = 0;
    get dirty()          {
        return this.upserts.size > 0 || this.deletes.size > 0;
    }
            expectedDims                = null;
    get lockPath()         {
        return `${this.file}.lock`;
    }
    constructor(scope             , root        , events                   = {}) {
        this.scope = scope;
        this.file = join(root, scopeFileName(scope));
        this.vecFile = join(root, scopeFileName(scope).replace(/\.jsonl$/, '.vec'));
        this.lexPath = join(root, scopeFileName(scope).replace(/\.jsonl$/, '.lex.json.gz'));
        this.events = events;
    }
    setVecIdentity(model        , dims        , pooling         )       {
        this.vecIdentity = pooling !== undefined && pooling !== '' && pooling !== 'auto'
            ? `${model}\t${dims}\t${pooling}`
            : `${model}\t${dims}`;
        this.expectedDims = Number.isFinite(dims) && dims > 0 ? dims : null;
    }
            identityMatches(header        )          {
        if (!this.vecIdentity)
            return true;
        if (!header)
            return false;
        const mine = this.vecIdentity.split('\t');
        const theirs = header.split('\t');
        if (mine[0] !== theirs[0] || mine[1] !== theirs[1])
            return false;
        if (mine[2] !== undefined && theirs[2] !== undefined)
            return mine[2] === theirs[2];
        return true;
    }
    get size()         {
        return this.records.size;
    }
    insert(record              )       {
        const previous = this.records.get(record.id);
        if (eventGraphShape(previous) !== eventGraphShape(record))
            this.eventVersion += 1;
        if (!this.records.has(record.id))
            this.fresh.add(record.id);
        if (previous === undefined
            || previous.content !== record.content
            || JSON.stringify(previous.tags ?? []) !== JSON.stringify(record.tags ?? [])) {
            this.structureVersion += 1;
        }
        if ((previous?.supersedes ?? '') !== (record.supersedes ?? ''))
            this.linkVersion += 1;
        this.records.set(record.id, record);
        this.hashIndex.set(contentHash(record.scope, record.content ?? ''), record.id);
        this.version += 1;
        this.lex.upsert(record);
        this.lexDirty = true;
        this.upserts.set(record.id, record);
        this.deletes.delete(record.id);
    }
    remove(id        )          {
        this.lex.remove(id);
        this.fresh.delete(id);
        const existing = this.records.get(id);
        if (existing !== undefined) {
            const key = contentHash(existing.scope, existing.content ?? '');
            if (this.hashIndex.get(key) === id)
                this.hashIndex.delete(key);
        }
        const had = this.records.delete(id);
        if (had) {
            this.version += 1;
            this.structureVersion += 1;
            this.linkVersion += 1;
            this.eventVersion += 1;
            this.lexDirty = true;
        }
        if (had) {
            this.vectors.delete(id);
            this.embedPending.delete(id);
            this.upserts.delete(id);
            this.deletes.add(id);
            this.vectorsDirty = true;
        }
        return had;
    }
                     lexPath        ;
            lexDirty = false;
            lexSnapMeta                                          = null;
                     fresh = new Set        ();
                     hashIndex = new Map                ();
            appendsSinceCompact = 0;
    lineCount = 0;

    noteAppend(appended        )       {
        this.fresh.clear();
        this.appendsSinceCompact += 1;
        this.lineCount += appended;
    }

    noteRewrite(liveRecords        )       {
        this.fresh.clear();
        this.appendsSinceCompact = 0;
        this.lineCount = liveRecords;
    }

    findByContentHash(hash        )                           {
        const id = this.hashIndex.get(hash);
        return id === undefined ? undefined : this.records.get(id);
    }

    canAppend()          {
        if (!this.upserts.size)
            return false;
        if (this.appendsSinceCompact >= 512)
            return false;
        // 垃圾行超过活记录一倍时整写压实；否则追加（last-wins 读取）。
        if (this.lineCount >= Math.max(8, this.records.size * 2))
            return false;
        try {
            return existsSync(this.file);
        }
        catch {
            return false;
        }
    }

    restoreLexSnapshot()       {
        try {
            if (!existsSync(this.lexPath))
                return;
            const raw = JSON.parse(gunzipSync(readFileSync(this.lexPath)).toString('utf8'))     
                           
                               
                               
                              
             ;
            if (raw.v === 2 && typeof raw.stamp === 'string' && typeof raw.count === 'number') {
                this.lexSnapMeta = { stamp: raw.stamp, count: raw.count };
                this.lex.restore(raw.lex);
            }
            else {
                this.lex.restore(raw);
            }
        }
        catch {
            this.lex.clear();
            this.lexSnapMeta = null;
        }
    }

    flushLex(force = false)       {
        if (!this.lexDirty)
            return;
        if (!force && this.appendsSinceCompact < 64)
            return;
        if (this.records.size === 0) {
            try {
                rmSync(this.lexPath, { force: true });
            }
            catch { /* 派生索引删不掉不影响主数据 */ }
            this.lexDirty = false;
            return;
        }
        if (this.records.size < LEX_SNAPSHOT_MIN) {
            this.lexDirty = false;
            return;
        }
        try {
            const tmp = `${this.lexPath}.tmp`;
            writeFileSync(tmp, gzipSync(JSON.stringify({ v: 2, stamp: this.stamp, count: this.records.size, lex: this.lex.snapshot() })), 'utf8');
            renameSync(tmp, this.lexPath);
            this.lexDirty = false;
        }
        catch (error) {
            this.events.onWarn?.(`lex 快照写入失败（下次重建）：${(error         )?.message ?? String(error)}`);
        }
    }

    replaceRecords(next                           )       {
        let same = next.size === this.records.size;
        if (same) {
            for (const [id, rec] of next) {
                if (this.records.get(id) !== rec) {
                    same = false;
                    break;
                }
            }
        }
        const trusted = this.lexSnapMeta !== null && this.lexSnapMeta.stamp === this.stamp && this.lexSnapMeta.count === next.size;
        this.lexSnapMeta = null;
        this.records.clear();
        this.hashIndex.clear();
        for (const [id, rec] of next) {
            this.records.set(id, rec);
            this.hashIndex.set(contentHash(rec.scope, rec.content ?? ''), id);
        }
        if (!trusted)
            this.lex.reconcile(next.values());
        if (!same) {
            this.version += 1;
            this.structureVersion += 1;
            this.linkVersion += 1;
            this.eventVersion += 1;
            this.lexDirty = true;
        }
    }
    removeFiles()          {
        let removed = false;
        for (const file of [this.file, this.vecFile, this.lexPath]) {
            try {
                rmSync(file, { force: true });
                removed = true;
            }
            catch (err) {
                this.events.onWarn?.(`store: cannot remove ${file}: ${(err         ).message}`);
            }
        }
        return removed;
    }
    setVector(id        , vec              )       {
        this.vectors.set(id, vec);
        this.vectorsDirty = true;
    }
    appendVector(id        , vec              )       {
        this.setVector(id, vec);
        try {
            mkdirSync(dirname(this.vecFile), { recursive: true });
            withScopeLock(this.lockPath, () => {
                const header = this.readHeader();
                const staleHeader = this.vecIdentity !== '' &&
                    (!this.identityMatches(header) || header.split('\t').length < this.vecIdentity.split('\t').length);
                if (staleHeader) {
                    this.writeSidecarLocked();
                    this.vectorsDirty = false;
                    return;
                }
                if (this.vecDiskIds.has(id)) {
                    this.vecDuplicateAppends += 1;
                    if (this.vecDuplicateAppends > Math.max(64, this.vectors.size)) {
                        this.writeSidecarLocked();
                        this.vectorsDirty = false;
                        return;
                    }
                }
                else {
                    this.vecDiskIds.add(id);
                }
                appendFileSync(this.vecFile, `${id}\t${encodeVec(vec, this.events.vectorCompression)}\n`, 'utf8');
                this.vectorsDirty = false;
            }, this.events.onWarn);
        }
        catch (err) {
            this.vectorsDirty = true;
            this.events.onWarn?.(`vec: append failed: ${(err         ).message}`);
        }
    }
            readHeader()         {
        if (!existsSync(this.vecFile))
            return '';
        try {
            const first = readFileSync(this.vecFile, 'utf8').split('\n', 1)[0] ?? '';
            return first.startsWith('#') ? first.slice(1) : '';
        }
        catch {
            return '';
        }
    }
            writeSidecar()       {
        withScopeLock(this.lockPath, () => this.writeSidecarLocked(), this.events.onWarn);
    }
            writeSidecarLocked()       {
        mkdirSync(dirname(this.vecFile), { recursive: true });
        const lines           = [];
        if (this.vecIdentity)
            lines.push(`#${this.vecIdentity}`);
        const merged = this.readSidecarEntries();
        for (const [id, v] of this.vectors)
            merged.set(id, `${id}\t${encodeVec(v, this.events.vectorCompression)}`);
        for (const id of merged.keys()) {
            if (!this.records.has(id))
                merged.delete(id);
        }
        for (const line of merged.values())
            lines.push(line);
        const tmp = tmpPathFor(this.vecFile);
        writeFileSync(tmp, lines.length ? `${lines.join('\n')}\n` : '', 'utf8');
        renameSync(tmp, this.vecFile);
        this.vecDiskIds = new Set(merged.keys());
        this.vecDuplicateAppends = 0;
    }
            readSidecarEntries()                      {
        const out = new Map                ();
        if (!existsSync(this.vecFile))
            return out;
        try {
            const text = readFileSync(this.vecFile, 'utf8');
            let sawHeader = false;
            for (const line of text.split('\n')) {
                const trimmed = line.trim();
                if (!trimmed)
                    continue;
                if (trimmed.startsWith('#')) {
                    sawHeader = true;
                    if (!this.identityMatches(trimmed.slice(1)))
                        return new Map();
                    continue;
                }
                if (!sawHeader && this.vecIdentity)
                    return new Map();
                const tab = trimmed.indexOf('\t');
                if (tab <= 0)
                    continue;
                out.set(trimmed.slice(0, tab), trimmed);
            }
        }
        catch {
            return new Map();
        }
        return out;
    }
    flushVectors()       {
        if (!this.vectorsDirty)
            return;
        try {
            this.writeSidecar();
            this.vectorsDirty = false;
        }
        catch (err) {
            this.events.onWarn?.(`vec: flush failed: ${(err         ).message}`);
        }
    }
    loadVectors()       {
        if (!existsSync(this.vecFile))
            return;
        try {
            const text = readFileSync(this.vecFile, 'utf8');
            let sawHeader = false;
            let sawData = false;
            const discard = (why        ) => {
                this.events.onWarn?.(`vec: ${why}; discarding sidecar for re-embed`);
                this.vectors.clear();
                this.vectorsDirty = true;
            };
            for (const line of text.split('\n')) {
                const trimmed = line.trim();
                if (!trimmed)
                    continue;
                if (trimmed.startsWith('#')) {
                    if (!this.identityMatches(trimmed.slice(1))) {
                        discard(`identity mismatch (${trimmed.slice(1)} != ${this.vecIdentity})`);
                        return;
                    }
                    if (!this.vecIdentity) {
                        this.events.onWarn?.(`${this.scope}: loading a vector sidecar before setVecIdentity(); its ${trimmed.slice(1)} vectors are accepted unvalidated`);
                    }
                    sawHeader = true;
                    continue;
                }
                if (!sawData) {
                    sawData = true;
                    if (this.vecIdentity && !sawHeader) {
                        discard('legacy sidecar without identity header');
                        return;
                    }
                }
                const tab = trimmed.indexOf('\t');
                if (tab <= 0)
                    continue;
                const id = trimmed.slice(0, tab);
                if (!this.records.has(id))
                    continue;
                const encoded = trimmed.slice(tab + 1);
                if (this.events.vectorCompression === 'int8' && !encoded.startsWith('q1:'))
                    this.vectorsDirty = true;
                const vec = decodeVec(encoded);
                if (!vec)
                    continue;
                if (this.expectedDims !== null && vec.length !== this.expectedDims) {
                    this.events.onWarn?.(`vec: 丢弃维度不符的向量 ${id}（${vec.length} != ${this.expectedDims}）`);
                    continue;
                }
                this.vectors.set(id, vec);
                this.vecDiskIds.add(id);
            }
        }
        catch (err) {
            this.events.onWarn?.(`vec: load failed: ${(err         ).message}`);
        }
    }
    retiredIds()              {
        const ids = new Set        ();
        for (const rec of this.records.values()) {
            if (typeof rec.supersedes === 'string' && rec.supersedes)
                ids.add(rec.supersedes);
        }
        return ids;
    }
    findSimilar(vec              , opts                 = {})               {
        const limit = Math.max(0, Math.floor(opts.limit ?? 10));
        const minScore = opts.minScore ?? 0;
        const excluded = new Set(opts.excludeIds ?? []);
        const retired = opts.includeRetired === true ? null : this.retiredIds();
        const out               = [];
        for (const [id, other] of this.vectors) {
            if (excluded.has(id))
                continue;
            const rec = this.records.get(id);
            if (rec === undefined)
                continue;
            if (retired?.has(id) === true)
                continue;
            if (opts.includeTombstoned !== true && isTombstonedRecord(rec))
                continue;
            const similarity = cosineSimilarity(vec, other);
            if (similarity < minScore)
                continue;
            out.push({ record: rec, similarity });
        }
        out.sort((a, b) => b.similarity - a.similarity || a.record.id.localeCompare(b.record.id));
        return out.slice(0, limit);
    }
    nearDuplicates(threshold = 0.92, opts                       = {})                  {
        const limit = Math.max(0, Math.floor(opts.limit ?? 100));
        const maxRecords = Math.max(2, Math.floor(opts.maxRecords ?? 2000));
        const retired = opts.includeRetired === true ? null : this.retiredIds();
        const candidates         
                       
                              
                              
           = [];
        for (const [id, vec] of this.vectors) {
            const rec = this.records.get(id);
            if (rec === undefined)
                continue;
            if (retired?.has(id) === true)
                continue;
            if (isTombstonedRecord(rec))
                continue;
            candidates.push({ id, rec, vec });
        }
        candidates.sort((a, b) => b.rec.updatedAt - a.rec.updatedAt || a.id.localeCompare(b.id));
        const chosen = candidates.slice(0, maxRecords);
        const pairs                  = [];
        for (let i = 0; i < chosen.length; i++) {
            for (let j = i + 1; j < chosen.length; j++) {
                const similarity = cosineSimilarity(chosen[i] .vec, chosen[j] .vec);
                if (similarity < threshold)
                    continue;
                const preferred = preferredVersion(chosen[i] .rec, chosen[j] .rec);
                pairs.push({
                    a: chosen[i] .id,
                    b: chosen[j] .id,
                    similarity,
                    keepId: preferred.keepId,
                    mergeId: preferred.mergeId,
                });
            }
        }
        pairs.sort((a, b) => b.similarity - a.similarity || a.keepId.localeCompare(b.keepId) || a.mergeId.localeCompare(b.mergeId));
        return pairs.slice(0, limit);
    }
}
export function preferredVersion(a              , b              )   
                   
                    
  {
    const byGeneration = generationOf(a) - generationOf(b);
    if (byGeneration !== 0)
        return byGeneration > 0 ? { keepId: a.id, mergeId: b.id } : { keepId: b.id, mergeId: a.id };
    if (a.updatedAt !== b.updatedAt)
        return a.updatedAt > b.updatedAt ? { keepId: a.id, mergeId: b.id } : { keepId: b.id, mergeId: a.id };
    if (a.importance !== b.importance)
        return a.importance > b.importance ? { keepId: a.id, mergeId: b.id } : { keepId: b.id, mergeId: a.id };
    return a.id.localeCompare(b.id) <= 0 ? { keepId: a.id, mergeId: b.id } : { keepId: b.id, mergeId: a.id };
}
export function encodeVec(vec              , compression                    = 'none')         {
    if (compression === 'int8') {
        const max = vec.reduce((value, item) => Math.max(value, Math.abs(item)), 0);
        if (Number.isFinite(max)) {
            const scale = max > 0 ? max / 127 : 0;
            const int8 = new Int8Array(vec.length);
            if (scale > 0) {
                for (let i = 0; i < vec.length; i++) {
                    const item = Number.isFinite(vec[i] ) ? vec[i]  : 0;
                    int8[i] = Math.max(-127, Math.min(127, Math.round(item / scale)));
                }
            }
            return `q1:${Buffer.from(int8.buffer, int8.byteOffset, int8.byteLength).toString('base64')}:${scale}`;
        }
    }
    return Buffer.from(vec.buffer, vec.byteOffset, vec.byteLength).toString('base64');
}
export function decodeVec(text        )                      {
    try {
        if (text.startsWith('q1:')) {
            const body = text.slice(3);
            const separator = body.lastIndexOf(':');
            if (separator <= 0)
                return null;
            const scale = Number(body.slice(separator + 1));
            if (!Number.isFinite(scale) || scale < 0)
                return null;
            const buf = Buffer.from(body.slice(0, separator), 'base64');
            if (buf.length === 0)
                return null;
            const int8 = new Int8Array(buf.buffer, buf.byteOffset, buf.length);
            const out = new Float32Array(buf.length);
            for (let i = 0; i < int8.length; i++)
                out[i] = int8[i]  * scale;
            return out;
        }
        const buf = Buffer.from(text, 'base64');
        if (buf.length === 0 || buf.length % 4 !== 0)
            return null;
        return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
    }
    catch {
        return null;
    }
}
                                    
                                   
                     
                          
                        
                           
                         
                                          
 
export class MemoryStore {
             root        ;
            scopes = new Map                    ();
            loaded = new Set        ();
            fileNames = new Map                     ();
            scopeIndex = new Map                     ();
            scopeIndexLoaded = false;
            scopeIndexDirty = false;
            flushTimer                                       = null;
            events                   ;
            refreshTtlMs        ;
            vecIdentity = '';
    constructor(root        , events                    = {}) {
        this.root = root;
        this.events = events;
        this.refreshTtlMs = events.refreshTtlMs ?? 1000;
        mkdirSync(join(root, 'projects'), { recursive: true });
    }
    setVecIdentity(model        , dims        , pooling         )       {
        this.vecIdentity = pooling !== undefined && pooling !== '' && pooling !== 'auto'
            ? `${model}\t${dims}\t${pooling}`
            : `${model}\t${dims}`;
        for (const s of this.scopes.values())
            s.setVecIdentity(model, dims, pooling);
    }
    loadAll(wanted               )       {
        for (const scope of wanted)
            this.scope(scope);
    }
            loadScope(scope             )       {
        const file = this.fileFor(scope);
        const store = this.scope(scope);
        if (!fileExists(file)) {
            store.stamp = 'missing';
            store.checkedAt = Date.now();
            return;
        }
        const loadedStamp = stampOf(file);
        store.stamp = loadedStamp;
        store.restoreLexSnapshot();
        const stats = { lines: 0 };
        store.replaceRecords(readRecords(file, scope, (m) => this.events.onWarn?.(m), this.events.encryptKey, false, stats));
        store.lineCount = stats.lines;
        store.loadVectors();
        for (const id of store.records.keys()) {
            if (!store.vectors.has(id))
                store.embedPending.add(id);
        }
        store.stamp = stampOf(file);
        store.checkedAt = Date.now();
    }
            refreshFromDisk(s            )       {
        if (this.refreshTtlMs <= 0)
            return;
        const now = Date.now();
        if (now - s.checkedAt < this.refreshTtlMs)
            return;
        s.checkedAt = now;
        if (s.dirty)
            return;
        const file = this.fileFor(s.scope);
        const stamp = stampOf(file);
        if (stamp === s.stamp)
            return;
        s.stamp = stamp;
        s.restoreLexSnapshot();
        const stats = { lines: 0 };
        s.replaceRecords(stamp === 'missing' ? new Map() : readRecords(file, s.scope, (m) => this.events.onWarn?.(m), this.events.encryptKey, false, stats));
        s.lineCount = stats.lines;
    }
    scope(scope             )             {
        let s = this.scopes.get(scope);
        if (!s) {
            s = new ScopeStore(scope, this.root, this.events);
            if (this.vecIdentity) {
                const [model, dims, pooling] = this.vecIdentity.split('\t');
                s.setVecIdentity(model , Number(dims), pooling);
            }
            this.scopes.set(scope, s);
            this.fileNames.set(scope, scopeFileName(scope));
        }
        if (!this.loaded.has(scope)) {
            this.loaded.add(scope);
            this.loadScope(scope);
        }
        else {
            this.refreshFromDisk(s);
        }
        return s;
    }
    peek(scope             )                         {
        const existing = this.scopes.get(scope);
        if (existing) {
            this.refreshFromDisk(existing);
            return existing;
        }
        const file = join(this.root, scopeFileName(scope));
        if (!fileExists(file))
            return undefined;
        return this.scope(scope);
    }
    customScopeCount()         {
        const seen = new Set             ();
        for (const s of this.scopes.values()) {
            if (isCustomScopeKey(s.scope))
                seen.add(s.scope);
        }
        const projDir = join(this.root, 'projects');
        if (existsSync(projDir)) {
            for (const file of readdirSync(projDir)) {
                if (!file.endsWith('.jsonl'))
                    continue;
                const scope = firstScopeInFile(join(projDir, file));
                if (scope !== null && isCustomScopeKey(scope))
                    seen.add(scope);
            }
        }
        return seen.size;
    }
    allScopes()               {
        return [...this.scopes.values()];
    }
    findByContent(content        , opts                                           = {}) {
        const target = contentOnlyHash(content);
        const hits                                                      = [];
        for (const store of this.allScopes()) {
            if (store.scope === opts.excludeScope)
                continue;
            for (const record of store.records.values()) {
                if (opts.kind !== undefined && record.kind !== opts.kind)
                    continue;
                if (contentOnlyHash(record.content) !== target)
                    continue;
                hits.push({ record, scope: store.scope });
            }
        }
        return hits;
    }
    loadDiscovered()                {
        this.ensureScopeIndex();
        const discovered                = [];
        const seen = new Set        ();
        if (existsSync(join(this.root, 'global.jsonl'))) {
            discovered.push('global');
            seen.add('global.jsonl');
            this.scopeIndex.set('global.jsonl', 'global');
        }
        const projDir = join(this.root, 'projects');
        if (existsSync(projDir)) {
            for (const file of readdirSync(projDir)) {
                if (!file.endsWith('.jsonl'))
                    continue;
                const key = `projects/${file}`;
                seen.add(key);
                let scope = this.scopeIndex.get(key);
                if (scope === undefined) {
                    const found = firstScopeInFile(join(projDir, file));
                    if (found) {
                        scope = found;
                        this.scopeIndex.set(key, found);
                        this.scopeIndexDirty = true;
                    }
                }
                if (scope !== undefined)
                    discovered.push(scope);
            }
        }
        for (const file of [...this.scopeIndex.keys()]) {
            if (!seen.has(file)) {
                this.scopeIndex.delete(file);
                this.scopeIndexDirty = true;
            }
        }
        if (this.scopeIndexDirty)
            this.saveScopeIndex();
        for (const scope of discovered)
            this.scope(scope);
        return discovered;
    }
            scopeIndexFilePath()         {
        return join(this.root, 'scopes.index.json');
    }
            ensureScopeIndex()       {
        if (this.scopeIndexLoaded)
            return;
        this.scopeIndexLoaded = true;
        try {
            const raw = JSON.parse(readFileSync(this.scopeIndexFilePath(), 'utf8'))     
                                
             ;
            const files = raw.files;
            if (files !== null && typeof files === 'object') {
                for (const [file, scope] of Object.entries(files                           )) {
                    if (typeof scope === 'string' && scope !== '')
                        this.scopeIndex.set(file, scope               );
                }
            }
        }
        catch (error) {
            if ((error                         )?.code !== 'ENOENT')
                noteError("source/memory-local/src/store.ts", error);
        }
    }
            saveScopeIndex()       {
        this.scopeIndexDirty = false;
        try {
            const files                         = {};
            for (const [file, scope] of this.scopeIndex)
                files[file] = scope;
            const tmp = `${this.scopeIndexFilePath()}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
            writeFileSync(tmp, `${JSON.stringify({ schemaVersion: 1, files }, null, 2)}\n`, 'utf8');
            renameSync(tmp, this.scopeIndexFilePath());
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
    }
            rememberScopeFile(scope             )       {
        if (!this.scopeIndexLoaded)
            this.ensureScopeIndex();
        const file = this.fileNames.get(scope) ?? scopeFileName(scope);
        if (this.scopeIndex.get(file) !== scope) {
            this.scopeIndex.set(file, scope);
            this.scopeIndexDirty = true;
            this.saveScopeIndex();
        }
    }
            fileFor(scope             )         {
        return join(this.root, this.fileNames.get(scope) ?? scopeFileName(scope));
    }
            isRemovable(scope             )          {
        return scope !== 'global';
    }
    anyDirty()          {
        for (const s of this.scopes.values())
            if (s.dirty)
                return true;
        return false;
    }
    touch(record              )       {
        const s = this.scopes.get(record.scope);
        if (!s || !s.records.has(record.id))
            return;
        s.insert(record);
    }
    scheduleFlush(delayMs = 500)       {
        if (this.flushTimer)
            return;
        this.flushTimer = setTimeout(() => {
            this.flushTimer = null;
            try {
                this.flush();
            }
            catch (error) {
                this.events.onWarn?.(`自动 flush 失败：${(error         )?.message ?? String(error)}`);
            }
        }, delayMs);
        this.flushTimer.unref?.();
    }
    compactScope(scope             )       {
        const s = this.scope(scope);
        for (const record of s.records.values())
            s.upserts.set(record.id, record);
        s.noteAppend(512);
        this.flush();
    }
    flush()       {
        let flushed = false;
        for (const s of this.scopes.values()) {
            if (!s.dirty)
                continue;
            flushed = true;
            try {
                this.flushScope(s);
            }
            catch (error) {
                this.events.onWarn?.(`flush 失败（增量保留，稍后重试）：${(error         )?.message ?? String(error)}`);
            }
        }
        for (const s of this.scopes.values()) {
            try {
                s.flushVectors();
            }
            catch (error) {
                this.events.onWarn?.(`vec flush 失败（稍后重试）：${(error         )?.message ?? String(error)}`);
            }
            s.flushLex(false);
        }
        if (flushed)
            this.events.onFlush?.();
    }
            flushScope(s            )       {
        const file = this.fileFor(s.scope);
        const upserts = new Map(s.upserts);
        const deletes = new Set(s.deletes);
        const appendable = s.deletes.size === 0 && s.upserts.size > 0 && s.canAppend();
        withScopeLock(s.lockPath, () => {
            if (appendable) {
                try {
                    const lines = [...s.upserts.values()].map((r) => serializeRecord(r, this.events.encryptKey, this.events.encryptTags, this.events.encryptAll === true));
                    appendFileSync(file, `${lines.join('\n')}\n`, 'utf8');
                    for (const id of s.upserts.keys())
                        s.upserts.delete(id);
                    s.noteAppend(lines.length);
                    s.stamp = stampOf(file);
                    s.checkedAt = Date.now();
                    return;
                }
                catch (error) {
                    this.events.onWarn?.(`追加落盘失败，回退整写：${(error         )?.message ?? String(error)}`);
                }
            }
            let merged                           ;
            try {
                const currentStamp = fileExists(file) ? stampOf(file) : 'missing';
                const stats = { lines: 0 };
                merged = currentStamp === s.stamp && s.stamp !== 'missing' && s.stamp !== ''
                    ? new Map(s.records)
                    : (fileExists(file) ? readRecords(file, s.scope, (m) => this.events.onWarn?.(m), this.events.encryptKey, true, stats) : new Map                      ());
                if (stats.lines > 0)
                    s.lineCount = stats.lines;
            }
            catch (error) {
                this.events.onWarn?.(`flush 中止：${file} 读取失败，避免覆盖已有记录（${(error         ).message}）`);
                return;
            }
            for (const [id, rec] of upserts)
                merged.set(id, rec);
            for (const id of deletes)
                merged.delete(id);
            if (merged.size === 0 && this.isRemovable(s.scope)) {
                s.removeFiles();
                s.vectors.clear();
                s.embedPending.clear();
                s.vectorsDirty = false;
                s.lineCount = 0;
            }
            else {
                writeJsonlAtomic(file, merged, this.events.encryptKey, this.events.encryptTags, this.events.encryptAll === true);
                this.rememberScopeFile(s.scope);
            }
            s.replaceRecords(merged);
            s.noteRewrite(merged.size);
            for (const id of upserts.keys())
                s.upserts.delete(id);
            for (const id of deletes)
                s.deletes.delete(id);
            s.stamp = stampOf(file);
            s.checkedAt = Date.now();
        }, this.events.onWarn);
    }
    close()       {
        if (this.flushTimer) {
            clearTimeout(this.flushTimer);
            this.flushTimer = null;
        }
        this.flush();
        for (const s of this.scopes.values()) {
            try {
                s.flushLex(true);
            }
            catch (error) {
                this.events.onWarn?.(`lex 快照收尾失败：${(error         )?.message ?? String(error)}`);
            }
        }
    }
    save(input                 , defaults   
                           
                                       
     )   
                             
                         
      {
        const s = this.scope(input.scope);
        const hash = contentHash(input.scope, input.content);
        const deduped = s.findByContentHash(hash);
        if (deduped !== undefined && !isTombstonedRecord(deduped)) {
            if ((input                       
                                    
             ).candidate === true && (deduped                    
                                    
             ).candidate !== true)
                return { record: deduped, deduped: true };
            const rec = deduped;
            {
                rec.updatedAt = Date.now();
                rec.accessCount += 1;
                rec.importance = Math.max(rec.importance, input.importance ?? defaults.importance);
                const mergedTags = new Set([...(Array.isArray(rec.tags) ? rec.tags.map(String) : []), ...(Array.isArray(input.tags) ? input.tags.map(String) : [])]);
                if (mergedTags.size > 0)
                    rec.tags = [...mergedTags];
                const incomingType = parseMemoryType((input                            ).memoryType);
                if (incomingType !== undefined && rec.memoryType === undefined)
                    rec.memoryType = incomingType;
                delete (rec                   ).dormantAt;
                if (input.supersedes) {
                    rec.supersedes = input.supersedes;
                    const target = s.records.get(input.supersedes);
                    if (target !== undefined && target.id !== rec.id) {
                        rec.generation = Math.max(generationOf(rec), generationOf(target) + 1);
                    }
                }
                if (input.expiredAt !== undefined)
                    rec.expiredAt = input.expiredAt;
                else
                    delete rec.expiredAt;
                const recDueAt = (input                       
                                    
                 ).dueAt;
                if (typeof recDueAt === 'number' && Number.isFinite(recDueAt))
                    (rec                                     ).dueAt = recDueAt;
                if ((input                       
                                        
                 ).candidate === true)
                    (rec                                          ).candidate = true;
                else
                    delete (rec                                          ).candidate;
                if ((input                       
                                      
                 ).initial === true) {
                    ;
                    (rec                    
                                          
                     ).initial = true;
                }
                const triggers = (input                       
                                       
                 ).triggers;
                if (Array.isArray(triggers))
                    (rec                    
                                            
                     ).triggers = triggers.map(String);
                const hierarchyKey = (input                       
                                           
                 ).hierarchyKey;
                if (typeof hierarchyKey === 'string' && hierarchyKey.trim() !== '')
                    (rec                    
                                              
                     ).hierarchyKey = hierarchyKey.trim().slice(0, 500);
                s.insert(rec);
                return { record: rec, deduped: true };
            }
        }
        const now = Date.now();
        const cognitive = input                                     ;
        const explicitGeneration = typeof cognitive.generation === 'number' && Number.isFinite(cognitive.generation) && cognitive.generation >= 1
            ? Math.floor(cognitive.generation)
            : undefined;
        const supersededTarget = input.supersedes !== undefined ? s.records.get(input.supersedes) : undefined;
        const generation = explicitGeneration ?? (supersededTarget !== undefined ? generationOf(supersededTarget) + 1 : 1);
        const recordDueAt = (input                       
                            
         ).dueAt;
        const record               = {
            id: newId(),
            scope: input.scope,
            kind: input.kind,
            content: input.content,
            tags: input.tags ?? [],
            source: { ...defaults.source, ...input.source },
            createdAt: now,
            updatedAt: now,
            lastAccessedAt: now,
            accessCount: 0,
            importance: input.importance ?? defaults.importance,
            ...(input.supersedes ? { supersedes: input.supersedes } : {}),
            ...(generation > 1 ? { generation } : {}),
            ...(Array.isArray(cognitive.conflictWith) && cognitive.conflictWith.length > 0
                ? {
                    conflictWith: cognitive.conflictWith.map(String),
                    conflictConfidence: clamp01(cognitive.conflictConfidence ?? 0),
                }
                : {}),
            ...(input.expiredAt ? { expiredAt: input.expiredAt } : {}),
            ...(typeof recordDueAt === 'number' && Number.isFinite(recordDueAt) ? { dueAt: recordDueAt } : {}),
            ...((input                       
                                    
             ).candidate === true ? { candidate: true } : {}),
            ...(Array.isArray((input                       
                                      
             ).attachments)
                ? { attachments: ((input                       
                                              
                     ).attachments             ).filter((item) => item !== null && typeof item === 'object').slice(0, 6) }
                : {}),
            ...(Array.isArray((input                       
                                   
             ).triggers)
                ? { triggers: ((input                       
                                           
                     ).triggers             ).map(String) }
                : {}),
            ...(typeof (input                       
                                     
             ).confidence === 'number' && Number.isFinite((input                       
                                     
             ).confidence)
                ? { confidence: clamp01((input                       
                                             
                     ).confidence) }
                : {}),
            ...(typeof (input                       
                                   
             ).evidence === 'string' && ((input                       
                                   
             ).evidence          ).trim() !== ''
                ? { evidence: ((input                       
                                           
                     ).evidence          ).trim().slice(0, 500) }
                : {}),
            ...(typeof (input                       
                                
             ).trust === 'string' && ((input                       
                                
             ).trust          ).trim() !== ''
                ? { trust: ((input                       
                                        
                     ).trust          ).trim().slice(0, 32) }
                : {}),
            ...((input                       
                                   
             ).encoding !== undefined && (input                       
                                   
             ).encoding !== null && typeof (input                       
                                   
             ).encoding === 'object'
                ? { encoding: (input                       
                                           
                     ).encoding }
                : {}),
            ...(Array.isArray((input                       
                                      
             ).derivedFrom)
                ? { derivedFrom: ((input                       
                                              
                     ).derivedFrom             ).map(String).slice(0, 20) }
                : {}),
            ...(typeof (input                       
                                    
             ).episodeId === 'string' && ((input                       
                                    
             ).episodeId          ).trim() !== ''
                ? { episodeId: ((input                       
                                            
                     ).episodeId          ).trim().slice(0, 120) }
                : {}),
            ...(typeof (input                       
                                  
             ).eventAt === 'number' && Number.isFinite((input                       
                                  
             ).eventAt)
                ? { eventAt: (input                       
                                          
                     ).eventAt }
                : {}),
            ...(Array.isArray((input                       
                                 
             ).causes)
                ? { causes: [...new Set(((input                       
                                         
                     ).causes             ).filter((item)                 => typeof item === 'string' && item !== ''))].slice(0, 20) }
                : {}),
            ...((input                       
                                     
             ).reflection !== undefined
                ? { reflection: (input                       
                                             
                     ).reflection }
                : {}),
            ...((input                       
                                  
             ).profile !== undefined
                ? { profile: (input                       
                                          
                     ).profile }
                : {}),
            ...((input                       
                                  
             ).initial === true ? { initial: true } : {}),
            ...((input                       
                                      
             ).duplicateOf !== undefined
                ? { duplicateOf: (input                       
                                              
                     ).duplicateOf }
                : {}),
            ...(typeof cognitive.stability === 'number' && Number.isFinite(cognitive.stability) ? { stability: Math.max(0, cognitive.stability) } : {}),
            ...(typeof cognitive.difficulty === 'number' && Number.isFinite(cognitive.difficulty) ? { difficulty: clamp01(cognitive.difficulty) } : {}),
            ...(typeof cognitive.utility === 'number' && Number.isFinite(cognitive.utility) ? { utility: clamp01(cognitive.utility) } : {}),
            ...(typeof cognitive.useCount === 'number' && Number.isFinite(cognitive.useCount) ? { useCount: Math.max(0, Math.floor(cognitive.useCount)) } : {}),
            ...(typeof cognitive.lastUsedAt === 'number' && Number.isFinite(cognitive.lastUsedAt) ? { lastUsedAt: cognitive.lastUsedAt } : {}),
            ...(typeof cognitive.validFrom === 'number' && Number.isFinite(cognitive.validFrom) ? { validFrom: cognitive.validFrom } : {}),
            ...(typeof cognitive.validUntil === 'number' && Number.isFinite(cognitive.validUntil) ? { validUntil: cognitive.validUntil } : {}),
            ...(Array.isArray(cognitive.consolidatedFrom) && cognitive.consolidatedFrom.length > 0
                ? { consolidatedFrom: cognitive.consolidatedFrom.map(String) }
                : {}),
            ...(typeof (input                       
                                       
             ).hierarchyKey === 'string' && ((input                       
                                       
             ).hierarchyKey          ).trim() !== ''
                ? { hierarchyKey: ((input                       
                                               
                     ).hierarchyKey          ).trim().slice(0, 500) }
                : {}),
            ...(parseMemoryType(cognitive.memoryType) !== undefined ? { memoryType: parseMemoryType(cognitive.memoryType)  } : {}),
            ...(typeof cognitive.quarantinedAt === 'number' && Number.isFinite(cognitive.quarantinedAt)
                ? {
                    quarantinedAt: cognitive.quarantinedAt,
                    ...(Array.isArray(cognitive.quarantineReasons) && cognitive.quarantineReasons.length > 0
                        ? { quarantineReasons: cognitive.quarantineReasons.map(String) }
                        : {}),
                }
                : {}),
        };
        if (record.kind === 'state' && record.expiredAt === undefined) {
            record.expiredAt = now + 7 * 86400000;
        }
        s.insert(record);
        return { record, deduped: false };
    }
    hasContent(scope             , content        )          {
        const s = this.peek(scope);
        if (!s)
            return false;
        return s.findByContentHash(contentHash(scope, content)) !== undefined;
    }
    findIdsByQuery(scope             , query        )           {
        const s = this.peek(scope);
        if (!s)
            return [];
        const needle = normalizeContent(query);
        if (!needle)
            return [];
        const ids           = [];
        for (const rec of s.records.values()) {
            if (normalizeContent(rec.content).includes(needle))
                ids.push(rec.id);
        }
        return ids;
    }
    purgeExpired(now = Date.now(), skip                                  )           {
        const removed           = [];
        for (const s of this.scopes.values()) {
            if (skip?.(s.scope))
                continue;
            for (const rec of [...s.records.values()]) {
                if (rec.expiredAt !== undefined && rec.expiredAt < now) {
                    s.remove(rec.id);
                    removed.push(rec.id);
                }
            }
        }
        return removed;
    }
    enforceLimit(maxPerScope        , now = Date.now(), skip                                  )           {
        const removed           = [];
        for (const s of this.scopes.values()) {
            if (skip?.(s.scope))
                continue;
            const pinnedCount = [...s.records.values()].filter((r) => (r                        ).pinned === true).length;
            const rankedAll = [...s.records.values()].filter((r) => !isTombstonedRecord(r) && (r                        ).pinned !== true);
            const keepUnpinned = Math.max(0, maxPerScope - pinnedCount);
            if (rankedAll.length <= keepUnpinned)
                continue;
            const ranked = rankedAll
                .filter((r) => !isTombstonedRecord(r) && (r                        ).pinned !== true)
                .map((r) => ({
                id: r.id,
                rank: Math.pow(0.5, Math.max(0, now - r.updatedAt) / 86400000 / 30)
                    * (0.1 + r.importance)
                    * (1 + 0.3 * clamp01((r                   ).utility ?? 0)),
            }))
                .sort((a, b) => b.rank - a.rank);
            for (const r of ranked.slice(keepUnpinned)) {
                s.remove(r.id);
                removed.push(r.id);
            }
        }
        return removed;
    }
    findById(id        )                           {
        return this.scopeOf(id)?.record;
    }
    updateMetrics(id        , patch                                                                                                                                                                                                             )                           {
        const located = this.scopeOf(id);
        if (located === undefined)
            return undefined;
        const record = located.record                   ;
        const next                  = { ...record };
        if (typeof patch.stability === 'number' && Number.isFinite(patch.stability))
            next.stability = Math.max(0, patch.stability);
        if (typeof patch.difficulty === 'number' && Number.isFinite(patch.difficulty))
            next.difficulty = clamp01(patch.difficulty);
        if (typeof patch.utility === 'number' && Number.isFinite(patch.utility))
            next.utility = clamp01(patch.utility);
        if (patch.memoryType !== undefined) {
            const parsed = parseMemoryType(patch.memoryType);
            if (parsed !== undefined)
                next.memoryType = parsed;
        }
        if (typeof patch.useCount === 'number' && Number.isFinite(patch.useCount))
            next.useCount = Math.max(0, Math.floor(patch.useCount));
        if (typeof patch.lastUsedAt === 'number' && Number.isFinite(patch.lastUsedAt))
            next.lastUsedAt = patch.lastUsedAt;
        if (typeof patch.validFrom === 'number' && Number.isFinite(patch.validFrom))
            next.validFrom = patch.validFrom;
        if (typeof patch.validUntil === 'number' && Number.isFinite(patch.validUntil))
            next.validUntil = patch.validUntil;
        if (Array.isArray(patch.consolidatedFrom))
            next.consolidatedFrom = patch.consolidatedFrom.map(String);
        if (typeof patch.quarantinedAt === 'number' && Number.isFinite(patch.quarantinedAt))
            next.quarantinedAt = patch.quarantinedAt;
        if (Array.isArray(patch.quarantineReasons))
            next.quarantineReasons = patch.quarantineReasons.map(String);
        located.store.insert(next);
        return next;
    }
    scopeOf(id        )   
                          
                             
                  {
        for (const store of this.scopes.values()) {
            const record = store.records.get(id);
            if (record !== undefined)
                return { store, record };
        }
        return undefined;
    }
    nearDuplicates(scope             , threshold = 0.92, opts                       = {})                  {
        const store = this.peek(scope);
        return store === undefined ? [] : store.nearDuplicates(threshold, opts);
    }
    findSimilar(vec              , opts                    
                                            
                          
      = {})               {
        const limit = Math.max(0, Math.floor(opts.limit ?? 10));
        const perScope = Math.max(limit, Math.floor(opts.perScope ?? limit));
        const scopes               = [];
        if (opts.scope === undefined) {
            scopes.push(...this.scopes.values());
        }
        else {
            for (const scope of Array.isArray(opts.scope) ? opts.scope : [opts.scope]) {
                const store = this.peek(scope);
                if (store !== undefined)
                    scopes.push(store);
            }
        }
        const out               = [];
        for (const store of scopes)
            out.push(...store.findSimilar(vec, { ...opts, limit: perScope }));
        out.sort((a, b) => b.similarity - a.similarity || a.record.id.localeCompare(b.record.id));
        return out.slice(0, limit);
    }
    lineage(id        )                 {
        const located = this.scopeOf(id);
        if (located === undefined)
            return null;
        const { store, record } = located;
        const children = new Map                  ();
        for (const rec of store.records.values()) {
            const parent = typeof rec.supersedes === 'string' && rec.supersedes ? rec.supersedes : null;
            if (parent === null)
                continue;
            const list = children.get(parent);
            if (list === undefined)
                children.set(parent, [rec.id]);
            else
                list.push(rec.id);
        }
        const visited = new Set        ();
        let rootId = record.id;
        let cursor                           = record;
        while (cursor !== undefined && !visited.has(cursor.id)) {
            visited.add(cursor.id);
            rootId = cursor.id;
            const parentId = typeof cursor.supersedes === 'string' ? cursor.supersedes : undefined;
            cursor = parentId !== undefined ? store.records.get(parentId) : undefined;
        }
        const component                 = [];
        const seen = new Set        ();
        const queue           = [rootId];
        while (queue.length > 0) {
            const nextId = queue.shift() ;
            if (seen.has(nextId))
                continue;
            seen.add(nextId);
            const rec = store.records.get(nextId);
            if (rec === undefined)
                continue;
            component.push(rec);
            for (const childId of children.get(nextId) ?? [])
                queue.push(childId);
        }
        if (!seen.has(id))
            return null;
        component.sort((a, b) => generationOf(a) - generationOf(b) ||
            a.createdAt - b.createdAt ||
            a.id.localeCompare(b.id));
        const entries                 = component.map((rec) => ({
            id: rec.id,
            generation: generationOf(rec),
            supersedes: typeof rec.supersedes === 'string' && rec.supersedes ? rec.supersedes : null,
            supersededBy: [...(children.get(rec.id) ?? [])],
            content: rec.content,
            createdAt: rec.createdAt,
            updatedAt: rec.updatedAt,
            importance: rec.importance,
        }));
        return {
            id,
            scope: store.scope,
            rootId,
            entries,
            currentId: entries[entries.length - 1] .id,
        };
    }
}


//# sourceURL=source/memory-local/src/store.ts