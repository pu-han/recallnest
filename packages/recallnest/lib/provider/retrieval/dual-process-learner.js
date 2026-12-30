                                                

                                         
                            
                    
               
 

                                   
                            
                                 
                        
                        
                                   
                                   
                    
 

export const DUAL_PROCESS_MIN_FAST_SAMPLES = 8;
export const DUAL_PROCESS_MIN_SLOW_SAMPLES = 5;
export const DUAL_PROCESS_MAX_PENALTY = 0.1;
export const DUAL_PROCESS_OBSERVATION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const DUAL_PROCESS_TRACE_TTL_MS = 24 * 60 * 60 * 1000;
export const DUAL_PROCESS_MAX_OBSERVATIONS = 200;

function clampQuality(value         )         {
    const quality = typeof value === 'number' && Number.isFinite(value) ? value : 3;
    return Math.min(5, Math.max(1, quality));
}

function clampCoverage(value        )         {
    return Math.min(1, Math.max(0.5, Number.isFinite(value) ? value : 0.9));
}

function mean(values                   )                {
    if (values.length === 0)
        return null;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round(value        )         {
    return Math.round(value * 10000) / 10000;
}

/** 只保留最近 TTL 内、字段合法的反馈样本；按时间截断到上限。 */
export function normalizeDualProcessObservations(value         , now = Date.now())                           {
    if (!Array.isArray(value))
        return [];
    const out                           = [];
    for (const item of value) {
        if (item === null || typeof item !== 'object')
            continue;
        const candidate = item     
                           
                              
                         
         ;
        const path = candidate.path === 'fast' || candidate.path === 'slow' ? candidate.path : undefined;
        const at = typeof candidate.at === 'number' && Number.isFinite(candidate.at) ? candidate.at : NaN;
        if (path === undefined || !Number.isFinite(at) || now - at > DUAL_PROCESS_OBSERVATION_TTL_MS || at > now + 60000)
            continue;
        out.push({ path, quality: clampQuality(candidate.quality), at });
    }
    out.sort((a, b) => a.at - b.at);
    return out.slice(-DUAL_PROCESS_MAX_OBSERVATIONS);
}

export function appendDualProcessObservations(current                                   , added                                   , now = Date.now())                           {
    return normalizeDualProcessObservations([...current, ...added], now);
}

/** 反馈只用于收紧快通道：快通道质量低于慢通道基线时，逐步提高最小词法覆盖率。 */
export function computeDualProcessStats(observations                                   , baseMinCoverage        , now = Date.now())                   {
    const active = normalizeDualProcessObservations(observations, now);
    const fast = active.filter((item) => item.path === 'fast');
    const slow = active.filter((item) => item.path === 'slow');
    const fastMeanQuality = mean(fast.map((item) => item.quality));
    const slowMeanQuality = mean(slow.map((item) => item.quality));
    const base = clampCoverage(baseMinCoverage);
    let penalty = 0;
    if (fast.length >= DUAL_PROCESS_MIN_FAST_SAMPLES && fastMeanQuality !== null) {
        const baseline = slow.length >= DUAL_PROCESS_MIN_SLOW_SAMPLES && slowMeanQuality !== null ? slowMeanQuality : 3;
        penalty = Math.min(DUAL_PROCESS_MAX_PENALTY, Math.max(0, (baseline - fastMeanQuality) * 0.05));
    }
    return {
        baseMinCoverage: round(base),
        effectiveMinCoverage: round(Math.min(1, base + penalty)),
        fastSamples: fast.length,
        slowSamples: slow.length,
        fastMeanQuality: fastMeanQuality === null ? null : round(fastMeanQuality),
        slowMeanQuality: slowMeanQuality === null ? null : round(slowMeanQuality),
        penalty: round(penalty),
    };
}


//# sourceURL=source/memory-local/src/retrieval/dual-process-learner.ts