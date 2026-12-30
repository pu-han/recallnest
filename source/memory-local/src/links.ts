import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { withFileLock } from './file-lock.ts';
import { join } from 'node:path';
import { noteError } from './errors.ts';
import { newId } from './store.ts';
export type LinkRelation = 'related' | 'supports' | 'contradicts' | 'supersedes' | 'caused_by' | 'before' | 'part_of';
export interface MemoryLink {
    id: string;
    from: string;
    to: string;
    relation: LinkRelation;
    note?: string;
    createdAt: number;
}
const LINK_FILE = 'links.jsonl';
export class MemoryLinksStore {
    private readonly file: string;
    private links: MemoryLink[];
    constructor(root: string) {
        this.file = join(root, LINK_FILE);
        this.links = this.read();
    }
    private read(): MemoryLink[] {
        if (!existsSync(this.file))
            return [];
        const out: MemoryLink[] = [];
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
                const parsed = JSON.parse(trimmed) as MemoryLink;
                if (typeof parsed.id === 'string' && typeof parsed.from === 'string' && typeof parsed.to === 'string' && typeof parsed.relation === 'string')
                    out.push(parsed);
            }
            catch (error) {
                noteError('source/memory-local/src/links.ts:parse', error);
            }
        }
        return out;
    }
    all(): readonly MemoryLink[] {
        return this.links;
    }
    of(id: string): readonly MemoryLink[] {
        return this.links.filter((link) => link.from === id || link.to === id);
    }
    add(input: { from: string; to: string; relation: LinkRelation; note?: string }): { link: MemoryLink; created: boolean } {
        const existing = this.links.find((link) => link.from === input.from && link.to === input.to && link.relation === input.relation);
        if (existing !== undefined)
            return { link: existing, created: false };
        const link: MemoryLink = {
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
    remove(id: string): boolean {
        const next = this.links.filter((link) => link.id !== id);
        if (next.length === this.links.length)
            return false;
        this.links = next;
        this.flush();
        return true;
    }
    edges(): Array<[string, string, number]> {
        return this.links
            .filter((link) => link.relation !== 'contradicts')
            .map((link) => {
                const weight = link.relation === 'caused_by' || link.relation === 'before' || link.relation === 'part_of' ? 2 : 1;
                return [link.from, link.to, weight] as [string, string, number];
            });
    }
    private flush(): void {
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
