import { redactSecrets } from '../provider/kernel.js';
                                                                                                                                                       
                                                                                                                                                                                                                                                                                        
export const AUDIT_SCHEMA_VERSION = 2;
export const DEFAULT_AUDIT_CAPACITY = 2000;
export const DEFAULT_AUDIT_PER_SESSION = 200;
export const DEFAULT_AUDIT_LIMIT = 50;
export const MAX_AUDIT_LIMIT = 200;
export class AuditQueryError extends Error {
             code        ;
    constructor(code        , message        ) {
        super(message);
        this.name = 'AuditQueryError';
        this.code = code;
    }
}
const MAX_SANITIZE_SCAN = 4000;
export function hashAuditText(text        )         {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return `fnv1a:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}
export function sanitizeAuditText(text                    , maxChars = 200)                              {
    if (typeof text !== 'string' || text.trim() === '')
        return undefined;
    const source = text.slice(0, MAX_SANITIZE_SCAN);
    const redactedText = redactSecrets(source);
    const redacted = redactedText !== source;
    const compact = redactedText.replace(/\s+/g, ' ').trim();
    const clipped = compact.slice(0, Math.max(1, maxChars));
    return {
        ...(clipped === '' ? {} : { text: clipped }),
        chars: text.length,
        redacted,
        hash: hashAuditText(compact),
    };
}
export function auditQuery(text                    )                     {
    return sanitizeAuditText(text)?.text;
}
export function sanitizeAuditTags(tags                               , maxItems = 8)           {
    if (!Array.isArray(tags))
        return [];
    const out           = [];
    const seen = new Set        ();
    for (const tag of tags) {
        const field = sanitizeAuditText(String(tag), 40);
        const value = field?.text;
        if (value === undefined || seen.has(value))
            continue;
        seen.add(value);
        out.push(value);
        if (out.length >= maxItems)
            break;
    }
    return out;
}
export function auditBudget(budget        , used        )              {
    const remaining = Math.max(0, budget - used);
    return { budget, used, remaining, over: used > budget };
}
function cloneEntry(entry              )               {
    try {
        return structuredClone(entry);
    }
    catch {
        return JSON.parse(JSON.stringify(entry))                ;
    }
}
function isKeyEntry(entry              )          {
    if (entry.kind === 'delivery' || entry.kind === 'error' || entry.kind === 'lifecycle')
        return true;
    return entry.channel === 'digest' || entry.channel === 'rules' || entry.channel === 'rules_delta';
}
function memoryIdsOf(entry              )           {
    const ids           = [];
    const selected = entry.selected;
    if (selected !== undefined) {
        ids.push(...(selected.contentIds ?? []), ...(selected.hintIds ?? []), ...(selected.newlyAddedIds ?? []));
    }
    for (const item of entry.omitted ?? [])
        ids.push(item.id);
    const rules = entry.rules;
    if (rules !== undefined) {
        ids.push(...(rules.injectedIds ?? []), ...(rules.omittedIds ?? []));
    }
    ids.push(...(entry.dedup?.ids ?? []));
    return ids;
}
function matchesQuery(entry              , query                )          {
    if (query.sessionId !== undefined && entry.sessionId !== query.sessionId)
        return false;
    if (query.traceId !== undefined && entry.traceId !== query.traceId)
        return false;
    if (query.operationId !== undefined && entry.operationId !== query.operationId)
        return false;
    if (query.memoryId !== undefined && !memoryIdsOf(entry).includes(query.memoryId))
        return false;
    if (query.channel !== undefined && entry.channel !== query.channel)
        return false;
    if (query.trigger !== undefined && entry.trigger !== query.trigger)
        return false;
    if (query.outcome !== undefined && entry.outcome !== query.outcome)
        return false;
    if (query.problem === true && !isProblemEntry(entry))
        return false;
    if (query.since !== undefined && entry.at < query.since)
        return false;
    if (query.until !== undefined && entry.at > query.until)
        return false;
    return true;
}
function isProblemEntry(entry              )          {
    if (entry.outcome === 'failed' || entry.outcome === 'partial')
        return true;
    if ((entry.omitted?.length ?? 0) > 0)
        return true;
    if (entry.error !== undefined)
        return true;
    const delivery = entry.delivery;
    if (delivery !== undefined && delivery.status !== 'appended' && delivery.status !== 'unknown')
        return true;
    return false;
}
export class InjectAuditStore                      {
            entries                 = [];
            seq = 0;
            dropped = 0;
            writeErrors = 0;
            lastRecordedAt                    ;
                     capacity        ;
                     perSessionCapacity        ;
    constructor(options   
                          
                                    
      = {}) {
        this.capacity = Math.max(10, Math.floor(options.capacity ?? DEFAULT_AUDIT_CAPACITY));
        this.perSessionCapacity = Math.max(1, Math.floor(options.perSessionCapacity ?? DEFAULT_AUDIT_PER_SESSION));
    }
    record(draft            )       {
        try {
            const seq = ++this.seq;
            const at = typeof draft.at === 'number' && Number.isFinite(draft.at) ? draft.at : Date.now();
            const sessionId = draft.sessionId;
            const entry               = {
                ...draft,
                schemaVersion: AUDIT_SCHEMA_VERSION,
                id: `${sessionId ?? 'anonymous'}:${seq}`,
                seq,
                at,
            };
            this.entries.push(entry);
            this.lastRecordedAt = at;
            this.trimSession(sessionId);
            this.trimGlobal();
        }
        catch {
            this.writeErrors += 1;
        }
    }
    list(sessionId         )                 {
        const list = sessionId === undefined
            ? this.entries
            : this.entries.filter((entry) => entry.sessionId === sessionId);
        return [...list].reverse().map(cloneEntry);
    }
    query(input                 = {})            {
        const limit = this.resolveLimit(input.limit);
        const cursor = this.resolveCursor(input.cursor);
        const filtered = this.entries.filter((entry) => matchesQuery(entry, input));
        const total = filtered.length;
        const afterCursor = cursor === undefined ? filtered : filtered.filter((entry) => entry.seq < cursor);
        afterCursor.sort((a, b) => b.seq - a.seq);
        const page = afterCursor.slice(0, limit);
        const hasMore = afterCursor.length > page.length;
        const last = page[page.length - 1];
        return {
            entries: page.map(cloneEntry),
            total,
            ...(hasMore && last !== undefined ? { nextCursor: String(last.seq) } : {}),
            stats: this.stats(),
        };
    }
    stats()                  {
        return {
            entries: this.entries.length,
            capacity: this.capacity,
            perSessionCapacity: this.perSessionCapacity,
            dropped: this.dropped,
            writeErrors: this.writeErrors,
            persistence: 'memory',
            ...(this.lastRecordedAt !== undefined ? { lastRecordedAt: this.lastRecordedAt } : {}),
        };
    }
    clear(scope   
                           
                        
     )         {
        if (scope?.sessionId === undefined && scope?.before === undefined) {
            throw new AuditQueryError('AUDIT_QUERY_INVALID', 'clear requires sessionId or before');
        }
        const before = this.entries.length;
        this.entries = this.entries.filter((entry) => {
            const sessionMatch = scope.sessionId === undefined || entry.sessionId === scope.sessionId;
            const timeMatch = scope.before === undefined || entry.at < scope.before;
            return !(sessionMatch && timeMatch);
        });
        return before - this.entries.length;
    }
    dispose()       {
        this.entries = [];
    }
            resolveLimit(limit                    )         {
        if (limit === undefined)
            return DEFAULT_AUDIT_LIMIT;
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_AUDIT_LIMIT) {
            throw new AuditQueryError('AUDIT_QUERY_INVALID', `limit must be an integer between 1 and ${MAX_AUDIT_LIMIT}`);
        }
        return limit;
    }
            resolveCursor(cursor                    )                     {
        if (cursor === undefined || cursor === '')
            return undefined;
        if (!/^\d+$/.test(cursor))
            throw new AuditQueryError('AUDIT_CURSOR_INVALID', 'cursor must be a seq number');
        const value = Number(cursor);
        if (!Number.isSafeInteger(value) || value < 1) {
            throw new AuditQueryError('AUDIT_CURSOR_INVALID', 'cursor must be a positive seq number');
        }
        return value;
    }
            trimSession(sessionId                    )       {
        if (sessionId === undefined)
            return;
        let count = 0;
        for (const entry of this.entries)
            if (entry.sessionId === sessionId)
                count += 1;
        while (count > this.perSessionCapacity) {
            const index = this.firstRemovable((entry) => entry.sessionId === sessionId);
            if (index < 0)
                break;
            this.entries.splice(index, 1);
            this.dropped += 1;
            count -= 1;
        }
    }
            trimGlobal()       {
        while (this.entries.length > this.capacity) {
            const index = this.firstRemovable(() => true);
            if (index < 0)
                break;
            this.entries.splice(index, 1);
            this.dropped += 1;
        }
    }
            firstRemovable(predicate                                  )         {
        for (let i = 0; i < this.entries.length; i++) {
            const entry = this.entries[i] ;
            if (predicate(entry) && !isKeyEntry(entry))
                return i;
        }
        for (let i = 0; i < this.entries.length; i++) {
            if (predicate(this.entries[i] ))
                return i;
        }
        return -1;
    }
}


//# sourceURL=source/memory-inject/src/audit.ts