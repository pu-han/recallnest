import { clamp01, isTombstonedRecord, normalizeContent,                                                            } from '../store.js';
import { CONFLICT_MIN_SIMILARITY } from './conflict.js';
import { hasAlignedCriticalDetailConflict } from './claims.js';
import { assessContradiction, CONTRADICTION_MEDIUM,                              } from './contradiction.js';
const DAY_MS = 86400000;
export const FRESH_WINDOW_DAYS = 3;
export const FRESH_BONUS = 0.12;
export const NEAR_EXPIRY_DAYS = 7;
export const EXPIRY_PENALTY = 0.25;
export function validFromOf(record              )         {
    const value = (record                   ).validFrom;
    return typeof value === 'number' && Number.isFinite(value) ? value : record.createdAt;
}
export function validUntilOf(record              )         {
    const value = (record                   ).validUntil;
    return typeof value === 'number' && Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}
export function isValidAt(record              , t        )          {
    return validFromOf(record) <= t && t < validUntilOf(record);
}
                                                                                        
export function inactiveReason(record              , now         = Date.now())                             {
    if (isTombstonedRecord(record))
        return 'tombstoned';
    const expiredAt = record.expiredAt;
    if (typeof expiredAt === 'number' && Number.isFinite(expiredAt) && expiredAt <= now)
        return 'expired';
    const from = validFromOf(record);
    if (now < from)
        return 'not-yet-valid';
    if (now >= validUntilOf(record))
        return 'invalidated';
    return undefined;
}
export function isActiveNow(record              , now         = Date.now())          {
    return inactiveReason(record, now) === undefined;
}
                                                                                                                                      
                                        
                            
                       
                       
                 
                           
 
                               
                           
                                   
                               
                       
                                        
 
export function planValidityOnConflict(input                       )               {
    const now = input.now ?? Date.now();
    const old = input.oldRecord;
    const similarity = clamp01(input.similarity);
    const assessment = assessContradiction(old.content, input.newContent, { similarity });
    const base = { confidence: assessment.confidence, assessment };
    if (inactiveReason(old, now) !== undefined) {
        return { invalidateOld: false, validUntil: undefined, reason: 'already-invalid', ...base };
    }
    if (normalizeContent(old.content) === normalizeContent(input.newContent)) {
        return { invalidateOld: false, validUntil: undefined, reason: 'identical-content', ...base };
    }
    const min = clamp01(input.minSimilarity ?? CONFLICT_MIN_SIMILARITY);
    if (similarity < min) {
        return { invalidateOld: false, validUntil: undefined, reason: 'unrelated', ...base };
    }
    const critical = hasAlignedCriticalDetailConflict(old.content, input.newContent);
    if (critical && assessment.confidence >= CONTRADICTION_MEDIUM) {
        return { invalidateOld: true, validUntil: now, reason: 'critical-detail-conflict', ...base };
    }
    return { invalidateOld: false, validUntil: undefined, reason: 'soft-conflict', ...base };
}
export function applyValidityPlan(store             , id        , plan              )          {
    if (!plan.invalidateOld || plan.validUntil === undefined)
        return false;
    if (store.scopeOf(id) === undefined)
        return false;
    store.updateMetrics(id, { validUntil: plan.validUntil });
    return true;
}
export function temporalBoost(record              , now         = Date.now())         {
    if (!isActiveNow(record, now))
        return 0;
    const ageDays = Math.max(0, now - record.updatedAt) / DAY_MS;
    const freshness = clamp01(1 - ageDays / FRESH_WINDOW_DAYS);
    let boost = 1 + FRESH_BONUS * freshness;
    const until = validUntilOf(record);
    if (Number.isFinite(until)) {
        const remainingDays = Math.max(0, until - now) / DAY_MS;
        const urgency = clamp01(remainingDays / NEAR_EXPIRY_DAYS);
        boost *= 1 - EXPIRY_PENALTY * (1 - urgency);
    }
    return boost;
}
export function temporalBoostDetail(record              , now         = Date.now())   
                  
                        
                         
                    
                                 
  {
    const active = isActiveNow(record, now);
    if (!active)
        return { boost: 0, freshFactor: 0, expiryFactor: 0, active: false, remainingDays: null };
    const ageDays = Math.max(0, now - record.updatedAt) / DAY_MS;
    const freshness = clamp01(1 - ageDays / FRESH_WINDOW_DAYS);
    const freshFactor = 1 + FRESH_BONUS * freshness;
    const until = validUntilOf(record);
    const remainingDays = Number.isFinite(until) ? Math.max(0, until - now) / DAY_MS : null;
    let expiryFactor = 1;
    if (remainingDays !== null) {
        const urgency = clamp01(remainingDays / NEAR_EXPIRY_DAYS);
        expiryFactor = 1 - EXPIRY_PENALTY * (1 - urgency);
    }
    return { boost: freshFactor * expiryFactor, freshFactor, expiryFactor, active, remainingDays };
}


//# sourceURL=source/memory-local/src/cognitive/temporal.ts