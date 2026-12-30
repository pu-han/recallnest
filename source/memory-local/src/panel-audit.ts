import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { noteError } from './errors.ts';
import { withFileLock } from './file-lock.ts';
const GENESIS = '0'.repeat(64);
const FILE_NAME = 'panel-audit.jsonl';
export const PANEL_AUDIT_ANCHOR_FILE_NAME = 'panel-audit.anchor.json';
export interface PanelAuditEntry {
    seq: number;
    at: number;
    actor: string;
    action: string;
    detail: Record<string, unknown>;
    prev: string;
    hash: string;
}
function entryHash(entry: Omit<PanelAuditEntry, 'hash'>): string {
    return createHash('sha256')
        .update(`${entry.prev}\n${entry.seq}\n${entry.at}\n${entry.actor}\n${entry.action}\n${JSON.stringify(entry.detail)}`)
        .digest('hex');
}
export class PanelAuditLog {
    private readonly file: string;
    private readonly legacyFile: string;
    private readonly anchorFile: string;
    constructor(root: string) {
        this.file = join(root, FILE_NAME);
        this.legacyFile = join(root, `${FILE_NAME}.legacy`);
        this.anchorFile = join(root, PANEL_AUDIT_ANCHOR_FILE_NAME);
    }
    private read(): PanelAuditEntry[] {
        if (!existsSync(this.file))
            return [];
        const out: PanelAuditEntry[] = [];
        try {
            for (const line of readFileSync(this.file, 'utf8').split('\n')) {
                const trimmed = line.trim();
                if (trimmed === '')
                    continue;
                try {
                    const parsed = JSON.parse(trimmed) as PanelAuditEntry;
                    if (typeof parsed.seq === 'number' && typeof parsed.hash === 'string')
                        out.push(parsed);
                }
                catch (error) { noteError('source/memory-local/src/panel-audit.ts:parse', error); }
            }
        }
        catch (error) { noteError('source/memory-local/src/panel-audit.ts:read', error); }
        return out;
    }
    private rotateLegacyIfNeeded(): void {
        if (!existsSync(this.file))
            return;
        let hasLegacy = false;
        try {
            for (const line of readFileSync(this.file, 'utf8').split('\n')) {
                const trimmed = line.trim();
                if (trimmed === '')
                    continue;
                try {
                    const parsed = JSON.parse(trimmed) as { hash?: unknown };
                    if (typeof parsed.hash !== 'string')
                        hasLegacy = true;
                }
                catch { hasLegacy = true; }
                if (hasLegacy)
                    break;
            }
            if (hasLegacy) {
                renameSync(this.file, this.legacyFile);
            }
        }
        catch (error) { noteError('source/memory-local/src/panel-audit.ts:rotate', error); }
    }
    append(action: string, detail: Record<string, unknown> = {}, actor = 'panel'): void {
        try {
            withFileLock(`${this.file}.lock`, () => {
                this.rotateLegacyIfNeeded();
                const entries = this.read();
                const prev = entries.length > 0 ? entries[entries.length - 1]!.hash : GENESIS;
                const seq = entries.length + 1;
                const entry: Omit<PanelAuditEntry, 'hash'> = { seq, at: Date.now(), actor, action, detail, prev };
                const hash = entryHash(entry);
                appendFileSync(this.file, `${JSON.stringify({ ...entry, hash })}\n`, 'utf8');
                // 外部锚点：记录当前链头，仅删尾部无法绕过锚点，可发现截断/末条改写。
                const tmp = `${this.anchorFile}.tmp`;
                writeFileSync(tmp, JSON.stringify({ seq, hash }), 'utf8');
                renameSync(tmp, this.anchorFile);
            });
        }
        catch (error) { noteError('source/memory-local/src/panel-audit.ts:append', error); }
    }
    list(limit = 50): PanelAuditEntry[] {
        return this.read().slice(-limit);
    }
    verify(): { ok: boolean; entries: number; legacy: number; error?: string } {
        if (!existsSync(this.file))
            return { ok: true, entries: 0, legacy: 0 };
        const lines = readFileSync(this.file, 'utf8').split('\n').filter((line) => line.trim() !== '');
        let prev = GENESIS;
        let expected = 1;
        let legacy = 0;
        for (const [index, line] of lines.entries()) {
            let entry: PanelAuditEntry;
            try {
                entry = JSON.parse(line) as PanelAuditEntry;
            }
            catch {
                return { ok: false, entries: lines.length, legacy, error: `第 ${index + 1} 行不是合法 JSON` };
            }
            if (typeof entry.hash !== 'string' || typeof entry.seq !== 'number') {
                legacy += 1;
                continue;
            }
            if (entry.seq !== expected)
                return { ok: false, entries: lines.length, legacy, error: `第 ${index + 1} 行 seq=${entry.seq}，期望 ${expected}` };
            if (entry.prev !== prev)
                return { ok: false, entries: lines.length, legacy, error: `第 ${index + 1} 行 prev 不衔接` };
            const expectedHash = entryHash({ seq: entry.seq, at: entry.at, actor: entry.actor, action: entry.action, detail: entry.detail ?? {}, prev: entry.prev });
            if (entry.hash !== expectedHash)
                return { ok: false, entries: lines.length, legacy, error: `第 ${index + 1} 行 hash 不匹配` };
            prev = entry.hash;
            expected += 1;
        }
        return { ok: true, entries: lines.length, legacy };
    }
    verifyAnchor(): { ok: boolean; error?: string } {
        if (!existsSync(this.anchorFile))
            return { ok: true };
        let anchor: { seq?: number; hash?: string };
        try {
            anchor = JSON.parse(readFileSync(this.anchorFile, 'utf8')) as { seq?: number; hash?: string };
        }
        catch {
            return { ok: false, error: '锚点文件损坏' };
        }
        if (typeof anchor.seq !== 'number' || typeof anchor.hash !== 'string')
            return { ok: false, error: '锚点文件损坏' };
        const entries = this.read();
        const count = entries.length;
        const head = count > 0 ? entries[count - 1]!.hash : GENESIS;
        if (anchor.seq > count)
            return { ok: false, error: `审计日志被截断：锚点记录到 seq=${anchor.seq}，文件只有 ${count} 条` };
        if (anchor.seq === count && anchor.hash !== head)
            return { ok: false, error: '审计日志被改写：末条 hash 与锚点不一致' };
        return { ok: true };
    }
    path(): string {
        return this.file;
    }
    legacyPath(): string {
        return this.legacyFile;
    }
    anchorPath(): string {
        return this.anchorFile;
    }
}
