import { noteError } from './errors.ts';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { scopeKind, type ScopeKind } from './scope.ts';
export const SCOPE_META_VERSION = 1;
export const MAX_SCOPE_DESCRIPTION_CHARS = 500;
export type ScopeOrigin = ScopeKind;
export type ScopeMetaStatus = 'pending' | 'ready';
export interface ScopeMeta {
    schemaVersion: number;
    scope: string;
    name?: string;
    description: string;
    origin: ScopeOrigin;
    createdBy: string;
    createdAt: number;
    updatedAt: number;
    generation: string;
    status: ScopeMetaStatus;
}
export function scopeMetaFileName(scope: string): string {
    return `${createHash('sha1').update(scope).digest('hex')}.json`;
}
export interface ScopeMetaWriteInput {
    description: string;
    createdBy: string;
    name?: string;
    status?: ScopeMetaStatus;
}
function asString(value: unknown): string | undefined {
    return typeof value === 'string' && value.length > 0 ? value : undefined;
}
function asTime(value: unknown): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
function parseMeta(raw: unknown, wanted?: string): ScopeMeta | undefined {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw))
        return undefined;
    const value = raw as Record<string, unknown>;
    const scope = asString(value.scope);
    if (scope === undefined)
        return undefined;
    if (wanted !== undefined && scope !== wanted)
        return undefined;
    const description = typeof value.description === 'string' ? value.description : '';
    const originRaw = value.origin;
    const origin: ScopeOrigin = originRaw === 'global' || originRaw === 'project' || originRaw === 'session' || originRaw === 'custom'
        ? originRaw
        : scopeKind(scope);
    const generation = asString(value.generation) ?? randomUUID();
    const status: ScopeMetaStatus = value.status === 'pending' ? 'pending' : 'ready';
    const createdAt = asTime(value.createdAt) || Date.now();
    return {
        schemaVersion: SCOPE_META_VERSION,
        scope,
        ...(asString(value.name) !== undefined ? { name: asString(value.name) } : {}),
        description,
        origin,
        createdBy: asString(value.createdBy) ?? 'unknown',
        createdAt,
        updatedAt: asTime(value.updatedAt) || createdAt,
        generation,
        status,
    };
}
export interface ScopeMetaStoreOptions {
    root: string;
}
export class ScopeMetaStore {
    readonly dir: string;
    constructor(options: ScopeMetaStoreOptions) {
        this.dir = join(options.root, 'scope-meta');
    }
    fileFor(scope: string): string {
        return join(this.dir, scopeMetaFileName(scope));
    }
    get(scope: string): ScopeMeta | undefined {
        let text: string;
        try {
            text = readFileSync(this.fileFor(scope), 'utf8');
        }
        catch {
            return undefined;
        }
        try {
            return parseMeta(JSON.parse(text) as unknown, scope);
        }
        catch {
            return undefined;
        }
    }
    has(scope: string): boolean {
        try {
            return statSync(this.fileFor(scope)).isFile();
        }
        catch {
            return false;
        }
    }
    list(): ScopeMeta[] {
        let entries: string[];
        try {
            entries = readdirSync(this.dir);
        }
        catch {
            return [];
        }
        const out: ScopeMeta[] = [];
        for (const entry of entries) {
            if (!entry.endsWith('.json'))
                continue;
            let text: string;
            try {
                text = readFileSync(join(this.dir, entry), 'utf8');
            }
            catch {
                continue;
            }
            try {
                const meta = parseMeta(JSON.parse(text) as unknown);
                if (meta !== undefined)
                    out.push(meta);
            }
            catch (error) { noteError("source/memory-local/src/scope-meta.ts", error); }
        }
        return out;
    }
    put(scope: string, input: ScopeMetaWriteInput): ScopeMeta {
        const existing = this.get(scope);
        const now = Date.now();
        const name = input.name ?? existing?.name;
        const meta: ScopeMeta = {
            schemaVersion: SCOPE_META_VERSION,
            scope,
            ...(name !== undefined ? { name } : {}),
            description: input.description,
            origin: scopeKind(scope),
            createdBy: existing?.createdBy ?? input.createdBy,
            createdAt: existing?.createdAt ?? now,
            updatedAt: now,
            generation: existing?.generation ?? randomUUID(),
            status: input.status ?? existing?.status ?? 'ready',
        };
        this.write(meta);
        return meta;
    }
    remove(scope: string): void {
        try {
            rmSync(this.fileFor(scope), { force: true });
        }
        catch (error) { noteError("source/memory-local/src/scope-meta.ts", error); }
    }
    private write(meta: ScopeMeta): void {
        mkdirSync(this.dir, { recursive: true });
        const file = this.fileFor(meta.scope);
        const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
        writeFileSync(tmp, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
        renameSync(tmp, file);
    }
}
export interface PruneEmptySessionScopesOptions {
    maxAgeMs: number;
    now?: number;
    hasRecords: (scope: string) => boolean;
    frozen?: (scope: string) => boolean;
}
export function pruneEmptySessionScopes(store: ScopeMetaStore, options: PruneEmptySessionScopesOptions): string[] {
    if (!(options.maxAgeMs > 0))
        return [];
    const now = options.now ?? Date.now();
    const removed: string[] = [];
    for (const meta of store.list()) {
        if (meta.origin !== 'session')
            continue;
        if (options.frozen?.(meta.scope) === true)
            continue;
        if (options.hasRecords(meta.scope))
            continue;
        const age = now - (meta.updatedAt ?? meta.createdAt);
        if (!(age >= options.maxAgeMs))
            continue;
        store.remove(meta.scope);
        removed.push(meta.scope);
    }
    return removed;
}
