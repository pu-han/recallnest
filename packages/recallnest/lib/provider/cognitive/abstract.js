                                                            
                                  
                       
                    
                      
                     
                        
                    
                       
 
const MAX_SUBJECT_CHARS = 40;
const SUBJECT_STOPWORDS = new Set(['这', '那', '它', '他', '她', '这个', '那个', '这些', '那些', '这里', '那里', '本机', '上述', '以下']);
function usableSubject(subject        )          {
    if (subject.length < 2 || subject.length > MAX_SUBJECT_CHARS)
        return false;
    return !SUBJECT_STOPWORDS.has(subject);
}
const MAX_CONTENT_CHARS = 400;
function normalize(text        )         {
    return text.replace(/\s+/g, ' ').trim();
}
                      
                    
                      
                  
 
export function parseFact(content        )                         {
    const text = normalize(content);
    const attr = /^(.{1,80}?)的(.{1,30}?)(?:是|为|走)(.{1,200})$/.exec(text);
    if (attr !== null) {
        const subject = attr[1] .trim();
        if (!usableSubject(subject))
            return undefined;
        return { subject, attribute: attr[2] .trim(), value: attr[3] .trim() };
    }
    const colon = /^(.{1,80}?)[:：]\s*(.{1,200})$/.exec(text);
    if (colon !== null) {
        const subject = colon[1] .trim();
        if (!usableSubject(subject))
            return undefined;
        return { subject, attribute: '', value: colon[2] .trim() };
    }
    const is = /^(.{1,80}?)(?:是|为)(.{1,200})$/.exec(text);
    if (is !== null) {
        const subject = is[1] .trim();
        if (!usableSubject(subject))
            return undefined;
        return { subject, attribute: '', value: is[2] .trim() };
    }
    return undefined;
}
export function planAbstractions(records                         )                    {
    const groups = new Map                                                             ();
    for (const record of records) {
        const extra = record                                            ;
        if (extra.tombstonedAt !== undefined)
            continue;
        const parsed = parseFact(record.content);
        if (parsed === undefined)
            continue;
        const key = `${record.scope}\u0000${parsed.subject}\u0000${parsed.attribute}`;
        const list = groups.get(key) ?? [];
        list.push({ record, parsed });
        groups.set(key, list);
    }
    const plans                    = [];
    for (const list of groups.values()) {
        if (list.length < 2)
            continue;
        const values           = [];
        const sourceIds           = [];
        let importance = 0;
        for (const item of list) {
            const value = item.parsed.value.trim();
            if (value === '' || values.includes(value))
                continue;
            values.push(value);
            sourceIds.push(item.record.id);
            importance = Math.max(importance, item.record.importance ?? 0.5);
        }
        if (values.length < 2)
            continue;
        const first = list[0] ;
        const attribute = first.parsed.attribute;
        const head = attribute === '' ? first.parsed.subject : `${first.parsed.subject} · ${attribute}`;
        const content = normalize(`${head}：${values.join('；')}`).slice(0, MAX_CONTENT_CHARS);
        plans.push({
            scope: first.record.scope,
            subject: first.parsed.subject,
            attribute,
            values,
            sourceIds,
            content,
            importance: Math.min(1, importance + 0.05),
        });
    }
    return plans;
}


//# sourceURL=source/memory-local/src/cognitive/abstract.ts