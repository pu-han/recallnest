export interface SearchTrace {
    lexical?: {
        score?: number;
        ratio?: number;
    };
    vector?: {
        score?: number;
    };
    graphExpanded?: boolean;
    recallScore?: number;
    rank?: number;
    rankBeforeRerank?: number;
    scoreBeforeRerank?: number;
    reranked?: boolean;
}

export interface SearchDiagnostics {
    latencyMs?: number;
    fastPath?: boolean;
    vectorUsed?: boolean;
    candidateCount?: number;
    rankedCount?: number;
    belowFloorDropped?: number;
    dedupeMerged?: number;
    returned?: number;
    effectiveMinCoverage?: number;
    rerank?: 'none' | 'http' | 'llm';
    rerankReason?: string;
    timeWindow?: string;
    relationDirect?: number;
}
