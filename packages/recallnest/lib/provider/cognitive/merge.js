import { clamp01, generationOf, newId, normalizeContent, isTombstonedRecord,                                                                } from '../store.js';
export const MERGE_THRESHOLD = 0.92;
                                 
                    
                    
                        
                                
                                    
                        
                      
 
                               
                             
                           
                       
                       
                           
                 
 
                                                       
                                                                                         
                            
                        
                        
                       
                      
                             
                        
                        
                       
                   
                       
 
export function unionTags(...lists                                             )           {
    const out           = [];
    const seen = new Set        ();
    for (const list of lists) {
        if (!Array.isArray(list))
            continue;
        for (const raw of list) {
            const tag = String(raw);
            if (tag === '' || seen.has(tag))
                continue;
            seen.add(tag);
            out.push(tag);
        }
    }
    return out;
}
function metaOf(record              )   
                        
                      
  {
    const rec = record                    
                           
                          
     ;
    return {
        triggers: Array.isArray(rec.triggers) ? rec.triggers.map(String) : undefined,
        initial: rec.initial === true,
    };
}
export function planMerge(request              )            {
    const threshold = clamp01(request.threshold ?? MERGE_THRESHOLD);
    const similarity = clamp01(request.similarity);
    const now = request.now ?? Date.now();
    const incoming = request.incoming;
    const existing = request.existing;
    const tags = unionTags(existing.tags, incoming.tags);
    const importance = Math.max(clamp01(existing.importance), clamp01(incoming.importance ?? existing.importance));
    if (normalizeContent(incoming.content) === normalizeContent(existing.content)) {
        return {
            action: 'refresh',
            reason: 'identical-content',
            similarity,
            threshold,
            refreshId: existing.id,
            tags,
            importance,
        };
    }
    if (similarity < threshold) {
        return {
            action: 'keep',
            reason: 'below-threshold',
            similarity,
            threshold,
            tags,
            importance,
        };
    }
    const content = (request.mergedContent !== undefined ? request.mergedContent : incoming.content).trim();
    const oldMeta = metaOf(existing);
    const record                  = {
        id: newId(),
        scope: existing.scope,
        kind: (incoming.kind ?? existing.kind)                        ,
        content: content !== '' ? content : existing.content,
        tags,
        source: { ...existing.source, ...incoming.source },
        createdAt: now,
        updatedAt: now,
        lastAccessedAt: now,
        accessCount: 0,
        importance,
        supersedes: existing.id,
        generation: generationOf(existing) + 1,
    };
    const triggers = unionTags(oldMeta.triggers, incoming.triggers);
    if (triggers.length > 0)
        (record                       
                                
         ).triggers = triggers;
    if (oldMeta.initial === true || incoming.initial === true) {
        ;
        (record                       
                              
         ).initial = true;
    }
    if (existing.expiredAt !== undefined && existing.expiredAt > now)
        record.expiredAt = existing.expiredAt;
    return {
        action: 'merge',
        reason: 'semantic-duplicate',
        similarity,
        threshold,
        record,
        supersedes: existing.id,
        generation: record.generation,
        tags,
        importance,
    };
}
export function planMergeAgainst(request                                               , candidates            
                         
                       
  )                   {
    const threshold = clamp01(request.threshold ?? MERGE_THRESHOLD);
    let best   
                             
                           
                 ;
    for (const candidate of candidates) {
        if (candidate.record === undefined)
            continue;
        if (isTombstonedRecord(candidate.record))
            continue;
        if (!Number.isFinite(candidate.similarity))
            continue;
        if (candidate.similarity < threshold)
            continue;
        if (best === undefined || candidate.similarity > best.similarity)
            best = candidate;
    }
    if (best === undefined)
        return null;
    return planMerge({ ...request, existing: best.record, similarity: best.similarity, threshold });
}
export function planNearDuplicateMerge(keep              , drop              , similarity        , options   
                       
                           
                 
  = {})                   {
    if (keep.id === drop.id)
        return null;
    const threshold = clamp01(options.threshold ?? MERGE_THRESHOLD);
    const sim = clamp01(similarity);
    if (sim < threshold)
        return null;
    const previous = typeof keep.supersedes === 'string' && keep.supersedes !== '' ? keep.supersedes : undefined;
    if (previous !== undefined && previous !== drop.id)
        return null;
    const now = options.now ?? Date.now();
    const tags = unionTags(keep.tags, drop.tags);
    const importance = Math.max(clamp01(keep.importance), clamp01(drop.importance));
    const record                  = {
        ...keep,
        tags,
        importance,
        supersedes: drop.id,
        generation: Math.max(generationOf(keep), generationOf(drop)) + 1,
        updatedAt: now,
        lastAccessedAt: now,
    };
    const mergedContent = options.mergedContent?.trim();
    if (mergedContent !== undefined && mergedContent !== '')
        record.content = mergedContent;
    delete record.dormantAt;
    delete record.conflictWith;
    delete record.conflictConfidence;
    return {
        action: 'merge',
        reason: 'semantic-duplicate',
        similarity: sim,
        threshold,
        record,
        supersedes: drop.id,
        generation: record.generation,
        tags,
        importance,
    };
}
export function mergePlanToSaveInput(plan           )                         {
    if (plan.action !== 'merge' || plan.record === undefined)
        return null;
    const record = plan.record;
    const triggers = (record                       
                            
     ).triggers;
    return {
        scope: record.scope,
        kind: record.kind,
        content: record.content,
        tags: [...record.tags],
        source: record.source,
        importance: record.importance,
        supersedes: record.supersedes,
        generation: record.generation,
        ...(record.expiredAt !== undefined ? { expiredAt: record.expiredAt } : {}),
        ...(Array.isArray(triggers) ? { triggers: [...triggers] } : {}),
        ...((record                       
                              
         ).initial === true ? { initial: true } : {}),
    }                   ;
}


//# sourceURL=source/memory-local/src/cognitive/merge.ts