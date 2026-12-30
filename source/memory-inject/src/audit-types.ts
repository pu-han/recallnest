export type AuditChannel = 'digest' | 'recall' | 'rules' | 'rules_delta' | 'policy' | 'nudge' | 'signal' | 'lifecycle' | 'extract' | 'tune' | 'replay' | 'induction';
export type AuditKind = 'signal' | 'evaluation' | 'delivery' | 'lifecycle' | 'error';
export type AuditOutcome = 'success' | 'failed' | 'skipped' | 'partial' | 'unknown';
export type AuditDeliveryStatus = 'appended' | 'suppressed' | 'rejected' | 'unknown' | 'not_attempted';
export type AuditSuppressedBy = 'dedup' | 'malformed' | 'empty' | 'rejected' | 'aborted' | 'unknown';
export type AuditOmitReason = 'top_k' | 'budget' | 'superseded' | 'expired' | 'rule' | 'tag_mismatch' | 'dedup' | 'excluded' | 'skipped';
export interface AuditBudget {
    budget: number;
    used: number;
    remaining: number;
    over: boolean;
}
export interface AuditQueryField {
    text?: string;
    chars: number;
    redacted: boolean;
    hash?: string;
}
export interface AuditOmission {
    id: string;
    reason: AuditOmitReason | string;
    kind?: string;
    tags?: string[];
}
export interface AuditFilterStats {
    rawHits: number;
    tagFiltered: number;
    supersededExcluded: number;
    candidates: number;
}
export interface AuditEntryV2 {
    schemaVersion: 2;
    id: string;
    seq: number;
    at: number;
    sessionId?: string;
    turn?: number;
    step?: number;
    traceId?: string;
    operationId?: string;
    kind: AuditKind;
    channel?: AuditChannel;
    stage: string;
    trigger?: string;
    phase?: string;
    outcome: AuditOutcome;
    reasonCode?: string;
    scopes?: string[];
    limits?: {
        topK?: number;
        maxItems?: number;
        maxQueryChars?: number;
        budgets?: Record<string, number>;
    };
    query?: AuditQueryField;
    candidates?: number;
    filter?: AuditFilterStats;
    selected?: {
        contentIds: string[];
        hintIds: string[];
        newlyAddedIds?: string[];
        count: number;
    };
    omitted?: AuditOmission[];
    dedup?: {
        skipped: number;
        updated: number;
        lastTextSame: boolean;
        ids?: string[];
    };
    budgets?: Record<string, AuditBudget>;
    graph?: {
        expanded: number;
    };
    sourceLoad?: {
        ok: boolean;
        count?: number;
        errorCode?: string;
    };
    retrieval?: {
        ok: boolean;
        count?: number;
        errorCode?: string;
        durationMs?: number;
    };
    rules?: {
        active?: number;
        injected?: number;
        mandatory?: number;
        mandatoryInjected?: number;
        mandatoryOmitted?: number;
        injectedIds?: string[];
        omittedIds?: string[];
    };
    signal?: {
        key?: string;
        reason?: string;
        tool?: string;
        tag?: string;
        errorClass?: string;
        source?: string;
        callId?: string;
    };
    error?: {
        stage: string;
        code: string;
    };
    delivery?: {
        status: AuditDeliveryStatus;
        appended: boolean | null;
        suppressedBy?: AuditSuppressedBy;
        textChars?: number;
        textHash?: string;
    };
    channels?: AuditChannel[];
}
export type AuditDraft = Omit<AuditEntryV2, 'schemaVersion' | 'id' | 'seq' | 'at'> & {
    at?: number;
};
export interface AuditListQuery {
    sessionId?: string;
    traceId?: string;
    operationId?: string;
    memoryId?: string;
    channel?: string;
    trigger?: string;
    outcome?: string;
    problem?: boolean;
    since?: number;
    until?: number;
    limit?: number;
    cursor?: string;
}
export interface AuditStoreStats {
    entries: number;
    capacity: number;
    perSessionCapacity: number;
    dropped: number;
    writeErrors: number;
    persistence: 'memory' | 'jsonl' | 'degraded';
    lastRecordedAt?: number;
}
export interface AuditPage {
    entries: AuditEntryV2[];
    total: number;
    nextCursor?: string;
    stats: AuditStoreStats;
}
export interface AuditSink {
    list(sessionId?: string): AuditEntryV2[];
    query(query?: AuditListQuery): AuditPage;
    stats(): AuditStoreStats;
    clear?(scope: {
        sessionId?: string;
        before?: number;
    }): number;
    dispose?(): void;
}
