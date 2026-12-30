import { noteError } from './errors.js';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
                                                                                                             
                                                                  
                                     
               
                                  
               
                      
                 
                   
                       
                      
                                          
                   
                         
                     
 
export class ApprovalAuditStore {
             file        ;
                     maxBytes        ;
                     keepLines        ;
    constructor(options   
                     
                          
                           
     ) {
        this.file = join(options.root, 'approvals.jsonl');
        this.maxBytes = Math.max(256, options.maxBytes ?? 1000000);
        this.keepLines = Math.max(5, options.keepLines ?? 2000);
    }
    append(event                    )       {
        try {
            if (!existsSync(this.file))
                mkdirSync(dirname(this.file), { recursive: true });
            appendFileSync(this.file, `${JSON.stringify(event)}\n`, 'utf8');
            this.rotateIfNeeded();
        }
        catch (error) { noteError("source/memory-local/src/approval-audit.ts", error); }
    }
            rotateIfNeeded()       {
        try {
            if (statSync(this.file).size <= this.maxBytes)
                return;
            const lines = readFileSync(this.file, 'utf8').split('\n').filter((line) => line.trim() !== '');
            const kept = lines.slice(-this.keepLines);
            const tmp = `${this.file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`;
            writeFileSync(tmp, kept.length === 0 ? '' : `${kept.join('\n')}\n`, 'utf8');
            renameSync(tmp, this.file);
        }
        catch (error) { noteError("source/memory-local/src/approval-audit.ts", error); }
    }
    list(limit = 200)                       {
        let text        ;
        try {
            text = readFileSync(this.file, 'utf8');
        }
        catch {
            return [];
        }
        const out                       = [];
        for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (!trimmed)
                continue;
            try {
                const value = JSON.parse(trimmed)                      ;
                if (value !== null && typeof value === 'object' && typeof value.event === 'string')
                    out.push(value);
            }
            catch (error) { noteError("source/memory-local/src/approval-audit.ts", error); }
        }
        return out.slice(-Math.max(1, Math.min(2000, limit))).reverse();
    }
}


//# sourceURL=source/memory-local/src/approval-audit.ts