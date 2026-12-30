import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { noteError } from './errors.ts';
import { verifyLedger } from './ledger.ts';
export interface RepairOptions {
    scope?: string;
    mode?: 'check' | 'fix';
    now?: number;
}
export interface BadLine {
    line: number;
    reason: string;
    raw: string;
}
export interface ScopeRepairReport {
    file: string;
    scope?: string;
    lines: number;
    valid: number;
    bad: BadLine[];
    rewritten: boolean;
    backupFile?: string;
}
export interface RepairReport {
    mode: 'check' | 'fix';
    scopes: ScopeRepairReport[];
    ledger: { ok: boolean; entries: number; error?: string };
    totalBad: number;
    fixed: boolean;
}
function isRecord(value: unknown): boolean {
    if (value === null || typeof value !== 'object')
        return false;
    const record = value as { id?: unknown; content?: unknown };
    return typeof record.id === 'string' && record.id !== '' && typeof record.content === 'string';
}
function scopeInFile(file: string): string | undefined {
    try {
        for (const line of readFileSync(file, 'utf8').split('\n')) {
            const trimmed = line.trim();
            if (trimmed === '')
                continue;
            try {
                const parsed = JSON.parse(trimmed) as { scope?: unknown };
                if (typeof parsed.scope === 'string' && parsed.scope !== '')
                    return parsed.scope;
            }
            catch (error) { noteError('source/memory-local/src/repair.ts:scope-parse', error); }
        }
    }
    catch (error) { noteError('source/memory-local/src/repair.ts:scope-read', error); }
    return undefined;
}
function collectFiles(root: string, scope: string | undefined): Array<{ file: string; scope?: string }> {
    const out: Array<{ file: string; scope?: string }> = [];
    const globalFile = join(root, 'global.jsonl');
    if (existsSync(globalFile))
        out.push({ file: globalFile, scope: 'global' });
    const projDir = join(root, 'projects');
    if (existsSync(projDir)) {
        for (const file of readdirSync(projDir)) {
            if (!file.endsWith('.jsonl'))
                continue;
            const full = join(projDir, file);
            out.push({ file: full, ...(scopeInFile(full) !== undefined ? { scope: scopeInFile(full) } : {}) });
        }
    }
    if (scope === undefined)
        return out;
    return out.filter((entry) => entry.scope === scope);
}
export function repairRoot(root: string, options: RepairOptions = {}): RepairReport {
    const mode = options.mode ?? 'check';
    const now = options.now ?? Date.now();
    const scopes: ScopeRepairReport[] = [];
    let totalBad = 0;
    for (const entry of collectFiles(root, options.scope)) {
        let text = '';
        try {
            text = readFileSync(entry.file, 'utf8');
        }
        catch (error) {
            noteError('source/memory-local/src/repair.ts:read', error);
            continue;
        }
        const rows = text.split('\n');
        const validLines: string[] = [];
        const bad: BadLine[] = [];
        let lineNo = 0;
        for (const row of rows) {
            lineNo += 1;
            const trimmed = row.trim();
            if (trimmed === '')
                continue;
            try {
                const parsed = JSON.parse(trimmed) as unknown;
                if (!isRecord(parsed)) {
                    bad.push({ line: lineNo, reason: '缺少 id/content 字段', raw: trimmed });
                    continue;
                }
                validLines.push(trimmed);
            }
            catch (error) {
                noteError('source/memory-local/src/repair.ts:parse', error);
                bad.push({ line: lineNo, reason: 'JSON 解析失败', raw: trimmed });
            }
        }
        totalBad += bad.length;
        const report: ScopeRepairReport = {
            file: entry.file,
            ...(entry.scope !== undefined ? { scope: entry.scope } : {}),
            lines: lineNo,
            valid: validLines.length,
            bad,
            rewritten: false,
        };
        if (mode === 'fix' && bad.length > 0) {
            const backupFile = `${entry.file}.bad-${now}`;
            try {
                writeFileSync(backupFile, bad.map((item) => `${JSON.stringify({ line: item.line, reason: item.reason, raw: item.raw })}\n`).join(''), 'utf8');
                writeFileSync(`${entry.file}.tmp`, validLines.length > 0 ? `${validLines.join('\n')}\n` : '', 'utf8');
                renameSync(`${entry.file}.tmp`, entry.file);
                report.rewritten = true;
                report.backupFile = backupFile;
            }
            catch (error) {
                noteError('source/memory-local/src/repair.ts:write', error);
            }
        }
        scopes.push(report);
    }
    const ledgerFile = join(root, 'ledger.jsonl');
    const ledger = existsSync(ledgerFile) ? verifyLedger(ledgerFile) : { ok: true, entries: 0 };
    return {
        mode,
        scopes,
        ledger: ledger.ok ? { ok: true, entries: ledger.entries } : { ok: false, entries: ledger.entries, error: ledger.error },
        totalBad,
        fixed: scopes.some((scope) => scope.rewritten),
    };
}
