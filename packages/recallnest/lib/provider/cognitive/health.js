import { clamp01, isDormantRecord, isQuarantinedRecord, isTombstonedRecord,                                          } from '../store.js';
import { MERGE_THRESHOLD } from './merge.js';
import { DORMANT_AFTER_DAYS, TOMBSTONE_RETENTION_DAYS } from './lifecycle.js';
const DAY_MS = 86400000;
export const DEFAULT_DUPLICATE_SAMPLE = 64;
export const DEFAULT_DUPLICATE_THRESHOLD = MERGE_THRESHOLD;
export const DEFAULT_DUPLICATE_DETAIL_LIMIT = 20;
export const HEALTH_SCORE_MAX = 100;
                                  
                                                                                                        
                  
                   
                      
 
export const HEALTH_SCORE_RULES                             = [
    { key: 'conflict', label: '冲突率', weight: 25, tolerance: 0.2 },
    { key: 'invalid', label: '失效率', weight: 20, tolerance: 0.2 },
    { key: 'duplicate', label: '重复率', weight: 20, tolerance: 0.2 },
    { key: 'quarantine', label: '隔离率', weight: 15, tolerance: 0.1 },
    { key: 'tombstone', label: '墓碑率', weight: 10, tolerance: 0.3 },
    { key: 'dormant', label: '休眠率', weight: 10, tolerance: 0.4 },
    { key: 'pendingEmbed', label: '待嵌入率', weight: 10, tolerance: 0.2 },
];
                                                                                                                                              
                                
                                 
                 
                             
                                
                           
                              
                                  
                                             
                                                                
 
                                       
                                
                  
                  
                 
                   
                      
                      
 
                                      
              
              
                       
 
                               
                  
                 
                       
                    
                       
                    
                        
                       
                               
                     
                    
                             
                           
                                   
                          
                                            
                         
                        
                        
                          
                           
                             
                         
                       
              
                          
                        
      
                  
                                      
                      
 
