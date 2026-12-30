import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { normalizeScopeName } from './scope.ts';
export interface ScopeNameEntry {
    name: string;
    updatedAt: number;
}
export class ScopeNames {
    private readonly file: string;
    private map: Record<string, ScopeNameEntry>;
    constructor(file: string) {
        this.file = file;
        this.map = this.load();
    }
    private load(): Record<string, ScopeNameEntry> {
        try {
            if (!existsSync(this.file))
                return {};
            const raw = JSON.parse(readFileSync(this.file, 'utf8'));
            if (raw === null || typeof raw !== 'object' || Array.isArray(raw))
                return {};
            const out: Record<string, ScopeNameEntry> = {};
            for (const [scope, value] of Object.entries(raw as Record<string, unknown>)) {
                const name = (value as {
                    name?: unknown;
                } | null)?.name;
                if (typeof name === 'string' && name.length > 0) {
                    out[scope] = { name, updatedAt: Number((value as {
                            updatedAt?: unknown;
                        }).updatedAt) || 0 };
                }
            }
            return out;
        }
        catch {
            return {};
        }
    }
    nameOf(scope: string): string | undefined {
        return this.map[scope]?.name;
    }
    scopeOf(name: string): string | undefined {
        const wanted = normalizeScopeName(name);
        if (!wanted.ok)
            return undefined;
        for (const [scope, entry] of Object.entries(this.map)) {
            if (entry.name === wanted.name)
                return scope;
        }
        return undefined;
    }
    claim(scope: string, rawName: string, now = Date.now()): string {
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
    release(scope: string): void {
        if (!(scope in this.map))
            return;
        delete this.map[scope];
        this.persist();
    }
    private persist(): void {
        try {
            mkdirSync(dirname(this.file), { recursive: true });
            writeFileSync(this.file, `${JSON.stringify(this.map, null, 2)}\n`, 'utf8');
        }
        catch (error) {
            console.warn(`[dsh-memory-local] 无法写入作用域别名 ${this.file}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
function nameError(code: string, message: string): Error & {
    code: string;
} {
    const error = new Error(message) as Error & {
        code: string;
    };
    error.code = code;
    return error;
}
