export { noteError } from './errors.js';
export { canonicalWorkspacePath, defaultScopeDescription, isAbsoluteWorkspacePath, normalizeScopeInput, resolveCurrentScopes, resolveScopeRef, scopeDisplayName, sessionShortId,               } from './scope.js';
export { normalizeInjectSettings,                                                                                       } from './inject-settings.js';
export { MEMORY_FEATURE_SPECS,                         } from './capability.js';
export { TUNE_REGISTRY, getTunableSpec, validateTunableValue,                   } from './tunables.js';
export { resolveLlmRoute } from './llm-route.js';
export { estimateTokens } from './rerank.js';
export { redactSecrets } from './secrets.js';
export { estimateCoverage } from './retrieval/metamemory.js';
                                                                                        
export { evaluateSurprise, goalRelevanceScore, predictionErrorFromSimilarity,                                                                 } from './cognitive/surprise-gate.js';

export { replayPriority, selectReplayBatch, DEFAULT_REPLAY_WEIGHTS,                                                                     } from './cognitive/replay-scheduler.js';

export { calibrationReport, evaluateTuningOutcome,                                                                                                                      } from './cognitive/metacognition.js';

export { buildEventGraph, subgraphOfEventGraph, queryEventTimeline, queryEventTimelinePage, causalDescendants, isTemporallyValid,                                                                                                                                        } from './cognitive/event-graph.js';

export { findRepeatedPatterns, analogousEpisodes,                                                                        } from './cognitive/abstraction.js';


//# sourceURL=source/memory-local/src/kernel.ts