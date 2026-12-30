import { noteError } from '../errors.ts';
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { AnalysisState, AnalysisTask, ConflictRecord, EvolutionEvent, RelationRecord, } from './types.ts';
export const ANALYSIS_STATE_VERSION = 1;
export const DEFAULT_HISTORY_LIMIT = 500;
export interface AnalysisRepositoryOptions {
    historyLimit?: number;
}
export type RelationsSnapshot = readonly RelationRecord[];
export type ConflictsSnapshot = readonly ConflictRecord[];
export class AnalysisRepository {
    readonly dir: string;
    readonly historyLimit: number;
    private readonly analysisDirPath: string;
    constructor(dir: string, options: AnalysisRepositoryOptions = {}) {
        this.dir = dir;
        this.analysisDirPath = join(dir, 'analysis');
        const limit = Math.floor(options.historyLimit ?? DEFAULT_HISTORY_LIMIT);
        this.historyLimit = Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_HISTORY_LIMIT;
    }
    get analysisDir(): string {
        return this.analysisDirPath;
    }
    filePath(file: 'relations' | 'conflicts' | 'events' | 'tasks' | 'state'): string {
        return join(this.analysisDirPath, file === 'state' ? 'state.json' : `${file}.jsonl`);
    }
    loadState(): AnalysisState {
        const fallback: AnalysisState = { version: ANALYSIS_STATE_VERSION, fingerprints: {} };
        let raw: unknown;
        try {
            raw = JSON.parse(readFileSync(this.filePath('state'), 'utf8'));
        }
        catch {
            return fallback;
        }
        if (raw === null || typeof raw !== 'object')
            return fallback;
        const obj = raw as Record<string, unknown>;
        const fingerprints: Record<string, string> = {};
        if (obj.fingerprints !== null && typeof obj.fingerprints === 'object') {
            for (const [id, value] of Object.entries(obj.fingerprints as Record<string, unknown>)) {
                if (typeof value === 'string' && value !== '')
                    fingerprints[id] = value;
            }
        }
        const version = typeof obj.version === 'number' && Number.isFinite(obj.version)
            ? Math.floor(obj.version)
            : ANALYSIS_STATE_VERSION;
        const lastAnalyzedAt = typeof obj.lastAnalyzedAt === 'number' && Number.isFinite(obj.lastAnalyzedAt)
            ? obj.lastAnalyzedAt
            : undefined;
        return {
            version,
            fingerprints,
            ...(lastAnalyzedAt !== undefined ? { lastAnalyzedAt } : {}),
        };
    }
    saveState(state: AnalysisState): void {
        this.ensureDir();
        this.writeAtomic(this.filePath('state'), `${JSON.stringify({
            version: ANALYSIS_STATE_VERSION,
            fingerprints: state.fingerprints,
            ...(state.lastAnalyzedAt !== undefined ? { lastAnalyzedAt: state.lastAnalyzedAt } : {}),
        }, null, 2)}\n`);
    }
    listRelations(): RelationRecord[] {
        return this.readJsonl<RelationRecord>(this.filePath('relations'));
    }
    saveRelations(records: RelationsSnapshot): void {
        this.ensureDir();
        this.writeJsonl(this.filePath('relations'), records);
    }
    listConflicts(): ConflictRecord[] {
        return this.readJsonl<ConflictRecord>(this.filePath('conflicts'));
    }
    saveConflicts(records: ConflictsSnapshot): void {
        this.ensureDir();
        this.writeJsonl(this.filePath('conflicts'), records);
    }
    appendEvent(event: EvolutionEvent): void {
        this.ensureDir();
        this.appendJsonl(this.filePath('events'), event);
    }
    listEvents(limit = this.historyLimit): EvolutionEvent[] {
        return tail(this.readJsonl<EvolutionEvent>(this.filePath('events')), limit);
    }
    appendTask(task: AnalysisTask): void {
        this.ensureDir();
        this.appendJsonl(this.filePath('tasks'), task);
    }
    listTasks(limit = this.historyLimit): AnalysisTask[] {
        return tail(this.readJsonl<AnalysisTask>(this.filePath('tasks')), limit);
    }
    private ensureDir(): void {
        mkdirSync(this.analysisDirPath, { recursive: true });
    }
    private readJsonl<T>(file: string): T[] {
        let text: string;
        try {
            text = readFileSync(file, 'utf8');
        }
        catch {
            return [];
        }
        const out: T[] = [];
        for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (trimmed === '')
                continue;
            try {
                const parsed = JSON.parse(trimmed) as unknown;
                if (parsed !== null && typeof parsed === 'object')
                    out.push(parsed as T);
            }
            catch (error) { noteError("source/memory-local/src/analysis/store.ts", error); }
        }
        return out;
    }
    private appendJsonl(file: string, value: unknown): void {
        appendFileSync(file, `${JSON.stringify(value)}\n`, 'utf8');
    }
    private writeJsonl(file: string, values: readonly unknown[]): void {
        const lines = values.map((value) => JSON.stringify(value));
        this.writeAtomic(file, lines.length > 0 ? `${lines.join('\n')}\n` : '');
    }
    private writeAtomic(file: string, text: string): void {
        const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
        writeFileSync(tmp, text, 'utf8');
        renameSync(tmp, file);
    }
}
function tail<T>(items: readonly T[], limit: number): T[] {
    if (!Number.isFinite(limit))
        return [...items];
    const count = Math.max(0, Math.floor(limit));
    return count === 0 ? [] : items.slice(Math.max(0, items.length - count));
}
