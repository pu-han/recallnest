import { noteError } from './errors.ts';
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { isWellFormedScopeKey, normalizeScopeKey } from './scope.ts';
export const GRANTS_VERSION = 1;
export type GrantPermission = 'read' | 'write';
export interface ScopeGrant {
    id: string;
    scope: string;
    permissions: GrantPermission[];
    duration: 'session';
    sessionId: string;
    grantedBy: string;
    grantedAt: number;
    expiresAt?: number;
    revokedAt?: number;
    scopeGeneration?: string;
}
interface GrantFile {
    version: number;
    sessionId: string;
    grants: ScopeGrant[];
}
function safeName(sessionId: string): string {
    const cleaned = sessionId.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 80);
    if (cleaned === sessionId && cleaned !== '')
        return cleaned;
    const base = cleaned === '' ? 'session' : cleaned.slice(0, 64);
    return `${base}-${createHash('sha1').update(sessionId).digest('hex').slice(0, 8)}`;
}
function asString(value: unknown): string | undefined {
    return typeof value === 'string' && value.length > 0 ? value : undefined;
}
function cleanPermissions(raw: unknown): GrantPermission[] {
    if (!Array.isArray(raw))
        return [];
    const out: GrantPermission[] = [];
    for (const item of raw) {
        if ((item === 'read' || item === 'write') && !out.includes(item))
            out.push(item);
    }
    return out;
}
function parseGrant(raw: unknown, sessionId: string): ScopeGrant | undefined {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw))
        return undefined;
    const value = raw as Record<string, unknown>;
    const rawScope = asString(value.scope);
    const id = asString(value.id);
    if (rawScope === undefined || id === undefined)
        return undefined;
    const scope = normalizeScopeKey(rawScope);
    const permissions = cleanPermissions(value.permissions);
    if (permissions.length === 0)
        return undefined;
    return {
        id,
        scope,
        permissions,
        duration: 'session',
        sessionId: asString(value.sessionId) ?? sessionId,
        grantedBy: asString(value.grantedBy) ?? 'user',
        grantedAt: typeof value.grantedAt === 'number' && Number.isFinite(value.grantedAt) ? value.grantedAt : Date.now(),
        ...(typeof value.expiresAt === 'number' && Number.isFinite(value.expiresAt) ? { expiresAt: value.expiresAt } : {}),
        ...(typeof value.revokedAt === 'number' && Number.isFinite(value.revokedAt) ? { revokedAt: value.revokedAt } : {}),
        ...(asString(value.scopeGeneration) !== undefined ? { scopeGeneration: asString(value.scopeGeneration) } : {}),
    };
}
export interface SessionGrantsStoreOptions {
    root: string;
}
export interface ScopeGrantInput {
    scope: string;
    permissions: readonly GrantPermission[];
    grantedBy?: string;
    expiresAt?: number;
    scopeGeneration?: string;
}
export class SessionGrantsStore {
    readonly dir: string;
    constructor(options: SessionGrantsStoreOptions) {
        this.dir = join(options.root, 'grants');
    }
    fileFor(sessionId: string): string {
        return join(this.dir, `${safeName(sessionId)}.json`);
    }
    list(sessionId: string): ScopeGrant[] {
        const file = this.fileFor(sessionId);
        let text: string;
        try {
            text = readFileSync(file, 'utf8');
        }
        catch {
            return [];
        }
        let raw: unknown;
        try {
            raw = JSON.parse(text) as unknown;
        }
        catch {
            return [];
        }
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw))
            return [];
        const grants = (raw as {
            grants?: unknown;
        }).grants;
        if (!Array.isArray(grants))
            return [];
        const now = Date.now();
        const out: ScopeGrant[] = [];
        for (const item of grants) {
            const grant = parseGrant(item, sessionId);
            if (grant === undefined)
                continue;
            if (grant.revokedAt !== undefined)
                continue;
            if (grant.expiresAt !== undefined && grant.expiresAt <= now)
                continue;
            out.push(grant);
        }
        return out;
    }
    listAll(): ScopeGrant[] {
        let entries: string[];
        try {
            entries = readdirSync(this.dir);
        }
        catch {
            return [];
        }
        const out: ScopeGrant[] = [];
        for (const entry of entries) {
            if (!entry.endsWith('.json'))
                continue;
            const sessionId = entry.slice(0, -'.json'.length);
            for (const grant of this.list(sessionId))
                out.push(grant);
        }
        return out;
    }
    add(sessionId: string, input: ScopeGrantInput): ScopeGrant {
        const permissions = cleanPermissions(input.permissions);
        if (permissions.length === 0)
            throw new Error('grant requires at least one permission');
        const scope = normalizeScopeKey(input.scope);
        if (!isWellFormedScopeKey(scope)) {
            throw new Error(`grant scope key is malformed: ${JSON.stringify(input.scope)}`);
        }
        const all = this.readAll(sessionId);
        const now = Date.now();
        const existing = all.grants.find((grant) => grant.scope === scope
            && grant.revokedAt === undefined
            && (grant.expiresAt === undefined || grant.expiresAt > now)
            && (grant.scopeGeneration === input.scopeGeneration));
        if (existing !== undefined) {
            const merged = [...new Set([...existing.permissions, ...permissions])] as GrantPermission[];
            existing.permissions = merged;
            existing.grantedAt = now;
            if (input.expiresAt !== undefined)
                existing.expiresAt = input.expiresAt;
            this.write(sessionId, all);
            return existing;
        }
        for (const grant of all.grants) {
            if (grant.scope === scope && grant.revokedAt === undefined && grant.scopeGeneration !== input.scopeGeneration) {
                grant.revokedAt = now;
            }
        }
        const grant: ScopeGrant = {
            id: randomUUID(),
            scope,
            permissions,
            duration: 'session',
            sessionId,
            grantedBy: input.grantedBy ?? 'user',
            grantedAt: now,
            ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
            ...(input.scopeGeneration !== undefined ? { scopeGeneration: input.scopeGeneration } : {}),
        };
        all.grants.push(grant);
        this.write(sessionId, all);
        return grant;
    }
    revoke(sessionId: string, id: string): boolean {
        const all = this.readAll(sessionId);
        const grant = all.grants.find((item) => item.id === id);
        if (grant === undefined)
            return false;
        grant.revokedAt = Date.now();
        this.write(sessionId, all);
        return true;
    }
    private readAll(sessionId: string): {
        version: number;
        sessionId: string;
        grants: ScopeGrant[];
    } {
        const file = this.fileFor(sessionId);
        try {
            const raw = JSON.parse(readFileSync(file, 'utf8')) as unknown;
            if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
                const grants = (raw as {
                    grants?: unknown;
                }).grants;
                if (Array.isArray(grants)) {
                    return {
                        version: GRANTS_VERSION,
                        sessionId,
                        grants: grants.map((item) => parseGrant(item, sessionId)).filter((item): item is ScopeGrant => item !== undefined),
                    };
                }
            }
        }
        catch (error) { noteError("source/memory-local/src/grants.ts", error); }
        return { version: GRANTS_VERSION, sessionId, grants: [] };
    }
    private write(sessionId: string, all: {
        version: number;
        sessionId: string;
        grants: ScopeGrant[];
    }): void {
        mkdirSync(this.dir, { recursive: true });
        const file = this.fileFor(sessionId);
        const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
        const payload: GrantFile = { version: GRANTS_VERSION, sessionId, grants: all.grants };
        writeFileSync(tmp, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
        renameSync(tmp, file);
    }
}
