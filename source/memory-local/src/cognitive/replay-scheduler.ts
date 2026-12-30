import { retrievabilityOf, utilityScore, type StrengthRecord } from '../retrieval/retention.ts';
const DAY = 86400000;
function clamp01(value: number): number {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
export interface ReplayRecord extends StrengthRecord {
    id?: string;
    conflictWith?: unknown[];
    [key: string]: unknown;
}
export interface ReplayWeights {
    utility: number;
    instability: number;
    conflict: number;
    recency: number;
    importance: number;
}
export const DEFAULT_REPLAY_WEIGHTS: Readonly<ReplayWeights> = {
    utility: 1,
    instability: 0.65,
    conflict: 0.8,
    recency: 0.5,
    importance: 0.4,
};
export interface ReplayPriorityBreakdown {
    utility: number;
    retention: number;
    instability: number;
    conflictSignal: number;
    recency: number;
    importance: number;
    score: number;
}
export function replayPriority(record: ReplayRecord, options: {
    now?: number;
    weights?: Partial<ReplayWeights>;
} = {}): ReplayPriorityBreakdown {
    const now = Number.isFinite(options.now) ? (options.now as number) : Date.now();
    const pick = (key: keyof ReplayWeights): number => {
        const value = options.weights?.[key];
        return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : DEFAULT_REPLAY_WEIGHTS[key];
    };
    const strengthRecord = record as StrengthRecord;
    const utility = Math.max(clamp01(utilityScore(strengthRecord, now)), clamp01((record.importance ?? 0.5) * 0.5));
    const retention = clamp01(retrievabilityOf(strengthRecord, now));
    const instability = 1 - retention;
    const conflicts = Array.isArray(record.conflictWith) ? record.conflictWith.length : 0;
    const conflictSignal = conflicts > 0 ? 0.5 + 0.5 * Math.min(1, conflicts / 3) : 0;
    const ageDays = Math.max(0, now - (record.lastUsedAt ?? record.updatedAt ?? record.createdAt ?? now)) / DAY;
    const recency = Math.pow(0.5, ageDays / 14);
    const importance = clamp01(record.importance ?? 0.5);
    const utilityWeight = Math.max(0, pick('utility'));
    const priority = Math.pow(utility, utilityWeight)
        * (1 + pick('instability') * instability)
        * (1 + pick('conflict') * conflictSignal)
        * (0.6 + pick('recency') * recency)
        * (0.7 + pick('importance') * importance);
    return {
        utility, retention, instability, conflictSignal, recency, importance,
        score: Number.isFinite(priority) ? Number(priority.toFixed(6)) : 0,
    };
}
export function selectReplayBatch<T extends ReplayRecord>(records: readonly T[], options: {
    now?: number;
    limit?: number;
    weights?: Partial<ReplayWeights>;
} = {}): Array<{
    record: T;
    priority: ReplayPriorityBreakdown;
}> {
    const now = Number.isFinite(options.now) ? (options.now as number) : Date.now();
    const limit = Math.max(0, Math.floor(Number.isFinite(options.limit) ? (options.limit as number) : 8));
    const ranked = records.map((record) => ({ record, priority: replayPriority(record, { now, ...(options.weights !== undefined ? { weights: options.weights } : {}) }) }));
    ranked.sort((a, b) => b.priority.score - a.priority.score || String(a.record.id ?? '').localeCompare(String(b.record.id ?? '')));
    return ranked.slice(0, limit);
}
