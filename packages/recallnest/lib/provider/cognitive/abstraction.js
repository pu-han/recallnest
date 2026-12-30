import { createHash } from 'node:crypto';
function normalizeTags(value         )           {
    if (!Array.isArray(value))
        return [];
    return [...new Set(value.filter((tag)                => typeof tag === 'string').map((tag) => tag.trim().toLowerCase()).filter((tag) => tag !== ''))];
}
function normalizeKinds(value         )           {
    if (typeof value !== 'string' || value.trim() === '')
        return [];
    return [value.trim().toLowerCase()];
}
function jaccard(a                     , b                     )         {
    if (a.size === 0 || b.size === 0)
        return 0;
    let intersection = 0;
    for (const item of a) {
        if (b.has(item))
            intersection += 1;
    }
    const union = a.size + b.size - intersection;
    return union > 0 ? intersection / union : 0;
}
                                    
                 
                      
                   
                   
                        
                        
                           
 
                          
               
                        
                      
                       
 
function episodeProfiles(records                              )                   {
    const map = new Map                        ();
    for (const record of records) {
        if (typeof record.episodeId !== 'string' || record.episodeId.trim() === '')
            continue;
        const id = typeof record.id === 'string' && record.id !== '' ? record.id : undefined;
        if (id === undefined)
            continue;
        const episode = map.get(record.episodeId) ?? {
            id: record.episodeId, recordIds: [], tags: new Set        (), kinds: new Set        (),
        };
        episode.recordIds.push(id);
        for (const tag of normalizeTags(record.tags))
            episode.tags.add(tag);
        for (const kind of normalizeKinds(record.kind))
            episode.kinds.add(kind);
        map.set(record.episodeId, episode);
    }
    return [...map.values()].sort((a, b) => a.id.localeCompare(b.id));
}
function similarity(a                , b                )   
                  
                         
  {
    const sharedTags = [...a.tags].filter((tag) => b.tags.has(tag)).sort();
    const tagSim = jaccard(a.tags, b.tags);
    const kindSim = jaccard(a.kinds, b.kinds);
    const score = 0.7 * tagSim + 0.3 * kindSim;
    return { score: Number(score.toFixed(4)), sharedTags };
}
                                   
                      
                       
                         
                        
 
export function analogousEpisodes(records                              , seedEpisodeId        , options   
                           
                   
  = {})                     {
    const profiles = episodeProfiles(records);
    const seed = profiles.find((profile) => profile.id === seedEpisodeId);
    if (seed === undefined)
        return [];
    const minSimilarity = typeof options.minSimilarity === 'number' && Number.isFinite(options.minSimilarity) ? options.minSimilarity : 0.3;
    const limit = Math.max(1, Math.floor(Number.isFinite(options.limit) ? (options.limit          ) : 5));
    return profiles
        .filter((profile) => profile.id !== seedEpisodeId)
        .map((profile) => ({ profile, ...similarity(seed, profile) }))
        .filter((entry) => entry.score >= minSimilarity && entry.profile.tags.size > 0)
        .sort((a, b) => b.score - a.score || a.profile.id.localeCompare(b.profile.id))
        .slice(0, limit)
        .map((entry) => ({
            episodeId: entry.profile.id,
            similarity: entry.score,
            sharedTags: entry.sharedTags,
            recordIds: entry.profile.recordIds,
        }));
}
                                     
                
                   
                    
                         
                        
                    
 
export function findRepeatedPatterns(records                              , options   
                         
                           
                   
  = {})                       {
    const profiles = episodeProfiles(records);
    const minEpisodes = Math.max(2, Math.floor(Number.isFinite(options.minEpisodes) ? (options.minEpisodes          ) : 3));
    const minSimilarity = Math.max(0, Math.min(1, Number.isFinite(options.minSimilarity) ? (options.minSimilarity          ) : 0.6));
    const limit = Math.max(1, Math.floor(Number.isFinite(options.limit) ? (options.limit          ) : 5));
                       
                                   
                          
                           
     
    const clusters            = [];
    for (const profile of profiles) {
        if (profile.tags.size === 0)
            continue;
        let best                     ;
        let bestScore = 0;
        for (const cluster of clusters) {
            if (cluster.tags.size === 0)
                continue;
            const sharedTags = [...cluster.tags].filter((tag) => profile.tags.has(tag));
            if (sharedTags.length === 0)
                continue;
            const representative                 = {
                id: cluster.episodes[0] .id, recordIds: [], tags: cluster.tags, kinds: cluster.kinds,
            };
            const score = similarity(representative, profile).score;
            if (score > bestScore) {
                bestScore = score;
                best = cluster;
            }
        }
        if (best !== undefined && bestScore >= minSimilarity) {
            best.episodes.push(profile);
            best.tags = new Set([...best.tags].filter((tag) => profile.tags.has(tag)));
            best.kinds = new Set([...best.kinds].filter((kind) => profile.kinds.has(kind)));
        }
        else {
            clusters.push({
                episodes: [profile],
                tags: new Set(profile.tags),
                kinds: new Set(profile.kinds),
            });
        }
    }
    const patterns                       = [];
    for (const cluster of clusters) {
        if (cluster.episodes.length < minEpisodes || cluster.tags.size === 0)
            continue;
        const tags = [...cluster.tags].sort();
        const kinds = [...cluster.kinds].sort();
        const episodeIds = cluster.episodes.map((episode) => episode.id).sort();
        const recordIds = cluster.episodes.flatMap((episode) => episode.recordIds);
        const key = createHash('sha1').update(`${tags.join(',')}|${kinds.join(',')}`).digest('hex').slice(0, 12);
        patterns.push({
            key, tags, kinds, episodeIds, recordIds,
            support: cluster.episodes.length,
        });
    }
    return patterns
        .sort((a, b) => b.support - a.support || a.key.localeCompare(b.key))
        .slice(0, limit);
}


//# sourceURL=source/memory-local/src/cognitive/abstraction.ts