function round1(value        )         {
    return Math.round(value * 10) / 10;
}
function finiteOf(value         )                     {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
function vectorOf(vectors                                , id        )                                {
    if (vectors === undefined)
        return undefined;
    if (typeof (vectors                                                      ).get === 'function') {
        return (vectors                                                      ).get(id);
    }
    const obj = vectors                                                           ;
    return Object.prototype.hasOwnProperty.call(obj, id) ? obj[id] : undefined;
}
function isInvalidFact(record                 , now        )          {
    const expiredAt = finiteOf(record.expiredAt);
    return expiredAt !== undefined && expiredAt <= now;
}
function isHistoricalVersion(record                 , now        )          {
    const validUntil = finiteOf(record.validUntil);
    return validUntil !== undefined && validUntil <= now;
}
function evenlySpacedIndices(length        , size        )           {
    if (size <= 0 || length <= 0)
        return [];
    if (size >= length)
        return Array.from({ length }, (_, i) => i);
    const out           = [];
    for (let i = 0; i < size; i++)
        out.push(Math.floor((i * length) / size));
    return out;
}
function normOf(vec                   )         {
    let sum = 0;
    for (let i = 0; i < vec.length; i++) {
        const v = vec[i] ;
        sum += v * v;
    }
    return Math.sqrt(sum);
}
export function computeHealth(records                        , options                = {})               {
    const now = options.now ?? Date.now();
    const tombstoneDays = Math.max(0, options.tombstoneDays ?? TOMBSTONE_RETENTION_DAYS);
    const dormantAfterDays = Math.max(0, options.dormantAfterDays ?? DORMANT_AFTER_DAYS);
    const duplicateThreshold = clamp01(options.duplicateThreshold ?? DEFAULT_DUPLICATE_THRESHOLD);
    const duplicateSample = Math.max(0, Math.floor(options.duplicateSample ?? DEFAULT_DUPLICATE_SAMPLE));
    const duplicateDetailLimit = Math.max(0, Math.floor(options.duplicateDetailLimit ?? DEFAULT_DUPLICATE_DETAIL_LIMIT));
    const list                    = [];
    for (const record of records) {
        if (record === null || typeof record !== 'object')
            continue;
        list.push(record                   );
    }
    const total = list.length;
    let live = 0;
    let superseded = 0;
    let dormant = 0;
    let tombstoned = 0;
    let invalid = 0;
    let quarantined = 0;
    let conflicted = 0;
    let tombstonePurgeable = 0;
    let stabilitySum = 0;
    let stabilityCount = 0;
    let utilitySum = 0;
    let utilityCount = 0;
    const supersededTargets = new Set(list.map((record) => (record                   ).supersedes).filter((id)               => typeof id === 'string' && id !== ''));
    for (const record of list) {
        const importedTombstone = isTombstonedRecord(record);
        if (importedTombstone) {
            tombstoned++;
            const expiresAt = finiteOf(record.tombstoneExpiresAt);
            const deadAt = expiresAt ?? (finiteOf(record.tombstonedAt) ?? now) + tombstoneDays * DAY_MS;
            if (deadAt <= now)
                tombstonePurgeable++;
        }
        else if (supersededTargets.has(record.id) || isHistoricalVersion(record, now)) {
            superseded++;
        }
        else if (isInvalidFact(record, now)) {
            invalid++;
        }
        else if (isQuarantinedRecord(record)) {
            quarantined++;
        }
        else if (isDormantRecord(record)) {
            dormant++;
        }
        else {
            live++;
        }
        if (!importedTombstone) {
            const conflictWith = record.conflictWith;
            if (Array.isArray(conflictWith) && conflictWith.length > 0)
                conflicted++;
        }
        const stability = finiteOf(record.stability);
        if (stability !== undefined && stability >= 0) {
            stabilitySum += stability;
            stabilityCount++;
        }
        const utility = finiteOf(record.utility);
        if (utility !== undefined) {
            utilitySum += clamp01(utility);
            utilityCount++;
        }
    }
    let embedded = 0;
    const embeddedRecords                    = [];
    for (const record of list) {
        const vec = vectorOf(options.vectors, record.id);
        if (vec !== undefined && vec.length > 0) {
            embedded++;
            embeddedRecords.push(record);
        }
    }
    const pending = total - embedded;
    const excludedFromDuplicates = new Set        (options.excludeFromDuplicates ?? []);
    const duplicateCandidates = embeddedRecords
        .filter((record) => !isTombstonedRecord(record) && !isQuarantinedRecord(record))
        .filter((record) => !supersededTargets.has(record.id))
        .filter((record) => !isHistoricalVersion(record, now))
        .filter((record) => !excludedFromDuplicates.has(record.id))
        .sort((a, b) => a.id.localeCompare(b.id));
    const sampleSize = Math.min(duplicateSample, duplicateCandidates.length);
    let duplicatePairs = 0;
    let mergeablePairs = 0;
    let duplicateConflictPairs = 0;
    let duplicateAnchors = 0;
    const mergeable = options.isMergeable ?? (() => true);
    const duplicateDetails                        = [];
    const pairKeys = new Set        ();
    if (sampleSize >= 2) {
        const vecs                      = duplicateCandidates.map((record) => vectorOf(options.vectors, record.id) );
        const norms           = vecs.map((vec) => normOf(vec));
        const anchors = evenlySpacedIndices(duplicateCandidates.length, sampleSize);
        for (const anchorIndex of anchors) {
            const anchorVec = vecs[anchorIndex] ;
            const anchorNorm = norms[anchorIndex] ;
            const anchorId = duplicateCandidates[anchorIndex] .id;
            let hit = false;
            for (let j = 0; j < duplicateCandidates.length; j++) {
                if (j === anchorIndex)
                    continue;
                if (anchorNorm === 0 || norms[j] === 0)
                    continue;
                const other = vecs[j] ;
                const length = Math.min(anchorVec.length, other.length);
                let dot = 0;
                for (let k = 0; k < length; k++)
                    dot += anchorVec[k]  * other[k] ;
                const similarity = clamp01(dot / (anchorNorm * norms[j] ));
                if (similarity < duplicateThreshold)
                    continue;
                const otherId = duplicateCandidates[j] .id;
                const key = anchorId < otherId ? `${anchorId}\u0000${otherId}` : `${otherId}\u0000${anchorId}`;
                if (!mergeable(duplicateCandidates[anchorIndex] , duplicateCandidates[j] )) {
                    if (!pairKeys.has(key)) {
                        pairKeys.add(key);
                        duplicateConflictPairs++;
                    }
                    continue;
                }
                hit = true;
                if (pairKeys.has(key))
                    continue;
                pairKeys.add(key);
                mergeablePairs++;
                duplicateDetails.push({ a: anchorId, b: otherId, similarity: Math.round(similarity * 1000) / 1000 });
            }
            if (hit)
                duplicateAnchors++;
        }
        duplicatePairs = mergeablePairs;
        duplicateDetails.sort((a, b) => b.similarity - a.similarity || a.a.localeCompare(b.a) || a.b.localeCompare(b.b));
        if (duplicateDetails.length > duplicateDetailLimit)
            duplicateDetails.length = duplicateDetailLimit;
    }
    const duplicateRate = sampleSize > 0 ? duplicateAnchors / sampleSize : 0;
    const rateOf = (count        )         => (total === 0 ? 0 : count / total);
    const conflictRate = rateOf(conflicted);
    const invalidRate = rateOf(invalid);
    const dormantRate = rateOf(dormant);
    const tombstoneRate = rateOf(tombstoned);
    const quarantineRate = rateOf(quarantined);
    const pendingEmbedRate = rateOf(pending);
    const counts                                         = {
        conflict: conflicted,
        invalid,
        duplicate: duplicateAnchors,
        quarantine: quarantined,
        tombstone: tombstoned,
        dormant,
        pendingEmbed: pending,
    };
    const rates                                         = {
        conflict: conflictRate,
        invalid: invalidRate,
        duplicate: duplicateRate,
        quarantine: quarantineRate,
        tombstone: tombstoneRate,
        dormant: dormantRate,
        pendingEmbed: pendingEmbedRate,
    };
    const breakdown                         = [];
    let deductionSum = 0;
    for (const rule of HEALTH_SCORE_RULES) {
        const rate = rates[rule.key];
        const deduction = round1(rule.weight * clamp01(rate / rule.tolerance));
        deductionSum += deduction;
        breakdown.push({
            key: rule.key,
            label: rule.label,
            count: counts[rule.key],
            rate,
            weight: rule.weight,
            tolerance: rule.tolerance,
            deduction,
        });
    }
    const score = round1(Math.min(HEALTH_SCORE_MAX, Math.max(0, HEALTH_SCORE_MAX - deductionSum)));
    const avgStability = stabilityCount > 0 ? round1(stabilitySum / stabilityCount) : 0;
    const avgUtility = utilityCount > 0 ? round1(utilitySum / utilityCount) : 0;
    const explain           = [];
    explain.push(`共 ${total} 条：活跃 ${live} / 历史版本 ${superseded} / 休眠 ${dormant} / 墓碑 ${tombstoned} / 失效 ${invalid} / 隔离 ${quarantined}；冲突 ${conflicted} 条。`);
    if (total === 0) {
        explain.push('记忆库为空：健康分 100（无记录可评）。');
    }
    else {
        explain.push(`嵌入覆盖 ${embedded}/${total}（待嵌入 ${pending}，休眠阈值 ${dormantAfterDays} 天，墓碑保留 ${tombstoneDays} 天）。`);
        if (sampleSize === 0) {
            explain.push('没有可用向量，跳过重复率估计（重复率按 0 计）。');
        }
        else {
            const scope = sampleSize < duplicateCandidates.length
                ? `抽样 ${sampleSize}/${duplicateCandidates.length} 条锚点`
                : `全量 ${sampleSize} 条锚点`;
            explain.push(`重复率 ${fmtPercent(duplicateRate)}（${scope}，阈值 ${duplicateThreshold.toFixed(2)}，可合并 ${duplicatePairs} 对，细节冲突 ${duplicateConflictPairs} 对不参与计分）。`);
        }
        for (const item of breakdown) {
            if (item.deduction <= 0)
                continue;
            const scale = item.key === 'duplicate' ? `${item.count}/${sampleSize} 个抽样锚点` : `${item.count}/${total}`;
            explain.push(`${item.label} ${fmtPercent(item.rate)}（${scale}）→ 扣 ${item.deduction.toFixed(1)} 分` +
                `（权重 ${item.weight}，容忍度 ${fmtPercent(item.tolerance)}）。`);
        }
        if (stabilityCount > 0 || utilityCount > 0) {
            explain.push(`平均保持度 ${avgStability}（${stabilityCount} 条样本），平均效用 ${avgUtility}（${utilityCount} 条样本）。`);
        }
        if (tombstonePurgeable > 0) {
            explain.push(`其中 ${tombstonePurgeable} 条墓碑已过保留窗口，下次维护可物理清理。`);
        }
        explain.push(`健康分 ${score.toFixed(1)} / ${HEALTH_SCORE_MAX}。`);
    }
    return {
        total,
        live,
        superseded,
        dormant,
        tombstoned,
        invalid,
        quarantined,
        conflicted,
        tombstonePurgeable,
        embedded,
        pending,
        duplicateSampled: sampleSize,
        duplicatePairs,
        duplicateConflictPairs,
        duplicateRate,
        duplicateDetails,
        conflictRate,
        invalidRate,
        dormantRate,
        tombstoneRate,
        quarantineRate,
        pendingEmbedRate,
        avgStability,
        avgUtility,
        samples: { stability: stabilityCount, utility: utilityCount },
        score,
        breakdown,
        explain,
    };
}
function fmtPercent(rate        )         {
    const value = clamp01(rate) * 100;
    if (value <= 0)
        return '0%';
    if (value < 0.1)
        return '<0.1%';
    return `${value.toFixed(1)}%`;
}


//# sourceURL=source/memory-local/src/cognitive/health.ts