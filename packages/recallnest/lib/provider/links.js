import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { withFileLock } from './file-lock.js';
import { join } from 'node:path';
import { noteError } from './errors.js';
import { newId } from './store.js';
                                                                                                                      
                             
               
                 
               
                           
                  
                      
 
const LINK_FILE = 'links.jsonl';
export class MemoryLinksStore {
                     file        ;
            links              ;
    constructor(root        ) {
        this.file = join(root, LINK_FILE);
        this.links = this.read();
    }
            read()               {
        if (!existsSync(this.file))
            return [];
        const out               = [];
        let text = '';
        try {
            text = readFileSync(this.file, 'utf8');
        }
        catch (error) {
            noteError('source/memory-local/src/links.ts:read', error);
            return [];
        }
        for (const line of text.split('\n')) {
            const trimmed = line.trim();
            if (trimmed === '')
                continue;
            try {
                const parsed = JSON.parse(trimmed)              ;
                if (typeof parsed.id === 'string' && typeof parsed.from === 'string' && typeof parsed.to === 'string' && typeof parsed.relation === 'string')
                    out.push(parsed);
            }
            catch (error) {
                noteError('source/memory-local/src/links.ts:parse', error);
            }
        }
        return out;
    }
    all()                        {
        return this.links;
    }
    of(id        )                        {
        return this.links.filter((link) => link.from === id || link.to === id);
    }
    add(input                                                                     )                                         {
        const existing = this.links.find((link) => link.from === input.from && link.to === input.to && link.relation === input.relation);
        if (existing !== undefined)
            return { link: existing, created: false };
        const link             = {
            id: newId(),
            from: input.from,
            to: input.to,
            relation: input.relation,
            createdAt: Date.now(),
            ...(input.note !== undefined ? { note: input.note } : {}),
        };
        this.links.push(link);
        this.flush();
        return { link, created: true };
    }
    remove(id        )          {
        const next = this.links.filter((link) => link.id !== id);
        if (next.length === this.links.length)
            return false;
        this.links = next;
        this.flush();
        return true;
    }
    edges()                                  {
        return this.links
            .filter((link) => link.relation !== 'contradicts')
            .map((link) => {
                const weight = link.relation === 'caused_by' || link.relation === 'before' || link.relation === 'part_of' ? 2 : 1;
                return [link.from, link.to, weight]                            ;
            });
    }
            flush()       {
        try {
            withFileLock(`${this.file}.lock`, () => {
                const tmp = `${this.file}.tmp`;
                writeFileSync(tmp, this.links.map((link) => JSON.stringify(link)).join('\n') + (this.links.length > 0 ? '\n' : ''), 'utf8');
                renameSync(tmp, this.file);
            });
        }
        catch (error) {
            noteError('source/memory-local/src/links.ts:flush', error);
        }
    }
}


//# sourceURL=source/memory-local/src/links.ts