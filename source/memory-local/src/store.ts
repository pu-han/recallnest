import { noteError } from './errors.ts';
import { LexicalIndex } from './retrieval/lexical-index.ts';
import { parseMemoryType, type MemoryType } from './cognitive/memory-type.ts';
import { appendFileSync, closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash, randomUUID } from 'node:crypto';
import { decryptContent, encryptContent } from './security.ts';
import { Buffer } from 'node:buffer';
import { dirname, join } from 'node:path';
import type { MemoryRecord, MemorySaveInput, MemoryScope } from 'dsh-memory';
export type { MemoryRecord, MemorySaveInput, MemoryScope } from 'dsh-memory';
export type VectorCompression = 'none' | 'int8';
export interface ScopeStoreEvents {
    onWarn?(message: string): void;
    vectorCompression?: VectorCompression;
}
function fileExists(file: string): boolean {
    try {
        return statSync(file).isFile();
    }
    catch {
        return false;
    }
}
export function scopeFileName(scope: MemoryScope): string {
    if (scope === 'global')
        return 'global.jsonl';
    const hash = createHash('sha1').update(scope).digest('hex');
    return join('projects', `${hash}.jsonl`);
}
export function isCustomScopeKey(scope: MemoryScope): boolean {
    return scope !== 'global' && !scope.startsWith('project:') && !scope.startsWith('session:');
}
export function firstScopeInFile(file: string): MemoryScope | null {
    let text: string;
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
            const rec = JSON.parse(trimmed) as {
                scope?: unknown;
            };
            if (typeof rec.scope === 'string' && rec.scope)
                return rec.scope as MemoryScope;
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
    }
    return null;
}
export function normalizeContent(content: string): string {
    return content.replace(/\s+/g, ' ').trim().toLowerCase();
}
export function contentHash(scope: MemoryScope, content: string): string {
    return createHash('sha1').update(`${scope}::${normalizeContent(content)}`).digest('hex');
}
export function contentOnlyHash(content: string): string {
    return createHash('sha1').update(normalizeContent(content)).digest('hex');
}
export function newId(): string {
    return randomUUID();
}
export interface CognitiveFields {
    generation?: number;
    conflictWith?: string[];
    conflictConfidence?: number;
    dormantAt?: number;
    dormantReason?: string;
    tombstonedAt?: number;
    tombstoneExpiresAt?: number;
    restoredAt?: number;
    stability?: number;
    difficulty?: number;
    utility?: number;
    useCount?: number;
    lastUsedAt?: number;
    validFrom?: number;
    validUntil?: number;
    consolidatedFrom?: string[];
    memoryType?: MemoryType;
    quarantinedAt?: number;
    quarantineReasons?: string[];
}
export type CognitiveRecord = MemoryRecord & CognitiveFields;
export function generationOf(record: MemoryRecord): number {
    const value = (record as CognitiveRecord).generation;
    return typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}
export function isDormantRecord(record: MemoryRecord): boolean {
    return (record as CognitiveRecord).dormantAt !== undefined;
}
export function isQuarantinedRecord(record: MemoryRecord): boolean {
    return (record as CognitiveRecord).quarantinedAt !== undefined;
}
export function isTombstonedRecord(record: MemoryRecord): boolean {
    return (record as CognitiveRecord).tombstonedAt !== undefined;
}
export function clamp01(value: unknown): number {
    const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    return Math.min(1, Math.max(0, n));
}
export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
    const n = Math.min(a.length, b.length);
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < n; i++) {
        const x = a[i]!;
        const y = b[i]!;
        dot += x * y;
        na += x * x;
        nb += y * y;
    }
    if (na === 0 || nb === 0)
        return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
