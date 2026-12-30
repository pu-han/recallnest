export interface AnalysisMemory {
    id: string;
    scope: string;
    kind: string;
    content: string;
    tags: string[];
    createdAt: number;
    updatedAt: number;
    importance?: number;
    sourceOrigin?: string;
    supersedes?: string;
    validUntil?: number;
    expiredAt?: number;
    tombstonedAt?: number;
}
export type RelationStatus = 'suggested' | 'confirmed' | 'rejected' | 'ignored' | 'pending_review';
export type RelationType = 'semantic' | 'entity' | 'temporal' | 'reasoning' | 'manual';
export type RelationStrength = 'strong' | 'medium' | 'weak' | 'unverified';
export interface RelationEvidence {
    kind: 'shared-memory' | 'similarity' | 'entity-overlap' | 'temporal' | 'source' | 'reasoning-path' | 'reasoning' | 'manual';
    text: string;
    similarity?: number;
    sharedEntities?: string[];
    path?: string[];
    memoryIds: string[];
}
export interface RelationRecord {
    id: string;
    sourceEntityId: string;
    targetEntityId: string;
    relationshipType: RelationType;
    status: RelationStatus;
    confidenceScore: number;
    strength: RelationStrength;
    evidence: RelationEvidence[];
    sourceMemoryIds: string[];
    inferred: boolean;
    analysisVersion: string;
    createdAt: number;
    updatedAt: number;
    note?: string;
}
export type ConflictKind = 'update' | 'contradiction' | 'context' | 'unknown';
export type ConflictStatus = 'new' | 'pending_review' | 'confirmed' | 'resolved' | 'ignored';
export interface ConflictEvidence {
    kind: 'content' | 'time' | 'difference' | 'similarity' | 'contradiction';
    text: string;
    memoryId?: string;
    similarity?: number;
    contradiction?: number;
}
export interface ConflictRecord {
    [key: string]: any;
    id: string;
    kind: ConflictKind;
    status: ConflictStatus;
    oldMemoryId: string;
    newMemoryId: string;
    similarity: number;
    contradiction: number;
    summary: string;
    evidence: ConflictEvidence[];
    createdAt: number;
    updatedAt: number;
    resolution?: any;
}
export interface ClusterEntity {
    id: string;
    label: string;
    count: number;
}
export interface KnowledgeCluster {
    id: string;
    topic: string;
    memoryIds: string[];
    topEntities: ClusterEntity[];
    count: number;
    relatedClusterIds: string[];
}
export type EvolutionEventType = 'created' | 'updated' | 'superseded' | 'invalidated' | 'decision';
export interface EvolutionEvent {
    id: string;
    entityId: string;
    type: EvolutionEventType;
    memoryId: string;
    at: number;
    detail?: string;
    supersededId?: string;
}
export interface EvolutionTrack {
    entityId: string;
    label: string;
    memoryIds: string[];
    events: EvolutionEvent[];
    firstAt: number;
    lastAt: number;
    count: number;
}
export interface ReasoningPath {
    [key: string]: any;
    id: string;
    fromEntityId: string;
    toEntityId: string;
    path: string[];
    labels: string[];
    confidence: number;
    inferred: boolean;
    relationshipType: string;
    evidence: RelationEvidence[];
    sourceMemoryIds: string[];
    analysisVersion: string;
    createdAt: number;
    updatedAt: number;
}
export type AnalysisMode = 'incremental' | 'full';
export type AnalysisTaskStatus = 'queued' | 'running' | 'paused' | 'done' | 'failed';
export interface AnalysisTaskOptions {
    scopes?: string[];
    entityTypes?: string[];
    since?: number;
    until?: number;
    maxPairs?: number;
}
export interface AnalysisTask {
    id: string;
    mode: AnalysisMode;
    status: AnalysisTaskStatus;
    progress: number;
    total: number;
    analyzed: number;
    startedAt: number;
    finishedAt?: number;
    error?: string;
    options?: AnalysisTaskOptions;
}
export interface AnalysisState {
    version: number;
    fingerprints: Record<string, string>;
    lastAnalyzedAt?: number;
}
export interface AnalyzeOptions {
    mode: AnalysisMode;
    entityTypes?: string[];
    since?: number;
    until?: number;
    maxPairs?: number;
    now?: number;
    analysisVersion?: string;
    conflictMinSimilarity?: number;
}
export interface AnalyzeInput {
    memories: readonly AnalysisMemory[];
    vectors?: ReadonlyMap<string, Float32Array>;
    previousFingerprints?: Record<string, string>;
    existingRelations?: readonly RelationRecord[];
    existingConflicts?: readonly ConflictRecord[];
    options?: Partial<AnalyzeOptions>;
}
export interface AnalysisStats {
    mode: AnalysisMode;
    memories: number;
    analyzed: number;
    changed: number;
    removed: number;
    entities: number;
    entityPairs: number;
    memoryPairs: number;
    relations: number;
    conflicts: number;
    clusters: number;
    paths: number;
    evolution: number;
    preservedRelations: number;
    preservedConflicts: number;
}
export interface AnalysisResult {
    relations: RelationRecord[];
    conflicts: ConflictRecord[];
    clusters: KnowledgeCluster[];
    evolution: EvolutionTrack[];
    paths: ReasoningPath[];
    fingerprints: Record<string, string>;
    preservedRelations: RelationRecord[];
    preservedConflicts: ConflictRecord[];
    stats: AnalysisStats;
}
