import { noteError } from '../errors.js';
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
                                                                                                               
export const ANALYSIS_STATE_VERSION = 1;
export const DEFAULT_HISTORY_LIMIT = 500;
                                            
                          
 
                                                          
                                                          
export class AnalysisRepository {
             dir        ;
             historyLimit        ;
                     analysisDirPath        ;
    constructor(dir        , options                            = {}) {
        this.dir = dir;
        this.analysisDirPath = join(dir, 'analysis');
        const limit = Math.floor(options.historyLimit ?? DEFAULT_HISTORY_LIMIT);
        this.historyLimit = Number.isFinite(limit) && limit > 0 ? limit : DEFAULT_HISTORY_LIMIT;
    }
    get analysisDir()         {
        return this.analysisDirPath;
    }
    filePath(file                                                          )         {
        return join(this.analysisDirPath, file === 'state' ? 'state.json' : `${file}.jsonl`);
    }
    loadState()                {
        const fallback                = { version: ANALYSIS_STATE_VERSION, fingerprints: {} };
        let raw         ;
        try {
            raw = JSON.parse(readFileSync(this.filePath('state'), 'utf8'));
        }
        catch {
            return fallback;
        }
        if (raw === null || typeof raw !== 'object')
            return fallback;
        const obj = raw                           ;
        const fingerprints                         = {};
        if (obj.fingerprints !== null && typeof obj.fingerprints === 'object') {
            for (const [id, value] of Object.entries(obj.fingerprints                           )) {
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
    saveState(state               )       {
        this.ensureDir();
        this.writeAtomic(this.filePath('state'), `${JSON.stringify({
            version: ANALYSIS_STATE_VERSION,
            fingerprints: state.fingerprints,
            ...(state.lastAnalyzedAt !== undefined ? { lastAnalyzedAt: state.lastAnalyzedAt } : {}),
        }, null, 2)}\n`);
    }
    listRelations()                   {
        return this.readJsonl                (this.filePath('relations'));
    }
    saveRelations(records                   )       {
        this.ensureDir();
        this.writeJsonl(this.filePath('relations'), records);
    }
    listConflicts()                   {
        return this.readJsonl                (this.filePath('conflicts'));
    }
    saveConflicts(records                   )       {
        this.ensureDir();
        this.writeJsonl(this.filePath('conflicts'), records);
    }
    appendEvent(event                )       {
        this.ensureDir();
        this.appendJsonl(this.filePath('events'), event);
    }
    listEvents(limit = this.historyLimit)                   {
        return tail(this.readJsonl                (this.filePath('events')), limit);
    }
    appendTask(task              )       {
        this.ensureDir();
        this.appendJsonl(this.filePath('tasks'), task);
    }
    listTasks(limit = this.historyLimit)                 {
        return tail(this.readJsonl              (this.filePath('tasks')), limit);
    }
            ensureDir()       {
        mkdirSync(this.analysisDirPath, { recursive: true });
    }
            readJsonl   (file        )      {
        let text        ;
        try {
            text = readFileSync(file, 'utf8');
        }
        catch {
            return [];
        }
        const out      = [];
        for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (trimmed === '')
                continue;
            try {
                const parsed = JSON.parse(trimmed)           ;
                if (parsed !== null && typeof parsed === 'object')
                    out.push(parsed     );
            }
            catch (error) { noteError("source/memory-local/src/analysis/store.ts", error); }
        }
        return out;
    }
            appendJsonl(file        , value         )       {
        appendFileSync(file, `${JSON.stringify(value)}\n`, 'utf8');
    }
            writeJsonl(file        , values                    )       {
        const lines = values.map((value) => JSON.stringify(value));
        this.writeAtomic(file, lines.length > 0 ? `${lines.join('\n')}\n` : '');
    }
            writeAtomic(file        , text        )       {
        const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
        writeFileSync(tmp, text, 'utf8');
        renameSync(tmp, file);
    }
}
function tail   (items              , limit        )      {
    if (!Number.isFinite(limit))
        return [...items];
    const count = Math.max(0, Math.floor(limit));
    return count === 0 ? [] : items.slice(Math.max(0, items.length - count));
}


//# sourceURL=source/memory-local/src/analysis/store.ts