export interface SimilarHit {
    record: MemoryRecord;
    similarity: number;
}
export interface SimilarOptions {
    limit?: number;
    minScore?: number;
    excludeIds?: Iterable<string>;
    includeRetired?: boolean;
    includeTombstoned?: boolean;
}
export interface DuplicatePair {
    a: string;
    b: string;
    similarity: number;
    keepId: string;
    mergeId: string;
}
export interface NearDuplicateOptions {
    limit?: number;
    maxRecords?: number;
    includeRetired?: boolean;
}
export interface LineageEntry {
    id: string;
    generation: number;
    supersedes: string | null;
    supersededBy: string[];
    content: string;
    createdAt: number;
    updatedAt: number;
    importance: number;
}
export interface Lineage {
    id: string;
    scope: MemoryScope;
    rootId: string;
    entries: LineageEntry[];
    currentId: string;
}
const LOCK_TIMEOUT_MS = 15000;
const LOCK_STALE_MS = 10000;
function sleepSync(ms: number): void {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function processAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (err) {
        return (err as NodeJS.ErrnoException).code === 'EPERM';
    }
}
function breakStaleLock(lockPath: string): boolean {
    let age: number;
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
const heldLocks = new Map<string, number>();
function withScopeLock<T>(lockPath: string, fn: () => T, onWarn?: (m: string) => void): T {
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
    let fd: number | null = null;
    let delay = 2;
    const deadline = Date.now() + LOCK_TIMEOUT_MS;
    while (fd === null) {
        try {
            fd = openSync(lockPath, 'wx');
        }
        catch (err) {
            const code = (err as NodeJS.ErrnoException).code;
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
function tmpPathFor(file: string): string {
    return `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
}
function serializeRecord(record: MemoryRecord, encryptKey: Buffer | undefined, encryptTags: readonly string[], encryptAll = false): string {
    const locked = record as MemoryRecord & { contentEnc?: string };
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
function writeJsonlAtomic(file: string, records: Map<string, MemoryRecord>, encryptKey?: Buffer, encryptTags: readonly string[] = ['secret'], encryptAll = false): void {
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
function stampOf(file: string): string {
    try {
        const st = statSync(file);
        return `${st.mtimeMs}:${st.size}`;
    }
    catch {
        return 'missing';
    }
}
function readRecords(file: string, scope: MemoryScope, onWarn?: (m: string) => void, decryptKey?: Buffer, strict = false, stats?: { lines: number }): Map<string, MemoryRecord> {
    const out = new Map<string, MemoryRecord>();
    let text: string;
    try {
        text = readFileSync(file, 'utf8');
    }
    catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT') {
            if (strict)
                throw err;
            onWarn?.(`store: cannot read ${file}: ${(err as Error).message}`);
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
            const rec = JSON.parse(trimmed) as MemoryRecord & { contentEnc?: string };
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

function eventGraphShape(record: MemoryRecord | undefined): string {
    if (record === undefined)
        return '';
    return JSON.stringify([
        record.id, record.scope, record.kind, record.content,
        record.episodeId, record.eventAt, record.createdAt,
        record.validFrom, record.validUntil, record.causes, record.importance,
    ]);
}

export class ScopeStore {
    readonly scope: MemoryScope;
    readonly records = new Map<string, MemoryRecord>();
    readonly lex = new LexicalIndex();
    readonly vectors = new Map<string, Float32Array>();
    readonly embedPending = new Set<string>();
    readonly upserts = new Map<string, MemoryRecord>();
    readonly deletes = new Set<string>();
    version = 0;
    structureVersion = 0;
    linkVersion = 0;
    eventVersion = 0;
    vectorsDirty = false;
    readonly file: string;
    stamp = '';
    checkedAt = 0;
    private vecFile: string;
    private events: ScopeStoreEvents;
    private vecIdentity = '';
    private vecDiskIds = new Set<string>();
    private vecDuplicateAppends = 0;
    get dirty(): boolean {
        return this.upserts.size > 0 || this.deletes.size > 0;
    }
    private expectedDims: number | null = null;
    get lockPath(): string {
        return `${this.file}.lock`;
    }
    constructor(scope: MemoryScope, root: string, events: ScopeStoreEvents = {}) {
        this.scope = scope;
        this.file = join(root, scopeFileName(scope));
        this.vecFile = join(root, scopeFileName(scope).replace(/\.jsonl$/, '.vec'));
        this.lexPath = join(root, scopeFileName(scope).replace(/\.jsonl$/, '.lex.json.gz'));
        this.events = events;
    }
    setVecIdentity(model: string, dims: number, pooling?: string): void {
        this.vecIdentity = pooling !== undefined && pooling !== '' && pooling !== 'auto'
            ? `${model}\t${dims}\t${pooling}`
            : `${model}\t${dims}`;
        this.expectedDims = Number.isFinite(dims) && dims > 0 ? dims : null;
    }
    private identityMatches(header: string): boolean {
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
    get size(): number {
        return this.records.size;
    }
    insert(record: MemoryRecord): void {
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
    remove(id: string): boolean {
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
    private readonly lexPath: string;
    private lexDirty = false;
    private lexSnapMeta: { stamp: string; count: number } | null = null;
    private readonly fresh = new Set<string>();
    private readonly hashIndex = new Map<string, string>();
    private appendsSinceCompact = 0;
    lineCount = 0;

    noteAppend(appended: number): void {
        this.fresh.clear();
        this.appendsSinceCompact += 1;
        this.lineCount += appended;
    }

    noteRewrite(liveRecords: number): void {
        this.fresh.clear();
        this.appendsSinceCompact = 0;
        this.lineCount = liveRecords;
    }

    findByContentHash(hash: string): MemoryRecord | undefined {
        const id = this.hashIndex.get(hash);
        return id === undefined ? undefined : this.records.get(id);
    }

    canAppend(): boolean {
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

    restoreLexSnapshot(): void {
        try {
            if (!existsSync(this.lexPath))
                return;
            const raw = JSON.parse(gunzipSync(readFileSync(this.lexPath)).toString('utf8')) as {
                v?: number;
                stamp?: string;
                count?: number;
                lex?: unknown;
            };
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

    flushLex(force = false): void {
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
            this.events.onWarn?.(`lex 快照写入失败（下次重建）：${(error as Error)?.message ?? String(error)}`);
        }
    }

    replaceRecords(next: Map<string, MemoryRecord>): void {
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
    removeFiles(): boolean {
        let removed = false;
        for (const file of [this.file, this.vecFile, this.lexPath]) {
            try {
                rmSync(file, { force: true });
                removed = true;
            }
            catch (err) {
                this.events.onWarn?.(`store: cannot remove ${file}: ${(err as Error).message}`);
            }
        }
        return removed;
    }
    setVector(id: string, vec: Float32Array): void {
        this.vectors.set(id, vec);
        this.vectorsDirty = true;
    }
    appendVector(id: string, vec: Float32Array): void {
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
            this.events.onWarn?.(`vec: append failed: ${(err as Error).message}`);
        }
    }
    private readHeader(): string {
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
    private writeSidecar(): void {
        withScopeLock(this.lockPath, () => this.writeSidecarLocked(), this.events.onWarn);
    }
    private writeSidecarLocked(): void {
        mkdirSync(dirname(this.vecFile), { recursive: true });
        const lines: string[] = [];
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
    private readSidecarEntries(): Map<string, string> {
        const out = new Map<string, string>();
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
    flushVectors(): void {
        if (!this.vectorsDirty)
            return;
        try {
            this.writeSidecar();
            this.vectorsDirty = false;
        }
        catch (err) {
            this.events.onWarn?.(`vec: flush failed: ${(err as Error).message}`);
        }
    }
    loadVectors(): void {
        if (!existsSync(this.vecFile))
            return;
        try {
            const text = readFileSync(this.vecFile, 'utf8');
            let sawHeader = false;
            let sawData = false;
            const discard = (why: string) => {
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
            this.events.onWarn?.(`vec: load failed: ${(err as Error).message}`);
        }
    }
    retiredIds(): Set<string> {
        const ids = new Set<string>();
        for (const rec of this.records.values()) {
            if (typeof rec.supersedes === 'string' && rec.supersedes)
                ids.add(rec.supersedes);
        }
        return ids;
    }
    findSimilar(vec: Float32Array, opts: SimilarOptions = {}): SimilarHit[] {
        const limit = Math.max(0, Math.floor(opts.limit ?? 10));
        const minScore = opts.minScore ?? 0;
        const excluded = new Set(opts.excludeIds ?? []);
        const retired = opts.includeRetired === true ? null : this.retiredIds();
        const out: SimilarHit[] = [];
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
    nearDuplicates(threshold = 0.92, opts: NearDuplicateOptions = {}): DuplicatePair[] {
        const limit = Math.max(0, Math.floor(opts.limit ?? 100));
        const maxRecords = Math.max(2, Math.floor(opts.maxRecords ?? 2000));
        const retired = opts.includeRetired === true ? null : this.retiredIds();
        const candidates: Array<{
            id: string;
            rec: MemoryRecord;
            vec: Float32Array;
        }> = [];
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
        const pairs: DuplicatePair[] = [];
        for (let i = 0; i < chosen.length; i++) {
            for (let j = i + 1; j < chosen.length; j++) {
                const similarity = cosineSimilarity(chosen[i]!.vec, chosen[j]!.vec);
                if (similarity < threshold)
                    continue;
                const preferred = preferredVersion(chosen[i]!.rec, chosen[j]!.rec);
                pairs.push({
                    a: chosen[i]!.id,
                    b: chosen[j]!.id,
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
export function preferredVersion(a: MemoryRecord, b: MemoryRecord): {
    keepId: string;
    mergeId: string;
} {
    const byGeneration = generationOf(a) - generationOf(b);
    if (byGeneration !== 0)
        return byGeneration > 0 ? { keepId: a.id, mergeId: b.id } : { keepId: b.id, mergeId: a.id };
    if (a.updatedAt !== b.updatedAt)
        return a.updatedAt > b.updatedAt ? { keepId: a.id, mergeId: b.id } : { keepId: b.id, mergeId: a.id };
    if (a.importance !== b.importance)
        return a.importance > b.importance ? { keepId: a.id, mergeId: b.id } : { keepId: b.id, mergeId: a.id };
    return a.id.localeCompare(b.id) <= 0 ? { keepId: a.id, mergeId: b.id } : { keepId: b.id, mergeId: a.id };
}
export function encodeVec(vec: Float32Array, compression: VectorCompression = 'none'): string {
    if (compression === 'int8') {
        const max = vec.reduce((value, item) => Math.max(value, Math.abs(item)), 0);
        if (Number.isFinite(max)) {
            const scale = max > 0 ? max / 127 : 0;
            const int8 = new Int8Array(vec.length);
            if (scale > 0) {
                for (let i = 0; i < vec.length; i++) {
                    const item = Number.isFinite(vec[i]!) ? vec[i]! : 0;
                    int8[i] = Math.max(-127, Math.min(127, Math.round(item / scale)));
                }
            }
            return `q1:${Buffer.from(int8.buffer, int8.byteOffset, int8.byteLength).toString('base64')}:${scale}`;
        }
    }
    return Buffer.from(vec.buffer, vec.byteOffset, vec.byteLength).toString('base64');
}
export function decodeVec(text: string): Float32Array | null {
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
                out[i] = int8[i]! * scale;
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
export interface MemoryStoreEvents {
    onWarn?(message: string): void;
    onFlush?(): void;
    refreshTtlMs?: number;
    encryptKey?: Buffer;
    encryptTags?: string[];
    encryptAll?: boolean;
    vectorCompression?: VectorCompression;
}
export class MemoryStore {
    readonly root: string;
    private scopes = new Map<string, ScopeStore>();
    private loaded = new Set<string>();
    private fileNames = new Map<MemoryScope, string>();
    private scopeIndex = new Map<string, MemoryScope>();
    private scopeIndexLoaded = false;
    private scopeIndexDirty = false;
    private flushTimer: ReturnType<typeof setTimeout> | null = null;
    private events: MemoryStoreEvents;
    private refreshTtlMs: number;
    private vecIdentity = '';
    constructor(root: string, events: MemoryStoreEvents = {}) {
        this.root = root;
        this.events = events;
        this.refreshTtlMs = events.refreshTtlMs ?? 1000;
        mkdirSync(join(root, 'projects'), { recursive: true });
    }
    setVecIdentity(model: string, dims: number, pooling?: string): void {
        this.vecIdentity = pooling !== undefined && pooling !== '' && pooling !== 'auto'
            ? `${model}\t${dims}\t${pooling}`
            : `${model}\t${dims}`;
        for (const s of this.scopes.values())
            s.setVecIdentity(model, dims, pooling);
    }
    loadAll(wanted: MemoryScope[]): void {
        for (const scope of wanted)
            this.scope(scope);
    }
    private loadScope(scope: MemoryScope): void {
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
    private refreshFromDisk(s: ScopeStore): void {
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
    scope(scope: MemoryScope): ScopeStore {
        let s = this.scopes.get(scope);
        if (!s) {
            s = new ScopeStore(scope, this.root, this.events);
            if (this.vecIdentity) {
                const [model, dims, pooling] = this.vecIdentity.split('\t');
                s.setVecIdentity(model!, Number(dims), pooling);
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
    peek(scope: MemoryScope): ScopeStore | undefined {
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
    customScopeCount(): number {
        const seen = new Set<MemoryScope>();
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
    allScopes(): ScopeStore[] {
        return [...this.scopes.values()];
    }
    findByContent(content: string, opts: { kind?: string; excludeScope?: string } = {}) {
        const target = contentOnlyHash(content);
        const hits: Array<{ record: MemoryRecord; scope: MemoryScope }> = [];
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
    loadDiscovered(): MemoryScope[] {
        this.ensureScopeIndex();
        const discovered: MemoryScope[] = [];
        const seen = new Set<string>();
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
    private scopeIndexFilePath(): string {
        return join(this.root, 'scopes.index.json');
    }
    private ensureScopeIndex(): void {
        if (this.scopeIndexLoaded)
            return;
        this.scopeIndexLoaded = true;
        try {
            const raw = JSON.parse(readFileSync(this.scopeIndexFilePath(), 'utf8')) as {
                files?: unknown;
            };
            const files = raw.files;
            if (files !== null && typeof files === 'object') {
                for (const [file, scope] of Object.entries(files as Record<string, unknown>)) {
                    if (typeof scope === 'string' && scope !== '')
                        this.scopeIndex.set(file, scope as MemoryScope);
                }
            }
        }
        catch (error) {
            if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT')
                noteError("source/memory-local/src/store.ts", error);
        }
    }
    private saveScopeIndex(): void {
        this.scopeIndexDirty = false;
        try {
            const files: Record<string, string> = {};
            for (const [file, scope] of this.scopeIndex)
                files[file] = scope;
            const tmp = `${this.scopeIndexFilePath()}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
            writeFileSync(tmp, `${JSON.stringify({ schemaVersion: 1, files }, null, 2)}\n`, 'utf8');
            renameSync(tmp, this.scopeIndexFilePath());
        }
        catch (error) { noteError("source/memory-local/src/store.ts", error); }
    }
    private rememberScopeFile(scope: MemoryScope): void {
        if (!this.scopeIndexLoaded)
            this.ensureScopeIndex();
        const file = this.fileNames.get(scope) ?? scopeFileName(scope);
        if (this.scopeIndex.get(file) !== scope) {
            this.scopeIndex.set(file, scope);
            this.scopeIndexDirty = true;
            this.saveScopeIndex();
        }
    }
    private fileFor(scope: MemoryScope): string {
        return join(this.root, this.fileNames.get(scope) ?? scopeFileName(scope));
    }
    private isRemovable(scope: MemoryScope): boolean {
        return scope !== 'global';
    }
    anyDirty(): boolean {
        for (const s of this.scopes.values())
            if (s.dirty)
                return true;
        return false;
    }
    touch(record: MemoryRecord): void {
        const s = this.scopes.get(record.scope);
        if (!s || !s.records.has(record.id))
            return;
        s.insert(record);
    }
    scheduleFlush(delayMs = 500): void {
        if (this.flushTimer)
            return;
        this.flushTimer = setTimeout(() => {
            this.flushTimer = null;
            try {
                this.flush();
            }
            catch (error) {
                this.events.onWarn?.(`自动 flush 失败：${(error as Error)?.message ?? String(error)}`);
            }
        }, delayMs);
        this.flushTimer.unref?.();
    }
    compactScope(scope: MemoryScope): void {
        const s = this.scope(scope);
        for (const record of s.records.values())
            s.upserts.set(record.id, record);
        s.noteAppend(512);
        this.flush();
    }
    flush(): void {
        let flushed = false;
        for (const s of this.scopes.values()) {
            if (!s.dirty)
                continue;
            flushed = true;
            try {
                this.flushScope(s);
            }
            catch (error) {
                this.events.onWarn?.(`flush 失败（增量保留，稍后重试）：${(error as Error)?.message ?? String(error)}`);
            }
        }
        for (const s of this.scopes.values()) {
            try {
                s.flushVectors();
            }
            catch (error) {
                this.events.onWarn?.(`vec flush 失败（稍后重试）：${(error as Error)?.message ?? String(error)}`);
            }
            s.flushLex(false);
        }
        if (flushed)
            this.events.onFlush?.();
    }
    private flushScope(s: ScopeStore): void {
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
                    this.events.onWarn?.(`追加落盘失败，回退整写：${(error as Error)?.message ?? String(error)}`);
                }
            }
            let merged: Map<string, MemoryRecord>;
            try {
                const currentStamp = fileExists(file) ? stampOf(file) : 'missing';
                const stats = { lines: 0 };
                merged = currentStamp === s.stamp && s.stamp !== 'missing' && s.stamp !== ''
                    ? new Map(s.records)
                    : (fileExists(file) ? readRecords(file, s.scope, (m) => this.events.onWarn?.(m), this.events.encryptKey, true, stats) : new Map<string, MemoryRecord>());
                if (stats.lines > 0)
                    s.lineCount = stats.lines;
            }
            catch (error) {
                this.events.onWarn?.(`flush 中止：${file} 读取失败，避免覆盖已有记录（${(error as Error).message}）`);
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
    close(): void {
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
                this.events.onWarn?.(`lex 快照收尾失败：${(error as Error)?.message ?? String(error)}`);
            }
        }
    }
    save(input: MemorySaveInput, defaults: {
        importance: number;
        source: MemoryRecord['source'];
    }): {
        record: MemoryRecord;
        deduped: boolean;
    } {
        const s = this.scope(input.scope);
        const hash = contentHash(input.scope, input.content);
        const deduped = s.findByContentHash(hash);
        if (deduped !== undefined && !isTombstonedRecord(deduped)) {
            if ((input as MemorySaveInput & {
                candidate?: unknown;
            }).candidate === true && (deduped as MemoryRecord & {
                candidate?: unknown;
            }).candidate !== true)
                return { record: deduped, deduped: true };
            const rec = deduped;
            {
                rec.updatedAt = Date.now();
                rec.accessCount += 1;
                rec.importance = Math.max(rec.importance, input.importance ?? defaults.importance);
                const mergedTags = new Set([...(Array.isArray(rec.tags) ? rec.tags.map(String) : []), ...(Array.isArray(input.tags) ? input.tags.map(String) : [])]);
                if (mergedTags.size > 0)
                    rec.tags = [...mergedTags];
                const incomingType = parseMemoryType((input as { memoryType?: unknown }).memoryType);
                if (incomingType !== undefined && rec.memoryType === undefined)
                    rec.memoryType = incomingType;
                delete (rec as CognitiveRecord).dormantAt;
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
                const recDueAt = (input as MemorySaveInput & {
                    dueAt?: unknown;
                }).dueAt;
                if (typeof recDueAt === 'number' && Number.isFinite(recDueAt))
                    (rec as MemoryRecord & { dueAt?: number }).dueAt = recDueAt;
                if ((input as MemorySaveInput & {
                    candidate?: unknown;
                }).candidate === true)
                    (rec as MemoryRecord & { candidate?: boolean }).candidate = true;
                else
                    delete (rec as MemoryRecord & { candidate?: boolean }).candidate;
                if ((input as MemorySaveInput & {
                    initial?: unknown;
                }).initial === true) {
                    ;
                    (rec as MemoryRecord & {
                        initial?: boolean;
                    }).initial = true;
                }
                const triggers = (input as MemorySaveInput & {
                    triggers?: unknown;
                }).triggers;
                if (Array.isArray(triggers))
                    (rec as MemoryRecord & {
                        triggers?: string[];
                    }).triggers = triggers.map(String);
                const hierarchyKey = (input as MemorySaveInput & {
                    hierarchyKey?: unknown;
                }).hierarchyKey;
                if (typeof hierarchyKey === 'string' && hierarchyKey.trim() !== '')
                    (rec as MemoryRecord & {
                        hierarchyKey?: string;
                    }).hierarchyKey = hierarchyKey.trim().slice(0, 500);
                s.insert(rec);
                return { record: rec, deduped: true };
            }
        }
        const now = Date.now();
        const cognitive = input as MemorySaveInput & CognitiveFields;
        const explicitGeneration = typeof cognitive.generation === 'number' && Number.isFinite(cognitive.generation) && cognitive.generation >= 1
            ? Math.floor(cognitive.generation)
            : undefined;
        const supersededTarget = input.supersedes !== undefined ? s.records.get(input.supersedes) : undefined;
        const generation = explicitGeneration ?? (supersededTarget !== undefined ? generationOf(supersededTarget) + 1 : 1);
        const recordDueAt = (input as MemorySaveInput & {
            dueAt?: unknown;
        }).dueAt;
        const record: MemoryRecord = {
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
            ...((input as MemorySaveInput & {
                candidate?: unknown;
            }).candidate === true ? { candidate: true } : {}),
            ...(Array.isArray((input as MemorySaveInput & {
                attachments?: unknown;
            }).attachments)
                ? { attachments: ((input as MemorySaveInput & {
                        attachments?: unknown;
                    }).attachments as unknown[]).filter((item) => item !== null && typeof item === 'object').slice(0, 6) }
                : {}),
            ...(Array.isArray((input as MemorySaveInput & {
                triggers?: unknown;
            }).triggers)
                ? { triggers: ((input as MemorySaveInput & {
                        triggers?: unknown;
                    }).triggers as unknown[]).map(String) }
                : {}),
            ...(typeof (input as MemorySaveInput & {
                confidence?: unknown;
            }).confidence === 'number' && Number.isFinite((input as MemorySaveInput & {
                confidence?: unknown;
            }).confidence)
                ? { confidence: clamp01((input as MemorySaveInput & {
                        confidence?: unknown;
                    }).confidence) }
                : {}),
            ...(typeof (input as MemorySaveInput & {
                evidence?: unknown;
            }).evidence === 'string' && ((input as MemorySaveInput & {
                evidence?: unknown;
            }).evidence as string).trim() !== ''
                ? { evidence: ((input as MemorySaveInput & {
                        evidence?: unknown;
                    }).evidence as string).trim().slice(0, 500) }
                : {}),
            ...(typeof (input as MemorySaveInput & {
                trust?: unknown;
            }).trust === 'string' && ((input as MemorySaveInput & {
                trust?: unknown;
            }).trust as string).trim() !== ''
                ? { trust: ((input as MemorySaveInput & {
                        trust?: unknown;
                    }).trust as string).trim().slice(0, 32) }
                : {}),
            ...((input as MemorySaveInput & {
                encoding?: unknown;
            }).encoding !== undefined && (input as MemorySaveInput & {
                encoding?: unknown;
            }).encoding !== null && typeof (input as MemorySaveInput & {
                encoding?: unknown;
            }).encoding === 'object'
                ? { encoding: (input as MemorySaveInput & {
                        encoding?: unknown;
                    }).encoding }
                : {}),
            ...(Array.isArray((input as MemorySaveInput & {
                derivedFrom?: unknown;
            }).derivedFrom)
                ? { derivedFrom: ((input as MemorySaveInput & {
                        derivedFrom?: unknown;
                    }).derivedFrom as unknown[]).map(String).slice(0, 20) }
                : {}),
            ...(typeof (input as MemorySaveInput & {
                episodeId?: unknown;
            }).episodeId === 'string' && ((input as MemorySaveInput & {
                episodeId?: unknown;
            }).episodeId as string).trim() !== ''
                ? { episodeId: ((input as MemorySaveInput & {
                        episodeId?: unknown;
                    }).episodeId as string).trim().slice(0, 120) }
                : {}),
            ...(typeof (input as MemorySaveInput & {
                eventAt?: unknown;
            }).eventAt === 'number' && Number.isFinite((input as MemorySaveInput & {
                eventAt?: unknown;
            }).eventAt)
                ? { eventAt: (input as MemorySaveInput & {
                        eventAt?: unknown;
                    }).eventAt }
                : {}),
            ...(Array.isArray((input as MemorySaveInput & {
                causes?: unknown;
            }).causes)
                ? { causes: [...new Set(((input as MemorySaveInput & {
                        causes?: unknown;
                    }).causes as unknown[]).filter((item): item is string => typeof item === 'string' && item !== ''))].slice(0, 20) }
                : {}),
            ...((input as MemorySaveInput & {
                reflection?: unknown;
            }).reflection !== undefined
                ? { reflection: (input as MemorySaveInput & {
                        reflection?: unknown;
                    }).reflection }
                : {}),
            ...((input as MemorySaveInput & {
                profile?: unknown;
            }).profile !== undefined
                ? { profile: (input as MemorySaveInput & {
                        profile?: unknown;
                    }).profile }
                : {}),
            ...((input as MemorySaveInput & {
                initial?: unknown;
            }).initial === true ? { initial: true } : {}),
            ...((input as MemorySaveInput & {
                duplicateOf?: unknown;
            }).duplicateOf !== undefined
                ? { duplicateOf: (input as MemorySaveInput & {
                        duplicateOf?: unknown;
                    }).duplicateOf }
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
            ...(typeof (input as MemorySaveInput & {
                hierarchyKey?: unknown;
            }).hierarchyKey === 'string' && ((input as MemorySaveInput & {
                hierarchyKey?: unknown;
            }).hierarchyKey as string).trim() !== ''
                ? { hierarchyKey: ((input as MemorySaveInput & {
                        hierarchyKey?: unknown;
                    }).hierarchyKey as string).trim().slice(0, 500) }
                : {}),
            ...(parseMemoryType(cognitive.memoryType) !== undefined ? { memoryType: parseMemoryType(cognitive.memoryType)! } : {}),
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
    hasContent(scope: MemoryScope, content: string): boolean {
        const s = this.peek(scope);
        if (!s)
            return false;
        return s.findByContentHash(contentHash(scope, content)) !== undefined;
    }
    findIdsByQuery(scope: MemoryScope, query: string): string[] {
        const s = this.peek(scope);
        if (!s)
            return [];
        const needle = normalizeContent(query);
        if (!needle)
            return [];
        const ids: string[] = [];
        for (const rec of s.records.values()) {
            if (normalizeContent(rec.content).includes(needle))
                ids.push(rec.id);
        }
        return ids;
    }
    purgeExpired(now = Date.now(), skip?: (scope: MemoryScope) => boolean): string[] {
        const removed: string[] = [];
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
    enforceLimit(maxPerScope: number, now = Date.now(), skip?: (scope: MemoryScope) => boolean): string[] {
        const removed: string[] = [];
        for (const s of this.scopes.values()) {
            if (skip?.(s.scope))
                continue;
            const pinnedCount = [...s.records.values()].filter((r) => (r as { pinned?: boolean }).pinned === true).length;
            const rankedAll = [...s.records.values()].filter((r) => !isTombstonedRecord(r) && (r as { pinned?: boolean }).pinned !== true);
            const keepUnpinned = Math.max(0, maxPerScope - pinnedCount);
            if (rankedAll.length <= keepUnpinned)
                continue;
            const ranked = rankedAll
                .filter((r) => !isTombstonedRecord(r) && (r as { pinned?: boolean }).pinned !== true)
                .map((r) => ({
                id: r.id,
                rank: Math.pow(0.5, Math.max(0, now - r.updatedAt) / 86400000 / 30)
                    * (0.1 + r.importance)
                    * (1 + 0.3 * clamp01((r as CognitiveRecord).utility ?? 0)),
            }))
                .sort((a, b) => b.rank - a.rank);
            for (const r of ranked.slice(keepUnpinned)) {
                s.remove(r.id);
                removed.push(r.id);
            }
        }
        return removed;
    }
    findById(id: string): MemoryRecord | undefined {
        return this.scopeOf(id)?.record;
    }
    updateMetrics(id: string, patch: Partial<Pick<CognitiveFields, 'stability' | 'difficulty' | 'utility' | 'useCount' | 'lastUsedAt' | 'validFrom' | 'validUntil' | 'consolidatedFrom' | 'memoryType' | 'quarantinedAt' | 'quarantineReasons'>>): MemoryRecord | undefined {
        const located = this.scopeOf(id);
        if (located === undefined)
            return undefined;
        const record = located.record as CognitiveRecord;
        const next: CognitiveRecord = { ...record };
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
    scopeOf(id: string): {
        store: ScopeStore;
        record: MemoryRecord;
    } | undefined {
        for (const store of this.scopes.values()) {
            const record = store.records.get(id);
            if (record !== undefined)
                return { store, record };
        }
        return undefined;
    }
    nearDuplicates(scope: MemoryScope, threshold = 0.92, opts: NearDuplicateOptions = {}): DuplicatePair[] {
        const store = this.peek(scope);
        return store === undefined ? [] : store.nearDuplicates(threshold, opts);
    }
    findSimilar(vec: Float32Array, opts: SimilarOptions & {
        scope?: MemoryScope | MemoryScope[];
        perScope?: number;
    } = {}): SimilarHit[] {
        const limit = Math.max(0, Math.floor(opts.limit ?? 10));
        const perScope = Math.max(limit, Math.floor(opts.perScope ?? limit));
        const scopes: ScopeStore[] = [];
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
        const out: SimilarHit[] = [];
        for (const store of scopes)
            out.push(...store.findSimilar(vec, { ...opts, limit: perScope }));
        out.sort((a, b) => b.similarity - a.similarity || a.record.id.localeCompare(b.record.id));
        return out.slice(0, limit);
    }
    lineage(id: string): Lineage | null {
        const located = this.scopeOf(id);
        if (located === undefined)
            return null;
        const { store, record } = located;
        const children = new Map<string, string[]>();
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
        const visited = new Set<string>();
        let rootId = record.id;
        let cursor: MemoryRecord | undefined = record;
        while (cursor !== undefined && !visited.has(cursor.id)) {
            visited.add(cursor.id);
            rootId = cursor.id;
            const parentId = typeof cursor.supersedes === 'string' ? cursor.supersedes : undefined;
            cursor = parentId !== undefined ? store.records.get(parentId) : undefined;
        }
        const component: MemoryRecord[] = [];
        const seen = new Set<string>();
        const queue: string[] = [rootId];
        while (queue.length > 0) {
            const nextId = queue.shift()!;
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
        const entries: LineageEntry[] = component.map((rec) => ({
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
            currentId: entries[entries.length - 1]!.id,
        };
    }
}
