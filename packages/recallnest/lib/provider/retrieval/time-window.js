                             
                  
                 
               
 

const DAY_MS = 86400000;

function startOfDay(ts        )         {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function startOfWeek(ts        )         {
    const d = new Date(ts);
    const day = d.getDay();
    const offset = day === 0 ? 6 : day - 1;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset).getTime();
}

function startOfMonth(ts        )         {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

function startOfYear(ts        )         {
    const d = new Date(ts);
    return new Date(d.getFullYear(), 0, 1).getTime();
}

function nextMonth(ts        )         {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
}

function nextYear(ts        )         {
    const d = new Date(ts);
    return new Date(d.getFullYear() + 1, 0, 1).getTime();
}

function prevMonth(ts        )         {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
}

                    
                    
                                                                            
 

const DETECTORS             = [
    { pattern: /(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?/g, build: (m) => dayWindow(Number(m[1]), Number(m[2]), Number(m[3]), m[0]) },
    { pattern: /(\d{1,2})月(\d{1,2})[日号]/g, build: (m, now) => monthDayWindow(Number(m[1]), Number(m[2]), now, m[0]) },
    { pattern: /最近\s*(\d{1,3})\s*(?:天|日)|近\s*(\d{1,3})\s*(?:天|日)|过去\s*(\d{1,3})\s*(?:天|日)|last\s+(\d{1,3})\s+days?/gi, build: (m, now) => {
        const raw = m[1] ?? m[2] ?? m[3] ?? m[4];
        const n = Math.max(1, Math.min(3650, Number(raw)));
        const to = startOfDay(now) + DAY_MS;
        return { label: m[0], from: to - n * DAY_MS, to };
    } },
    { pattern: /前天|前日/g, build: (m, now) => ({ label: m[0], from: startOfDay(now) - 2 * DAY_MS, to: startOfDay(now) - DAY_MS }) },
    { pattern: /昨天|昨日|yesterday/gi, build: (m, now) => ({ label: m[0], from: startOfDay(now) - DAY_MS, to: startOfDay(now) }) },
    { pattern: /今天|今日|today/gi, build: (m, now) => ({ label: m[0], from: startOfDay(now), to: startOfDay(now) + DAY_MS }) },
    { pattern: /上周|上星期|last\s+week/gi, build: (m, now) => {
        const thisWeek = startOfWeek(now);
        return { label: m[0], from: thisWeek - 7 * DAY_MS, to: thisWeek };
    } },
    { pattern: /本周|这周|本星期|this\s+week/gi, build: (m, now) => {
        const week = startOfWeek(now);
        return { label: m[0], from: week, to: week + 7 * DAY_MS };
    } },
    { pattern: /上个月|上月|上一个月|last\s+month/gi, build: (m, now) => ({ label: m[0], from: prevMonth(now), to: startOfMonth(now) }) },
    { pattern: /本月|这个月|当月|this\s+month/gi, build: (m, now) => ({ label: m[0], from: startOfMonth(now), to: nextMonth(now) }) },
    { pattern: /去年|last\s+year/gi, build: (m, now) => {
        const year = startOfYear(now);
        return { label: m[0], from: startOfYear(year - DAY_MS), to: year };
    } },
    { pattern: /今年|this\s+year/gi, build: (m, now) => ({ label: m[0], from: startOfYear(now), to: nextYear(now) }) },
];

function dayWindow(year        , month        , day        , label        )                         {
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day))
        return undefined;
    const start = new Date(year, month - 1, day);
    if (start.getFullYear() !== year || start.getMonth() !== month - 1 || start.getDate() !== day)
        return undefined;
    return { label, from: start.getTime(), to: start.getTime() + DAY_MS };
}

function monthDayWindow(month        , day        , now        , label        )                         {
    if (!Number.isFinite(month) || !Number.isFinite(day))
        return undefined;
    const year = new Date(now).getFullYear();
    let window = dayWindow(year, month, day, label);
    if (window === undefined)
        return undefined;
    if (window.from > now + DAY_MS)
        window = dayWindow(year - 1, month, day, label) ?? window;
    return window;
}

export function parseTimeWindow(text        , now        )                         {
    if (typeof text !== 'string' || text === '')
        return undefined;
    let best   
                      
                       
                           
                 ;
    for (const detector of DETECTORS) {
        const pattern = new RegExp(detector.pattern.source, detector.pattern.flags.includes('g') ? detector.pattern.flags : `${detector.pattern.flags}g`);
        for (const match of text.matchAll(pattern)) {
            const window = detector.build(match, now);
            if (window === undefined || window.to <= window.from)
                continue;
            const index = match.index ?? 0;
            const length = match[0].length;
            if (best === undefined || index < best.index || (index === best.index && length > best.length))
                best = { index, length, window };
        }
    }
    return best?.window;
}


//# sourceURL=source/memory-local/src/retrieval/time-window.ts