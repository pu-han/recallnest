export { noteError } from './errors.ts';
export { canonicalWorkspacePath, defaultScopeDescription, isAbsoluteWorkspacePath, normalizeScopeInput, resolveCurrentScopes, resolveScopeRef, scopeDisplayName, sessionShortId, type ScopeKey } from './scope.ts';
export { normalizeInjectSettings, type DigestSettings, type InjectSettings, type ProceduresSettings, type RulesSettings } from './inject-settings.ts';
export { MEMORY_FEATURE_SPECS, type CapabilitySnapshot } from './capability.ts';
export { TUNE_REGISTRY, getTunableSpec, validateTunableValue, type TunableValue } from './tunables.ts';
export { resolveLlmRoute } from './llm-route.ts';
export { estimateTokens } from './rerank.ts';
export { redactSecrets } from './secrets.ts';
export { estimateCoverage } from './retrieval/metamemory.ts';
export type { SearchDiagnostics, SearchTrace } from './retrieval/search-diagnostics.ts';
export { evaluateSurprise, goalRelevanceScore, predictionErrorFromSimilarity, type SurpriseDecision, type SurpriseInput, type SurpriseWeights } from './cognitive/surprise-gate.ts';

export { replayPriority, selectReplayBatch, DEFAULT_REPLAY_WEIGHTS, type ReplayPriorityBreakdown, type ReplayRecord, type ReplayWeights } from './cognitive/replay-scheduler.ts';

export { calibrationReport, evaluateTuningOutcome, type CalibrationReport, type MetacognitionSample, type SourceCalibration, type TuningObservation, type TuningOutcome } from './cognitive/metacognition.ts';

export { buildEventGraph, subgraphOfEventGraph, queryEventTimeline, queryEventTimelinePage, causalDescendants, isTemporallyValid, type EventGraph, type EventGraphFact, type EventGraphEpisode, type EventGraphCausalEdge, type EventGraphRecord, type EventTimelinePage } from './cognitive/event-graph.ts';

export { findRepeatedPatterns, analogousEpisodes, type AbstractionPattern, type AbstractionRecord, type AnalogousEpisode } from './cognitive/abstraction.ts';
