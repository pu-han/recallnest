import { clamp01, isTombstonedRecord, normalizeContent,                                                                                  } from '../store.js';
import { MERGE_THRESHOLD } from './merge.js';
export const CONFLICT_MIN_SIMILARITY = 0.75;
export const CONFLICT_MAX_SIMILARITY = MERGE_THRESHOLD;
export const CONFLICT_HIGH_SIMILARITY = 0.85;
                                    
                         
                       
 
                                  
               
                       
 
                                  
                 
                 
                   
 
                                     
                        
                                
             
                               
                                   
      
                                                 
 
export function inConflictBand(similarity        , options                  = {})          {
    const min = clamp01(options.min ?? CONFLICT_MIN_SIMILARITY);
    const max = clamp01(options.max ?? CONFLICT_MAX_SIMILARITY);
    const sim = clamp01(similarity);
    return sim >= min && sim < max;
}
export function assessConflicts(input   
                    
                                            
                              
 )                     {
    const options = input.options ?? {};
    const min = clamp01(options.min ?? CONFLICT_MIN_SIMILARITY);
    const max = clamp01(options.max ?? CONFLICT_MAX_SIMILARITY);
    const limit = Math.max(0, Math.floor(options.limit ?? 5));
    const incoming = normalizeContent(input.content);
    const findings                    = [];
    for (const candidate of input.candidates) {
        if (candidate.record === undefined || isTombstonedRecord(candidate.record))
            continue;
        if (!Number.isFinite(candidate.similarity))
            continue;
        const similarity = clamp01(candidate.similarity);
        if (similarity < min || similarity >= max)
            continue;
        if (normalizeContent(candidate.record.content) === incoming)
            continue;
        findings.push({ id: candidate.record.id, similarity });
    }
    findings.sort((a, b) => b.similarity - a.similarity || a.id.localeCompare(b.id));
    const kept = findings.slice(0, limit);
    return {
        conflicted: kept.length > 0,
        findings: kept,
        marker: {
            conflictWith: kept.map((f) => f.id),
            conflictConfidence: kept.length > 0 ? kept[0] .similarity : 0,
        },
        severity: kept.length === 0 ? 'none' : kept[0] .similarity >= CONFLICT_HIGH_SIMILARITY ? 'high' : 'low',
    };
}
export function isConflicted(record              )          {
    const ids = (record                   ).conflictWith;
    return Array.isArray(ids) && ids.length > 0;
}
export function markConflict                        (record   , assessment                    )    {
    const target = record                       ;
    if (!assessment.conflicted) {
        clearConflict(record);
        return record;
    }
    target.conflictWith = [...assessment.marker.conflictWith];
    target.conflictConfidence = clamp01(assessment.marker.conflictConfidence);
    return record;
}
export function clearConflict(record              )       {
    const target = record                   ;
    delete target.conflictWith;
    delete target.conflictConfidence;
}
export function conflictFields(assessment                    )                  {
    if (!assessment.conflicted)
        return {};
    return {
        conflictWith: [...assessment.marker.conflictWith],
        conflictConfidence: clamp01(assessment.marker.conflictConfidence),
    };
}
export function applyConflictMarker(store             , id        , assessment                    )          {
    const located = store.scopeOf(id);
    if (located === undefined)
        return false;
    const next = { ...located.record }                   ;
    if (assessment.conflicted) {
        next.conflictWith = [...assessment.marker.conflictWith];
        next.conflictConfidence = clamp01(assessment.marker.conflictConfidence);
    }
    else {
        delete next.conflictWith;
        delete next.conflictConfidence;
    }
    located.store.insert(next);
    return true;
}
export { criticalDetails, hasCriticalDetailConflict } from './claims.js';
export { canonicalIdentifier } from '../entity-normalize.js';


//# sourceURL=source/memory-local/src/cognitive/conflict.ts