import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DEFAULT_CONFIG_FRESHNESS_TTL_MS, fileStamp } from './freshness.ts';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
export const BLOCKS_VERSION = 1;
export type BlockLevel = 'session' | 'workspace';
export interface MemoryBlock {
    id: string;
    level: BlockLevel;
    scope?: string;
    recordId?: string;
    prefix?: string;
    recordKind?: string;
    createdAt: number;
    createdBy: string;
    reason?: string;
}
interface BlocksFile {
    version?: number;
    key?: unknown;
    level?: unknown;
    blocks?: unknown;
}
export interface MemoryBlockInput {
    id?: string;
    scope?: string;
    recordId?: string;
    prefix?: string;
    recordKind?: string;
    createdAt?: number;
    createdBy?: string;
    reason?: string;
}
const MAX_BLOCKS_PER_FILE = 500;
function safeSessionName(sessionId: string): string {
    const cleaned = sessionId.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);
    if (cleaned === sessionId && cleaned !== '')
        return cleaned;
    const base = cleaned === '' ? 'session' : cleaned.slice(0, 64);
    return `${base}-${createHash('sha1').update(sessionId).digest('hex').slice(0, 8)}`;
}
function workspaceFileName(workspace: string): string {
    return `${createHash('sha1').update(workspace).digest('hex').slice(0, 20)}.json`;
}
function cleanText(raw: unknown, max: number): string | undefined {
    if (typeof raw !== 'string')
        return undefined;
    const value = raw.replace(/\s+/g, ' ').trim();
    return value === '' ? undefined : value.slice(0, max);
}
function parseBlock(raw: unknown, level: BlockLevel): MemoryBlock | undefined {
    if (raw === null || typeof raw !== 'object')
        return undefined;
    const item = raw as Record<string, unknown>;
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
        ...(cleanText(item.recordKind, 64) !== undefined ? { recordKind: cleanText(item.recordKind, 64)! } : {}),
        createdAt,
        createdBy: cleanText(item.createdBy, 128) ?? 'agent',
        ...(cleanText(item.reason, 500) !== undefined ? { reason: cleanText(item.reason, 500)! } : {}),
    };
}
function cleanBlocks(raw: unknown, level: BlockLevel): MemoryBlock[] {
    if (!Array.isArray(raw))
        return [];
    const out: MemoryBlock[] = [];
    const seen = new Set<string>();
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
export interface MemoryBlocksStoreOptions {
    [key: string]: any;
    root: string;
    warn?: (message: string) => void;
    refreshTtlMs?: number;
}
export class MemoryBlocksStore {
    private readonly dir: string;
    private readonly warn: (message: string) => void;
    private readonly cache = new Map<string, {
        blocks: MemoryBlock[];
        stamp: string;
        checkedAt: number;
    }>();
    private readonly refreshTtlMs: number;
    private lastCheckAt = 0;
    constructor(options: MemoryBlocksStoreOptions) {
        this.dir = join(options.root, 'blocks');
        this.warn = options.warn ?? ((message) => console.warn(message));
        this.refreshTtlMs = options.refreshTtlMs ?? DEFAULT_CONFIG_FRESHNESS_TTL_MS;
    }
    private fileOf(level: BlockLevel, key: string): string {
        return level === 'session'
            ? join(this.dir, 'session', `${safeSessionName(key)}.json`)
            : join(this.dir, 'workspace', workspaceFileName(key));
    }
    private cacheKey(level: BlockLevel, key: string): string {
        return `${level}:${key}`;
    }
    list(level: BlockLevel, key: string): MemoryBlock[] {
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
        let blocks: MemoryBlock[] = [];
        try {
            if (existsSync(file)) {
                const parsed = JSON.parse(readFileSync(file, 'utf8')) as BlocksFile;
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
    add(level: BlockLevel, key: string, block: MemoryBlockInput): MemoryBlock[] {
        const current = this.list(level, key);
        const full: MemoryBlock = {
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
    remove(level: BlockLevel, key: string, match: {
        id?: string;
        scope?: string;
        recordId?: string;
        prefix?: string;
    }): MemoryBlock[] {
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
    clear(level: BlockLevel, key: string): MemoryBlock[] {
        return this.write(level, key, []);
    }
    invalidate(level: BlockLevel, key: string): void {
        this.cache.delete(this.cacheKey(level, key.trim()));
    }
    private write(level: BlockLevel, key: string, blocks: MemoryBlock[]): MemoryBlock[] {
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
function sameTarget(a: MemoryBlock, b: MemoryBlock): boolean {
    if (a.scope !== undefined && b.scope !== undefined)
        return a.scope === b.scope;
    if (a.scope !== undefined || b.scope !== undefined)
        return false;
    return (a.recordId ?? a.prefix) === (b.recordId ?? b.prefix);
}
export function blockMatchesRecord(block: MemoryBlock, record: {
    id: string;
    scope: string;
}): boolean {
    if (block.scope !== undefined)
        return block.scope === record.scope;
    if (block.recordId !== undefined && block.recordId === record.id)
        return true;
    if (block.prefix !== undefined && record.id.startsWith(block.prefix))
        return true;
    return false;
}
