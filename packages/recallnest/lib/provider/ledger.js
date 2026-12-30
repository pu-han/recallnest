import { noteError } from './errors.js';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { withFileLock } from './file-lock.js';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
export const LEDGER_FILE_NAME = 'ledger.jsonl';
export const LEDGER_ANCHOR_FILE_NAME = 'ledger.anchor.json';
const GENESIS = '0'.repeat(64);
                              
                
               
                                                         
               
                   
                 
                 
 
function entryHash(entry                           )         {
    return createHash('sha256')
        .update(`${entry.prev}\n${entry.seq}\n${entry.ts}\n${entry.event}\n${entry.id}\n${entry.scope ?? ''}`)
        .digest('hex');
}
                                     
                
                    
                   
 
export function verifyLedger(file        , anchorFile         )                     {
    if (!existsSync(file))
        return { ok: true, entries: 0 };
    const lines = readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '');
    let prev = GENESIS;
    let expectedSeq = 1;
    for (const [index, line] of lines.entries()) {
        let entry             ;
        try {
            entry = JSON.parse(line)               ;
        }
        catch {
            return { ok: false, entries: lines.length, error: `第 ${index + 1} 行不是合法 JSON（文件可能被截断/改写）` };
        }
        if (entry.seq !== expectedSeq)
            return { ok: false, entries: lines.length, error: `第 ${index + 1} 行 seq=${entry.seq}，期望 ${expectedSeq}` };
        if (entry.prev !== prev)
            return { ok: false, entries: lines.length, error: `第 ${index + 1} 行 prev 与上一条 hash 不衔接` };
        const expected = entryHash({ ...entry, hash: undefined }                                        );
        if (entry.hash !== expected)
            return { ok: false, entries: lines.length, error: `第 ${index + 1} 行 hash 不匹配（内容被改过）` };
        prev = entry.hash;
        expectedSeq++;
    }
    if (anchorFile !== undefined && existsSync(anchorFile)) {
        try {
            const anchor = JSON.parse(readFileSync(anchorFile, 'utf8'))                                   ;
            const seq = typeof anchor.seq === 'number' ? anchor.seq : 0;
            if (seq > lines.length)
                return { ok: false, entries: lines.length, error: `账本被截断：锚点记录到 seq=${seq}，文件只有 ${lines.length} 条` };
            if (seq === lines.length && seq > 0 && anchor.hash !== prev)
                return { ok: false, entries: lines.length, error: '账本被改写：末条 hash 与锚点不一致' };
        }
        catch {
            return { ok: false, entries: lines.length, error: '锚点文件损坏' };
        }
    }
    return { ok: true, entries: lines.length };
}
export class MemoryLedger {
                     file        ;
                     anchorFile        ;
            head   
                    
                     
     ;
    constructor(storeDir        ) {
        this.file = join(storeDir, LEDGER_FILE_NAME);
        this.anchorFile = join(storeDir, LEDGER_ANCHOR_FILE_NAME);
        this.head = this.readHead();
    }
            readHead()   
                    
                     
      {
        try {
            if (!existsSync(this.file))
                return { seq: 0, hash: GENESIS };
            const lines = readFileSync(this.file, 'utf8').split('\n').filter((line) => line.trim() !== '');
            for (let i = lines.length - 1; i >= 0; i--) {
                try {
                    const entry = JSON.parse(lines[i] )               ;
                    if (typeof entry.seq === 'number' && typeof entry.hash === 'string')
                        return { seq: entry.seq, hash: entry.hash };
                }
                catch (error) { noteError("source/memory-local/src/ledger.ts", error); }
            }
        }
        catch (error) { noteError("source/memory-local/src/ledger.ts", error); }
        return { seq: 0, hash: GENESIS };
    }
            refreshHead()       {
        try {
            if (!existsSync(this.file))
                return;
            const lines = readFileSync(this.file, 'utf8').split('\n').filter((line) => line.trim() !== '');
            for (let i = lines.length - 1; i >= 0; i--) {
                const parsed = JSON.parse(lines[i] )               ;
                if (typeof parsed.seq !== 'number' || typeof parsed.hash !== 'string')
                    continue;
                if (parsed.seq !== this.head.seq)
                    this.head = { seq: parsed.seq, hash: parsed.hash };
                return;
            }
        }
        catch (error) { noteError('source/memory-local/src/ledger.ts:refresh', error); }
    }
    append(event                      , id        , scope         )       {
        try {
            mkdirSync(dirname(this.file), { recursive: true });
            withFileLock(`${this.file}.lock`, () => {
                this.refreshHead();
                const seq = this.head.seq + 1;
                const ts = Date.now();
                const base = { seq, ts, event, id, ...(scope !== undefined ? { scope } : {}), prev: this.head.hash };
                const entry              = { ...base, hash: entryHash(base) };
                appendFileSync(this.file, `${JSON.stringify(entry)}\n`, 'utf8');
                this.head = { seq, hash: entry.hash };
                // 外部锚点：记录当前链头；仅追加尾部无法绕过锚点，可发现截断/末条改写。
                const tmp = `${this.anchorFile}.tmp`;
                writeFileSync(tmp, JSON.stringify({ seq, hash: entry.hash }), 'utf8');
                renameSync(tmp, this.anchorFile);
            });
        }
        catch (error) { noteError("source/memory-local/src/ledger.ts", error); }
    }
    get path()         {
        return this.file;
    }
}


//# sourceURL=source/memory-local/src/ledger.ts