import { noteError } from './errors.js';
                                                                                                                                         
                                                     
import { errorStats as errorCounterSnapshot } from './errors.js';
import { repairRoot,                                       } from './repair.js';
import { MemoryLinksStore,                                    } from './links.js';
import { PanelAuditLog } from './panel-audit.js';
import { resolveOptionsForPolicy } from './cognitive/conflict-policy.js';
import { WORKING_SET_PRIMING_BOOST, WorkingSetStore, workingSetActivation,                      } from './working-set.js';
import { loadOrCreateKey } from './security.js';
import { MemoryStore, decodeVec, encodeVec, newId, isDormantRecord, isQuarantinedRecord, isTombstonedRecord, scopeFileName,                                                               } from './store.js';
import { DocEmbedQueue } from './embed-queue.js';
import { canonicalWorkspacePath, defaultScopeDescription, isCustomScope, normalizeScopeInput, normalizeScopeKey, projectScopeIdentity, resolveCurrentScopes, scopeKind, scopeTier, writeScopeForDefault, } from './scope.js';
import { ScopeNames } from './scope-names.js';
import { SessionVisibilityStore, cleanVisibilityRules,                                                                          } from './session-visibility.js';
import { WorkspaceBindingsStore } from './workspace-bindings.js';
import { MemoryBlocksStore, blockMatchesRecord,                                    } from './blocks.js';
import { ScopeArchiveStore,                        } from './scope-archive.js';
import { SessionGrantsStore,                                       } from './grants.js';
import { ApprovalAuditStore,                                            } from './approval-audit.js';
import { DEFAULT_HOOK_SETTINGS, HookStore, hashHookCode, hookNeedsApproval, runHookCode, runHooks,                                                                                           } from './hooks.js';
import { authorize as authorizeAccess,                                                              } from './authorize.js';
import { MAX_SCOPE_DESCRIPTION_CHARS, ScopeMetaStore, pruneEmptySessionScopes,                                   } from './scope-meta.js';
import { mergeInjectSettings, normalizeInjectSettings,                     } from './inject-settings.js';
import { CORE_TUNING_FILE, CORE_TUNABLE_SPECS, TUNE_REGISTRY, getAtPath, getTunableSpec, setAtPath, validateTunableValue,                                          } from './tunables.js';
import { recordScore, tokenize, cosine, normalizeInPlace, isGenericOnlyQuery, semanticDedupe, mmrSelect } from './scoring.js';
import { adaptiveScopeThreshold, calibrateScore } from './retrieval/adapt.js';
import { blendHybrid, expandQuery, expandQueries, hybridWeights, prfTokens, queryProfile } from './retrieval/expand.js';
                                                     
import { adaptiveExpansionBudget, buildAssociationGraph, detectCommunities, graphWeightFactor, personalizedPageRank, pickGraphExpansion, queryEntitySeeds } from './retrieval/graph-expansion.js';
import { reciprocalRankFusion, normalizeScores } from './retrieval/fusion.js';
import { explainCandidate } from './retrieval/rank.js';
import { activationFieldSelect,                                                } from './cognitive/activation-field.js';
import { AssociationStore } from './cognitive/association-store.js';
import { calibrationReport,                                                  } from './cognitive/metacognition.js';
import { buildEventGraph, queryEventTimeline,                                      } from './cognitive/event-graph.js';
import { MEMORY_FEATURE_SPECS, resolveCapabilitySnapshot,                                                                               } from './capability.js';
import { ChangeCoalescer } from './change-coalescer.js';
import { LlmCircuitBreaker } from './llm-circuit.js';
import { EntityIndex } from './retrieval/entity-index.js';
import { acquireInstanceLock, releaseInstanceLock } from './instance-lock.js';
import { inferMemoryType, parseMemoryType, typeIntentBoost,                 } from './cognitive/memory-type.js';
import { deriveHierarchyKey, isHierarchySummary, planDailySummaries, planGlobalSummaries, planTopicSummaries,                                          } from './cognitive/hierarchy.js';
import { initialStrength, updateAfterUse } from './retrieval/retention.js';
import { temporalBoost } from './cognitive/temporal.js';
import { alignedDetailConflict,                            } from './cognitive/claims.js';
import { assessContradiction } from './cognitive/contradiction.js';
import { applyConsolidationPlan, clusterRecords, planConsolidation } from './cognitive/consolidate.js';
import { MemoryLedger } from './ledger.js';
import { computeHealth,                   } from './cognitive/health.js';
import { AnalysisRepository } from './analysis/store.js';
import { analyzeMemories, memoryFingerprint, MAX_RELATIONS } from './analysis/engine.js';
import { analyzeMemoriesInWorker } from './analysis/worker-run.js';
import { entityNodeId, extractEntities } from './analysis/entities.js';
import {                                                                                                                                                                                                                                  } from './analysis/types.js';
import { resolveConflict, applyConflictResolution,                                            } from './cognitive/resolve.js';
import { scanMemoryContent, quarantineRecord, clearQuarantine } from './cognitive/guard.js';
import { planNearDuplicateMerge } from './cognitive/merge.js';
import { decideWrite,                      } from './cognitive/arbiter.js';
import { parseProfileField } from './profile.js';
import { parseReflectionField } from './reflection.js';
import { buildHardReplaySamples, evaluateReplay } from './eval/real-replay.js';
import { buildInsight } from './insight.js';
import { reflectionDue, proposalDue, backupDue, inferGoalCandidates, hasRecentCandidate,                  } from './cognitive/rhythm.js';
import { CoreMemoryStore, isCoreSlot, sanitizeCoreContent, validateCoreContent,                                                     } from './core.js';
import { hasCriticalDetailConflict } from './cognitive/claims.js';
import { applyConflictMarker, clearConflict } from './cognitive/conflict.js';
import { isRecordVisible, recordInvisibility, revive, tombstone, purgeTombstones, markDormant, archiveLowValue, restore as restoreTombstoned, snapshot as writeSnapshot, restoreSnapshot as readSnapshotFile } from './cognitive/lifecycle.js';
import { createEmbeddingProvider,                                                    } from './embedding-providers.js';
import { discoverLocalEndpoint } from './endpoint-discovery.js';
import { canExecute, describePlatform, detectPlatform, detectRuntimeEnvironment, findSystemLlamaServer, freeDiskBytes } from './platform.js';
import { DailyBudget, blendScores, rerank,                                   } from './rerank.js';
import { blendHttpScores, httpRerank, resolveRerankEndpoint, defaultHttpRerankConfig,                       } from './rerank-http.js';
import { RerankCache } from './rerank-cache.js';
import { scanSecrets, redactSecrets } from './secrets.js';
import { EmbedServerManager,                                               } from './embed-server.js';
import { VectorInstaller, detectInstalled, installPaths, supportsManagedRuntime,                      } from './embed-install.js';
import { EmbedCache } from './embed-cache.js';
import { HnswLiteIndex, createAnnIndex, shouldUseAnn,                             } from './ann/index.js';
import { analyzeQuery, entityBoost, intentBoost } from './retrieval/query-understanding.js';
import { parseTimeWindow } from './retrieval/time-window.js';
import { planAbstractions,                      } from './cognitive/abstract.js';
import { emptyStats, updateStats, weightsFromStats,                                                           } from './retrieval/fusion-learner.js';
import { appendDualProcessObservations, computeDualProcessStats, DUAL_PROCESS_TRACE_TTL_MS, normalizeDualProcessObservations,                                                                            } from './retrieval/dual-process-learner.js';
                                                                                        
import { EmbedKeepAlive } from './embed.js';
import { MemoryEventBus } from './events.js';
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { basename, delimiter, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { homedir } from 'node:os';
import { DEFAULT_MODEL_ID, EMBEDDING_MODELS, findModel, findVariant,                   } from './models.js';
import { probeHardware,                                       } from './hardware.js';
import { recommendModel } from './recommend.js';
                            
               
                   
                 
                  
                  
                     
                      
 
const ATTACHMENT_LIMIT = 4;
const ATTACHMENT_MAX_BYTES = 4 * 1024 * 1024;
const ATTACHMENT_MIME_EXT                                   = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'application/pdf': '.pdf',
};
function sniffAttachmentMime(bytes            )                     {
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
        return 'image/png';
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
        return 'image/jpeg';
    if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38)
        return 'image/gif';
    if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50)
        return 'image/webp';
    if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)
        return 'application/pdf';
    return undefined;
}
                                         
                                 
                  
                                   
                         
 
                                       
                                      
                         
 
function pathSize(path        )         {
    try {
        const st = statSync(path);
        if (!st.isDirectory())
            return st.size;
        let total = 0;
        for (const entry of readdirSync(path))
            total += pathSize(join(path, entry));
        return total;
    }
    catch {
        return 0;
    }
}
function isInside(parent        , child        )          {
    const rel = relative(resolve(parent), resolve(child));
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}
                                    
                      
              
                         
                          
                          
                            
                              
                         
          
      
                 
                      
                         
                                 
                                  
                                     
                  
                              
                                                    
                                                      
                                                             
                            
                              
                           
                          
                            
                             
                           
                            
                              
                             
                                      
                               
                                   
              
                                  
                                            
                               
                               
                                    
                                       
                                      
                              
                              
                                  
                               
                                    
              
                                 
                                                            
                                       
                            
                              
                                
                                            
                   
                                  
                                 
                                          
                           
                                        
                                  
              
                                      
                           
                             
                                        
              
          
                                    
                            
                                 
                      
                           
                                  
                                  
                                    
                                    
                      
                              
                                 
                               
                                
          
                               
                       
                              
                                 
                                   
                               
          
                     
                              
                          
          
                      
                              
                              
                                
                           
                            
                                   
          
                
                              
                        
                       
                                
          
                  
                              
                       
                       
                                 
                                
                                  
              
                                    
          
                    
                              
                                 
                                  
          
                          
                              
                                     
                               
                           
                           
                                
                                 
                                
                            
          
                  
                              
                              
                           
                            
                          
                            
                               
          
      
              
                                    
                                 
                                
                                        
      
                 
                     
                              
                                       
                                     
                                        
                              
                             
                          
          
                 
                              
                               
          
                    
                              
                                   
                                                                      
          
                     
                                      
                                          
                                   
                                      
                                              
                                            
                                                  
          
                         
                              
                               
                                 
                                      
                                      
          
                   
                              
                             
                                   
                                     
                                  
                                   
                                   
          
                  
                          
                                   
                                 
                                    
                                     
                              
                                    
                                    
                                      
              
                        
                                         
                                       
                                          
                                   
              
                      
                                 
                                     
                                  
                                 
                                    
              
                       
                                        
                                           
                                    
                                             
                                       
                                           
                                          
              
          
      
                
                       
                                 
                                      
                                 
                                        
                            
                                       
                                    
                              
      
              
                          
                               
                      
      
               
                                   
                          
      
                
                                 
                         
                               
                             
                             
      
                                            
 
                                 
                       
                     
                           
                            
                            
                           
                            
                 
                    
                            
                             
                         
             
                         
                            
                                    
                                 
                            
                                       
                          
                              
                           
                                
          
                                              
                       
                         
                           
                               
          
                         
                          
                           
                             
                                       
                          
                             
                                
                                        
                                  
                       
                         
                      
                     
                          
                               
                                  
                                 
                         
                            
                                                                   
                                  
                       
                         
                           
                                       
              
                             
                            
                                     
                       
                                    
                              
          
                                 
                                                   
                                 
                                                     
                                                 
                               
      
                      
                             
                               
                            
                                   
                           
               
                      
                                
                                     
                                
                                       
                           
                                      
                                   
                             
      
              
                         
                                  
      
               
                                
                        
                              
                            
                            
      
              
                      
                                
                     
                          
                                 
      
                  
                         
                            
                              
                          
      
                               
                 
                         
                            
                          
                           
      
                          
                 
                         
                         
                           
                      
                       
                              
      
                     
                         
                                
                          
                      
                      
                           
                            
                           
                       
      
                
                              
                               
                                 
                                      
                                                                     
                                 
                                     
                              
                                 
                                         
                                       
                                             
                                      
                                       
                    
                             
                                      
                                    
                                       
                             
                            
                         
          
                                         
                                              
                                              
                                
                               
                                     
                                       
                                    
                                     
                                     
                 
                         
                                  
                                
                                   
                                    
                             
                                   
                                   
                                     
              
                       
                                        
                                      
                                         
                                  
              
                     
                                
                                    
                                 
                                
                                   
              
                      
                                       
                                          
                                   
                                            
                                      
                                          
                                         
              
          
      
 
                                                                                            
                                
                    
                     
              
                    
                      
                     
                              
                       
                           
      
                                    
 
export const MODEL_STATE_FILE = 'selected-model.json';
const ANALYSIS_ENGINE_VERSION = '2';
const RELATION_QUERY_RE = /\u5173\u7cfb|\u5173\u8054|\u8054\u7cfb|relation|related?/i;
const NEGATIVE_QUERIES = ['量子香蕉星际贸易规则', '蓝鲸的银行卡余额是多少', '火星上如何种土豆', '明天的天气会怎样'];
                      
                      
                       
                                          
                                    
 
function readModelState(root        )                    {
    try {
        const text = readFileSync(join(root, MODEL_STATE_FILE), 'utf8');
        const parsed = JSON.parse(text)              ;
        return parsed !== null && typeof parsed === 'object' ? parsed : null;
    }
    catch {
        return null;
    }
}
function writeModelState(root        , state            )       {
    try {
        mkdirSync(root, { recursive: true });
        writeFileSync(join(root, MODEL_STATE_FILE), `${JSON.stringify(state, null, 2)}\n`, 'utf8');
    }
    catch (error) { noteError("source/memory-local/src/index.ts", error); }
}
function safeLocale()         {
    try {
        return Intl.DateTimeFormat().resolvedOptions().locale || 'en';
    }
    catch {
        return 'en';
    }
}
function variantBytes(model   
                     
                   
                      
                            
       
 , variantId         )         {
    const variant = variantId !== undefined ? model.variants.find((v) => v.id === variantId) : undefined;
    return (variant ?? model.variants.find((v) => v.isDefault) ?? model.variants[0] ).bytes;
}
                          
                     
                      
                  
                 
                   
                      
                 
                         
                      
                         
                            
                                    
 
function resolveModelSelection(v                   , root         )                 {
    const state = root !== undefined ? readModelState(root) : null;
    const custom = v.customModel ?? state?.customModel;
    if (custom !== undefined) {
        let file = custom.file;
        if (file === undefined || file === '') {
            try {
                file = basename(new URL(custom.url).pathname) || 'custom-model.gguf';
            }
            catch {
                file = 'custom-model.gguf';
            }
        }
        return {
            presetId: 'custom',
            variantId: 'custom',
            label: file,
            file,
            ...(custom.bytes !== undefined ? { bytes: custom.bytes } : {}),
            sources: custom.sources ?? [custom.url],
            dims: custom.dims,
            pooling: custom.pooling ?? 'auto',
            modelName: v.model ?? file.replace(/\.gguf$/i, ''),
            ...(v.flavor ?? state?.flavor ? { flavor: v.flavor ?? state?.flavor } : {}),
        };
    }
    const presetId = v.preset
        ?? state?.presetId
        ?? (findModel(v.model) !== undefined ? v.model           : DEFAULT_MODEL_ID);
    const model = findModel(presetId) ?? findModel(DEFAULT_MODEL_ID) ;
    const variant = findVariant(model, v.variant ?? state?.variantId);
    return {
        presetId: model.id,
        variantId: variant.id,
        label: `${model.label} · ${variant.label}`,
        file: variant.file,
        bytes: variant.bytes,
        sources: [...variant.sources],
        dims: model.dims,
        pooling: model.pooling,
        modelName: v.model ?? model.id,
        ...(model.queryPrefix !== undefined ? { queryPrefix: model.queryPrefix } : {}),
        ...(model.documentPrefix !== undefined ? { documentPrefix: model.documentPrefix } : {}),
        ...(v.flavor ?? state?.flavor ? { flavor: v.flavor ?? state?.flavor } : {}),
    };
}
export function pickSpawnModel(currentFile        , configuredModel                    , installedModel        )         {
    if (configuredModel !== undefined && basename(configuredModel) === currentFile)
        return configuredModel;
    return installedModel;
}
const VECTOR_OVERRIDE_FILE = 'vector.json';
function readProviderOverride(storeDir        )                               {
    try {
        const raw = JSON.parse(readFileSync(join(storeDir, VECTOR_OVERRIDE_FILE), 'utf8'))     
                               
         ;
        const kind = raw.provider;
        return kind === 'local' || kind === 'openai' || kind === 'ollama' || kind === 'off' ? kind : null;
    }
    catch {
        return null;
    }
}
export function inferProviderKind(endpoint                    )                        {
    if (endpoint === undefined || endpoint.trim() === '')
        return 'local';
    try {
        const host = new URL(endpoint).hostname.toLowerCase();
        if (host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]')
            return 'local';
        return 'openai';
    }
    catch {
        return 'local';
    }
}
function explicitStrengthFields(input                         )                         {
    const out                         = {};
    for (const key of ['stability', 'difficulty', 'utility', 'useCount', 'lastUsedAt']         ) {
        const value = input[key];
        if (typeof value === 'number' && Number.isFinite(value))
            out[key] = value;
    }
    return out;
}
export function probePortBusy(host        , port        , timeoutMs = 250)                   {
    return new Promise((resolve) => {
        let settled = false;
        const socket = createConnection({ host, port });
        const finish = (busy         )       => {
            if (settled)
                return;
            settled = true;
            try {
                socket.destroy();
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
            resolve(busy);
        };
        socket.setTimeout(timeoutMs, () => finish(false));
        socket.once('connect', () => finish(true));
        socket.once('error', () => finish(false));
    });
}
export async function pickFreePort(host        , start        , count = 20, isBusy                                                   = probePortBusy)                         {
    for (let port = start; port < start + count; port += 1) {
        if (!(await isBusy(host, port)))
            return port;
    }
    return null;
}
                                                                                                      
                                       
                                             
                                    
                                
                           
                        
                    
                             
                    
                              
 
export function shouldUseTermuxSystemRuntime(input   
                    
                                             
                             
                            
                    
 )          {
    if (!input.termux)
        return false;
    if (input.autoBootstrap === 'off')
        return false;
    if (input.hasSystemServer)
        return false;
    if (input.hasGlibcLoader)
        return false;
    return input.hasPkg;
}
export function planVectorBootstrap(input                      )                        {
    if (input.autoBootstrap === 'off')
        return 'none';
    if (input.provider !== 'local')
        return 'none';
    if (input.endpointConfigured || input.spawnExplicit || input.configured)
        return 'none';
    if (input.hasSystemServer)
        return 'download-model';
    if (input.termux && input.hasPkg)
        return 'install-package';
    if (input.autoBootstrap === 'always' && input.managedSupported)
        return 'managed-install';
    return 'none';
}
export function resolveConfig(config                    = {})                 {
    const v = config.retrieval?.vector ?? {};
    const storeDir = config.storeDir === undefined
        ? join(homedir(), '.dsh-memory')
        : (isAbsolute(config.storeDir) ? config.storeDir : join(homedir(), config.storeDir));
    const installRoot = v.autoInstall?.dir
        ?? (config.storeDir !== undefined ? dirname(resolve(storeDir)) : join(homedir(), '.dsh', 'memory-vector'));
    const selection = resolveModelSelection(v, installRoot);
    const runtimeMode = v.runtime ?? 'auto';
    const systemExe = runtimeMode === 'managed' ? null : findSystemLlamaServer();
    const installed = detectInstalled(installRoot, selection.file, {
        systemExe,
        preferSystem: runtimeMode === 'system',
    });
    const endpointConfigured = v.endpoint !== undefined;
    const spawnExe = v.spawn?.exe;
    const spawnExeUsable = spawnExe === undefined || spawnExe === '' || existsSync(spawnExe);
    const spawnExplicit = (v.spawn?.exe ?? '') !== '' || v.spawn?.enabled === true;
    const spawnConfigured = (spawnExplicit && spawnExeUsable) || installed !== null;
    const configured = endpointConfigured || spawnConfigured;
    const vectorEnabled = v.enabled ?? configured;
    const flavor = selection.flavor ?? 'cpu';
    const customCfg = config.scopes?.custom;
    const customEnabled = typeof customCfg === 'boolean' ? customCfg : (customCfg?.enabled ?? true);
    const customMax = typeof customCfg === 'object' && customCfg !== null && typeof customCfg.max === 'number'
        ? customCfg.max
        : 200;
    return {
        storeDir,
        globalEnabled: config.scopes?.global ?? true,
        projectEnabled: config.scopes?.project ?? true,
        sessionEnabled: config.scopes?.session ?? true,
        customEnabled,
        customMaxScopes: customMax,
        topK: config.retrieval?.topK ?? 5,
        recallN: config.retrieval?.recallN ?? 30,
        globalThreshold: config.retrieval?.globalThreshold ?? 0.12,
        projectThreshold: config.retrieval?.projectThreshold ?? 0.1,
        halfLifeDays: config.retrieval?.recencyHalfLifeDays ?? 30,
        vector: {
            enabled: vectorEnabled,
            configured,
            endpointConfigured,
            spawnConfigured,
            installRoot,
            runtimeMode,
            systemExe,
            runtimeSource: installed === null ? 'none' : (installed.system === true ? 'system' : 'managed'),
            autoBootstrap: v.autoBootstrap ?? 'auto',
            spawnExplicit,
            ...(v.autoInstall?.modelSources ? { installModelSources: v.autoInstall.modelSources } : {}),
            installModel: {
                file: selection.file,
                ...(selection.bytes !== undefined ? { bytes: selection.bytes } : {}),
                ...(selection.sources.length > 0 ? { sources: selection.sources } : {}),
            },
            presetId: selection.presetId,
            variantId: selection.variantId,
            modelLabel: selection.label,
            pooling: v.pooling ?? selection.pooling,
            flavor,
            gpuLayers: v.gpuLayers ?? (flavor === 'cpu' || flavor === 'auto' ? 0 : 99),
            ...(selection.queryPrefix !== undefined ? { queryPrefix: selection.queryPrefix } : {}),
            ...(selection.documentPrefix !== undefined ? { documentPrefix: selection.documentPrefix } : {}),
            provider: v.provider ?? inferProviderKind(v.endpoint),
            providerExplicit: v.provider !== undefined,
            apiKey: v.apiKey ?? (typeof process.env.DSH_MEMORY_API_KEY === 'string' ? process.env.DSH_MEMORY_API_KEY : ''),
            endpoint: v.endpoint ?? 'http://127.0.0.1:8078/v1/embeddings',
            model: v.model ?? selection.modelName,
            dims: v.dims ?? selection.dims,
            timeoutMs: v.timeoutMs ?? 1000,
            writeTimeoutMs: v.writeTimeoutMs ?? 20000,
            backfillTimeoutMs: v.backfillTimeoutMs ?? 60000,
            backfillMaxChars: v.backfillMaxChars ?? 8000,
            minScore: v.minScore ?? 0.5,
            recallFallback: {
                enabled: v.recallFallback?.enabled ?? true,
                relax: v.recallFallback?.relax ?? 0.02,
                noiseFloor: v.recallFallback?.noiseFloor ?? 0.42,
            },
            modelSha256: v.modelSha256 ?? '',
            runtimeSha256: v.runtimeSha256,
            backfillBatchSize: v.backfillBatchSize ?? 8,
            compression: v.compression === 'int8' ? 'int8' : 'none',
            cache: v.cache ?? true,
            cacheDir: v.cacheDir ?? join(storeDir, 'embed-cache'),
            keepAlive: v.keepAlive ?? true,
            ann: {
                enabled: v.ann?.enabled ?? true,
                minSize: v.ann?.minSize ?? 2000,
                prefer: v.ann?.prefer ?? 'auto',
                ...(v.ann?.M !== undefined ? { M: v.ann.M } : {}),
                ...(v.ann?.efConstruction !== undefined ? { efConstruction: v.ann.efConstruction } : {}),
                ...(v.ann?.efSearch !== undefined ? { efSearch: v.ann.efSearch } : {}),
            },
            spawn: {
                ...(v.spawn ?? {}),
                enabled: v.spawn?.enabled ?? installed !== null,
                ...(installed
                    ? {
                        exe: v.spawn?.exe ?? installed.exe,
                        model: v.spawn?.model ?? installed.model,
                        cwd: v.spawn?.cwd ?? installed.cwd,
                        logFile: v.spawn?.logFile ?? installed.logFile,
                    }
                    : {}),
                pooling: v.pooling ?? selection.pooling,
                gpuLayers: v.gpuLayers ?? (flavor === 'cpu' || flavor === 'auto' ? 0 : 99),
                port: v.spawn?.port ?? portOf(v.endpoint ?? 'http://127.0.0.1:8078/v1/embeddings') ?? 8078,
            },
        },
        llm: {
            enabled: config.retrieval?.llm?.enabled ?? true,
            timeoutMs: config.retrieval?.llm?.timeoutMs ?? 4000,
            dailyBudgetTokens: config.retrieval?.llm?.dailyBudgetTokens ?? 200000,
            weight: config.retrieval?.llm?.weight ?? 0.6,
            topN: config.retrieval?.llm?.topN ?? 6,
            queryRewrite: config.retrieval?.llm?.queryRewrite ?? true,
            queryRewriteFloor: config.retrieval?.llm?.queryRewriteFloor ?? 0.35,
            rerankGate: config.retrieval?.llm?.rerankGate ?? true,
            rerankGateGap: config.retrieval?.llm?.rerankGateGap ?? 0.12,
            rerankGateTop: config.retrieval?.llm?.rerankGateTop ?? 0.85,
            rerankTimeoutMs: Math.min(8000, Math.max(200, config.retrieval?.llm?.rerankTimeoutMs ?? 1500)),
            rerankCooldownMs: Math.min(3600000, Math.max(1000, config.retrieval?.llm?.rerankCooldownMs ?? 300000)),
        },
        rerank: {
            ...defaultHttpRerankConfig,
            enabled: config.retrieval?.rerank?.enabled ?? defaultHttpRerankConfig.enabled,
            endpoint: config.retrieval?.rerank?.endpoint ?? defaultHttpRerankConfig.endpoint,
            model: config.retrieval?.rerank?.model ?? defaultHttpRerankConfig.model,
            apiKey: config.retrieval?.rerank?.apiKey ?? defaultHttpRerankConfig.apiKey,
            topN: config.retrieval?.rerank?.topN ?? defaultHttpRerankConfig.topN,
            weight: Math.min(1, Math.max(0, config.retrieval?.rerank?.weight ?? defaultHttpRerankConfig.weight)),
            timeoutMs: config.retrieval?.rerank?.timeoutMs ?? defaultHttpRerankConfig.timeoutMs,
        },
        maxRecordsPerScope: config.limits?.maxRecordsPerScope ?? 2000,
        maxRecordsTotal: config.limits?.maxRecordsTotal ?? 0,
        sessionScopeMaxAgeDays: config.limits?.sessionScopeMaxAgeDays ?? 1,
        maxRecordChars: config.limits?.maxRecordChars ?? 4000,
        security: {
            encryptSecrets: config.security?.encryptSecrets ?? true,
            keyFile: config.security?.keyFile ?? '',
            encryptPii: config.security?.encryptPii ?? true,
            encryptAll: config.security?.encryptAll ?? false,
            encryptTags: [...new Set([
                ...(config.security?.encryptTags ?? ['secret']),
                ...((config.security?.encryptPii ?? true) ? ['pii'] : []),
            ])],
        },
        secrets: {
            enabled: config.secrets?.enabled ?? true,
            mode: config.secrets?.mode ?? 'refuse',
        },
        strengthRanking: config.retrieval?.strengthRanking ?? true,
        temporalWeighting: config.retrieval?.temporalWeighting ?? true,
        semanticLayerBoost: Math.min(0.2, Math.max(0, config.retrieval?.semanticLayerBoost ?? 0.04)),
        abstention: {
            enabled: config.retrieval?.abstention?.enabled ?? true,
            minLexRatio: Math.min(1, Math.max(0, config.retrieval?.abstention?.minLexRatio ?? 0.08)),
            minVector: Math.min(1, Math.max(0, config.retrieval?.abstention?.minVector ?? 0.55)),
            calibrate: config.retrieval?.abstention?.calibrate ?? true,
        },
        typedScoring: config.retrieval?.typedScoring ?? true,
        bm25: {
            enabled: config.retrieval?.bm25?.enabled ?? true,
            k1: config.retrieval?.bm25?.k1 ?? 1.2,
            b: config.retrieval?.bm25?.b ?? 0.75,
            tagsWeight: config.retrieval?.bm25?.tagsWeight ?? 1.5,
        },
        fusion: {
            enabled: config.retrieval?.fusion?.enabled ?? true,
            k: config.retrieval?.fusion?.k ?? 60,
            weights: {
                lexical: config.retrieval?.fusion?.weights?.lexical ?? 1,
                vector: config.retrieval?.fusion?.weights?.vector ?? 1,
                expanded: config.retrieval?.fusion?.weights?.expanded ?? 0.6,
            },
            addCandidates: config.retrieval?.fusion?.addCandidates ?? false,
        },
        graphExpansion: {
            enabled: config.retrieval?.graphExpansion?.enabled ?? true,
            maxPerCommunity: config.retrieval?.graphExpansion?.maxPerCommunity ?? 3,
            seedCount: config.retrieval?.graphExpansion?.seedCount ?? 6,
            limit: config.retrieval?.graphExpansion?.limit ?? 8,
            alpha: config.retrieval?.graphExpansion?.alpha ?? 0.85,
            iterations: config.retrieval?.graphExpansion?.iterations ?? 24,
            minRelative: config.retrieval?.graphExpansion?.minRelative ?? 0.08,
            minRecords: config.retrieval?.graphExpansion?.minRecords ?? 6,
            weight: config.retrieval?.graphExpansion?.weight ?? 0.8,
        },
        lexicalPrf: {
            enabled: config.retrieval?.lexicalPrf?.enabled ?? true,
            maxTerms: config.retrieval?.lexicalPrf?.maxTerms ?? 2,
            maxDfRatio: config.retrieval?.lexicalPrf?.maxDfRatio ?? 0.5,
            maxDf: config.retrieval?.lexicalPrf?.maxDf ?? 3,
            weight: config.retrieval?.lexicalPrf?.weight ?? 0.6,
            maxCandidates: config.retrieval?.lexicalPrf?.maxCandidates ?? 2,
        },
        variants: {
            enabled: config.retrieval?.variants?.enabled ?? false,
            maxVariants: config.retrieval?.variants?.maxVariants ?? 3,
            maxNeighbors: config.retrieval?.variants?.maxNeighbors ?? 3,
        },
        expansion: {
            enabled: config.retrieval?.expansion?.enabled ?? false,
            beta: config.retrieval?.expansion?.beta ?? 0.35,
        },
        shaping: {
            floor: config.retrieval?.finalFloor ?? 0.2,
            dedupeThreshold: config.retrieval?.dedupeThreshold ?? 0.85,
            mmr: config.retrieval?.mmr ?? true,
            mmrLambda: config.retrieval?.mmrLambda ?? 0.7,
            activationField: config.retrieval?.activationField ?? true,
        },
        dualProcess: {
            enabled: config.retrieval?.dualProcess?.enabled ?? true,
            minCoverage: Math.min(1, Math.max(0.5, config.retrieval?.dualProcess?.minCoverage ?? 0.9)),
            minCandidates: Math.max(1, Math.floor(config.retrieval?.dualProcess?.minCandidates ?? 1)),
            adaptive: config.retrieval?.dualProcess?.adaptive ?? true,
        },
        cognitive: {
            hierarchy: {
                enabled: config.cognitive?.hierarchy?.enabled ?? true,
                minEpisodesPerDay: config.cognitive?.hierarchy?.minEpisodesPerDay ?? 3,
                minDaysPerTopic: config.cognitive?.hierarchy?.minDaysPerTopic ?? 2,
                minTopicsPerGlobal: config.cognitive?.hierarchy?.minTopicsPerGlobal ?? 2,
                maxChars: config.cognitive?.hierarchy?.maxChars ?? 400,
                maxDays: config.cognitive?.hierarchy?.maxDays ?? 30,
                llm: config.cognitive?.hierarchy?.llm ?? true,
            },
            mergeEnabled: config.cognitive?.merge?.enabled ?? true,
            mergeThreshold: config.cognitive?.merge?.threshold ?? 0.92,
            conflictEnabled: config.cognitive?.conflict?.enabled ?? true,
            conflictMinSimilarity: config.cognitive?.conflict?.minSimilarity ?? 0.75,
            conflictInvalidation: config.cognitive?.conflict?.invalidation ?? 'balanced',
            dormantAfterDays: config.cognitive?.lifecycle?.dormantAfterDays ?? 30,
            dormantMaxImportance: config.cognitive?.lifecycle?.dormantMaxImportance ?? 0.3,
            tombstoneDays: config.cognitive?.lifecycle?.tombstoneDays ?? 30,
            archiveLowValue: config.cognitive?.lifecycle?.archiveLowValue ?? true,
            archiveLowValueAfterDays: config.cognitive?.lifecycle?.archiveLowValueAfterDays ?? 14,
            archiveLowValueUtility: config.cognitive?.lifecycle?.archiveLowValueUtility ?? 0.3,
            archiveLowValueMaxImportance: config.cognitive?.lifecycle?.archiveLowValueMaxImportance ?? 0.5,
            consolidationEnabled: config.cognitive?.consolidation?.enabled ?? true,
            consolidationThreshold: config.cognitive?.consolidation?.threshold ?? 0.9,
            consolidationMaxClusters: config.cognitive?.consolidation?.maxClusters ?? 2,
            consolidationLexicalFallback: config.cognitive?.consolidation?.lexicalFallback ?? true,
            consolidationLexicalThreshold: config.cognitive?.consolidation?.lexicalThreshold ?? 0.8,
            arbiterEnabled: config.cognitive?.arbiter?.enabled ?? true,
            arbiterShadow: config.cognitive?.arbiter?.shadow ?? false,
            arbiterNoopThreshold: config.cognitive?.arbiter?.noopThreshold ?? 0.92,
            arbiterUpdateThreshold: config.cognitive?.arbiter?.updateThreshold ?? 0.75,
            arbiterNoveltyFloor: config.cognitive?.arbiter?.noveltyFloor ?? 0.15,
            arbiterSameKindOnly: config.cognitive?.arbiter?.sameKindOnly ?? true,
            arbiterMaxCandidates: config.cognitive?.arbiter?.maxCandidates ?? 200,
            kernel: {
                activation: {
                    retention: config.cognitive?.kernel?.activation?.retention ?? 0.5,
                    utility: config.cognitive?.kernel?.activation?.utility ?? 0.3,
                    importance: config.cognitive?.kernel?.activation?.importance ?? 0.4,
                    association: config.cognitive?.kernel?.activation?.association ?? 0.08,
                    goal: config.cognitive?.kernel?.activation?.goal ?? 0.05,
                    confidence: config.cognitive?.kernel?.activation?.confidence ?? 0.15,
                    superseded: config.cognitive?.kernel?.activation?.superseded ?? 0.3,
                    interference: config.cognitive?.kernel?.activation?.interference ?? 0.8,
                },
                surprise: {
                    predictionError: config.cognitive?.kernel?.surprise?.predictionError ?? 0.5,
                    goalRelevance: config.cognitive?.kernel?.surprise?.goalRelevance ?? 0.3,
                    evidenceStrength: config.cognitive?.kernel?.surprise?.evidenceStrength ?? 0.2,
                    threshold: config.cognitive?.kernel?.surprise?.threshold ?? 0.35,
                },
                replay: {
                    utility: config.cognitive?.kernel?.replay?.utility ?? 1,
                    instability: config.cognitive?.kernel?.replay?.instability ?? 0.65,
                    conflict: config.cognitive?.kernel?.replay?.conflict ?? 0.8,
                    recency: config.cognitive?.kernel?.replay?.recency ?? 0.5,
                    importance: config.cognitive?.kernel?.replay?.importance ?? 0.4,
                },
                resolve: {
                    evidenceWeight: config.cognitive?.kernel?.resolve?.evidenceWeight ?? 0.45,
                    credibilityWeight: config.cognitive?.kernel?.resolve?.credibilityWeight ?? 0.35,
                    timeWeight: config.cognitive?.kernel?.resolve?.timeWeight ?? 0.2,
                    invalidateThreshold: config.cognitive?.kernel?.resolve?.invalidateThreshold ?? 0.6,
                    keepThreshold: config.cognitive?.kernel?.resolve?.keepThreshold ?? 0.4,
                    highContradiction: config.cognitive?.kernel?.resolve?.highContradiction ?? 0.75,
                    lowContradiction: config.cognitive?.kernel?.resolve?.lowContradiction ?? 0.5,
                },
            },
        },
        analysis: {
            auto: config.analysis?.auto ?? true,
            autoAdjudicate: config.analysis?.autoAdjudicate ?? true,
            autoConfirmThreshold: config.analysis?.autoConfirmThreshold ?? 0.75,
            autoIgnoreBelow: config.analysis?.autoIgnoreBelow
                ?? Math.max(0, (config.analysis?.autoConfirmThreshold ?? 0.75) - 0.2),
            autoRunIntervalMinutes: config.analysis?.autoRunIntervalMinutes ?? 15,
            expansion: config.analysis?.expansion ?? true,
            conflictMinSimilarity: Math.min(1, Math.max(0, config.analysis?.conflictMinSimilarity ?? 0.6)),
            conflictLlmReview: config.analysis?.conflictLlmReview ?? true,
            maxConflicts: Math.max(20, Math.floor(config.analysis?.maxConflicts ?? 500)),
        },
        backup: {
            enabled: config.backup?.enabled ?? true,
            intervalHours: Math.max(1, config.backup?.intervalHours ?? 24),
            keep: Math.max(1, Math.floor(config.backup?.keep ?? 14)),
        },
    };
}
                                 
                         
                  
                        
                       
                                        
 
                                    
                           
                               
                                                                              
                     
                  
                                    
 
                                       
                           
                             
                                                 
 
                                    
                       
                  
                         
                        
                     
                     
                      
                      
                            
                             
                                                                                                     
                      
                       
                                         
                      
                              
                            
                   
                     
                        
                            
       
 
                                                           
                                         
               
                  
                 
                    
                   
                       
                      
                                      
                                      
 
                                         
               
                      
                 
                             
                  
                         
                        
                                    
                      
                      
 
                                             
               
                      
                 
                             
                        
                      
                      
 
                                                                                                
                                                                                                                                                                            
                                              
                       
                                
                                    
                    
 
                                          
                                           
                                                        
                         
 
                                           
                                       
                          
 
export function normalizeApprovalAnswer(raw         )                           {
    if (typeof raw === 'string') {
        const outcome                            = raw === 'allowed-once' || raw === 'rejected' || raw === 'timeout'
            ? raw
            : 'rejected';
        return { outcome };
    }
    if (raw !== null && typeof raw === 'object') {
        const item = raw     
                              
                                 
         ;
        const outcome                            = item.outcome === 'allowed-once' || item.outcome === 'rejected' || item.outcome === 'timeout'
            ? item.outcome
            : 'rejected';
        const ids = Array.isArray(item.allowedIds)
            ? [...new Set(item.allowedIds.map(String).filter((id) => id !== ''))]
            : undefined;
        return ids !== undefined ? { outcome, allowedIds: ids } : { outcome };
    }
    return { outcome: 'rejected' };
}
                                    
                   
                
 
                                                               
                       
                    
                         
                  
                         
                        
 
                                    
                                                                
                          
                    
                   
                      
                     
       
                        
                           
 
                                  
               
                      
                   
                      
                    
                        
                      
                      
                    
 
                                                                    
                                                    
                                                     
 
const VISIBILITY_APPROVAL_TTL_MS = 5 * 60000;
const VISIBILITY_APPROVAL_MAX_ITEMS = 20;
const ARCHIVE_RECONCILE_INTERVAL_MS = 5000;
export const DEFAULT_VISIBILITY_LEVEL                  = 'normal';
function isCandidateRecord(record              )          {
    return (record                                          ).candidate === true;
}
                                        
                    
                      
               
                            
                          
                         
      
             
                            
                          
                         
                   
             
                     
 
export class LocalMemoryService                             {
    linkMemories(input                                                                     )                                         {
        const from = this.findById(input.from);
        const to = this.findById(input.to);
        if (from === undefined || to === undefined) {
            throw memoryError('LINK_UNKNOWN', `关联两端必须都存在：${from === undefined ? input.from : input.to} 找不到`);
        }
        if (input.from === input.to)
            throw memoryError('LINK_SELF', '不能把一条记忆关联到它自己');
        const result = this.links.add(input);
        this.markCapabilityChange('links:add');
        return result;
    }
    linksOf(id        )                        {
        return this.links.of(id);
    }
    timeline(input                                                                                         = {})                                                                                                                                           {
        this.discoverScopes();
        const visibleFilter = input.agent !== undefined ? this.visibilityFilterFor(input.agent) : undefined;
        const since = input.since;
        const until = input.until;
        const limit = Math.min(Math.max(input.limit ?? 50, 1), 500);
        const wanted = input.scopes === undefined ? undefined : new Set(input.scopes.map((scope) => this.canonicalScope(scope)));
        const out                                                                                                                                           = [];
        for (const store of this.store.allScopes()) {
            if (wanted !== undefined && !wanted.has(store.scope))
                continue;
            for (const record of store.records.values()) {
                if (visibleFilter !== undefined && !visibleFilter(record.scope, record.kind))
                    continue;
                const at = record.updatedAt ?? record.createdAt ?? 0;
                if (since !== undefined && at < since)
                    continue;
                if (until !== undefined && at > until)
                    continue;
                const action = isTombstonedRecord(record) ? 'deleted'
                    : record.supersedes !== undefined ? 'corrected'
                        : record.createdAt === record.updatedAt ? 'created' : 'updated';
                out.push({
                    id: record.id,
                    scope: record.scope,
                    kind: record.kind,
                    action,
                    at,
                    summary: record.content.replace(/\s+/g, ' ').slice(0, 80),
                });
            }
        }
        out.sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
        return out.slice(0, limit);
    }
    diffRecord(id        , agent          )                                                                                                                                      {
        this.discoverScopes();
        const visibleFilter = agent !== undefined ? this.visibilityFilterFor(agent) : undefined;
        const visible = (record              )          => visibleFilter === undefined || visibleFilter(record.scope, record.kind);
        const first = this.findById(id);
        if (first !== undefined && !visible(first))
            throw memoryError('VISIBILITY_ABSOLUTE', `记录 ${id} 不在本会话的可见范围内`);
        const versions                                                                                                       = [];
        const chain           = [];
        const seen = new Set        ();
        let current = this.findById(id);
        while (current !== undefined && !seen.has(current.id)) {
            seen.add(current.id);
            chain.push(current.id);
            versions.push({
                id: current.id,
                at: current.updatedAt,
                kind: current.kind,
                importance: current.importance,
                tags: Array.isArray(current.tags) ? current.tags.map(String) : [],
                content: current.content,
            });
            const previousId = current.supersedes;
            const previous = previousId === undefined ? undefined : this.findById(previousId);
            current = previous !== undefined && visible(previous) ? previous : undefined;
        }
        chain.reverse();
        versions.reverse();
        return { versions, chain };
    }
    recordPanelAction(action        , detail                          = {})       {
        this.auditLog.append(action, detail);
    }
    panelAudit(limit = 50)                                                                                                     {
        return this.auditLog.list(limit).map((entry) => ({ seq: entry.seq, at: entry.at, actor: entry.actor, action: entry.action, detail: entry.detail }));
    }
    verifyPanelAudit()                                                                   {
        const base = this.auditLog.verify();
        if (!base.ok)
            return base;
        const anchor = this.auditLog.verifyAnchor();
        if (!anchor.ok)
            return { ...base, ok: false, ...(anchor.error !== undefined ? { error: anchor.error } : {}) };
        return base;
    }
    pinRecord(id        , pinned = true)               {
        this.discoverScopes();
        const record = this.findById(id);
        if (record === undefined)
            throw memoryError('RECORD_NOT_FOUND', `记忆 ${id} 不存在`);
        const target = this.store.scope(record.scope).records.get(record.id);
        if (target === undefined)
            throw memoryError('RECORD_NOT_FOUND', `记忆 ${id} 不在可写作用域里`);
        if (pinned)
            (target                        ).pinned = true;
        else
            delete (target                        ).pinned;
        this.store.scheduleFlush();
        return target;
    }
            fusionWeightsFile()         {
        return join(this.cfg.storeDir, 'fusion-weights.json');
    }
            ensureFusionStats()       {
        if (this.fusionStatsLoaded)
            return;
        this.fusionStatsLoaded = true;
        if (!existsSync(this.fusionWeightsFile()))
            return;
        try {
            const raw = JSON.parse(readFileSync(this.fusionWeightsFile(), 'utf8'))                                                   ;
            if (raw.stats !== undefined) {
                const base = emptyStats();
                for (const channel of ['lexical', 'vector', 'graph']                   ) {
                    const stat = raw.stats[channel];
                    if (stat !== undefined && Number.isFinite(stat.hits) && Number.isFinite(stat.pulls)) {
                        base[channel] = { hits: Math.max(0, Math.floor(stat.hits)), pulls: Math.max(0, Math.floor(stat.pulls)) };
                    }
                }
                this.fusionStats = base;
            }
        }
        catch (error) { noteError('source/memory-local/src/index.ts:fusion-load', error); }
    }
    fusionWeights()                {
        this.ensureFusionStats();
        return weightsFromStats(this.fusionStats);
    }
    recordFusionFeedback(ranks                                                             , usedIds                   )       {
        this.ensureFusionStats();
        const next = updateStats(this.fusionStats, ranks, usedIds);
        const changed = JSON.stringify(next) !== JSON.stringify(this.fusionStats);
        this.fusionStats = next;
        if (!changed)
            return;
        try {
            writeFileSync(this.fusionWeightsFile(), JSON.stringify({ stats: next, updatedAt: Date.now() }, null, 2), 'utf8');
        }
        catch (error) { noteError('source/memory-local/src/index.ts:fusion-save', error); }
    }
            dualProcessStatsFile()         {
        return join(this.cfg.storeDir, 'dual-process-stats.json');
    }
            ensureDualProcessStats()       {
        if (this.dualProcessStatsLoaded)
            return;
        this.dualProcessStatsLoaded = true;
        const file = this.dualProcessStatsFile();
        if (!existsSync(file))
            return;
        try {
            const raw = JSON.parse(readFileSync(file, 'utf8'))     
                                       
             ;
            this.dualProcessObservations = normalizeDualProcessObservations(raw.observations, Date.now());
        }
        catch (error) { noteError('source/memory-local/src/index.ts:dual-process-load', error); }
    }
            persistDualProcessStats()       {
        try {
            mkdirSync(dirname(this.dualProcessStatsFile()), { recursive: true });
            writeFileSync(this.dualProcessStatsFile(), `${JSON.stringify({ version: 1, observations: this.dualProcessObservations, updatedAt: Date.now() }, null, 2)}\n`, 'utf8');
        }
        catch (error) { noteError('source/memory-local/src/index.ts:dual-process-save', error); }
    }
    dualProcessStats(now = Date.now())                   {
        this.ensureDualProcessStats();
        return computeDualProcessStats(this.dualProcessObservations, this.cfg.dualProcess.minCoverage, now);
    }
            effectiveDualProcessMinCoverage(now        )         {
        if (!this.cfg.dualProcess.adaptive)
            return this.cfg.dualProcess.minCoverage;
        return this.dualProcessStats(now).effectiveMinCoverage;
    }
            rememberDualProcessPaths(ids                   , path                   , at        )       {
        if (!this.cfg.dualProcess.enabled || !this.cfg.dualProcess.adaptive || !this.cfg.vector.enabled || !this.cfg.vector.configured)
            return;
        if (ids.length === 0)
            return;
        for (const [id, entry] of this.dualProcessTrace) {
            if (at - entry.at > DUAL_PROCESS_TRACE_TTL_MS)
                this.dualProcessTrace.delete(id);
        }
        for (const id of ids)
            this.dualProcessTrace.set(id, { path, at });
        while (this.dualProcessTrace.size > 5000) {
            const first = this.dualProcessTrace.keys().next();
            if (first.done === true)
                break;
            this.dualProcessTrace.delete(first.value);
        }
    }
    async runReplayPass(options                                                     = {})                                                                                                                  {
        const now = options.now ?? Date.now();
        const interval = 24 * 3600 * 1000;
        const file = join(this.cfg.storeDir, 'replay.json');
        let last = 0;
        try {
            if (existsSync(file)) {
                const raw = JSON.parse(readFileSync(file, 'utf8'))                       ;
                if (typeof raw.lastAt === 'number')
                    last = raw.lastAt;
            }
        }
        catch (error) { noteError('source/memory-local/src/index.ts:replay-load', error); }
        if (options.force !== true && now - last < interval) {
            return { ran: false, abstracted: [], consolidated: [], hierarchized: [], nextAt: last + interval };
        }
        const hierarchized = this.cfg.cognitive.hierarchy.enabled && this.cfg.cognitive.consolidationEnabled
            ? (await this.consolidateHierarchy()).created
            : [];
        const consolidated = this.consolidateNow().created;
        const abstracted = (await this.abstractMemories()).created;
        try {
            writeFileSync(file, JSON.stringify({ lastAt: now, budget: options.budget ?? 200 }), 'utf8');
        }
        catch (error) { noteError('source/memory-local/src/index.ts:replay-save', error); }
        return { ran: true, abstracted, consolidated, hierarchized, nextAt: now + interval };
    }
    setWorkingSet(ids                   , sessionId = 'default')                  {
        return this.workingSets.set(sessionId, ids);
    }
    touchWorkingSet(ids                   , sessionId = 'default')                  {
        return this.workingSets.touch(sessionId, ids);
    }
    workingSetIds(sessionId = 'default')           {
        return this.workingSets.get(sessionId)?.ids ?? [];
    }
    workingSetRecords(sessionId = 'default')                 {
        const state = this.workingSets.get(sessionId);
        if (state === undefined)
            return [];
        const records = this.getByIds(state.ids);
        const order = new Map(state.ids.map((id, index) => [id, index]));
        const now = Date.now();
        const activationOf = (id        )         => workingSetActivation(state.activatedAt?.[id] ?? state.updatedAt, now);
        return records.sort((a, b) => activationOf(b.id) - activationOf(a.id) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    }
    workingSetActivations(sessionId = 'default', now = Date.now())                         {
        const state = this.workingSets.get(sessionId);
        if (state === undefined)
            return {};
        const out                         = {};
        for (const id of state.ids)
            out[id] = workingSetActivation(state.activatedAt?.[id] ?? state.updatedAt, now);
        return out;
    }
    clearWorkingSet(sessionId = 'default')          {
        return this.workingSets.clear(sessionId);
    }
    async consolidateHierarchy(scope         )                                                                               {
        this.discoverScopes();
        const wanted = scope === undefined ? undefined : this.canonicalScope(scope);
        const now = Date.now();
        const retired = new Set(this.supersededIds());
        const records                    = [];
        const latestSummaryByKey = new Map                      ();
        let backfilled = false;
        const isNewerSummary = (candidate              , current              )          => {
            const candidateAt = candidate.updatedAt ?? candidate.createdAt ?? 0;
            const currentAt = current.updatedAt ?? current.createdAt ?? 0;
            return candidateAt > currentAt || (candidateAt === currentAt && (candidate.createdAt ?? 0) > (current.createdAt ?? 0));
        };
        for (const store of this.store.allScopes()) {
            if (wanted !== undefined && store.scope !== wanted)
                continue;
            for (const rec of [...store.records.values()]) {
                if (rec.id === undefined || retired.has(rec.id) || !isRecordVisible(rec, { now }))
                    continue;
                const tags = (rec.tags ?? []).map((tag) => String(tag));
                const lowerTags = tags.map((tag) => tag.toLowerCase());
                const isSummary = lowerTags.includes('daily') || lowerTags.includes('topic') || lowerTags.includes('global');
                if (!isSummary) {
                    records.push(rec                   );
                    continue;
                }
                const key = deriveHierarchyKey({ scope: rec.scope, content: rec.content, tags, hierarchyKey: rec.hierarchyKey });
                if (key === undefined)
                    continue;
                let current = rec;
                if (rec.hierarchyKey !== key) {
                    current = { ...rec, hierarchyKey: key };
                    store.insert(current);
                    backfilled = true;
                }
                const previous = latestSummaryByKey.get(key);
                if (previous === undefined || isNewerSummary(current, previous))
                    latestSummaryByKey.set(key, current);
            }
        }
        if (backfilled)
            this.store.scheduleFlush();
        const config = this.cfg.cognitive.hierarchy;
        const sensitiveTags = this.cfg.security.encryptTags;
        const created           = [];
        let createdDaily = 0;
        let createdTopic = 0;
        let createdGlobal = 0;
        const summaryPlan = (record              , key        )                => ({
            scope: record.scope ?? 'global',
            kind: record.kind === 'fact' ? 'fact' : 'note',
            content: record.content ?? '',
            tags: record.tags ?? [],
            importance: typeof record.importance === 'number' ? record.importance : 0.5,
            sourceIds: Array.isArray(record.consolidatedFrom) ? record.consolidatedFrom.map(String) : [],
            hierarchyKey: key,
        });
        const createOrReuse = async (plan               , existing                          , sources                      
                       
                             
         ) => {
            if (existing !== undefined && existing.content === plan.content && existing.id !== undefined) {
                const existingTags = (existing.tags ?? []).map(String);
                const mergedTags = [...new Set([...existingTags, ...plan.tags.map(String)])];
                const existingSources = Array.isArray(existing.consolidatedFrom) ? existing.consolidatedFrom.map(String) : [];
                const mergedSources = [...new Set([...existingSources, ...sources])];
                if (mergedTags.length !== existingTags.length || mergedSources.length !== existingSources.length) {
                    this.store.scope(existing.scope).insert({
                        ...existing,
                        tags: mergedTags,
                        ...(mergedSources.length > 0 ? { consolidatedFrom: mergedSources } : {}),
                    });
                    this.store.scheduleFlush();
                }
                for (const sourceId of sources)
                    this.links.add({ from: existing.id, to: sourceId, relation: 'part_of' });
                return { id: existing.id, created: false };
            }
            const record = await this.save({
                scope: plan.scope,
                kind: plan.kind,
                content: plan.content,
                tags: plan.tags,
                importance: plan.importance,
                source: { origin: 'consolidation' },
                ...(plan.hierarchyKey !== undefined ? { hierarchyKey: plan.hierarchyKey } : {}),
                ...(existing !== undefined && existing.id !== undefined ? { supersedes: existing.id } : {}),
                ...(sources.length > 0 ? { consolidatedFrom: sources } : {}),
            }         );
            created.push(record.id);
            for (const sourceId of sources)
                this.links.add({ from: record.id, to: sourceId, relation: 'part_of' });
            return { id: record.id, created: true };
        };
        const dailyPlans = planDailySummaries(records, {
            minEpisodes: config.minEpisodesPerDay,
            maxChars: config.maxChars,
            maxDays: config.maxDays,
            now,
            sensitiveTags,
        });
        if (config.llm && this.cfg.llm.enabled && this.llmInvoke !== null) {
            const contentById = new Map                ();
            for (const record of records) {
                if (record.id !== undefined && typeof record.content === 'string')
                    contentById.set(record.id, record.content);
            }
            for (const plan of dailyPlans) {
                const sources = plan.sourceIds
                    .map((id) => contentById.get(id))
                    .filter((text)                 => typeof text === 'string' && text.trim() !== '');
                if (sources.length === 0)
                    continue;
                const improved = await this.summarizeHierarchyWithLlm(plan, sources, config.maxChars);
                if (improved !== undefined)
                    plan.content = improved;
            }
        }
        const allDailyPlans                  = [];
        const allDailyIds           = [];
        const dailyKeys = new Set        ();
        for (const plan of dailyPlans) {
            if (plan.hierarchyKey === undefined)
                continue;
            const result = await createOrReuse(plan, latestSummaryByKey.get(plan.hierarchyKey), plan.sourceIds);
            allDailyPlans.push(plan);
            allDailyIds.push(result.id);
            dailyKeys.add(plan.hierarchyKey);
            if (result.created)
                createdDaily += 1;
        }
        const existingDailyKeys = [...latestSummaryByKey.keys()].filter((key) => key.startsWith('daily:') && !dailyKeys.has(key)).sort();
        for (const key of existingDailyKeys) {
            const existing = latestSummaryByKey.get(key);
            if (existing === undefined || existing.id === undefined)
                continue;
            allDailyPlans.push(summaryPlan(existing, key));
            allDailyIds.push(existing.id);
            dailyKeys.add(key);
        }
        const topicPlans = allDailyPlans.length > 0
            ? planTopicSummaries(allDailyPlans, { minDays: config.minDaysPerTopic, maxChars: config.maxChars, sensitiveTags })
            : [];
        const allTopicPlans                  = [];
        const allTopicIds           = [];
        const topicKeys = new Set        ();
        for (const plan of topicPlans) {
            if (plan.hierarchyKey === undefined)
                continue;
            const sources = (plan.sourceIndexes ?? [])
                .map((index) => allDailyIds[index] ?? '')
                .filter((id)               => id !== '');
            const result = await createOrReuse(plan, latestSummaryByKey.get(plan.hierarchyKey), sources);
            allTopicPlans.push(plan);
            allTopicIds.push(result.id);
            topicKeys.add(plan.hierarchyKey);
            if (result.created)
                createdTopic += 1;
        }
        const existingTopicKeys = [...latestSummaryByKey.keys()].filter((key) => key.startsWith('topic:') && !topicKeys.has(key)).sort();
        for (const key of existingTopicKeys) {
            const existing = latestSummaryByKey.get(key);
            if (existing === undefined || existing.id === undefined)
                continue;
            allTopicPlans.push(summaryPlan(existing, key));
            allTopicIds.push(existing.id);
            topicKeys.add(key);
        }
        const globalPlans = allTopicPlans.length > 0
            ? planGlobalSummaries(allTopicPlans, { minTopics: config.minTopicsPerGlobal, maxChars: config.maxChars, sensitiveTags })
            : [];
        for (const plan of globalPlans) {
            if (plan.hierarchyKey === undefined)
                continue;
            const sources = (plan.sourceIndexes ?? [])
                .map((index) => allTopicIds[index] ?? '')
                .filter((id)               => id !== '');
            const result = await createOrReuse(plan, latestSummaryByKey.get(plan.hierarchyKey), sources);
            if (result.created)
                createdGlobal += 1;
        }
        return { created, daily: createdDaily, topic: createdTopic, global: createdGlobal };
    }

            async summarizeHierarchyWithLlm(plan               , sources                   , maxChars        )                              {
        const invoke = this.llmInvoke;
        if (invoke === null || !this.cfg.llm.enabled)
            return undefined;
        try {
            const material = sources
                .slice(0, 20)
                .map((text) => `- ${redactSecrets(text).slice(0, 300)}`)
                .join('\n');
            const text = await invoke({
                system: '你是记忆摘要器，只输出摘要正文。',
                prompt: [
                    `请把下面这组记忆压缩成一条不超过 ${maxChars} 字的中文摘要，保留关键实体、数字、路径与结论，不要编造。`,
                    ...(plan.hierarchyKey !== undefined ? [`分组键：${plan.hierarchyKey}`] : []),
                    material,
                ].join('\n'),
                signal: AbortSignal.timeout(Math.max(1000, this.cfg.llm.timeoutMs * 2)),
            });
            const summary = String(text ?? '').replace(/\s+/g, ' ').trim();
            if (summary === '')
                return undefined;
            return summary.slice(0, Math.max(20, maxChars));
        }
        catch (error) {
            noteError('source/memory-local/src/index.ts:hierarchy-llm', error);
            return undefined;
        }
    }
    async abstractMemories(scope         )                                                           {
        this.discoverScopes();
        const wanted = scope === undefined ? undefined : this.canonicalScope(scope);
        const now = Date.now();
        const retired = new Set(this.supersededIds());
        const records                 = [];
        for (const scopeStore of this.store.allScopes()) {
            if (wanted !== undefined && scopeStore.scope !== wanted)
                continue;
            for (const record of scopeStore.records.values()) {
                if (retired.has(record.id) || !isRecordVisible(record, { now }))
                    continue;
                records.push(record);
            }
        }
        const plans = planAbstractions(records);
        const created           = [];
        const existing = new Set(records.filter((record) => Array.isArray(record.tags) && record.tags.includes('abstracted')).map((record) => record.content));
        for (const plan of plans) {
            if (existing.has(plan.content))
                continue;
            try {
                const record = await this.save({
                    scope: plan.scope,
                    kind: 'fact',
                    content: plan.content,
                    tags: ['abstracted'],
                    importance: plan.importance,
                    source: { origin: 'consolidation' },
                }                   );
                const id = record.id;
                if (typeof id !== 'string' || id === '')
                    continue;
                for (const sourceId of plan.sourceIds)
                    this.links.add({ from: sourceId, to: id, relation: 'part_of' });
                created.push(id);
            }
            catch (error) { noteError('source/memory-local/src/index.ts:abstract', error); }
        }
        return { plans, created };
    }
    errorStats()                                                                                                    {
        return errorCounterSnapshot();
    }
    repairStore(options                = {})               {
        const report = repairRoot(this.cfg.storeDir, { ...options, mode: options.mode ?? 'check' });
        if (report.fixed)
            this.discoverScopes();
        return report;
    }
    retrievalDiagnostics()                                                                                                                                       {
        const warmElapsed = this.embedServerWarmSince === null ? 0 : Date.now() - this.embedServerWarmSince;
        return {
            mode: this.lastSearchModeValue,
            vectorEnabled: this.cfg.vector.enabled,
            vectorConfigured: this.cfg.vector.configured,
            vectorHealthy: this.embed.isHealthy,
            warming: this.cfg.vector.enabled && this.cfg.vector.configured && this.cfg.vector.spawnConfigured
                && this.embedServer !== null && !this.embedServerReady && !this.embedServer.unavailable && warmElapsed < WARMING_MAX_MS,
        };
    }
             cfg                ;
             store             ;
    embed                   ;
            embedCache                    = null;
            embedKeepAlive                        = null;
            embedServerReady = false;
            embedServerWarmSince                = null;
            warmSkipLogged = false;
            vectorIdentityGeneration = 0;
            vectorRebuildPending = false;
            lastSearchModeValue                                = 'none';
            queryEmbedChain                = Promise.resolve();
            docEmbedInFlight = 0;
                     docEmbedMax = 2;
                     docEmbedQueue = new DocEmbedQueue(async (texts, timeoutMs) => {
        const vectors = await this.withDocEmbedSlot(() => this.embed.embed(texts, undefined, { timeoutMs }));
        return Array.isArray(vectors) ? vectors : null;
    }, { batchSize: 8, maxBatch: 32, delayMs: 10, timeoutMs: 20_000 });
            docEmbedWaiters                    = [];
            async withDocEmbedSlot   (run                  )             {
        while (this.docEmbedInFlight >= this.docEmbedMax) {
            await new Promise      ((resolve) => this.docEmbedWaiters.push(resolve));
        }
        this.docEmbedInFlight += 1;
        try {
            return await run();
        }
        finally {
            this.docEmbedInFlight -= 1;
            this.docEmbedWaiters.shift()?.();
        }
    }
            annIndexes = new Map          
                        
                     
                         
                            
      ();
            annBuilding = new Set        ();
            fusionStats                                      = emptyStats();
            dualProcessObservations                           = [];
            dualProcessStatsLoaded = false;
            dualProcessTrace = new Map          
                                
                   
      ();
            eventGraphCache = new Map          
                          
                                    
                          
      ();
            lastSearchRanks = new Map                                                ();
                     associations                  ;
            structuredGraphSeen = false;
            structuredGraphChecked = false;
            fusionStatsLoaded = false;
            rerankBudget             ;
            rewriteBudget             ;
            rerankCache = new RerankCache();
            rerankCooldownUntil = 0;
            llmInvoke                   = null;
            llmModelLabel               = () => 'current';
                     llmCircuit = new LlmCircuitBreaker();
            llmCapabilityProvider                                    = null;
            capabilityListeners = new Set                                        ();
            capabilityRevision = 0;
            capabilityCause                    ;
            capabilityChangeQueue                         = null;
            shuttingDown = false;
            capabilityProbeTimer                                        = null;
            capabilityProbeInFlight = false;
            lastCapabilityProbeAt = 0;
            rerankFetch                          ;
            defaultWriteScope                                   = 'session';
            projectScope                         ;
            discoveredAt = 0;
            scopesReconciled = false;
            names            ;
                     meta                ;
            inject                ;
            instanceLockAcquired = false;
            externalHealth = { at: 0, reachable: false, key: '' };
                     entityIndexCache = new Map                                                                 ();
                     supersededCache = new Map                                               ();
                     entityCache = new Map          
                      
                           
      ();
                     visibility                        ;
                     bindings                        ;
                     grants                    ;
                     blocks                   ;
                     links                  ;
                     auditLog               ;
                     workingSets                 ;
                     core                 ;
                     archive                   ;
                     approvalAudit                    ;
                     hooks           ;
            hookCfg              ;
                     visibilityNotices = new Map          
                                               
                   
      ();
                     permissionNotices = new Map          
                   
                                          
      ();
                     pendingApprovals = new Map                                   ();
            approvalSeq = 0;
            sessionLookup                                       ;
            archivedLookup                                                   ;
            events                 = new MemoryEventBus();
            workspaceExists                                                      ;
            archiveReconciledAt = 0;
            injectAuditSink   
                                           
                                         
                          
                       
                               
                            
                    
                         
             = null;
                     ledger              ;
            injectStamp = '';
            injectBase                ;
            hookBaseCfg              ;
            metacognitionSamples                        = [];
            metacognitionLoaded = false;
            calibrationCache                           = null;
            runtimeStateCache                                 = null;
    constructor(config                    = {}) {
        this.cfg = resolveConfig(config);
        this.loadCoreTuningOverrides();
        this.capabilityChangeQueue = new ChangeCoalescer((reasons) => {
            this.refreshCapabilities(reasons.join(','));
            void this.probeCapabilities().catch(() => { });
        }, 25);
        this.associations = new AssociationStore(join(this.cfg.storeDir, 'associations.json'));
        const override = readProviderOverride(this.cfg.storeDir);
        if (override !== null && !this.cfg.vector.providerExplicit)
            this.cfg.vector.provider = override;
        this.inject = this.loadInjectSettings((config     
                             
         ).inject, (config     
                            
         ).hooks);
        this.injectStamp = this.settingsStampNow();
        this.names = new ScopeNames(join(this.cfg.storeDir, 'scopes.json'));
        this.meta = new ScopeMetaStore({ root: this.cfg.storeDir });
        this.visibility = new SessionVisibilityStore({ root: this.cfg.storeDir });
        this.bindings = new WorkspaceBindingsStore({ root: this.cfg.storeDir });
        this.grants = new SessionGrantsStore({ root: this.cfg.storeDir });
        this.blocks = new MemoryBlocksStore({ root: this.cfg.storeDir });
        this.links = new MemoryLinksStore(this.cfg.storeDir);
        this.auditLog = new PanelAuditLog(this.cfg.storeDir);
        this.workingSets = new WorkingSetStore(this.cfg.storeDir);
        this.core = new CoreMemoryStore(this.cfg.storeDir);
        this.archive = new ScopeArchiveStore({ root: this.cfg.storeDir });
        this.approvalAudit = new ApprovalAuditStore({ root: this.cfg.storeDir });
        this.hooks = new HookStore({
            root: this.cfg.storeDir,
            onWarn: (m) => console.warn(`[dsh-memory-local] ${m}`),
        });
        this.rerankBudget = new DailyBudget(this.cfg.llm.dailyBudgetTokens);
        this.rewriteBudget = this.rerankBudget;
        this.queryTimeoutMs = this.cfg.vector.timeoutMs;
        const encryptKey = this.cfg.security.encryptSecrets ? loadOrCreateKey(this.cfg.storeDir, this.cfg.security.keyFile) : undefined;
        this.store = new MemoryStore(this.cfg.storeDir, {
            onWarn: (m) => console.warn(`[dsh-memory-local] ${m}`),
            onFlush: () => { this.markCapabilityChange('store:flush'); },
            ...(encryptKey !== undefined ? { encryptKey } : {}),
            encryptTags: this.cfg.security.encryptTags,
            encryptAll: this.cfg.security.encryptAll,
            vectorCompression: this.cfg.vector.compression,
        });
        this.ledger = new MemoryLedger(this.cfg.storeDir);
        const lock = acquireInstanceLock(this.cfg.storeDir);
        this.instanceLockAcquired = lock.acquired;
        if (!lock.acquired) {
            console.warn(`[recallnest] 另一个实例正在使用数据目录 ${this.cfg.storeDir}`
                + `（pid=${lock.holder?.pid ?? '?'}，host=${lock.holder?.host ?? '?'}）；共用目录可能互相覆盖，建议只保留一个实例。`);
        }
        this.store.setVecIdentity(this.cfg.vector.model, this.cfg.vector.dims, this.cfg.vector.pooling);
        const eager                = [];
        if (this.cfg.projectEnabled)
            eager.push(this.defaultProjectScope);
        if (this.cfg.globalEnabled)
            eager.push('global');
        for (const scope of eager)
            this.store.peek(scope);
        this.embed = this.createEmbed();
        this.embedCache = this.createEmbedCache();
        this.startMaintenance();
        this.startEmbedServer();
        this.bootstrapVectorBackend();
    }
    get settingsPath()         {
        return join(this.cfg.storeDir, 'settings.json');
    }
            readSettingsText()         {
        return readFileSync(this.settingsPath, 'utf8').replace(/^\uFEFF/, '');
    }
    coreBlocks()                                                        {
        return this.core.blocks();
    }
    coreGet(slot          )                            {
        return this.core.get(slot);
    }
    coreHistory(slot          , limit         )                               {
        return this.core.history(slot, limit);
    }
    coreSet(input   
                                
                                 
                                          
                                 
     )                {
        if (!isCoreSlot(input.slot))
            throw new Error(`未知核心块槽位：${String(input.slot)}`);
        const content = sanitizeCoreContent(input.content);
        validateCoreContent(input.slot, content);
        const writer             = input.agent === undefined ? 'user' : 'agent';
        const state = this.core.set(input.slot, content, writer, input.expectedVersion);
        try {
            this.ledger.append('save', `core:${input.slot}`, 'global');
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        this.markCapabilityChange('core:set');
        return state;
    }
    coreClear(slot          , agent          )                {
        return this.coreSet({ slot, content: '', ...(agent !== undefined ? { agent } : {}) });
    }
            settingsStampNow()         {
        try {
            const stat = statSync(this.settingsPath);
            return `${stat.mtimeMs}:${stat.size}`;
        }
        catch {
            return '';
        }
    }
            maybeReloadInjectSettings()       {
        const stamp = this.settingsStampNow();
        if (stamp === '' || stamp === this.injectStamp)
            return;
        this.injectStamp = stamp;
        try {
            const parsed = JSON.parse(this.readSettingsText())           ;
            const digest = (parsed     
                                                 
                    )?.digest;
            const oldDigestDefault = digest !== undefined && digest !== null
                && typeof digest === 'object' && digest.hintBudget === undefined
                && Number(digest.tokenBudget) === 400;
            const merged = mergeInjectSettings(this.injectBase, parsed);
            if (oldDigestDefault)
                merged.digest.tokenBudget = this.injectBase.digest.tokenBudget;
            this.inject = merged;
            const hooks = (parsed !== null && typeof parsed === 'object' ? parsed     
                                
              : {}).hooks;
            this.hookCfg = resolveHookSettings({ ...this.hookBaseCfg, ...(typeof hooks === 'object' && hooks !== null ? hooks : {}) });
            this.markCapabilityChange('settings:external');
        }
        catch (error) {
            console.warn(`[dsh-memory-local] 忽略损坏的注入设置 ${this.settingsPath}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    injectSettings()                 {
        this.maybeReloadInjectSettings();
        return normalizeInjectSettings(this.inject, this.inject);
    }
    hookSettings()               {
        this.maybeReloadInjectSettings();
        return { ...this.hookCfg };
    }
    updateHookSettings(patch         )               {
        this.hookCfg = resolveHookSettings({ ...this.hookCfg, ...(typeof patch === 'object' && patch !== null ? patch : {}) });
        try {
            mkdirSync(this.cfg.storeDir, { recursive: true });
            const current = existsSync(this.settingsPath)
                ? JSON.parse(this.readSettingsText())                           
                : {};
            current.hooks = this.hookCfg;
            writeFileSync(this.settingsPath, `${JSON.stringify(current, null, 2)}\n`, 'utf8');
        }
        catch (error) {
            console.warn(`[dsh-memory-local] 无法写入钩子设置 ${this.settingsPath}: ${error instanceof Error ? error.message : String(error)}`);
        }
        this.markCapabilityChange('settings:hooks');
        return this.hookSettings();
    }
    listHooks()               {
        return this.hooks.list();
    }
    getHook(id        )                         {
        return this.hooks.get(id);
    }
    saveHook(input               )             {
        return this.hooks.save(input, this.hookSettings());
    }
    deleteHook(id        )          {
        return this.hooks.delete(id);
    }
    approveHook(id        )          {
        const hook = this.hooks.get(id);
        if (hook === undefined)
            return false;
        return this.hooks.approve(id, hashHookCode(hook.code));
    }
    revokeHookApproval(id        )          {
        return this.hooks.revoke(id);
    }
    hookPendingApproval(id        )          {
        const hook = this.hooks.get(id);
        return hook === undefined ? false : hookNeedsApproval(hook, this.hookSettings());
    }
    async requestHookApproval(agent         , id        , options   
                             
                             
      = {})                                                                              {
        const hook = this.hooks.get(id);
        if (hook === undefined)
            return 'unavailable';
        const settings = this.hookSettings();
        if (!hookNeedsApproval(hook, settings))
            return 'not-needed';
        if (!settings.requireApproval) {
            this.hooks.approve(id, hashHookCode(hook.code));
            return 'approved';
        }
        if (this.rawSessionIdOf(agent) === undefined)
            return 'unavailable';
        const preview = hook.code.length > 3000 ? `${hook.code.slice(0, 3000)}…` : hook.code;
        const answer = await this.requestOutOfScope(agent, {
            tool: 'memory_hooks',
            action: 'write',
            query: hook.name,
            mode: 'hook',
            ...(options.description !== undefined ? { description: options.description } : {}),
            items: [{
                    id: hook.id,
                    scope: hook.scopes.length > 0 ? hook.scopes.join(',') : '*',
                    kind: 'code',
                    content: `${hook.phase}｜${hook.name}\n${preview}`,
                    tags: ['hook', hook.phase],
                    importance: 1,
                    updatedAt: Date.now(),
                    reason: 'hook',
                }                          ],
            ...(options.signal !== undefined ? { signal: options.signal } : {}),
        });
        if (answer.outcome === 'allowed-once') {
            this.hooks.approve(id, hashHookCode(hook.code));
            return 'approved';
        }
        return answer.outcome === 'timeout' ? 'timeout' : answer.outcome === 'unavailable' ? 'unavailable' : 'rejected';
    }
    runHooks(phase           , input                                , options   
                                   
      = {})                {
        return runHooks(this.hooks, phase, input, this.hookSettings(), options);
    }
    runHookTrial(id        , input                                )                {
        const hook = this.hooks.get(id);
        if (hook === undefined)
            return [];
        const unapproved = this.hookPendingApproval(id);
        const started = Date.now();
        const result = runHookCode(hook.code, hook.phase, input, this.hookSettings());
        const crashed = result.error !== undefined;
        return [{
                hook: {
                    id: hook.id,
                    name: hook.name,
                    phase: hook.phase,
                    ...(hook.ruleId !== undefined ? { ruleId: hook.ruleId } : {}),
                },
                ok: crashed ? true : result.ok,
                durationMs: Date.now() - started,
                ...(result.message !== undefined ? { message: result.message } : {}),
                ...(result.content !== undefined ? { content: result.content } : {}),
                ...(result.drop === true ? { drop: true } : {}),
                ...(crashed ? { error: result.error } : {}),
                ...(result.logs.length > 0 ? { logs: result.logs.slice(0, 20) } : {}),
                ...(result.raw !== undefined ? { raw: result.raw } : {}),
                ...(unapproved ? { unapproved: true, message: `${result.message ?? ''}${result.message ? '；' : ''}注意：这是未批准脚本的试跑结果（vm 不是安全边界）。` } : {}),
            }];
    }
    parseForInject(records                         , sessionId         )   
                                
                        
                       
                         
                                            
           
                           
      {
        const settings = this.hookSettings();
        if (!settings.enabled || records.length === 0)
            return { records: [...records], changed: [], warnings: [] };
        const injectCfg = this.injectSettings();
        const settingsView = {
            digestChars: 160,
            impressionChars: injectCfg.impression.chars,
            recallChars: 300,
        };
        const out                 = [];
        const changed         
                       
                         
                                            
           = [];
        const warnings           = [];
        for (const record of records) {
            let current = record;
            let dropped = false;
            for (const hook of this.hooks.forRun('before-inject', { scope: record.scope, kind: record.kind }, settings)) {
                const outcomes = this.runHooks('before-inject', {
                    memory: {
                        id: current.id,
                        scope: current.scope,
                        kind: current.kind,
                        content: current.content,
                        tags: Array.isArray(current.tags) ? current.tags.map(String) : [],
                        importance: current.importance,
                        ...(current.triggers !== undefined ? { triggers: current.triggers } : {}),
                        createdAt: current.createdAt,
                        updatedAt: current.updatedAt,
                    },
                    tool: 'inject',
                    ...(sessionId !== undefined ? { sessionId } : {}),
                    settings: settingsView,
                }, { only: new Set([hook.id]) });
                const outcome = outcomes.find((item) => item.hook.id === hook.id);
                if (outcome === undefined)
                    continue;
                if (outcome.error !== undefined) {
                    warnings.push(`钩子「${hook.name}」在注入前解析时失败（已忽略）：${outcome.error}`);
                    continue;
                }
                if (outcome.drop === true) {
                    dropped = true;
                    changed.push({ id: record.id, hook: hook.name, option: 'dropped' });
                    break;
                }
                if (typeof outcome.content === 'string' && outcome.content.trim() !== '' && outcome.content !== current.content) {
                    current = { ...current, content: outcome.content };
                    changed.push({ id: record.id, hook: hook.name, option: 'rewritten' });
                }
            }
            if (!dropped)
                out.push(current);
        }
        return { records: out, changed, warnings };
    }
    attachInjectAudit(sink   
                                           
                                         
                          
                       
                               
                            
                    
                         
            )       {
        if (sink === null) {
            try {
                this.injectAuditSink?.dispose?.();
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        }
        else if (this.injectAuditSink !== null && this.injectAuditSink !== sink) {
            console.warn('[dsh-memory-local] audit sink replaced by another activation');
        }
        this.injectAuditSink = sink;
    }
    detachInjectAudit(sink          )       {
        if (sink !== undefined && this.injectAuditSink !== null && sink !== this.injectAuditSink)
            return;
        try {
            this.injectAuditSink?.dispose?.();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        this.injectAuditSink = null;
    }
    injectAudit(sessionId         )          {
        try {
            return this.injectAuditSink?.list?.(sessionId) ?? [];
        }
        catch {
            return [];
        }
    }
    injectAuditPage(query          )          {
        try {
            const sink = this.injectAuditSink;
            if (sink?.query !== undefined)
                return sink.query(query);
            const q = (query && typeof query === 'object' ? query : {})     
                                   
             ;
            const entries = sink?.list?.(q.sessionId) ?? [];
            return {
                entries,
                total: Array.isArray(entries) ? entries.length : 0,
                stats: this.injectAuditStats(),
            };
        }
        catch {
            return { entries: [], total: 0, stats: this.injectAuditStats() };
        }
    }
    injectAuditStats()          {
        try {
            return this.injectAuditSink?.stats?.() ?? {
                entries: 0, capacity: 0, perSessionCapacity: 0, dropped: 0,
                writeErrors: 0, persistence: 'memory',
            };
        }
        catch {
            return {
                entries: 0, capacity: 0, perSessionCapacity: 0, dropped: 0,
                writeErrors: 0, persistence: 'degraded',
            };
        }
    }
            loadCoreTuningOverrides()       {
        const file = join(this.cfg.storeDir, CORE_TUNING_FILE);
        if (!existsSync(file))
            return;
        try {
            const parsed = JSON.parse(readFileSync(file, 'utf8'))     
                                                 
             ;
            if (parsed === null || typeof parsed !== 'object' || parsed.values === null || typeof parsed.values !== 'object')
                return;
            for (const spec of CORE_TUNABLE_SPECS) {
                const value = validateTunableValue(spec, parsed.values[spec.path]);
                if (value !== undefined)
                    setAtPath(this.cfg                                      , spec.path.slice(5), value);
            }
        }
        catch (error) { noteError("source/memory-local/src/index.ts:core-tuning", error); }
    }
            persistCoreTuningOverrides()       {
        try {
            const values                               = {};
            for (const spec of CORE_TUNABLE_SPECS) {
                const value = validateTunableValue(spec, getAtPath(this.cfg, spec.path.slice(5)));
                if (value !== undefined)
                    values[spec.path] = value;
            }
            mkdirSync(this.cfg.storeDir, { recursive: true });
            writeFileSync(join(this.cfg.storeDir, CORE_TUNING_FILE), `${JSON.stringify({
                version: 1,
                updatedAt: Date.now(),
                values,
            }, null, 2)}\n`, 'utf8');
        }
        catch (error) { noteError("source/memory-local/src/index.ts:core-tuning", error); }
    }
            getTunableValue(path        )                           {
        const spec = getTunableSpec(path);
        if (spec === undefined)
            return undefined;
        const raw = spec.scope === 'inject'
            ? getAtPath(this.injectSettings(), path)
            : getAtPath(this.cfg, path.slice(5));
        return validateTunableValue(spec, raw);
    }
    tunableValues()                               {
        const out                               = {};
        const inject = this.injectSettings();
        for (const spec of TUNE_REGISTRY) {
            const raw = spec.scope === 'inject'
                ? getAtPath(inject, spec.path)
                : getAtPath(this.cfg, spec.path.slice(5));
            const value = validateTunableValue(spec, raw);
            if (value !== undefined)
                out[spec.path] = value;
        }
        return out;
    }
    setTunableValue(path        , value         )                   {
        const spec = getTunableSpec(path);
        if (spec === undefined)
            return { ok: false, path, reason: 'unknown_path' };
        const next = validateTunableValue(spec, value);
        if (next === undefined)
            return { ok: false, path, reason: 'invalid_value' };
        const before = this.getTunableValue(path);
        if (spec.scope === 'inject') {
            const [section, key] = path.split('.');
            if (section === undefined || key === undefined)
                return { ok: false, path, reason: 'unknown_path' };
            this.updateInjectSettings({ [section]: { [key]: next } });
        }
        else {
            if (!setAtPath(this.cfg                                      , path.slice(5), next))
                return { ok: false, path, reason: 'unknown_path' };
            this.persistCoreTuningOverrides();
            this.refreshCapabilities('tune:core');
        }
        const after = this.getTunableValue(path) ?? next;
        return { ok: true, path, value: after, changed: after !== before, scope: spec.scope };
    }
    updateInjectSettings(patch         )                 {
            this.inject = mergeInjectSettings(this.inject, patch);
            try {
                mkdirSync(this.cfg.storeDir, { recursive: true });
                let current                          = {};
                if (existsSync(this.settingsPath)) {
                    try {
                        const parsed = JSON.parse(this.readSettingsText())           ;
                        if (parsed !== null && typeof parsed === 'object')
                            current = parsed                           ;
                    }
                    catch (error) { noteError("source/memory-local/src/index.ts", error); }
                }
                writeFileSync(this.settingsPath, `${JSON.stringify({ ...current, ...this.inject }, null, 2)}\n`, 'utf8');
                this.injectStamp = this.settingsStampNow();
            }
        catch (error) {
            console.warn(`[dsh-memory-local] 无法写入注入设置 ${this.settingsPath}: ${error instanceof Error ? error.message : String(error)}`);
        }
        this.refreshCapabilities('settings:inject');
        return this.injectSettings();
    }
            loadInjectSettings(fromConfig         , hooksFromConfig          )                 {
        const base = normalizeInjectSettings(fromConfig);
        const rawGraph = (fromConfig     
                            
                     )?.graph;
        if (rawGraph === undefined || rawGraph === null) {
            base.graph = { enabled: this.cfg.graphExpansion.enabled, weight: this.cfg.graphExpansion.weight };
        }
        this.injectBase = base;
        this.hookBaseCfg = resolveHookSettings(hooksFromConfig);
        this.hookCfg = this.hookBaseCfg;
        try {
            if (existsSync(this.settingsPath)) {
                const parsed = JSON.parse(this.readSettingsText())           ;
                const digest = (parsed     
                                                     
                        )?.digest;
                const oldDigestDefault = digest !== undefined && digest !== null
                    && typeof digest === 'object' && digest.hintBudget === undefined
                    && Number(digest.tokenBudget) === 400;
                const hookOverride = (parsed     
                                    
                        )?.hooks;
                if (hookOverride !== undefined)
                    this.hookCfg = resolveHookSettings({ ...this.hookCfg, ...(typeof hookOverride === 'object' && hookOverride !== null ? hookOverride : {}) });
                const merged = mergeInjectSettings(base, parsed);
                if (oldDigestDefault)
                    merged.digest.tokenBudget = base.digest.tokenBudget;
                return merged;
            }
        }
        catch (error) {
            console.warn(`[dsh-memory-local] 忽略损坏的注入设置 ${this.settingsPath}: ${error instanceof Error ? error.message : String(error)}`);
        }
        return base;
    }
    supersededIds(scopes                )           {
        const ids = new Set        ();
        const stores = scopes === undefined
            ? this.store.allScopes()
            : scopes.map((scope) => this.store.peek(scope)).filter((s)                             => s !== undefined);
        for (const store of stores) {
            const cached = this.supersededCache.get(store.scope);
            if (cached !== undefined && cached.version === store.linkVersion) {
                for (const id of cached.ids)
                    ids.add(id);
                continue;
            }
            const current = new Set        ();
            for (const record of store.records.values()) {
                if (typeof record.supersedes === 'string' && record.supersedes.length > 0) {
                    current.add(record.supersedes);
                    ids.add(record.supersedes);
                }
            }
            this.supersededCache.set(store.scope, { version: store.linkVersion, ids: current });
        }
        return [...ids];
    }
    supersededIdsAt(at        )           {
        const ids = new Set        ();
        for (const store of this.store.allScopes()) {
            for (const record of store.records.values()) {
                if (typeof record.supersedes === 'string' && record.supersedes.length > 0 && record.createdAt <= at) {
                    ids.add(record.supersedes);
                }
            }
        }
        return [...ids];
    }
            recordValidAtImpl(record              , at        )          {
        if (record.createdAt > at)
            return false;
        if (record.expiredAt !== undefined && record.expiredAt <= at)
            return false;
        const extra = record                    
                               
                                
                                  
                               
         ;
        if (extra.validFrom !== undefined && extra.validFrom > at)
            return false;
        if (extra.validUntil !== undefined && extra.validUntil <= at)
            return false;
        const tombstonedAt = extra.tombstonedAt ?? extra.deletedAt;
        if (tombstonedAt !== undefined && tombstonedAt <= at)
            return false;
        const dormantAt = (record                    
                               
         ).dormantAt;
        if (dormantAt !== undefined && dormantAt <= at)
            return false;
        return true;
    }
    listSync(input   
                               
                      
                       
                                    
                                 
                                    
                        
                           
      = {})                 {
        const wanted = (input.scopes ?? []).map((scope) => this.canonicalScope(scope));
        const visibleFilter = input.agent !== undefined ? this.visibilityFilterFor(input.agent) : undefined;
        const blockedFilter = this.blockFilter({
            ...(input.agent !== undefined ? { agent: input.agent } : {}),
            ...(input.sessionId !== undefined ? { sessionId: input.sessionId } : {}),
            scopes: wanted,
        });
        const seen = new Set             ();
        const stores               = [];
        const archivedScopes = this.archivedScopeKeys();
        for (const scope of wanted) {
            if (seen.has(scope))
                continue;
            seen.add(scope);
            if (archivedScopes.has(scope))
                continue;
            const s = this.store.peek(scope);
            if (s)
                stores.push(s);
        }
        const retired = input.includeSuperseded ? new Set        () : new Set(this.supersededIds());
        const now = Date.now();
        const out                 = [];
        for (const s of stores) {
            for (const rec of s.records.values()) {
                if (retired.has(rec.id))
                    continue;
                if (!input.includeExpired && rec.expiredAt !== undefined && rec.expiredAt < now)
                    continue;
                if (!isRecordVisible(rec, { includeExpired: input.includeExpired === true, includeCandidates: input.includeCandidates === true, now }))
                    continue;
                if (input.kind !== undefined && rec.kind !== input.kind)
                    continue;
                if (visibleFilter !== undefined && !visibleFilter(rec.scope, rec.kind))
                    continue;
                if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                    continue;
                out.push(rec);
            }
        }
        out.sort((a, b) => b.updatedAt - a.updatedAt);
        return out.slice(0, input.limit ?? 100);
    }
            createEmbed()                    {
        return createEmbeddingProvider({
            kind: this.cfg.vector.provider,
            endpoint: this.cfg.vector.endpoint,
            model: this.cfg.vector.model,
            dims: this.cfg.vector.dims,
            pooling: this.cfg.vector.pooling,
            apiKey: this.cfg.vector.apiKey,
            timeoutMs: this.cfg.vector.timeoutMs,
            writeTimeoutMs: this.cfg.vector.writeTimeoutMs,
            log: (message) => console.warn(`[dsh-memory-local] ${message}`),
        });
    }
            syncAnnIndex(scope        , id        , vector              )       {
        const entry = this.annIndexes.get(scope);
        if (entry === undefined)
            return;
        const scopeStore = this.store.peek(scope);
        if (scopeStore === undefined)
            return;
        try {
            if (entry.index.has(id))
                entry.index.update(id, vector);
            else
                entry.index.insert(id, vector);
            entry.size = scopeStore.vectors.size;
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
    }
            createEmbedCache()             {
        return new EmbedCache({
            dir: this.cfg.vector.cache ? this.cfg.vector.cacheDir : undefined,
            identity: {
                model: this.cfg.vector.model,
                dims: this.cfg.vector.dims,
                ...(this.cfg.vector.pooling !== undefined && this.cfg.vector.pooling !== 'auto' ? { pooling: this.cfg.vector.pooling } : {}),
            },
        });
    }
            persistProviderOverride(kind                       )       {
        try {
            writeFileSync(join(this.cfg.storeDir, 'vector.json'), `${JSON.stringify({ provider: kind, updatedAt: Date.now() }, null, 2)}\n`, 'utf8');
        }
        catch (error) {
            console.warn(`[dsh-memory-local] 保存 provider 选择失败：${(error         )?.message ?? String(error)}`);
        }
    }
    async setEmbeddingProvider(kind                       )           
                    
                                        
                         
       {
        const allowed                          = ['local', 'openai', 'ollama', 'off'];
        if (!allowed.includes(kind)) {
            return { ok: false, provider: this.cfg.vector.provider, message: `未知 provider：${String(kind)}` };
        }
        if (kind === this.cfg.vector.provider) {
            return { ok: true, provider: kind, message: '未变化' };
        }
        try {
            this.embedServer?.stop();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        this.embedServer = null;
        this.cfg.vector.provider = kind;
        this.embedKeepAlive?.stop();
        this.embedKeepAlive = null;
        this.docEmbedQueue.clear();
        this.embedServerReady = false;
        this.embedServerWarmSince = null;
        this.warmSkipLogged = false;
        this.embed = this.createEmbed();
        this.embedCache?.setIdentity({
            model: this.cfg.vector.model,
            dims: this.cfg.vector.dims,
            ...(this.cfg.vector.pooling !== undefined && this.cfg.vector.pooling !== 'auto' ? { pooling: this.cfg.vector.pooling } : {}),
        });
        this.persistProviderOverride(kind);
        if (kind === 'local' && this.cfg.vector.enabled && this.cfg.vector.configured)
            this.startEmbedServer();
        this.refreshCapabilities('vector:provider');
        void this.probeCapabilities(true).catch(() => { });
        return {
            ok: true,
            provider: kind,
            message: kind === 'off'
                ? '已切换到 off：纯词法检索，不联网'
                : `已切换到 ${kind}；endpoint 需要指向对应服务`,
        };
    }
            startEmbedServer()       {
        this.embedServerReady = false;
        this.embedServerWarmSince = Date.now();
        if (!this.cfg.vector.enabled || !this.cfg.vector.configured)
            return;
        if (!this.embed.isLocalServer)
            return;
        if (!this.cfg.vector.spawn.enabled)
            return;
        void (async () => {
            try {
                await this.applyPortFallback();
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
            this.embedServer = new EmbedServerManager(this.cfg.vector.spawn);
            await this.ensureEmbedServer(60000);
        })().catch(() => { }).finally(() => {
            this.refreshCapabilities('vector:service');
            void this.probeCapabilities(true).catch(() => { });
            if (this.vectorRebuildPending) {
                this.vectorRebuildPending = false;
                void this.retryPendingEmbeds().catch(() => { });
            }
        });
    }
            async applyPortFallback()                {
        const cfg = this.cfg.vector;
        if (cfg.spawn.enabled !== true)
            return;
        if (cfg.spawnExplicit || cfg.spawn.port === undefined)
            return;
        const host = cfg.spawn.host ?? '127.0.0.1';
        const current = cfg.spawn.port;
        if (!(await probePortBusy(host, current)))
            return;
        const free = await pickFreePort(host, current + 1, 20);
        if (free === null) {
            console.warn(`[dsh-memory-local] 端口 ${current} 被占用且后续 20 个端口都不可用，向量服务可能启动失败`);
            return;
        }
        cfg.spawn.port = free;
        try {
            const url = new URL(cfg.endpoint);
            url.port = String(free);
            cfg.endpoint = url.toString();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        console.warn(`[dsh-memory-local] 端口 ${current} 被占用，向量服务自动改用 ${free}`);
    }
            startEmbedKeepAlive()       {
        if (!this.cfg.vector.keepAlive || this.embedKeepAlive !== null)
            return;
        this.embedKeepAlive = new EmbedKeepAlive({
            target: this.embed,
            log: (message        ) => console.warn(`[dsh-memory-local] ${message}`),
        });
        this.embedKeepAlive.start();
    }
            async ensureEmbedServer(waitMs         )                            {
        const mgr = this.embedServer;
        if (!mgr)
            return 'disabled';
        const state = await mgr.ensureRunning();
        if (state !== 'spawned' && state !== 'adopted-managed')
            return state;
        if (!this.exitHook) {
            this.exitHook = () => { this.embedServer?.stop(); };
            process.once('exit', this.exitHook);
        }
        const ready = await mgr.waitUntilReady(waitMs);
        this.embedServerReady = ready;
        if (ready) {
            this.embedServerWarmSince = null;
            this.warmSkipLogged = false;
        }
        if (ready)
            this.startEmbedKeepAlive();
        if (!ready)
            console.warn('[dsh-memory-local] embed server: 启动超时,检索继续走词法降级');
        return state;
    }
    async startEmbedServerManually()                            {
        const state = await this.ensureEmbedServer(25000);
        this.refreshCapabilities('vector:start');
        void this.probeCapabilities(true).catch(() => { });
        return state;
    }
    stopEmbedServerManually()   
                         
                                                                
      {
        const mgr = this.embedServer;
        if (!mgr)
            return { stopped: false, reason: 'NOT_RUNNING' };
        if (!mgr.isOwned)
            return { stopped: false, reason: 'EXTERNAL_INSTANCE' };
        const result = { stopped: mgr.stop(), reason: mgr.isOwned ? 'NOT_RUNNING' : 'STOPPED' }         ;
        this.refreshCapabilities('vector:stop');
        void this.probeCapabilities(true).catch(() => { });
        return result;
    }
    async embedServerStatus()           
                         
                            
                                             
                         
                      
                           
                         
                          
                          
                     
                             
                                       
                                 
                       
                           
                        
                           
                                 
                         
                              
                             
                         
                                        
                                
                                                     
                                 
                              
                                    
                               
                         
          
                      
                               
                            
                             
                            
          
       {
        const mgr = this.embedServer;
        const cfg = this.cfg.vector;
        const pendingEmbeds = this.pendingEmbedCount;
        const mode = !cfg.configured
            ? 'off'
            : cfg.provider !== 'local'
                ? 'external'
                : cfg.spawnConfigured ? 'managed' : 'external';
        const usage = this.vectorInstallUsage();
        const base = {
            enabled: cfg.enabled,
            configured: cfg.configured,
            mode,
            endpoint: cfg.endpoint,
            model: cfg.model,
            // 外部端点没有预设模型，显示实际配置的模型名而不是本地预设标签。
            modelLabel: cfg.provider === 'local' ? cfg.modelLabel : cfg.model,
            presetId: cfg.presetId,
            variantId: cfg.variantId,
            modelFile: cfg.installModel.file,
            dims: cfg.dims,
            pooling: cfg.pooling,
            flavor: cfg.flavor,
            spawnConfigured: cfg.spawnConfigured,
            provider: cfg.provider,
            platformSummary: describePlatform(detectPlatform(), {
                runtimeSource: this.cfg.vector.runtimeSource,
                distro: detectRuntimeEnvironment().distro,
                packageManager: detectRuntimeEnvironment().packageManager?.kind ?? null,
            }),
            runtimeSource: this.cfg.vector.runtimeSource,
            systemExe: this.cfg.vector.systemExe,
            environment: this.environmentSnapshot(),
            pendingEmbeds,
            install: this.installSnapshot(),
            maintenance: {
                usageBytes: usage.bytes,
                paths: usage.paths,
                storeDir: this.cfg.storeDir,
                records: this.store.allScopes().reduce((n, s) => n + s.records.size, 0),
            },
        }         ;
        if (!mgr) {
            let externalReachable = false;
            if (mode === 'external' && cfg.enabled && cfg.configured && cfg.provider !== 'off') {
                const key = `${cfg.provider}|${cfg.endpoint}|${cfg.model}`;
                if (this.externalHealth.key === key && Date.now() - this.externalHealth.at < 10_000) {
                    externalReachable = this.externalHealth.reachable;
                }
                else {
                    externalReachable = await this.embed.healthCheck(2000).catch(() => false);
                    this.externalHealth = { at: Date.now(), reachable: externalReachable, key };
                }
            }
            return {
                ...base, owned: false, pid: null, baseUrl: '', reachable: externalReachable,
                lastError: null, restarts: 0, unavailable: false, wrapped: false,
                provider: cfg.provider,
                platformSummary: describePlatform(detectPlatform(), {
                    runtimeSource: cfg.runtimeSource,
                    distro: detectRuntimeEnvironment().distro,
                    packageManager: detectRuntimeEnvironment().packageManager?.kind ?? null,
                }),
                environment: this.environmentSnapshot(),
                runtimeSource: cfg.runtimeSource,
                systemExe: cfg.systemExe,
            };
        }
        const reachable = await mgr.healthCheck();
        return {
            ...base,
            ...mgr.info(),
            reachable,
            lastError: mgr.lastError,
            restarts: mgr.restarts,
            unavailable: mgr.unavailable,
            wrapped: mgr.launch?.wrapped ?? false,
            pendingEmbeds,
        };
    }
    async selfCheck()           
                   
                             
                         
                            
                             
                               
                                          
                                       
          
                        
                                        
                       
                       
                          
                               
                           
           
       {
        const info = detectPlatform();
        const env = detectRuntimeEnvironment();
        const checks         
                       
                          
                               
                           
           = [];
        checks.push({
            id: 'platform',
            label: '运行环境',
            ok: true,
            detail: describePlatform(info, {
                runtimeSource: this.cfg.vector.runtimeSource,
                distro: env.distro,
                packageManager: env.packageManager?.kind ?? null,
            }),
        });
        checks.push({
            id: 'system-llama',
            label: '系统 llama-server',
            ok: env.systemLlamaServer !== null,
            detail: env.systemLlamaServer ?? (env.packageManager === null
                ? '未检测到包管理器；可手动安装 llama.cpp 后重启（或设 autoBootstrap: always 用托管运行时）'
                : `未安装；可执行 \`${env.packageManager.bin} ${env.packageManager.install.join(' ')}\` 后重启`),
        });
        if (this.cfg.vector.provider === 'local' && !this.cfg.vector.configured && this.cfg.vector.autoBootstrap !== 'off') {
            const found = await discoverLocalEndpoint({
                expectedDims: this.cfg.vector.dims,
                modelHint: this.cfg.vector.model,
                timeoutMs: 400,
            }).catch(() => null);
            checks.push({
                id: 'local-endpoints',
                label: '本机现成端点',
                ok: found !== null,
                detail: found === null
                    ? '未发现 Ollama(11434)/LM Studio(1234)/llama.cpp(8080) 等本机服务'
                    : `${found.label} ${found.endpoint}（${found.dims} 维）—— 可直接采用，无需下载`,
            });
        }
        if (info.termux && this.cfg.vector.runtimeSource !== 'system') {
            checks.push({
                id: 'glibc',
                label: 'glibc loader',
                ok: info.glibcLoader !== null,
                detail: info.glibcLoader ?? '未找到 $PREFIX/glibc/lib/ld-linux-*.so.1（pkg install glibc）',
            });
        }
        if (this.embedServer) {
            const ok = await this.embedServer.healthCheck(1500).catch(() => false);
            checks.push({
                id: 'backend',
                label: '嵌入后端',
                ok,
                detail: ok ? this.embedServer.baseUrl : (this.embedServer.lastError ?? '健康检查未通过'),
            });
        }
        else if (this.cfg.vector.provider === 'off') {
            checks.push({ id: 'backend', label: '嵌入后端', ok: null, detail: '已关闭（纯词法检索）' });
        }
        else if (!this.cfg.vector.configured) {
            checks.push({ id: 'backend', label: '嵌入后端', ok: null, detail: '未配置（纯词法检索）' });
        }
        else {
            const ok = await this.embed.healthCheck(2000).catch(() => false);
            checks.push({
                id: 'backend',
                label: '嵌入后端',
                ok,
                detail: ok ? this.cfg.vector.endpoint : `${this.cfg.vector.endpoint} 无法访问`,
            });
        }
        const free = freeDiskBytes(this.cfg.vector.installRoot);
        checks.push({
            id: 'disk',
            label: '安装目录磁盘',
            ok: free === null ? null : free > 512 * 1024 * 1024,
            detail: free === null ? '读不到（跳过检查）' : `剩余 ${(free / 1073741824).toFixed(1)} GB`,
        });
        const installDirOk = canExecute(this.cfg.vector.installRoot);
        checks.push({
            id: 'install-dir',
            label: '安装目录权限',
            ok: installDirOk,
            detail: installDirOk === null ? '目录不存在（尚未安装）' : (installDirOk ? '可写' : '不可写：安装会失败'),
        });
        const storeDirOk = canExecute(this.cfg.storeDir);
        checks.push({
            id: 'store',
            label: '记忆目录',
            ok: storeDirOk,
            detail: storeDirOk === null ? this.cfg.storeDir : (storeDirOk ? '可写' : '不可写：记忆无法落盘'),
        });
        return {
            platform: {
                platform: info.platform,
                arch: info.arch,
                termux: info.termux,
                cpuCount: info.cpuCount,
                totalMemMb: info.totalMemMb,
                availableMemMb: info.availableMemMb,
                glibcLoader: info.glibcLoader,
            },
            summary: describePlatform(info, {
                runtimeSource: this.cfg.vector.runtimeSource,
                distro: env.distro,
                packageManager: env.packageManager?.kind ?? null,
            }),
            provider: this.cfg.vector.provider,
            checks,
        };
    }
            environmentSnapshot()   
                   
                     
                              
                                      
                                         
      {
        const env = detectRuntimeEnvironment();
        return {
            os: env.platform,
            arch: env.arch,
            distro: env.distro,
            packageManager: env.packageManager?.kind ?? null,
            systemLlamaServer: env.systemLlamaServer,
        };
    }
            systemRuntimeOptions()   
                                 
                              
      {
        return {
            systemExe: this.cfg.vector.runtimeMode === 'managed' ? null : this.cfg.vector.systemExe,
            preferSystem: this.cfg.vector.runtimeMode === 'system',
        };
    }
            installSnapshot()                     
                           
                     
      {
        const root = this.cfg.vector.installRoot;
        const modelFile = this.cfg.vector.installModel.file;
        const detected = detectInstalled(root, modelFile, this.systemRuntimeOptions());
        const installed = detected !== null;
        const progress = this.installer?.progress ?? {
            phase: 'idle'         ,
            message: '',
            receivedBytes: 0,
            totalBytes: null,
            error: null,
            paths: detected ?? null,
        };
        return { ...progress, installed, root };
    }
    async modelsReport(force = false)           
                        
                       
                          
                         
                         
                                 
                              
                                  
                              
                               
                             
                           
                              
                              
                             
                                   
               
           
                  
                             
                              
                               
                         
                         
                                 
                                           
                          
          
                                      
                                                                 
                       
                        
       {
        const root = this.cfg.vector.installRoot;
        const catalog = EMBEDDING_MODELS.map((model) => ({
            id: model.id,
            label: model.label,
            note: model.note,
            dims: model.dims,
            pooling: model.pooling,
            languages: model.languages,
            contextTokens: model.contextTokens,
            sizeBytes: variantBytes(model, this.cfg.vector.presetId === model.id ? this.cfg.vector.variantId : undefined),
            installed: model.variants.some((variant) => detectInstalled(root, variant.file, this.systemRuntimeOptions()) !== null),
            variants: model.variants.map((variant) => ({
                id: variant.id, label: variant.label, bytes: variant.bytes, file: variant.file,
                installed: detectInstalled(root, variant.file, this.systemRuntimeOptions()) !== null,
            })),
        }));
        const records = this.store.allScopes().reduce((n, s) => n + s.records.size, 0);
        const locale = safeLocale();
        let hardware                      = null;
        try {
            hardware = await this.hardwareSnapshot(force);
        }
        catch {
            hardware = null;
        }
        const recommendation = hardware === null
            ? null
            : recommendModel({ hardware, locale, recordCount: records, currentModelId: this.cfg.vector.presetId });
        return {
            catalog,
            current: {
                presetId: this.cfg.vector.presetId,
                variantId: this.cfg.vector.variantId,
                modelLabel: this.cfg.vector.modelLabel,
                file: this.cfg.vector.installModel.file,
                dims: this.cfg.vector.dims,
                pooling: this.cfg.vector.pooling,
                flavor: this.cfg.vector.flavor,
                model: this.cfg.vector.model,
            },
            hardware,
            recommendation,
            locale,
            records,
        };
    }
            async hardwareSnapshot(force = false)                        {
        const now = Date.now();
        if (!force && this.hardwareCache !== null && now - this.hardwareAt < 600000)
            return this.hardwareCache;
        const hw = await probeHardware({ dir: this.cfg.vector.installRoot });
        this.hardwareCache = hw;
        this.hardwareAt = now;
        return hw;
    }
            vectorIdentityKey()         {
        return `${this.cfg.vector.model}\u0000${this.cfg.vector.dims}\u0000${this.cfg.vector.pooling}`;
    }
            handleVectorIdentityChange(previous        )   
                                 
                        
      {
        const next = this.vectorIdentityKey();
        this.store.setVecIdentity(this.cfg.vector.model, this.cfg.vector.dims, this.cfg.vector.pooling);
        this.embedCache?.setIdentity({
            model: this.cfg.vector.model,
            dims: this.cfg.vector.dims,
            ...(this.cfg.vector.pooling !== undefined && this.cfg.vector.pooling !== 'auto' ? { pooling: this.cfg.vector.pooling } : {}),
        });
        if (next === previous) {
            this.refreshCapabilities('vector:model');
            return { identityChanged: false, cleared: 0 };
        }
        this.vectorIdentityGeneration += 1;
        try {
            this.embedServer?.stop();
        }
        catch (error) { noteError("source/memory-local/src/index.ts:model-switch", error); }
        this.embedServer = null;
        this.embedKeepAlive?.stop();
        this.embedKeepAlive = null;
        this.docEmbedQueue.clear();
        this.embedServerReady = false;
        this.embedServerWarmSince = null;
        this.warmSkipLogged = false;
        this.embed = this.createEmbed();
        this.embedCache?.setIdentity({
            model: this.cfg.vector.model,
            dims: this.cfg.vector.dims,
            ...(this.cfg.vector.pooling !== undefined && this.cfg.vector.pooling !== 'auto' ? { pooling: this.cfg.vector.pooling } : {}),
        });
        this.discoverScopes();
        let cleared = 0;
        for (const scopeStore of this.store.allScopes()) {
            cleared += scopeStore.vectors.size;
            scopeStore.vectors.clear();
            scopeStore.embedPending.clear();
            for (const id of scopeStore.records.keys())
                scopeStore.embedPending.add(id);
            scopeStore.vectorsDirty = true;
        }
        this.annIndexes.clear();
        this.store.scheduleFlush();
        this.vectorRebuildPending = true;
        this.recordPanelAction('vector:identity-change', {
            from: previous,
            to: next,
            clearedRecords: cleared,
            generation: this.vectorIdentityGeneration,
        });
        this.refreshCapabilities('vector:model');
        if (this.cfg.vector.enabled && this.cfg.vector.configured && this.cfg.vector.provider !== 'local')
            void this.retryPendingEmbeds().catch(() => { });
        return { identityChanged: true, cleared };
    }
            applyModelSelection(override               )   
                                       
                      
                     
                             
                                 
                        
      {
        const previous = this.vectorIdentityKey();
        const synthetic                    = override.custom !== undefined
            ? { customModel: override.custom }
            : { ...(override.preset !== undefined ? { preset: override.preset } : {}), ...(override.variant !== undefined ? { variant: override.variant } : {}) };
        const sel = resolveModelSelection(synthetic);
        const cfg = this.cfg.vector;
        cfg.installModel = {
            file: sel.file,
            ...(sel.bytes !== undefined ? { bytes: sel.bytes } : {}),
            ...(sel.sources.length > 0 ? { sources: sel.sources } : {}),
        };
        cfg.presetId = sel.presetId;
        cfg.variantId = sel.variantId;
        cfg.modelLabel = sel.label;
        cfg.pooling = sel.pooling;
        cfg.dims = sel.dims;
        cfg.model = sel.modelName;
        cfg.spawn.pooling = sel.pooling;
        if (override.flavor !== undefined)
            cfg.flavor = override.flavor;
        cfg.spawn.gpuLayers = cfg.flavor === 'cpu' || cfg.flavor === 'auto' ? 0 : (cfg.spawn.gpuLayers || 99);
        writeModelState(cfg.installRoot, {
            presetId: sel.presetId === 'custom' ? undefined : sel.presetId,
            variantId: sel.variantId === 'custom' ? undefined : sel.variantId,
            ...(override.custom !== undefined ? { customModel: override.custom } : {}),
            ...(override.flavor !== undefined ? { flavor: override.flavor } : {}),
        });
        const change = this.handleVectorIdentityChange(previous);
        return {
            flavor: cfg.flavor,
            model: cfg.model,
            dims: cfg.dims,
            pooling: cfg.pooling,
            ...change,
        };
    }
    selectVectorModel(override                = {})   
                 
                      
                     
                             
                                 
                        
      {
        const result = this.applyModelSelection(override);
        const model = this.cfg.vector.installModel;
        if (detectInstalled(this.cfg.vector.installRoot, model.file, this.systemRuntimeOptions()))
            this.adoptInstalledBackend();
        return {
            ok: true,
            model: result.model,
            dims: result.dims,
            pooling: result.pooling,
            identityChanged: result.identityChanged,
            cleared: result.cleared,
        };
    }
            bootstrapVectorBackend()       {
        if (process.env.NODE_TEST_CONTEXT !== undefined)
            return;
        if ((process.env.DSH_MEMORY_AUTO_BOOTSTRAP ?? '').trim() === 'off')
            return;
        if (this.bootstrapping)
            return;
        this.bootstrapping = true;
        void this.runBootstrapFlow().finally(() => { this.bootstrapping = false; });
    }
            async runBootstrapFlow()                {
        const cfg = this.cfg.vector;
        try {
            if (await this.tryAdoptLocalEndpoint())
                return;
            const env = detectRuntimeEnvironment();
            const termux = env.termux || env.platform === 'android';
            const hasSystemServer = (cfg.systemExe ?? env.systemLlamaServer) !== null;
            const hasPkg = env.packageManager?.kind === 'pkg';
            const managedSupported = supportsManagedRuntime(env.platform, env.arch);
            const decided = planVectorBootstrap({
                autoBootstrap: cfg.autoBootstrap,
                provider: cfg.provider,
                endpointConfigured: cfg.endpointConfigured,
                spawnExplicit: cfg.spawnExplicit,
                configured: cfg.configured,
                termux,
                hasSystemServer,
                hasPkg,
                managedSupported,
            });
            this.bootstrapLog(`decision=${decided} os=${env.platform}/${env.arch} distro=${env.distro ?? '-'} pm=${env.packageManager?.kind ?? '-'} ` +
                `termux=${termux} sys=${hasSystemServer} managed=${managedSupported} configured=${cfg.configured} ` +
                `endpointExplicit=${cfg.endpointConfigured} spawnExplicit=${cfg.spawnExplicit} provider=${cfg.provider}`);
            if (decided === 'none') {
                if (!cfg.configured && !hasSystemServer && env.packageManager !== null && cfg.autoBootstrap !== 'always') {
                    this.bootstrapLog(`hint 未自动安装：可执行 \`${env.packageManager.bin} ${env.packageManager.install.join(' ')}\` 后重启；` +
                        `或设 retrieval.vector.autoBootstrap: 'always' 让插件托管下载运行时与模型`);
                }
                return;
            }
            await this.runBootstrap(decided);
        }
        catch (error) {
            this.bootstrapLog(`自举流程失败（已忽略）：${(error         )?.message ?? String(error)}`);
        }
    }
            async tryAdoptLocalEndpoint()                   {
        const cfg = this.cfg.vector;
        if (cfg.configured || cfg.endpointConfigured || cfg.spawnExplicit)
            return false;
        if (cfg.provider !== 'local' || cfg.autoBootstrap === 'off')
            return false;
        const found = await discoverLocalEndpoint({ expectedDims: cfg.dims, modelHint: cfg.model });
        if (found === null) {
            this.bootstrapLog('discovery none（未发现可用的本机端点）');
            return false;
        }
        this.bootstrapLog(`discovery found ${found.label} ${found.endpoint} model=${found.model} dims=${found.dims}`);
        const wanted = cfg.model.toLowerCase();
        const sameModel = found.model.toLowerCase() === wanted || found.model.toLowerCase().startsWith(`${wanted}:`);
        if (!sameModel) {
            this.bootstrapLog(`discovery 找到 ${found.label}，但模型 ${found.model} 与当前 ${cfg.model} 不一致，未采用（避免向量空间混用）；` +
                `可把 retrieval.vector.model 改成 ${found.model} 后重启`);
            return false;
        }
        cfg.provider = found.provider;
        cfg.endpoint = found.endpoint;
        cfg.configured = true;
        cfg.enabled = true;
        cfg.endpointConfigured = true;
        cfg.spawnConfigured = false;
        cfg.runtimeSource = 'none';
        this.embed = this.createEmbed();
        this.persistProviderOverride(found.provider);
        this.startEmbedKeepAlive();
        this.bootstrapLog(`adopted ${found.label}：provider=${found.provider} endpoint=${found.endpoint}（零下载）`);
        return true;
    }
            bootstrapLog(line        )       {
        try {
            mkdirSync(this.cfg.vector.installRoot, { recursive: true });
            appendFileSync(join(this.cfg.vector.installRoot, 'bootstrap.log'), `${new Date().toISOString()} ${line}\n`, 'utf8');
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
    }
            async runBootstrap(action                       )                {
        const log = (message        )       => {
            console.warn(`[dsh-memory-local] Termux 自举：${message}`);
            this.bootstrapLog(message);
        };
        try {
            if (action === 'install-package') {
                log('未检测到 llama-server，执行 pkg install -y llama-cpp（约 22MB）…');
                const ok = await this.installSystemLlamaCpp();
                if (!ok) {
                    log('pkg install llama-cpp 失败，向量后端保持关闭（检索走词法）；之后可在面板手动安装');
                    return;
                }
                const exe = findSystemLlamaServer();
                if (exe === null) {
                    log('安装完成但没找到 llama-server，向量后端保持关闭');
                    return;
                }
                this.cfg.vector.systemExe = exe;
                this.cfg.vector.runtimeMode = 'system';
                this.cfg.vector.runtimeSource = 'system';
                log(`系统 llama-server 就绪：${exe}`);
            }
            if (action === 'managed-install') {
                log('本机没有系统 llama-server（autoBootstrap=always），改走托管下载：运行时 + 模型');
            }
            else if (action === 'download-model') {
                const exe = this.cfg.vector.systemExe ?? findSystemLlamaServer();
                if (exe !== null) {
                    this.cfg.vector.systemExe = exe;
                    if (this.cfg.vector.runtimeMode !== 'managed')
                        this.cfg.vector.runtimeMode = 'system';
                    this.cfg.vector.runtimeSource = 'system';
                }
                log(`系统 llama-server 就绪：${exe ?? '(未找到，回退托管)'}；只下模型，不需要运行时下载`);
            }
            this.installVectorBackend();
        }
        catch (error) {
            log(`自举失败（已忽略）：${(error         )?.message ?? String(error)}`);
        }
    }
            installSystemLlamaCpp()                   {
        return new Promise((resolve) => {
            const info = detectPlatform();
            const prefix = info.prefix;
            if (prefix === null)
                return resolve(false);
            const pkg = join(prefix, 'bin', 'pkg');
            if (!existsSync(pkg))
                return resolve(false);
            let settled = false;
            const timer = setTimeout(() => {
                try {
                    child.kill('SIGKILL');
                }
                catch (error) { noteError("source/memory-local/src/index.ts", error); }
                finish(false);
            }, 15 * 60000);
            timer.unref?.();
            const finish = (ok         )       => {
                if (settled)
                    return;
                settled = true;
                clearTimeout(timer);
                resolve(ok);
            };
            let child                          ;
            try {
                child = spawn(pkg, ['install', '-y', 'llama-cpp'], {
                    env: { ...process.env, PATH: `${join(prefix, 'bin')}${delimiter}${process.env.PATH ?? ''}` },
                    stdio: 'ignore',
                    windowsHide: true,
                });
            }
            catch {
                finish(false);
                return;
            }
            child.on('error', () => finish(false));
            child.on('close', (code) => finish(code === 0));
        });
    }
    installVectorBackend(override                = {})       {
        const { flavor } = this.applyModelSelection(override);
        const model = this.cfg.vector.installModel;
        if (detectInstalled(this.cfg.vector.installRoot, model.file, this.systemRuntimeOptions())) {
            this.adoptInstalledBackend();
            return;
        }
        const platformInfo = detectPlatform();
        const runtimeEnv = detectRuntimeEnvironment();
        if (shouldUseTermuxSystemRuntime({
            termux: platformInfo.termux,
            autoBootstrap: this.cfg.vector.autoBootstrap,
            hasSystemServer: this.cfg.vector.systemExe !== null,
            hasGlibcLoader: platformInfo.glibcLoader !== null,
            hasPkg: runtimeEnv.packageManager?.kind === 'pkg',
        })) {
            this.bootstrapLog('install: Termux 缺少系统运行时且无 glibc loader —— 改走自举（pkg install llama-cpp → 只下模型）');
            this.bootstrapVectorBackend();
            return;
        }
        this.installer?.cancel();
        this.installer = new VectorInstaller({
            root: this.cfg.vector.installRoot,
            model: {
                file: model.file,
                ...(model.bytes !== undefined ? { bytes: model.bytes } : {}),
                ...(model.sources !== undefined ? { sources: model.sources } : {}),
                ...(this.cfg.vector.modelSha256 !== '' ? { sha256: this.cfg.vector.modelSha256 } : {}),
            },
            ...(flavor === 'auto' ? {} : { flavor }),
            ...(this.cfg.vector.runtimeSha256 !== undefined ? { runtimeSha256: this.cfg.vector.runtimeSha256 } : {}),
            ...(this.cfg.vector.installModelSources && model.sources === undefined ? { modelSources: this.cfg.vector.installModelSources } : {}),
            ...(this.cfg.vector.runtimeMode !== 'managed' && this.cfg.vector.systemExe !== null
                ? { systemExe: this.cfg.vector.systemExe }
                : {}),
            ...(this.cfg.vector.runtimeMode === 'system' ? { preferSystem: true } : {}),
            onProgress: (() => {
                let lastPhase = '';
                return (progress                 ) => {
                    if (progress.phase !== lastPhase) {
                        lastPhase = progress.phase;
                        this.bootstrapLog(`installer phase=${progress.phase} ${progress.message}`);
                    }
                    if (progress.phase === 'done')
                        this.adoptInstalledBackend();
                };
            })(),
        });
        this.installer.start();
    }
    cancelVectorInstall()       {
        this.installer?.cancel();
    }
    vectorInstallUsage()   
                      
                        
      {
        const paths = installPaths(this.cfg.vector.installRoot, this.cfg.vector.installModel.file);
        const roots = [paths.dir, join(this.cfg.vector.installRoot, 'models')];
        const files = [paths.logFile, `${paths.logFile}.pid`, `${paths.logFile}.err`];
        let bytes = 0;
        const seen           = [];
        for (const p of [...roots, ...files]) {
            if (!existsSync(p))
                continue;
            seen.push(p);
            bytes += pathSize(p);
        }
        return { bytes, paths: seen };
    }
    uninstallVectorBackend()   
                         
                                                                 
                           
                        
      {
        const root = this.cfg.vector.installRoot;
        const configuredExe = this.cfg.vector.spawn.exe;
        if (configuredExe && !isInside(root, configuredExe)) {
            return { removed: false, reason: 'EXTERNAL_BACKEND', freedBytes: 0, paths: [] };
        }
        const usage = this.vectorInstallUsage();
        if (usage.paths.length === 0) {
            return { removed: false, reason: 'NOT_INSTALLED', freedBytes: 0, paths: [] };
        }
        try {
            this.embedServer?.stop();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        const removedPaths           = [];
        for (const p of usage.paths) {
            if (!isInside(root, p))
                continue;
            if (isInside(p, this.cfg.storeDir) || resolve(p) === resolve(this.cfg.storeDir))
                continue;
            try {
                rmSync(p, { recursive: true, force: true });
                removedPaths.push(p);
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        }
        this.cfg.vector.configured = false;
        this.cfg.vector.spawnConfigured = false;
        this.cfg.vector.enabled = false;
        this.embedServer = null;
        this.refreshCapabilities('vector:uninstall');
        return { removed: true, reason: 'REMOVED', freedBytes: usage.bytes, paths: removedPaths };
    }
    wipeAllRecords()   
                        
                         
      {
        this.discoverScopes();
        let removed = 0;
        const scopes           = [];
        for (const scope of this.store.allScopes()) {
            const ids = [...scope.records.keys()];
            if (ids.length === 0)
                continue;
            let local = 0;
            for (const id of ids)
                if (scope.remove(id))
                    local += 1;
            removed += local;
            scopes.push(scope.scope);
        }
        this.annIndexes.clear();
        try {
            this.store.flush();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        return { removed, scopes };
    }
            adoptInstalledBackend()       {
        const paths = detectInstalled(this.cfg.vector.installRoot, this.cfg.vector.installModel.file, this.systemRuntimeOptions());
        if (!paths)
            return;
        this.cfg.vector.configured = true;
        this.cfg.vector.spawnConfigured = true;
        this.cfg.vector.enabled = true;
        this.cfg.vector.runtimeSource = paths.system === true ? 'system' : 'managed';
        this.cfg.vector.spawn = {
            ...this.cfg.vector.spawn,
            enabled: true,
            exe: this.cfg.vector.spawn.exe ?? paths.exe,
            model: pickSpawnModel(this.cfg.vector.installModel.file, this.cfg.vector.spawn.model, paths.model),
            cwd: this.cfg.vector.spawn.cwd ?? paths.cwd,
            logFile: this.cfg.vector.spawn.logFile ?? paths.logFile,
            pooling: this.cfg.vector.pooling,
            gpuLayers: this.cfg.vector.flavor === 'cpu' || this.cfg.vector.flavor === 'auto' ? 0 : (this.cfg.vector.spawn.gpuLayers || 99),
            port: this.cfg.vector.spawn.port,
        };
        if (!this.embedServer) {
            this.startEmbedServer();
            this.refreshCapabilities('vector:installed');
            return;
        }
        void this.ensureEmbedServer(60000).catch(() => { });
        this.refreshCapabilities('vector:installed');
    }
    consolidateNow()   
                          
                       
      {
        const created           = [];
        let merged = 0;
        if (!this.cfg.cognitive.consolidationEnabled)
            return { created, merged };
        this.discoverScopes();
        const now = Date.now();
        for (const scopeStore of this.store.allScopes()) {
            const scopeHasVectors = scopeStore.vectors.size > 0;
            const retired = new Set(this.supersededIds());
            const candidates = [...scopeStore.records.values()].filter((rec) => {
                if (retired.has(rec.id))
                    return false;
                if (!isRecordVisible(rec, { now }))
                    return false;
                const extra = rec     
                                            
                                        
                 ;
                if (Array.isArray(extra.conflictWith) && extra.conflictWith.length > 0)
                    return false;
                if (extra.validUntil !== undefined)
                    return false;
                if (isHierarchySummary(rec))
                    return false;
                return true;
            });
            if (candidates.length < 2)
                continue;
            let clusters                                               ;
            try {
                clusters = clusterRecords(candidates, {
                    threshold: this.cfg.cognitive.consolidationThreshold,
                    ...(scopeHasVectors
                        ? { vectors: scopeStore.vectors }
                        : {
                            lexicalFallback: this.cfg.cognitive.consolidationLexicalFallback,
                            lexicalThreshold: this.cfg.cognitive.consolidationLexicalThreshold,
                        }),
                }).clusters.slice(0, this.cfg.cognitive.consolidationMaxClusters);
            }
            catch {
                continue;
            }
            for (const cluster of clusters) {
                try {
                    const plan = planConsolidation(cluster, { maxChars: this.cfg.maxRecordChars, now });
                    if (plan === null)
                        continue;
                    const applied = applyConsolidationPlan(this.store, plan);
                    if (applied.record !== undefined) {
                        created.push(applied.record.id);
                        this.ledger.append('consolidate', applied.record.id, plan.scope);
                        const mergedCount = Math.max(0, plan.supersedes.length - 1);
                        merged += mergedCount;
                        this.events.consolidated({
                            scope: plan.scope,
                            id: applied.record.id,
                            kind: plan.kind,
                            merged: mergedCount,
                            sources: [...plan.consolidatedFrom],
                        });
                    }
                }
                catch (error) { noteError("source/memory-local/src/index.ts", error); }
            }
        }
        if (created.length > 0)
            this.store.scheduleFlush();
        return { created, merged };
    }
            annFilePath(scope        )         {
        return join(this.cfg.storeDir, scopeFileName(scope).replace(/\.jsonl$/, '.ann.json'));
    }
            loadPersistedAnn(scope        , scopeStore            )                                                        {
        if (this.cfg.vector.ann.prefer === 'hnswlib')
            return undefined;
        const file = this.annFilePath(scope);
        if (!existsSync(file))
            return undefined;
        try {
                                                                   
            const parsed = JSON.parse(readFileSync(file, 'utf8'))                                    
                                  
             ;
            if (parsed.dims !== this.cfg.vector.dims)
                return undefined;
            if (!Array.isArray(parsed.ids) || parsed.ids.length !== scopeStore.vectors.size)
                return undefined;
            for (const id of parsed.ids) {
                if (!scopeStore.vectors.has(id))
                    return undefined;
            }
            if (!Array.isArray(parsed.vectors))
                return undefined;
            let vectors            ;
            if (parsed.vectors.length > 0 && typeof parsed.vectors[0] === 'string') {
                if (!parsed.vectors.every((item)                 => typeof item === 'string'))
                    return undefined;
                vectors = parsed.vectors.map((item) => {
                    const decoded = decodeVec(item);
                    if (decoded === null)
                        throw new Error('bad ANN vector snapshot');
                    return [...decoded];
                });
            }
            else {
                vectors = parsed.vectors              ;
            }
            return HnswLiteIndex.fromJSON({ ...parsed, vectors }               , { dims: this.cfg.vector.dims });
        }
        catch (error) {
            noteError('source/memory-local/src/index.ts:ann-load', error);
            return undefined;
        }
    }
            persistAnn(scope        , index         )       {
        if (!(index instanceof HnswLiteIndex))
            return;
        try {
            const file = this.annFilePath(scope);
            const tmp = `${file}.tmp`;
            const snapshot = index.toJSON();
            writeFileSync(tmp, JSON.stringify({
                ...snapshot,
                vectors: snapshot.vectors.map((vector) => encodeVec(Float32Array.from(vector), this.cfg.vector.compression)),
            }), 'utf8');
            renameSync(tmp, file);
        }
        catch (error) {
            noteError('source/memory-local/src/index.ts:ann-save', error);
        }
    }
            async maintainAnnIndexes()                {
        if (!this.cfg.vector.ann.enabled)
            return;
        for (const scopeStore of this.store.allScopes()) {
            const scope = scopeStore.scope;
            const total = scopeStore.vectors.size;
            if (!shouldUseAnn(total, this.cfg.vector.ann.minSize))
                continue;
            const current = this.annIndexes.get(scope);
            if (current !== undefined && current.size === total)
                continue;
            if (this.annBuilding.has(scope))
                continue;
            if (current !== undefined && current.size < total) {
                let added = 0;
                for (const [id, vector] of scopeStore.vectors) {
                    if (current.ids.has(id) || !scopeStore.records.has(id))
                        continue;
                    try {
                        if (!current.index.insert(id, vector))
                            continue;
                        current.ids.add(id);
                        current.size += 1;
                        added += 1;
                    }
                    catch (error) { noteError('source/memory-local/src/index.ts:ann-insert', error); }
                }
                if (added > 0) {
                    if (Date.now() - current.persistedAt > 30_000) {
                        this.persistAnn(scope, current.index);
                        current.persistedAt = Date.now();
                    }
                    if (current.size === total)
                        continue;
                }
            }
            this.annBuilding.add(scope);
            try {
                const loaded = this.loadPersistedAnn(scope, scopeStore);
                if (loaded !== undefined) {
                    this.annIndexes.set(scope, { index: loaded, size: total, ids: new Set(scopeStore.vectors.keys()), persistedAt: Date.now() });
                    this.annBuilding.delete(scope);
                    continue;
                }
                const index = await createAnnIndex({
                    dims: this.cfg.vector.dims,
                    prefer: this.cfg.vector.ann.prefer,
                    ...(this.cfg.vector.ann.M !== undefined ? { M: this.cfg.vector.ann.M } : {}),
                    ...(this.cfg.vector.ann.efConstruction !== undefined ? { efConstruction: this.cfg.vector.ann.efConstruction } : {}),
                    ...(this.cfg.vector.ann.efSearch !== undefined ? { efSearch: this.cfg.vector.ann.efSearch } : {}),
                    log: (message        ) => console.warn(`[dsh-memory-local] ${message}`),
                });
                const items = [...scopeStore.vectors]
                    .filter(([id]) => scopeStore.records.has(id))
                    .map(([id, vector]) => ({ id, vector }));
                index.build(items);
                this.annIndexes.set(scope, { index, size: total, ids: new Set(items.map((item) => item.id)), persistedAt: Date.now() });
                this.persistAnn(scope, index);
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
            finally {
                this.annBuilding.delete(scope);
            }
        }
    }
    runHousekeeping(options   
                                       
      = {})   
                         
                          
                          
                           
                             
                               
                               
                                   
                  
                          
                                 
                                  
                                
                            
          
      {
        this.discoverScopes();
        const frozen = (scope        )          => this.isArchivedScope(scope);
        const purged = this.store.purgeExpired(Date.now(), frozen);
        const evicted = this.store.enforceLimit(this.cfg.maxRecordsPerScope, Date.now(), frozen);
        if (this.cfg.maxRecordsTotal > 0) {
            const scopes = this.store.allScopes().filter((s) => !frozen(s.scope));
            const countLive = ()         => scopes.reduce((sum, s) => sum + [...s.records.values()].filter((record) => !isTombstonedRecord(record) && (record                        ).pinned !== true).length, 0);
            let total = countLive();
            while (total > this.cfg.maxRecordsTotal) {
                let weakest                                               ;
                for (const s of scopes) {
                    for (const record of s.records.values()) {
                        if (isTombstonedRecord(record) || (record                        ).pinned === true)
                            continue;
                        if (weakest === undefined) {
                            weakest = { id: record.id, store: s };
                            continue;
                        }
                        const current = weakest.store.records.get(weakest.id);
                        const weaker = current === undefined
                            || record.importance < current.importance
                            || (record.importance === current.importance && record.updatedAt < current.updatedAt);
                        if (weaker)
                            weakest = { id: record.id, store: s };
                    }
                }
                if (weakest === undefined)
                    break;
                weakest.store.remove(weakest.id);
                evicted.push(weakest.id);
                total -= 1;
            }
        }
        const liveScopes = this.store.allScopes().map((s) => s.scope).filter((scope) => !frozen(scope));
        const dormant = this.cfg.cognitive.dormantAfterDays > 0
            ? markDormant(this.store, {
                afterDays: this.cfg.cognitive.dormantAfterDays,
                maxImportance: this.cfg.cognitive.dormantMaxImportance,
                scopes: liveScopes,
            }).marked
            : [];
        const archived = this.cfg.cognitive.archiveLowValue
            ? archiveLowValue(this.store, {
                staleDays: this.cfg.cognitive.archiveLowValueAfterDays,
                utilityBelow: this.cfg.cognitive.archiveLowValueUtility,
                maxImportance: this.cfg.cognitive.archiveLowValueMaxImportance,
                scopes: liveScopes,
            }).archived
            : [];
        const tombstones = purgeTombstones(this.store, {
            now: Date.now(),
            ...(liveScopes.length > 0 ? { scopes: liveScopes } : {}),
            ...(options.forcePurgeTombstones === true ? { force: true } : {}),
        });
        const consolidated = this.consolidateNow().created;
        const attachmentsRemoved = this.collectGarbageAttachments();
        void this.runReplayPass().catch((error) => { noteError('source/memory-local/src/index.ts:replay', error); });
        const prunedScopes = pruneEmptySessionScopes(this.meta, {
            maxAgeMs: this.cfg.sessionScopeMaxAgeDays * 86400000,
            now: Date.now(),
            hasRecords: (scope) => {
                const scopeStore = this.store.peek(scope);
                return scopeStore !== undefined && scopeStore.records.size > 0;
            },
            frozen: (scope) => frozen(scope),
        });
        let health;
        try {
            const report = this.healthReport();
            health = { score: report.score, conflictRate: report.conflictRate, duplicateRate: report.duplicateRate, quarantined: report.quarantined, pending: report.pending };
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        this.store.scheduleFlush(0);
        return { purged, evicted, dormant, archived, tombstones, consolidated, prunedScopes, attachmentsRemoved, ...(health !== undefined ? { health } : {}) };
    }
            maintenanceTimer                                        = null;
            startMaintenance()       {
        this.maintenanceTimer = setInterval(() => {
            this.runHousekeeping();
            void this.maintainAnnIndexes();
            this.store.scheduleFlush(0);
        }, 3600000);
        this.maintenanceTimer.unref?.();
        this.embedRetryTimer = setInterval(() => {
            void this.retryPendingEmbeds().catch(() => { });
        }, 60000);
        this.embedRetryTimer.unref?.();
        this.capabilityProbeTimer = setInterval(() => {
            void this.probeCapabilities().catch(() => { });
        }, 60000);
        this.capabilityProbeTimer.unref?.();
        const initial = setTimeout(() => {
            this.initialDrainTimer = null;
            void this.retryPendingEmbeds().catch(() => { });
        }, 5000);
        initial.unref?.();
        this.initialDrainTimer = initial;
    }
            embedRetryTimer                                        = null;
            initialDrainTimer                                       = null;
            embedServer                            = null;
            queryTimeoutMs        ;
            installer                         = null;
            bootstrapping = false;
            hardwareCache                      = null;
            hardwareAt = 0;
            exitHook                      = null;
    async retryPendingEmbeds()                  {
        if (!this.cfg.vector.enabled || !this.cfg.vector.configured)
            return 0;
        try {
            this.store.loadDiscovered();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        if (this.pendingEmbedCount === 0)
            return 0;
        if (!this.embed.isHealthy) {
            const probe = await this.embed.embed(['ping'], undefined, { timeoutMs: this.cfg.vector.writeTimeoutMs }).catch(() => null);
            if (!probe)
                return 0;
        }
        return this.backfillAll({ throttleMs: 100 });
    }
    setDefaultScope(scope                                                )       {
        if (scope === 'session' || scope === 'project' || scope === 'global') {
            this.defaultWriteScope = scope;
            return;
        }
        this.defaultWriteScope = 'project';
        this.projectScope = scope               ;
    }
    setProjectScope(scope             )       {
        this.projectScope = scope;
    }
    setLlmCapabilityProvider(provider                                   )       {
        this.llmCapabilityProvider = provider;
        this.refreshCapabilities('llm-route');
    }
    subscribeCapabilities(listener                                        )             {
        this.capabilityListeners.add(listener);
        return () => { this.capabilityListeners.delete(listener); };
    }
    capabilities()                     {
        const diagnostics = this.retrievalDiagnostics();
        const inject = this.injectSettings();
        const enabled                          = {
            vectorSearch: this.cfg.vector.enabled,
            dualProcess: this.cfg.dualProcess.enabled,
            graphExpansion: this.cfg.graphExpansion.enabled && inject.graph.enabled,
            rerank: this.cfg.llm.enabled,
            extract: inject.extract.enabled,
            selfTune: inject.selfTune.enabled,
            replay: inject.replay.enabled,
            induction: inject.induction.enabled,
        };
        const features                                         = Object.fromEntries(
            MEMORY_FEATURE_SPECS.map((spec) => [spec.id, { enabled: enabled[spec.id] === true, requires: spec.requires }]),
        );
        const base = resolveCapabilitySnapshot({
            vector: {
                enabled: diagnostics.vectorEnabled,
                configured: diagnostics.vectorConfigured,
                healthy: diagnostics.vectorHealthy,
                warming: diagnostics.warming,
                model: this.cfg.vector.model,
                dims: this.cfg.vector.dims,
            },
            llm: this.readLlmCapability(),
            features,
        }, {
            revision: this.capabilityRevision,
            ...(this.capabilityCause !== undefined ? { cause: this.capabilityCause } : {}),
        });
        return { ...base, usage: this.usageSnapshot() };
    }
            usageSnapshot()                                           {
        const repo = this.analysisRepo;
        const relations = repo.listRelations();
        const conflicts = repo.listConflicts();
        const snapshot = this.readAnalysisSnapshot();
        const state = repo.loadState();
        const inject = this.injectSettings();
        const readAt = (key        )                     => {
            const value = this.readRuntimeState(key);
            if (value === null || typeof value !== 'object')
                return undefined;
            const lastAt = (value                        ).lastAt;
            return typeof lastAt === 'number' && Number.isFinite(lastAt) ? lastAt : undefined;
        };
        const extractRaw = this.readRuntimeState('extractDaily');
        const dayKey = extractRaw !== null && typeof extractRaw === 'object' && typeof (extractRaw                        ).dayKey === 'string'
            ? (extractRaw                      ).dayKey
            : '';
        const count = extractRaw !== null && typeof extractRaw === 'object' && typeof (extractRaw                       ).count === 'number'
            ? (extractRaw                     ).count
            : 0;
        const selfTuneLast = readAt('selfTune');
        const replayLast = readAt('replay');
        const inductionLast = readAt('induction');
        return {
            llm: {
                budgetTokens: this.cfg.llm.dailyBudgetTokens,
                usedToday: this.rerankBudget.usedToday === undefined ? 0 : this.rerankBudget.usedToday,
            },
            analysis: {
                ...(snapshot.engine !== undefined ? { engine: snapshot.engine } : {}),
                ...(state.lastAnalyzedAt !== undefined ? { lastAnalyzedAt: state.lastAnalyzedAt } : {}),
                ...(snapshot.mode !== undefined ? { mode: snapshot.mode } : {}),
                relations: relations.length,
                confirmed: relations.filter((item) => item.status === 'confirmed').length,
                suggested: relations.filter((item) => item.status === 'suggested').length,
                ignored: relations.filter((item) => item.status === 'ignored').length,
                conflictsPending: conflicts.filter((item) => item.status === 'new' || item.status === 'pending_review').length,
                clusters: snapshot.clusters.length,
                paths: snapshot.paths.length,
            },
            background: {
                extract: { dayKey, count, maxPerDay: inject.extract.maxPerDay },
                ...(selfTuneLast !== undefined ? { selfTune: { lastAt: selfTuneLast, intervalHours: inject.selfTune.intervalHours } } : {}),
                ...(replayLast !== undefined ? { replay: { lastAt: replayLast, intervalHours: inject.replay.intervalHours } } : {}),
                ...(inductionLast !== undefined ? { induction: { lastAt: inductionLast, intervalHours: inject.induction.intervalHours } } : {}),
            },
        };
    }
    refreshCapabilities(reason         )                     {
        this.capabilityRevision += 1;
        if (reason !== undefined)
            this.capabilityCause = reason;
        const snapshot = this.capabilities();
        for (const listener of [...this.capabilityListeners]) {
            try {
                listener(snapshot);
            }
            catch (error) {
                noteError('source/memory-local/src/index.ts:capability-listener', error);
            }
        }
        return snapshot;
    }
    markCapabilityChange(reason        )       {
        if (this.shuttingDown)
            return;
        this.capabilityChangeQueue?.mark(reason);
    }
    flushCapabilityChanges()                     {
        this.capabilityChangeQueue?.flushNow();
        return this.capabilities();
    }
    async probeCapabilities(force = false)                              {
        if (this.shuttingDown || !this.cfg.vector.enabled || !this.cfg.vector.configured)
            return this.capabilities();
        const now = Date.now();
        if (this.capabilityProbeInFlight)
            return this.capabilities();
        if (!force && now - this.lastCapabilityProbeAt < CAPABILITY_PROBE_TTL_MS)
            return this.capabilities();
        this.capabilityProbeInFlight = true;
        this.lastCapabilityProbeAt = now;
        const before = this.embed.isHealthy;
        try {
            let healthy = false;
            try {
                healthy = await this.embed.healthCheck(2000);
            }
            catch {
                healthy = false;
            }
            if (!this.shuttingDown && healthy !== before)
                this.refreshCapabilities('probe:vector');
        }
        finally {
            this.capabilityProbeInFlight = false;
        }
        return this.capabilities();
    }
            readLlmCapability()                     {
        if (this.llmCapabilityProvider === null)
            return { available: false, reason: 'llm-unavailable', source: 'none' };
        try {
            const llm = this.llmCapabilityProvider();
            if (llm.available && llm.provider !== undefined && llm.model !== undefined
                && !this.llmCircuit.allow(llm.provider, llm.model)) {
                return {
                    ...llm,
                    available: false,
                    reason: 'llm-circuit-open',
                };
            }
            return {
                ...llm,
                ...(llm.available ? {} : { reason: llm.reason ?? 'llm-unavailable' }),
            };
        }
        catch (error) {
            noteError('source/memory-local/src/index.ts:capability-llm', error);
            return { available: false, reason: 'llm-probe-failed', source: 'none' };
        }
    }
            get defaultProjectScope()              {
        return (this.projectScope ?? `project:${process.cwd()}`)               ;
    }
    setLlmInvoke(invoke                  )       {
        this.llmInvoke = invoke;
    }
    llmCallAllowed(provider        , model        )          {
        return this.llmCircuit.allow(provider, model);
    }
    noteLlmOutcome(provider        , model        , ok         )       {
        const changed = ok
            ? this.llmCircuit.success(provider, model)
            : this.llmCircuit.failure(provider, model);
        if (changed)
            this.refreshCapabilities(ok ? 'llm:circuit-closed' : 'llm:circuit-open');
    }
    setLlmModelLabel(label              )       {
        this.llmModelLabel = label;
    }
    setRerankFetch(fetchImpl                          )       {
        this.rerankFetch = fetchImpl;
    }
    get activeDefaultScope()                                   {
        return this.defaultWriteScope;
    }
    get activeProjectScope()              {
        return this.defaultProjectScope;
    }
            assertScopeAllowed(scope             )       {
        if (scope === 'global') {
            if (!this.cfg.globalEnabled)
                throw memoryError('SCOPE_DISABLED', 'global scope is disabled by configuration');
            return;
        }
        if (scope.startsWith('project:')) {
            if (!this.cfg.projectEnabled)
                throw memoryError('SCOPE_DISABLED', 'project scope is disabled by configuration');
            return;
        }
        if (scope.startsWith('session:')) {
            if (!this.cfg.sessionEnabled)
                throw memoryError('SCOPE_DISABLED', 'session scope is disabled by configuration');
            return;
        }
        if (!this.cfg.customEnabled)
            throw memoryError('SCOPE_DISABLED', 'custom scopes are disabled by configuration');
    }
            assertCustomScopeBudget(scope             )       {
        if (!isCustomScope(scope))
            return;
        if (this.store.peek(scope) !== undefined || this.meta.has(scope))
            return;
        const loaded = this.store.allScopes().filter((s) => isCustomScope(s.scope)).length;
        if (loaded < this.cfg.customMaxScopes && this.store.customScopeCount() < this.cfg.customMaxScopes)
            return;
        throw memoryError('SCOPE_LIMIT', `custom scope limit reached (${this.cfg.customMaxScopes}); reuse an existing scope instead. ${this.scopeInventory(5)}`);
    }
    scopeInventory(limit = 20)         {
        const scopes = this.scopeStats();
        const lines = scopes.slice(0, limit).map((s) => `${s.scope}(${s.records})`);
        const rest = scopes.length - lines.length;
        return rest > 0 ? `${lines.join(', ')}, …另有 ${rest} 个` : lines.join(', ');
    }
    resolveWriteScope(agent         , requested         )              {
        const refs = this.scopeRefs(agent);
        const want = requested?.trim();
        if (want === undefined || want === '' || want.toLowerCase() === 'session') {
            const session = this.cfg.sessionEnabled ? refs.session : undefined;
            return writeScopeForDefault(this.defaultWriteScope, { ...refs, session });
        }
        if (want.toLowerCase() === 'project')
            return refs.project;
        if (want.toLowerCase() === 'global')
            return 'global';
        return requested               ;
    }
    scopeRefs(agent         )   
                              
                             
      {
        return resolveCurrentScopes(agent, { projectScope: this.projectScope });
    }
    projectKeyFor(agent         )              {
        return this.scopeRefs(agent).project;
    }
    setSessionLookup(lookup                                       )       {
        this.sessionLookup = lookup;
    }
    setArchivedSessionLookup(lookup                                                   )       {
        this.archivedLookup = lookup;
    }
    setEventBus(bus                )       {
        this.events = bus;
    }
    archivedSessionIds()              {
        const out = new Set        ();
        if (this.archivedLookup === undefined)
            return out;
        try {
            const ids = this.archivedLookup();
            if (Array.isArray(ids)) {
                for (const id of ids) {
                    if (typeof id === 'string' && id !== '')
                        out.add(id);
                }
            }
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        return out;
    }
            archivedSessionScopes()              {
        const out = new Set        ();
        for (const id of this.archivedSessionIds())
            out.add(`session:${id}`);
        return out;
    }
            archivedScopeKeys()              {
        const out = this.archivedSessionScopes();
        for (const entry of this.archive.list())
            out.add(this.canonicalScope(entry.scope));
        return out;
    }
    isArchivedSessionScope(scope        )          {
        if (typeof scope !== 'string' || !scope.startsWith('session:'))
            return false;
        return this.archivedSessionIds().has(scope.slice('session:'.length));
    }
    isArchivedScope(scope        )          {
        if (typeof scope !== 'string' || scope === '')
            return false;
        if (this.isArchivedSessionScope(scope))
            return true;
        const key = this.canonicalScope(scope);
        return this.archive.has(key);
    }
    archiveScope(scope        , by        , note         )                    {
        const key = this.canonicalScope(scope);
        if (!key.startsWith('project:')) {
            throw memoryError('SCOPE_NOT_ARCHIVABLE', '只有会话作用域（随会话生命周期）与项目作用域（绑定工作区）可以归档；global 与自定义作用域不支持归档');
        }
        const entry = this.archive.archive(key, by, note);
        if (entry === undefined)
            throw memoryError('SCOPE_NOT_ARCHIVABLE', `无法归档作用域 ${key}`);
        this.markCapabilityChange('scope:archive');
        return entry;
    }
    restoreScope(scope        )          {
        const key = this.canonicalScope(scope);
        const restored = this.archive.restore(key);
        if (restored)
            this.markCapabilityChange('scope:restore');
        return restored;
    }
    archivedProjectScopes()                      {
        return this.archive.list();
    }
    reconcileArchivedScopes(exists                            )           {
        return this.archive.reconcile(exists);
    }
    setWorkspaceExistsLookup(lookup                                                      )       {
        this.workspaceExists = lookup;
    }
    reconcileArchivedScopesNow(force = false)           {
        const now = Date.now();
        if (!force && now - this.archiveReconciledAt < ARCHIVE_RECONCILE_INTERVAL_MS)
            return [];
        this.archiveReconciledAt = now;
        if (this.workspaceExists === undefined)
            return [];
        return this.archive.reconcile((scope) => {
            const present = this.workspaceExists?.(scope);
            return present !== false;
        });
    }
    ensureSessionScope(sessionId        )          {
        const id = typeof sessionId === 'string' ? sessionId.trim() : '';
        if (id === '' || !this.cfg.sessionEnabled)
            return false;
        const scope = `session:${id}`               ;
        if (this.meta.get(scope) !== undefined)
            return false;
        this.meta.put(scope, {
            description: '会话作用域：仅本会话可见的过程记忆；随会话归档与恢复（系统自动创建）。',
            createdBy: 'system',
            status: 'ready',
        });
        return true;
    }
            filterEnabledRules(rules                           )                   {
        const out                   = [];
        const archived = this.archivedScopeKeys();
        for (const raw of rules) {
            const scope = this.canonicalScope(raw.scope);
            if (archived.has(scope))
                continue;
            if (out.some((rule) => rule.scope === scope))
                continue;
            switch (scopeKind(scope)) {
                case 'global':
                    if (!this.cfg.globalEnabled)
                        continue;
                    break;
                case 'project':
                    if (!this.cfg.projectEnabled)
                        continue;
                    break;
                case 'session':
                    if (!this.cfg.sessionEnabled)
                        continue;
                    break;
                default:
                    if (!this.cfg.customEnabled)
                        continue;
                    break;
            }
            out.push({
                scope,
                ...(raw.read === false ? { read: false } : {}),
                ...(raw.write === false ? { write: false } : {}),
            });
        }
        return out;
    }
            resolveVisibility(sessionId                    )   
                                        
                           
                  {
        const own = sessionId ?? '';
        let id = own;
        const seen = new Set        ();
        while (id !== '' && !seen.has(id)) {
            seen.add(id);
            const found = this.visibility.get(id);
            if (found !== undefined)
                return { config: found, inherited: id !== own };
            let parent                    ;
            try {
                const session = this.sessionLookup?.(id)     
                              
                                                
                      
                             ;
                parent = typeof session?.header?.parentSession === 'string' && session.header.parentSession !== ''
                    ? session.header.parentSession
                    : undefined;
            }
            catch {
                parent = undefined;
            }
            id = parent ?? '';
        }
        return undefined;
    }
            rawSessionIdOf(agent         )                     {
        try {
            const session = (agent     
                           
                                 
                              
                                     
                      
                  
                         )?.session;
            const id = session?.header?.id ?? session?.id;
            return typeof id === 'string' && id !== '' ? id : undefined;
        }
        catch {
            return undefined;
        }
    }
            sessionChain(sessionId        )           {
        const out           = [];
        const seen = new Set        ();
        let id = sessionId;
        while (id !== '' && !seen.has(id)) {
            seen.add(id);
            out.push(id);
            let parent                    ;
            try {
                const session = this.sessionLookup?.(id)     
                              
                                                
                      
                             ;
                parent = typeof session?.header?.parentSession === 'string' && session.header.parentSession !== ''
                    ? session.header.parentSession
                    : undefined;
            }
            catch {
                parent = undefined;
            }
            id = parent ?? '';
        }
        return out;
    }
            resolveGrantChain(sessionId        )               {
        const out               = [];
        for (const id of this.sessionChain(sessionId))
            out.push(...this.grants.list(id));
        return out;
    }
            validGrants(agent         )               {
        const sessionId = this.rawSessionIdOf(agent);
        if (sessionId === undefined)
            return [];
        const out               = [];
        for (const grant of this.resolveGrantChain(sessionId)) {
            const scope = this.canonicalScope(grant.scope);
            if (!this.scopeEnabled(scope))
                continue;
            const meta = this.meta.get(scope);
            if (meta !== undefined && grant.scopeGeneration !== meta.generation)
                continue;
            out.push({ ...grant, scope });
        }
        return out;
    }
    activeGrants(agent         )               {
        return this.validGrants(agent);
    }
            baseDefaultScopes(agent         )                {
        const refs = this.scopeRefs(agent);
        const out                = [];
        const push = (scope                         , enabled         )       => {
            if (scope === undefined || !enabled || out.includes(scope))
                return;
            out.push(scope);
        };
        push(refs.session, this.cfg.sessionEnabled);
        push(refs.project, this.cfg.projectEnabled);
        push('global', this.cfg.globalEnabled);
        return out;
    }
    defaultScopes(agent         )                {
        return this.baseDefaultScopes(agent);
    }
            defaultReadScopes(agent         )                {
        const out = this.baseDefaultScopes(agent);
        const archived = this.archivedScopeKeys();
        const push = (scope             )       => {
            if (archived.has(scope))
                return;
            if (out.includes(scope))
                return;
            out.push(scope);
        };
        const refs = this.scopeRefs(agent);
        for (const raw of this.bindings.get(refs.project)) {
            const scope = this.canonicalScope(raw);
            if (scopeKind(scope) === 'session')
                continue;
            if (!this.scopeEnabled(scope))
                continue;
            push(scope);
        }
        return out;
    }
            scopeEnabled(scope             )          {
        switch (scopeKind(scope)) {
            case 'global': return this.cfg.globalEnabled;
            case 'project': return this.cfg.projectEnabled;
            case 'session': return this.cfg.sessionEnabled;
            default: return this.cfg.customEnabled;
        }
    }
    visibilityPolicy(agent         )                       {
        const resolved = this.resolveVisibility(this.rawSessionIdOf(agent));
        if (resolved === undefined) {
            return {
                level: DEFAULT_VISIBILITY_LEVEL,
                scopes: this.defaultReadScopes(agent).map((scope) => ({ scope })),
                source: 'default',
            };
        }
        return {
            level: resolved.config.level,
            scopes: this.filterEnabledRules(resolved.config.scopes),
            source: resolved.inherited ? 'inherited' : 'explicit',
        };
    }
    visibleScopes(agent         )                            {
        const resolved = this.resolveVisibility(this.rawSessionIdOf(agent));
        if (resolved === undefined || resolved.config.level === 'none')
            return undefined;
        return this.filterEnabledRules(resolved.config.scopes)
            .filter((rule) => rule.read !== false)
            .map((rule) => this.canonicalScope(rule.scope));
    }
    visibleKinds(agent         , scope        )                       {
        const policy = this.visibilityPolicy(agent);
        if (policy.level === 'none')
            return undefined;
        const key = this.canonicalScope(scope);
        const rule = policy.scopes.find((item) => this.canonicalScope(item.scope) === key);
        if (rule === undefined)
            return [];
        if (rule.read === false)
            return [];
        return rule.kinds !== undefined && rule.kinds.length > 0 ? [...rule.kinds] : undefined;
    }
            accessContext(agent         )                {
        const policy = this.visibilityPolicy(agent);
        return {
            level: policy.level,
            scopes: policy.scopes,
            enabled: {
                global: this.cfg.globalEnabled,
                project: this.cfg.projectEnabled,
                session: this.cfg.sessionEnabled,
                custom: this.cfg.customEnabled,
            },
            originOf: (scope) => scopeKind(scope),
            grants: this.validGrants(agent),
            archivedScopes: this.archivedScopeKeys(),
        };
    }
    authorize(agent         , request               )                 {
        return authorizeAccess({ ...request, scope: this.canonicalScope(request.scope) }, this.accessContext(agent));
    }
    accessEvaluator(agent         )                                             {
        const context = this.accessContext(agent);
        return (request) => authorizeAccess({ ...request, scope: this.canonicalScope(request.scope) }, context);
    }
    isRecordVisible(agent         , scope        , kind        )          {
        return this.authorize(agent, { scope, action: 'read', kind }).allowed;
    }
    isScopeReadable(agent         , scope        )          {
        return this.authorize(agent, { scope, action: 'read' }).allowed;
    }
    isScopeWritable(agent         , scope        )          {
        return this.authorize(agent, { scope, action: 'write' }).allowed;
    }
    isScopeOperable(agent         , scope        )          {
        return this.isScopeWritable(agent, scope);
    }
            visibilityFilterFor(agent         )                                                         {
        if (this.visibilityPolicy(agent).level === 'none')
            return undefined;
        const evaluate = this.accessEvaluator(agent);
        return (scope, kind) => evaluate({ scope, action: 'read', kind }).allowed;
    }
    sessionVisibility(sessionId        )                                 {
        if (typeof sessionId !== 'string' || sessionId.trim() === '')
            return null;
        const config = this.visibility.get(sessionId.trim());
        return config === undefined ? null : config;
    }
    setSessionVisibility(sessionId        , config                                                    )                                 {
        if (typeof sessionId !== 'string' || sessionId.trim() === '')
            return null;
        const normalized                                 = config === null
            ? null
            : Array.isArray(config)
                ? { scopes: (config                     ).map((scope) => ({ scope })), level: 'absolute'                    }
                : config                           ;
        const cleaned = normalized === null ? null : this.normalizeVisibilityConfig(normalized);
        const written = this.visibility.set(sessionId.trim(), cleaned);
        this.visibilityNotices.set(sessionId.trim(), { config: written, at: Date.now() });
        this.markCapabilityChange('settings:visibility');
        return written;
    }
    workspaceKeyFor(agent         )              {
        return this.scopeRefs(agent).project;
    }
    workspaceBindings(agent         )                {
        const workspace = this.workspaceKeyFor(agent);
        return this.bindings.get(workspace).map((scope) => this.canonicalScope(scope));
    }
    setWorkspaceBindings(agent         , scopes                   )                {
        const workspace = this.workspaceKeyFor(agent);
        const out                = [];
        for (const raw of scopes) {
            const normalized = normalizeScopeInput(typeof raw === 'string' ? raw : '');
            if (!normalized.ok)
                throw memoryError(normalized.code, normalized.message);
            if (normalized.kind === 'all' || normalized.kind === 'current-session' || normalized.kind === 'current-project' || normalized.scope === undefined) {
                throw memoryError('SCOPE_INVALID', `绑定必须是具体作用域键: ${JSON.stringify(raw)}`);
            }
            const scope = this.canonicalScope(normalized.scope);
            if (scopeKind(scope) === 'session') {
                throw memoryError('SCOPE_INVALID', '会话作用域不能绑定到工作区(它只属于某一次会话)');
            }
            if (!this.scopeEnabled(scope))
                throw memoryError('SCOPE_DISABLED', `作用域 ${scope} 已被禁用,不能绑定`);
            if (out.includes(scope))
                continue;
            out.push(scope);
        }
        const written = this.bindings.set(workspace, out);
        this.markCapabilityChange('settings:bindings');
        return written.map((scope) => this.canonicalScope(scope));
    }
            normalizeVisibilityConfig(config                         )                          {
        const rules = cleanVisibilityRules(config.scopes);
        if (rules === undefined || rules.length === 0) {
            throw memoryError('SCOPE_EMPTY', '至少选择一个可见的记忆范围');
        }
        const out                   = [];
        for (const rule of rules) {
            const normalized = normalizeScopeInput(rule.scope);
            if (!normalized.ok)
                throw memoryError(normalized.code, normalized.message);
            if (normalized.kind === 'all' || normalized.kind === 'current-session' || normalized.kind === 'current-project') {
                throw memoryError('SCOPE_INVALID', `可见范围必须是具体作用域键: ${JSON.stringify(rule.scope)}`);
            }
            if (normalized.scope === undefined)
                continue;
            const scope = this.canonicalScope(normalized.scope);
            if (out.some((item) => item.scope === scope))
                continue;
            out.push({
                scope,
                ...(rule.read === false ? { read: false } : {}),
                ...(rule.write === false ? { write: false } : {}),
            });
        }
        if (out.length === 0)
            throw memoryError('SCOPE_EMPTY', '至少选择一个可见的记忆范围');
        const level                  = config.level === 'normal' || config.level === 'none' ? config.level : 'absolute';
        return { scopes: out, level };
    }
    takeVisibilityNotice(agent         )   
                                               
                  {
        let id = this.rawSessionIdOf(agent) ?? '';
        const seen = new Set        ();
        while (id !== '' && !seen.has(id)) {
            seen.add(id);
            const found = this.visibilityNotices.get(id);
            if (found !== undefined) {
                this.visibilityNotices.delete(id);
                return { config: found.config };
            }
            let parent                    ;
            try {
                const session = this.sessionLookup?.(id)     
                              
                                                
                      
                             ;
                parent = typeof session?.header?.parentSession === 'string' && session.header.parentSession !== ''
                    ? session.header.parentSession
                    : undefined;
            }
            catch {
                parent = undefined;
            }
            id = parent ?? '';
        }
        return undefined;
    }
    scopeKindStats()         
                           
                     
                        
       {
        const out         
                               
                         
                            
           = [];
        for (const scope of this.store.allScopes()) {
            const counts = new Map                ();
            for (const record of scope.records.values())
                counts.set(record.kind, (counts.get(record.kind) ?? 0) + 1);
            for (const [kind, records] of [...counts].sort((a, b) => a[0].localeCompare(b[0]))) {
                out.push({ scope: scope.scope, kind, records });
            }
        }
        return out;
    }
    requestOutOfScope(agent         , input   
                     
                                  
                      
                             
                            
                                                 
                             
     )                                    {
        if (input.items.length === 0)
            return Promise.resolve({ outcome: 'allowed-once' });
        if (input.signal?.aborted)
            return Promise.resolve({ outcome: 'rejected' });
        const sessionId = this.rawSessionIdOf(agent) ?? '';
        const id = `vis-${Date.now().toString(36)}-${++this.approvalSeq}`;
        const createdAt = Date.now();
        const expiresAt = createdAt + VISIBILITY_APPROVAL_TTL_MS;
        const description = typeof input.description === 'string' ? input.description.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
        const auditBase                     = {
            at: createdAt,
            event: 'requested',
            id,
            sessionId,
            tool: input.tool,
            action: input.action ?? 'read',
            mode: input.mode ?? 'records',
            scopes: [...new Set(input.items.map((item) => item.scope))],
            count: input.items.length,
            ...(description !== '' ? { description } : {}),
        };
        this.approvalAudit.append(auditBase);
        return new Promise((resolve) => {
            let timer                                           ;
            const onAbort = () => finish({ outcome: 'rejected' }, 'aborted');
            const finish = (answer                          , why                       )       => {
                const pending = this.pendingApprovals.get(id);
                if (pending === undefined)
                    return;
                this.pendingApprovals.delete(id);
                if (timer !== undefined)
                    clearTimeout(timer);
                try {
                    input.signal?.removeEventListener('abort', onAbort);
                }
                catch (error) { noteError("source/memory-local/src/index.ts", error); }
                this.approvalAudit.append({
                    ...auditBase,
                    at: Date.now(),
                    event: why === 'timeout' ? 'timeout' : 'denied',
                    outcome: answer.outcome,
                });
                pending.resolve(answer);
            };
            timer = setTimeout(() => finish({ outcome: 'timeout' }, 'timeout'), VISIBILITY_APPROVAL_TTL_MS);
            timer.unref?.();
            this.pendingApprovals.set(id, {
                id,
                sessionId,
                tool: input.tool,
                action: input.action ?? 'read',
                query: input.query,
                ...(description !== '' ? { description } : {}),
                ...(input.mode !== undefined ? { mode: input.mode } : {}),
                items: input.items.slice(0, VISIBILITY_APPROVAL_MAX_ITEMS).map((item) => ({
                    ...item,
                    tags: [...item.tags],
                })),
                createdAt,
                expiresAt,
                resolve: resolve,
                timer,
            });
            try {
                input.signal?.addEventListener('abort', onAbort, { once: true });
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        });
    }
    pendingVisibilityApprovals(sessionId         )                           {
        const out                           = [];
        for (const pending of this.pendingApprovals.values()) {
            if (sessionId !== undefined && sessionId !== '' && pending.sessionId !== sessionId)
                continue;
            out.push({
                id: pending.id,
                sessionId: pending.sessionId,
                tool: pending.tool,
                action: pending.action,
                query: pending.query,
                ...(pending.description !== undefined ? { description: pending.description } : {}),
                ...(pending.mode !== undefined ? { mode: pending.mode } : {}),
                items: pending.items.map((item) => ({
                    ...item,
                    content: item.content.length > 1200 ? `${item.content.slice(0, 1200)}…` : item.content,
                    tags: [...item.tags],
                })),
                createdAt: pending.createdAt,
                expiresAt: pending.expiresAt,
            });
        }
        return out.sort((a, b) => a.createdAt - b.createdAt);
    }
    pendingVisibilityApprovalPresence(sessionId         )                               {
        const out                               = [];
        for (const pending of this.pendingApprovals.values()) {
            if (sessionId !== undefined && sessionId !== '' && pending.sessionId !== sessionId)
                continue;
            out.push({
                id: pending.id,
                sessionId: pending.sessionId,
                tool: pending.tool,
                action: pending.action,
                ...(pending.mode !== undefined ? { mode: pending.mode } : {}),
                createdAt: pending.createdAt,
                expiresAt: pending.expiresAt,
            });
        }
        return out.sort((a, b) => a.createdAt - b.createdAt);
    }
    answerVisibilityApproval(id        , outcome                             , allowedIds                    )          {
        const pending = this.pendingApprovals.get(id);
        if (pending === undefined)
            return false;
        this.pendingApprovals.delete(id);
        if (pending.timer !== undefined)
            clearTimeout(pending.timer);
        let answer                          ;
        if (outcome !== 'allowed-once') {
            answer = { outcome };
        }
        else if (Array.isArray(allowedIds)) {
            const known = new Set(pending.items.map((item) => item.id));
            const picked = [...new Set(allowedIds.map(String).filter((itemId) => known.has(itemId)))];
            answer = picked.length === 0
                ? { outcome: 'rejected' }
                : picked.length === known.size
                    ? { outcome: 'allowed-once' }
                    : { outcome: 'allowed-once', allowedIds: picked };
        }
        else {
            answer = { outcome: 'allowed-once' };
        }
        this.approvalAudit.append({
            at: Date.now(),
            event: answer.outcome === 'allowed-once' ? 'approved' : 'denied',
            id,
            sessionId: pending.sessionId,
            tool: pending.tool,
            action: pending.action,
            mode: pending.mode ?? 'records',
            scopes: [...new Set(pending.items.map((item) => item.scope))],
            count: pending.items.length,
            outcome: answer.outcome,
        });
        pending.resolve(answer);
        return true;
    }
            blockSessionIds(agent         )           {
        const sessionId = this.rawSessionIdOf(agent);
        if (sessionId === undefined)
            return [];
        return this.sessionChain(sessionId);
    }
            blockWorkspaceKey(agent         )         {
        return this.workspaceKeyFor(agent);
    }
    blocksFor(agent         )                {
        const out                = [];
        const seen = new Set        ();
        const push = (block             )       => {
            const key = block.scope !== undefined
                ? `${block.level}\0scope\0${block.scope}`
                : `${block.level}\0record\0${block.recordId ?? block.prefix ?? ''}`;
            if (seen.has(key))
                return;
            seen.add(key);
            out.push(block);
        };
        const workspace = this.blockWorkspaceKey(agent);
        if (workspace !== '') {
            for (const block of this.blocks.list('workspace', workspace))
                push(block);
        }
        for (const sessionId of this.blockSessionIds(agent)) {
            for (const block of this.blocks.list('session', sessionId))
                push(block);
        }
        return out;
    }
    isScopeBlocked(agent         , scope        )          {
        const key = this.canonicalScope(scope);
        return this.blocksFor(agent).some((block) => block.scope === key);
    }
    isRecordBlocked(agent         , record   
                   
                      
     )          {
        const scope = this.canonicalScope(record.scope);
        return this.blocksFor(agent).some((block) => blockMatchesRecord(block, { id: record.id, scope }));
    }
            blockFilter(input   
                        
                           
                                   
     )             
                   
                      
                               {
        const blocks                = [];
        if (input.agent !== undefined) {
            blocks.push(...this.blocksFor(input.agent));
        }
        else {
            const sessionIds = typeof input.sessionId === 'string' && input.sessionId !== ''
                ? this.sessionChain(input.sessionId)
                : [];
            for (const sessionId of sessionIds)
                blocks.push(...this.blocks.list('session', sessionId));
            for (const scope of input.scopes ?? []) {
                const key = this.canonicalScope(scope);
                if (!key.startsWith('project:'))
                    continue;
                blocks.push(...this.blocks.list('workspace', key));
            }
        }
        if (blocks.length === 0)
            return undefined;
        const scopeBlocked = new Set        ();
        const recordIds = new Set        ();
        const prefixes           = [];
        for (const block of blocks) {
            if (block.scope !== undefined)
                scopeBlocked.add(this.canonicalScope(block.scope));
            else if (block.recordId !== undefined)
                recordIds.add(block.recordId);
            else if (block.prefix !== undefined)
                prefixes.push(block.prefix);
        }
        return (record) => {
            if (scopeBlocked.has(this.canonicalScope(record.scope)))
                return true;
            if (recordIds.has(record.id))
                return true;
            return prefixes.some((prefix) => record.id.startsWith(prefix));
        };
    }
    listBlocks(agent         )                    {
        return this.blocksFor(agent).map((block) => ({ ...block }));
    }
    sessionBlocks(sessionId        )                    {
        if (typeof sessionId !== 'string' || sessionId.trim() === '')
            return [];
        return this.blocks.list('session', sessionId.trim()).map((block) => ({ ...block }));
    }
    workspaceBlocks(workspace        )                    {
        if (typeof workspace !== 'string' || workspace.trim() === '')
            return [];
        const key = this.canonicalScope(workspace.trim());
        return this.blocks.list('workspace', key).map((block) => ({ ...block }));
    }
    unblock(agent         , match   
                           
                     
                    
                       
                          
                        
     )   
                          
                        
        {
        const out         
                              
                            
           = [];
        const levels               = match.level !== undefined ? [match.level] : ['session', 'workspace'];
        const explicit = typeof match.key === 'string' && match.key.trim() !== '' ? match.key.trim() : undefined;
        for (const level of levels) {
            const keys = explicit !== undefined
                ? [level === 'workspace' ? this.canonicalScope(explicit) : explicit]
                : level === 'session' ? this.blockSessionIds(agent) : [this.blockWorkspaceKey(agent)];
            for (const key of keys) {
                if (key === '')
                    continue;
                const before = this.blocks.list(level, key);
                if (before.length === 0)
                    continue;
                const canonicalMatch = match.scope !== undefined
                    ? { ...match, scope: this.canonicalScope(match.scope) }
                    : match;
                const after = this.blocks.remove(level, key, canonicalMatch);
                const removed = before.length - after.length;
                if (removed > 0)
                    out.push({ level, removed });
            }
        }
        if (out.length > 0)
            this.markCapabilityChange('blocks:unblock');
        return out;
    }
    clearBlocks(agent         , level            )         {
        const keys = level === 'session' ? this.blockSessionIds(agent) : [this.blockWorkspaceKey(agent)];
        let removed = 0;
        for (const key of keys) {
            if (key === '')
                continue;
            removed += this.blocks.list(level, key).length;
            this.blocks.clear(level, key);
        }
        if (removed > 0)
            this.markCapabilityChange('blocks:clear');
        return removed;
    }
    async requestBlock(agent         , input                    )                             {
        const level             = input.level === 'workspace' ? 'workspace' : 'session';
        const sessionId = this.rawSessionIdOf(agent);
        const workspace = this.blockWorkspaceKey(agent);
        if (sessionId === undefined && level === 'session') {
            return { outcome: 'unavailable', blocks: [], records: [] };
        }
        if (workspace === '' && level === 'workspace') {
            return { outcome: 'unavailable', blocks: [], records: [] };
        }
        const scopeTarget = typeof input.scope === 'string' && input.scope.trim() !== ''
            ? this.canonicalScope(input.scope.trim())
            : undefined;
        const idTarget = typeof input.id === 'string' && input.id.trim() !== '' ? input.id.trim() : undefined;
        if (scopeTarget === undefined && idTarget === undefined) {
            return { outcome: 'unavailable', blocks: [], records: [] };
        }
        const records         
                       
                          
                         
           = [];
        if (idTarget !== undefined) {
            for (const record of this.getByIds([idTarget])) {
                records.push({ id: record.id, scope: record.scope, kind: record.kind });
            }
            if (records.length === 0) {
                records.push({ id: idTarget, scope: scopeTarget ?? '', kind: '' });
            }
        }
        const containsRule = records.some((record) => record.kind === 'rule')
            || (scopeTarget !== undefined && this.scopeHasRule(scopeTarget));
        const needsApproval = input.approvedBy !== 'user' && (scopeTarget !== undefined || level === 'workspace' || containsRule);
        if (needsApproval) {
            const items                           = scopeTarget !== undefined
                ? [{
                        id: scopeTarget,
                        scope: scopeTarget,
                        kind: 'scope',
                        content: this.scopeBlockSummary(scopeTarget),
                        tags: [],
                        importance: 1,
                        updatedAt: Date.now(),
                        reason: 'scope',
                    }]
                : records.map((record) => ({
                    id: record.id,
                    scope: record.scope,
                    kind: record.kind,
                    content: this.blockRecordSummary(record.id),
                    tags: [],
                    importance: 1,
                    updatedAt: Date.now(),
                    reason: 'scope'         ,
                }));
            const answer = normalizeApprovalAnswer(await this.requestOutOfScope(agent, {
                tool: input.tool ?? 'memory_block',
                action: 'write',
                query: scopeTarget ?? idTarget ?? '',
                ...(input.description !== undefined ? { description: input.description } : {}),
                mode: 'block',
                items,
                ...(input.signal !== undefined ? { signal: input.signal } : {}),
            }));
            if (answer.outcome !== 'allowed-once') {
                return { outcome: answer.outcome === 'timeout' ? 'timeout' : 'rejected', blocks: [], records, containsRule };
            }
            const allowed = answer.allowedIds !== undefined ? new Set(answer.allowedIds) : undefined;
            if (allowed !== undefined) {
                if (scopeTarget !== undefined && !allowed.has(scopeTarget)) {
                    return { outcome: 'rejected', blocks: [], records, containsRule };
                }
                if (allowed.size === 0)
                    return { outcome: 'rejected', blocks: [], records, containsRule };
            }
        }
        const now = Date.now();
        const createdBy = sessionId ?? 'panel';
        const written                = [];
        const write = (block                                                               )       => {
            const full              = {
                id: `blk-${now.toString(36)}-${written.length + 1}`,
                level,
                createdAt: now,
                createdBy,
                ...(input.reason !== undefined && input.reason.trim() !== '' ? { reason: input.reason.trim().slice(0, 500) } : {}),
                ...block,
            };
            const key = level === 'session' ? sessionId  : workspace;
            const list = this.blocks.add(level, key, full);
            const stored = list.find((item) => item.scope === full.scope
                && item.recordId === full.recordId
                && item.prefix === full.prefix) ?? full;
            written.push(stored);
        };
        if (scopeTarget !== undefined)
            write({ scope: scopeTarget });
        for (const record of records) {
            if (record.kind === '' && record.id === idTarget) {
                write({ prefix: record.id });
                continue;
            }
            write({
                recordId: record.id,
                ...(record.kind !== '' ? { recordKind: record.kind } : {}),
            });
        }
        this.markCapabilityChange('blocks:add');
        return { outcome: 'blocked', blocks: written, records, containsRule };
    }
            scopeHasRule(scope        )          {
        try {
            const store = this.store.peek(this.canonicalScope(scope));
            if (store === undefined)
                return false;
            for (const record of store.records.values()) {
                if (record.kind === 'rule')
                    return true;
            }
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        return false;
    }
            scopeBlockSummary(scope        )         {
        const meta = this.meta.get(scope);
        const description = typeof meta?.description === 'string' && meta.description.trim() !== ''
            ? meta.description.trim()
            : defaultScopeDescription(scope);
        let count = 0;
        let rules = 0;
        try {
            const store = this.store.peek(this.canonicalScope(scope));
            if (store !== undefined) {
                for (const record of store.records.values()) {
                    count += 1;
                    if (record.kind === 'rule')
                        rules += 1;
                }
            }
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        const parts = [`作用域 ${scope}`];
        if (description !== '')
            parts.push(description);
        if (count > 0)
            parts.push(`共 ${count} 条记忆${rules > 0 ? `（含 ${rules} 条规则）` : ''}`);
        parts.push('屏蔽后本会话检索 / 注入 / 目录都不再包含它，随时可以解除。');
        return parts.join('｜');
    }
            blockRecordSummary(id        )         {
        for (const record of this.getByIds([id])) {
            const content = record.content.length > 240 ? `${record.content.slice(0, 240)}…` : record.content;
            return `${record.id.slice(0, 8)}｜${record.kind}｜${record.scope}｜${content}`;
        }
        return `${id}（暂时读不到正文；屏蔽会在它出现后生效）`;
    }
    async requestScopeGrants(agent         , input   
                                 
                          
                                                    
           
                        
                             
                             
     )                                   {
        const sessionId = this.rawSessionIdOf(agent);
        const results                                = [];
        const describe = (request   
                                                    
         )                    => [...new Set(request.permissions.filter((item)                          => item === 'read' || item === 'write'))];
        if (sessionId === undefined) {
            for (const request of input.requests) {
                const scope = this.canonicalScope(request.scope);
                for (const permission of describe(request))
                    results.push({ scope, permission, status: 'unavailable' });
            }
            return { results, outcome: 'unavailable', grants: [] };
        }
        const pending         
                       
                               
                                        
           = [];
        const seen = new Set        ();
        for (const request of input.requests) {
            const scope = this.canonicalScope(request.scope);
            for (const permission of describe(request)) {
                const key = `${scope}\0${permission}`;
                if (seen.has(key))
                    continue;
                seen.add(key);
                const decision = this.authorize(agent, { scope, action: permission === 'read' ? 'read' : 'write' });
                if (decision.allowed) {
                    results.push({
                        scope,
                        permission,
                        status: decision.source === 'grant' ? 'already-granted' : 'already-allowed',
                    });
                    continue;
                }
                if (!decision.requestable) {
                    results.push({ scope, permission, status: 'not-requestable', ...(decision.reason !== undefined ? { reason: decision.reason } : {}) });
                    continue;
                }
                pending.push({ id: `grant:${scope}:${permission}`, scope, permission });
            }
        }
        if (pending.length === 0)
            return { results, grants: [] };
        const reason = typeof input.reason === 'string' ? input.reason.replace(/\s+/g, ' ').trim().slice(0, 500) : '';
        const answer = await this.requestOutOfScope(agent, {
            tool: 'memory_scopes',
            action: 'read',
            query: reason === '' ? [...new Set(pending.map((item) => item.scope))].join(' ') : reason,
            ...(input.description !== undefined ? { description: input.description } : {}),
            mode: 'grant',
            items: pending.map((item) => ({
                id: item.id,
                scope: item.scope,
                kind: 'grant',
                content: item.permission === 'read' ? '只读访问' : '写入 / 删除',
                tags: [],
                importance: 0,
                updatedAt: Date.now(),
                reason: 'scope'         ,
                grantPermission: item.permission,
            })),
            ...(input.signal !== undefined ? { signal: input.signal } : {}),
        });
        if (answer.outcome !== 'allowed-once') {
            const status                          = answer.outcome === 'timeout' ? 'timeout' : answer.outcome === 'unavailable' ? 'approval-unavailable' : 'denied';
            for (const item of pending) {
                results.push({ scope: item.scope, permission: item.permission, status });
            }
            return { results, outcome: answer.outcome, grants: [] };
        }
        const approved = answer.allowedIds === undefined
            ? new Set(pending.map((item) => item.id))
            : new Set(answer.allowedIds);
        const granted               = [];
        for (const item of pending) {
            if (!approved.has(item.id)) {
                results.push({ scope: item.scope, permission: item.permission, status: 'denied' });
                continue;
            }
            const meta = this.meta.get(item.scope);
            const grant = this.grants.add(sessionId, {
                scope: item.scope,
                permissions: [item.permission],
                grantedBy: 'user',
                ...(meta !== undefined ? { scopeGeneration: meta.generation } : {}),
            });
            granted.push(grant);
            this.recordPermissionNotice(sessionId, {
                event: 'granted',
                scope: item.scope,
                permissions: [item.permission],
                by: 'agent',
            });
            this.approvalAudit.append({
                at: Date.now(),
                event: 'granted',
                id: grant.id,
                sessionId,
                tool: 'memory_scopes',
                action: 'grant',
                mode: 'grant',
                scopes: [item.scope],
                permissions: [item.permission],
                outcome: 'granted',
            });
            results.push({ scope: item.scope, permission: item.permission, status: 'granted' });
        }
        return { results, outcome: 'allowed-once', grants: granted };
    }
    grantList(agent         )               {
        return this.validGrants(agent);
    }
    sessionGrants(sessionId        )               {
        if (typeof sessionId !== 'string' || sessionId.trim() === '')
            return [];
        const agentLike = { session: { header: { id: sessionId.trim() } } };
        try {
            return this.validGrants(agentLike);
        }
        catch {
            return [];
        }
    }
    takePermissionNotice(agent         )                                   {
        let id = this.rawSessionIdOf(agent) ?? '';
        const seen = new Set        ();
        while (id !== '' && !seen.has(id)) {
            seen.add(id);
            const found = this.permissionNotices.get(id);
            if (found !== undefined) {
                this.permissionNotices.delete(id);
                let grants               = [];
                try {
                    grants = this.validGrants(agent);
                }
                catch {
                    grants = [];
                }
                return { changes: [...found.changes], grants };
            }
            let parent                    ;
            try {
                const session = this.sessionLookup?.(id)     
                              
                                                
                      
                             ;
                parent = typeof session?.header?.parentSession === 'string' && session.header.parentSession !== ''
                    ? session.header.parentSession
                    : undefined;
            }
            catch {
                parent = undefined;
            }
            id = parent ?? '';
        }
        return undefined;
    }
            recordPermissionNotice(sessionId        , change                        )       {
        if (typeof sessionId !== 'string' || sessionId === '')
            return;
        const existing = this.permissionNotices.get(sessionId);
        if (existing === undefined) {
            this.permissionNotices.set(sessionId, { at: Date.now(), changes: [change] });
            return;
        }
        existing.changes.push(change);
        existing.at = Date.now();
    }
    revokeGrant(sessionId        , id        )          {
        if (typeof sessionId !== 'string' || sessionId === '')
            return false;
        const before = this.grants.list(sessionId).find((grant) => grant.id === id);
        if (before === undefined)
            return false;
        const ok = this.grants.revoke(sessionId, id);
        if (ok) {
            this.approvalAudit.append({
                at: Date.now(),
                event: 'revoked',
                id,
                sessionId,
                tool: 'memory_scopes',
                action: 'revoke',
                mode: 'grant',
                scopes: [before.scope],
                permissions: before.permissions,
                outcome: 'revoked',
            });
            this.recordPermissionNotice(sessionId, {
                event: 'revoked',
                scope: before.scope,
                permissions: [...before.permissions],
                by: 'user',
            });
        }
        return ok;
    }
    approvalAuditList(limit = 200)                       {
        return this.approvalAudit.list(limit);
    }
    resolveReadScopes(agent         )                {
        const explicit = this.visibleScopes(agent);
        if (explicit !== undefined)
            return explicit;
        return this.defaultReadScopes(agent);
    }
            assertOperable(agent         , scope             )       {
        const decision = this.authorize(agent, { scope, action: 'write' });
        if (decision.allowed)
            return;
        switch (decision.reason) {
            case 'SCOPE_ARCHIVED':
                throw memoryError('SCOPE_ARCHIVED', `作用域 ${scope} 已归档：作用域与记忆被冻结，恢复后即可继续读写。会话作用域恢复会话即复原；项目作用域在面板里解除归档即复原。`);
            case 'WRITE_DISABLED':
                throw memoryError('SCOPE_READ_ONLY', `作用域 ${scope} 在本会话记忆范围里被标记为「不可写」（可读/可写按钮），本次写入/删除没有执行。如需写入，请让用户打开该作用域的「可写」状态。`);
            case 'SCOPE_DISABLED':
                throw memoryError('SCOPE_DISABLED', `作用域 ${scope} 已被配置关闭，本次写入/删除没有执行。`);
            case 'ABSOLUTE_ISOLATION':
                throw memoryError('SCOPE_NOT_WRITABLE', `作用域 ${scope} 不在本会话可见范围内（限制等级：绝对限制），本次写入/删除没有执行。如需写入，请让用户调整「记忆范围」后重试。`);
            default:
                throw memoryError('VISIBILITY_APPROVAL_REQUIRED', `作用域 ${scope} 不在本会话的可操作范围内,需要用户审批`);
        }
    }
            arbiterNeighbors(scope             )                    {
        const store = this.store.peek(scope);
        if (store === undefined)
            return [];
        const now = Date.now();
        const neighbors                    = [];
        for (const record of store.records.values()) {
            if (!isRecordVisible(record, { now }))
                continue;
            if (isHierarchySummary(record))
                continue;
            neighbors.push({
                id: record.id,
                content: record.content,
                kind: record.kind,
                importance: record.importance,
            });
        }
        return neighbors;
    }
    async save(input                 )                        {
        const saveAgent = (input                       
                            
         ).agent;
        const requestedScope = input.scope ?? this.resolveWriteScope(saveAgent);
        const scope = this.canonicalScope(requestedScope);
        this.assertScopeAllowed(scope);
        if (saveAgent !== undefined && (input     
                                         
         ).visibilityApproved !== true) {
            this.assertOperable(saveAgent, scope);
        }
        const requestedName = (input                       
                           
         ).name;
        if (requestedName !== undefined && requestedName !== null && String(requestedName).trim() !== '') {
            if (!scope.startsWith('project:')) {
                throw memoryError('SCOPE_NAME_UNSUPPORTED', '只有项目作用域支持重命名(需要 path 或 project:<路径>)');
            }
            this.names.claim(scope, String(requestedName));
        }
        this.assertCustomScopeBudget(scope);
        if (saveAgent !== undefined && this.isScopeBlocked(saveAgent, scope)) {
            throw memoryError('SCOPE_BLOCKED', `作用域 ${scope} 当前被屏蔽（检索与注入里看不到它），本次写入没有执行。如确需写入，请先解除屏蔽（面板「记录 → 作用域」里可以一键解除）。`);
        }
        let content = input.content?.trim();
        if (!content)
            throw memoryError('CONTENT_EMPTY', 'content must be a non-empty string');
        if (content.length > this.cfg.maxRecordChars) {
            throw memoryError('CONTENT_TOO_LONG', `content exceeds ${this.cfg.maxRecordChars} chars`);
        }
        if (input.supersedes) {
            this.discoverScopes();
            if (!this.findById(input.supersedes)) {
                throw memoryError('SUPERSEDES_UNKNOWN', `supersedes target ${input.supersedes} not found in any scope`);
            }
        }
        const timing = input                       
                            
                                
         ;
        const explicitExpiresAt = typeof timing.expiresAt === 'number' && Number.isFinite(timing.expiresAt)
            ? timing.expiresAt
            : undefined;
        const explicitTtl = typeof timing.ttlMs === 'number' && Number.isFinite(timing.ttlMs) && timing.ttlMs > 0
            ? timing.ttlMs
            : undefined;
        const stateTtl = input.kind === 'state' ? this.injectSettings().state.ttlMs : undefined;
        const expiresAt = explicitExpiresAt
            ?? (explicitTtl !== undefined ? Date.now() + explicitTtl
                : stateTtl !== undefined ? Date.now() + stateTtl : undefined);
        let saveInput = expiresAt !== undefined ? { ...input, expiredAt: expiresAt } : input;
        const scanField = (text        , field        )         => {
            if (!this.cfg.secrets.enabled)
                return text;
            const findings = scanSecrets(text);
            if (findings.length === 0)
                return text;
            const kinds = [...new Set(findings.map((f) => f.kind))].join(', ');
            if (this.cfg.secrets.mode === 'refuse') {
                throw memoryError('SECRET_DETECTED', `${field} matches credential denylist: ${kinds}`);
            }
            return redactSecrets(text);
        };
        content = scanField(content, 'content');
        const safeTags = Array.isArray(input.tags) ? input.tags.map((tag) => scanField(String(tag), 'tags')) : undefined;
        const initInput = input                       
                                       
                                
         ;
        const description = scanField(normalizeScopeDescription(initInput.scopeDescription), 'scopeDescription');
        const ruleText = typeof initInput.scopeRule === 'string' ? scanField(initInput.scopeRule.trim(), 'scopeRule') : '';
        const metaBefore = this.meta.get(scope);
        const newCustom = isCustomScope(scope) && this.store.peek(scope) === undefined && metaBefore === undefined;
        const pendingInit = metaBefore?.status === 'pending';
        const effectiveDescription = description !== '' ? description : (metaBefore?.description ?? '');
        const agentWrite = saveAgent !== undefined;
        const piiKinds = this.cfg.security.encryptPii
            ? (scanMemoryContent(content, { source: { origin: agentWrite ? 'agent' : 'user' } }).pii ?? [])
            : [];
        const tagsWithPii = piiKinds.length > 0
            ? [...new Set([...(safeTags ?? (Array.isArray(input.tags) ? input.tags.map(String) : [])), 'pii'])]
            : safeTags;
        if ((newCustom || pendingInit) && agentWrite && effectiveDescription === '') {
            throw memoryError('SCOPE_DESCRIPTION_REQUIRED', `新建自定义作用域 ${scope} 必须提供 scopeDescription（一句话说明这个作用域用来做什么）。`);
        }
        if (effectiveDescription.length > MAX_SCOPE_DESCRIPTION_CHARS) {
            throw memoryError('SCOPE_DESCRIPTION_TOO_LONG', `作用域用途最多 ${MAX_SCOPE_DESCRIPTION_CHARS} 字`);
        }
        if (ruleText !== '' && ruleText.length > this.cfg.maxRecordChars) {
            throw memoryError('SCOPE_RULE_TOO_LONG', `scopeRule 超过 ${this.cfg.maxRecordChars} 字`);
        }
        const createdBy = agentWrite ? (this.rawSessionIdOf(saveAgent) ?? 'agent') : 'user';
        const carryInitial = (input                       
                              
         ).initial === true;
        const initialized = (newCustom || pendingInit) && effectiveDescription !== '';
        if (initialized) {
            this.meta.put(scope, { description: effectiveDescription, createdBy, status: 'pending' });
        }
        else if (description !== '' && (metaBefore === undefined || description !== metaBefore.description)) {
            this.meta.put(scope, { description, createdBy: metaBefore?.createdBy ?? createdBy, status: 'ready' });
        }
        const hookSettings = this.hookSettings();
        const draft = {
            scope,
            kind: String(input.kind ?? 'note'),
            content,
            tags: tagsWithPii ?? (Array.isArray(input.tags) ? input.tags.map(String) : []),
            importance: typeof input.importance === 'number' ? input.importance : 0.8,
        };
        if (hookSettings.enabled) {
            const outcomes = this.runHooks('before-save', {
                memory: {
                    ...draft,
                    ...(input.supersedes !== undefined ? { supersedes: input.supersedes } : {}),
                    ...(input.expiredAt !== undefined ? { expiresAt: input.expiredAt } : {}),
                },
                ...(typeof (input     
                                       
                 ).hookTool === 'string'
                    ? { tool: (input     
                                              
                         ).hookTool           }
                    : {}),
                ...(saveAgent !== undefined && this.rawSessionIdOf(saveAgent) !== undefined
                    ? { sessionId: this.rawSessionIdOf(saveAgent)           }
                    : {}),
            });
            const veto = outcomes.find((outcome) => outcome.error === undefined && !outcome.ok);
            if (veto !== undefined) {
                const why = veto.message !== undefined && veto.message !== '' ? veto.message : '内容不符合规则记忆的要求';
                const ruleId = veto.hook.ruleId;
                const ruleLine = ruleId !== undefined && ruleId !== ''
                    ? `\n关联规则记忆：${ruleId}（用 memory_get("${ruleId.slice(0, 8)}") 取全文，按规则改好后重试）。`
                    : '';
                throw memoryError('HOOK_REJECTED', `记忆未保存：钩子「${veto.hook.name}」判定不符合要求 —— ${why}${ruleLine}\n`
                    + '按提示改好 content 后重新调用 memory_save（这不是权限问题，不需要审批）。');
            }
        }
        const reflectionRaw = (input                       
                                 
         ).reflection;
        if (reflectionRaw !== undefined) {
            saveInput = { ...saveInput, reflection: parseReflectionField(reflectionRaw) };
        }
        if ((saveInput.reflection     
                             
                     )?.status === 'candidate')
            saveInput = { ...saveInput, candidate: true };
        const profileRaw = (input                       
                              
         ).profile;
        if (profileRaw !== undefined) {
            saveInput = { ...saveInput, profile: parseProfileField(profileRaw) };
        }
        if (this.cfg.cognitive.arbiterEnabled && !isHierarchySummary(saveInput)) {
            try {
                const decision = decideWrite({
                    content,
                    kind: String(input.kind ?? 'note'),
                    neighbors: this.arbiterNeighbors(scope),
                    ...(input.supersedes !== undefined ? { supersedes: input.supersedes } : {}),
                    noopThreshold: this.cfg.cognitive.arbiterNoopThreshold,
                    updateThreshold: this.cfg.cognitive.arbiterUpdateThreshold,
                    noveltyFloor: this.cfg.cognitive.arbiterNoveltyFloor,
                    sameKindOnly: this.cfg.cognitive.arbiterSameKindOnly,
                    maxCandidates: this.cfg.cognitive.arbiterMaxCandidates,
                });
                if (!this.cfg.cognitive.arbiterShadow) {
                    if (decision.action === 'NOOP' && decision.targetId !== undefined) {
                        const existing = this.findById(decision.targetId);
                        if (existing !== undefined) {
                            if (Array.isArray(input.tags) && input.tags.length > 0) {
                                const target = this.store.scope(existing.scope).records.get(existing.id);
                                if (target !== undefined) {
                                    target.tags = [...new Set([...(Array.isArray(target.tags) ? target.tags.map(String) : []), ...input.tags.map(String)])];
                                    this.store.scheduleFlush();
                                }
                            }
                            this.events.saved({ scope: existing.scope, id: existing.id, kind: existing.kind, chars: existing.content.length, deduped: true });
                            return existing;
                        }
                    }
                    if (decision.action === 'UPDATE' && decision.targetId !== undefined && saveInput.supersedes === undefined) {
                        saveInput = { ...saveInput, supersedes: decision.targetId };
                    }
                }
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        }
        let crossScopeDuplicateOf                    ;
        if (input.supersedes === undefined) {
            const crossHits = this.store
                .findByContent(content, { kind: String(input.kind ?? 'note'), excludeScope: scope })
                .filter((hit) => isRecordVisible(hit.record, { now: Date.now() }));
            if (crossHits.length > 0) {
                const globalHit = crossHits.find((hit) => hit.scope === 'global');
                if (globalHit !== undefined && scope !== 'global' && !scope.startsWith('session:')) {
                    this.events.saved({
                        scope: globalHit.record.scope,
                        id: globalHit.record.id,
                        kind: globalHit.record.kind,
                        chars: globalHit.record.content.length,
                        deduped: true,
                        crossScope: true,
                    });
                    return globalHit.record;
                }
                crossScopeDuplicateOf = crossHits[0] .record.id;
            }
        }
        if (crossScopeDuplicateOf !== undefined) {
            saveInput = { ...saveInput, duplicateOf: crossScopeDuplicateOf };
        }
        const rawAttachments = (input                       
                                  
         ).attachments;
        const attachments = rawAttachments !== undefined ? this.persistAttachments(rawAttachments) : undefined;
        let record              ;
        let deduped = false;
        try {
            const saved = this.store.save({
                ...saveInput,
                scope,
                content,
                ...(tagsWithPii !== undefined ? { tags: tagsWithPii } : {}),
                ...(attachments !== undefined && attachments.length > 0 ? { attachments } : {}),
                ...initialStrength(content, String(input.kind ?? 'fact')),
                ...explicitStrengthFields(saveInput),
                ...(initialized || carryInitial ? { initial: true } : {}),
            }, { importance: input.source?.origin === 'auto' ? 0.4 : 0.8, source: { origin: 'explicit' } });
            record = saved.record;
            deduped = saved.deduped;
            if (typeof (input     
                                    
             ).episodeId === 'string' || typeof (input     
                                  
             ).eventAt === 'number' || Array.isArray((input     
                                 
             ).causes) || typeof (input     
                                    
             ).validFrom === 'number' || typeof (input     
                                     
             ).validUntil === 'number')
                this.structuredGraphSeen = true;
            Object.defineProperty(record, 'deduped', { value: saved.deduped, enumerable: false, configurable: true });
            this.ledger.append('save', record.id, record.scope);
            if (initialized && ruleText !== '') {
                const ruleSaved = this.store.save({ ...saveInput, scope, kind: 'rule', content: ruleText, tags: ['scope-init'], initial: true }, { importance: 0.8, source: { origin: 'explicit' } });
                await this.embedRecord(ruleSaved.record).catch(() => { });
            }
            if (initialized) {
                this.meta.put(scope, { description: effectiveDescription, createdBy: metaBefore?.createdBy ?? createdBy, status: 'ready' });
            }
            try {
                const guard = scanMemoryContent(content, { source: { origin: agentWrite ? 'agent' : 'user' } });
                if (guard.quarantined) {
                    quarantineRecord(this.store, record.id, guard.reasons);
                    this.store.scheduleFlush();
                }
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        }
        catch (error) {
            throw error;
        }
        this.events.saved({ scope, id: record.id, kind: record.kind, chars: record.content.length, deduped, ...(crossScopeDuplicateOf !== undefined ? { crossScope: true } : {}) });
        await this.embedRecord(record).catch(() => { });
        this.store.scheduleFlush();
        if (hookSettings.enabled) {
            try {
                this.runHooks('after-save', {
                    memory: {
                        id: record.id,
                        scope: record.scope,
                        kind: record.kind,
                        content: record.content,
                        tags: Array.isArray(record.tags) ? record.tags.map(String) : [],
                        importance: record.importance,
                        ...(record.triggers !== undefined ? { triggers: record.triggers } : {}),
                        createdAt: record.createdAt,
                        updatedAt: record.updatedAt,
                        ...(record.expiredAt !== undefined ? { expiresAt: record.expiredAt } : {}),
                        ...(record.supersedes !== undefined ? { supersedes: record.supersedes } : {}),
                        ...(record.initial === true ? { initial: true } : {}),
                    },
                });
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        }
        return record;
    }
            async embedRecord(record              )                {
        if (!this.cfg.vector.enabled || !this.cfg.vector.configured)
            return;
        const s = this.store.scope(record.scope);
        const text = `${this.cfg.vector.documentPrefix ?? ''}${record.content}`;
        const generation = this.vectorIdentityGeneration;
        const cached = this.embedCache?.getDocument(text) ?? null;
        if (cached !== null) {
            s.appendVector(record.id, cached);
            this.syncAnnIndex(record.scope, record.id, cached);
            this.applyCognition(record, cached);
            return;
        }
        const vec = await this.docEmbedQueue.add(text, this.cfg.vector.writeTimeoutMs).catch(() => null);
        if (generation !== this.vectorIdentityGeneration) {
            s.embedPending.add(record.id);
            return;
        }
        if (vec) {
            const normalized = normalizeInPlace(vec);
            s.appendVector(record.id, normalized);
            this.syncAnnIndex(record.scope, record.id, normalized);
            this.embedCache?.putDocument(text, normalized);
            this.applyCognition(record, normalized);
        }
        else {
            s.embedPending.add(record.id);
        }
    }
            applyCognition(record              , vec              , retried = false)       {
        try {
            if (isHierarchySummary(record))
                return;
            const visibilityNow = Date.now();
            const conflictVisible = (candidate              )          => recordInvisibility(candidate, {
                includeDormant: true,
                includeQuarantined: true,
                includeCandidates: true,
                now: visibilityNow,
            }) === undefined;
            if (!conflictVisible(record))
                return;
            const hits = this.store.findSimilar(vec, {
                scope: record.scope,
                minScore: this.cfg.cognitive.conflictMinSimilarity,
                excludeIds: [record.id],
                limit: 10,
            }).filter((hit) => !isHierarchySummary(hit.record) && conflictVisible(hit.record)).slice(0, 3);
            if (hits.length === 0) {
                if (!retried && !isTombstonedRecord(record)) {
                    const timer = setTimeout(() => this.applyCognition(record, vec, true), 300);
                    if (typeof timer.unref === 'function')
                        timer.unref();
                }
                return;
            }
            const similar = hits.find((hit) => hit.similarity >= this.cfg.cognitive.mergeThreshold);
            const mergeSafe = similar !== undefined && !hasCriticalDetailConflict(record.content, similar.record.content);
            if (this.cfg.cognitive.mergeEnabled && mergeSafe && similar !== undefined) {
                const plan = planNearDuplicateMerge(record, similar.record, similar.similarity, {
                    threshold: this.cfg.cognitive.mergeThreshold,
                });
                if (plan?.record !== undefined) {
                    this.store.scope(record.scope).insert(plan.record);
                    this.store.scheduleFlush();
                    return;
                }
            }
            if (this.cfg.cognitive.conflictEnabled) {
                let fallback   
                                         
                                                   
                                       
                             ;
                let detailConflict   
                                         
                                                   
                                       
                             ;
                for (const hit of hits) {
                    const signals = alignedDetailConflict(record.content, hit.record.content);
                    if (!signals.conflicted)
                        continue;
                    if (signals.numeric || signals.path) {
                        detailConflict = { record: hit.record, signals, similarity: hit.similarity };
                        break;
                    }
                    fallback ??= { record: hit.record, signals, similarity: hit.similarity };
                }
                detailConflict ??= fallback;
                if (detailConflict !== undefined) {
                    const contradiction = assessContradiction(record.content, detailConflict.record.content, {
                        similarity: detailConflict.similarity,
                    });
                    const decisive = detailConflict.signals.numeric || detailConflict.signals.path;
                    const autoAdjudicate = this.injectSettings().autoAdjudicate;
                    let ruleDecision                              ;
                    if (decisive || autoAdjudicate.conflicts) {
                        try {
                            const resolveOptions = this.conflictResolveOptions();
                            const decision = resolveConflict({
                                newer: record,
                                older: detailConflict.record,
                                evidence: {
                                    similarity: detailConflict.similarity,
                                    contradiction: contradiction.confidence,
                                    supportNewer: Math.max(0, (Array.isArray(record.consolidatedFrom) ? record.consolidatedFrom.length : 1) - 1),
                                    supportOlder: Math.max(0, (Array.isArray(detailConflict.record.consolidatedFrom) ? detailConflict.record.consolidatedFrom.length : 1) - 1),
                                },
                                options: resolveOptions,
                            });
                            ruleDecision = decision;
                            if (decision.action === 'invalidate-old' || decision.action === 'merge') {
                                const confident = decision.confidence >= autoAdjudicate.minConfidence;
                                if (decisive || !autoAdjudicate.conflicts || confident) {
                                    const applied = applyConflictResolution(this.store, decision);
                                    if (applied.applied) {
                                        this.store.scheduleFlush();
                                        return;
                                    }
                                }
                            }
                        }
                        catch (error) { noteError("source/memory-local/src/index.ts", error); }
                        if (autoAdjudicate.conflicts) {
                            clearConflict(record);
                            this.store.scheduleFlush();
                            if (autoAdjudicate.llmArbitration && this.llmInvoke !== null && ruleDecision !== undefined
                                && (ruleDecision.action === 'keep-both' || ruleDecision.confidence < autoAdjudicate.minConfidence))
                                void this.arbitrateConflictWithLlm(record, detailConflict.record, ruleDecision);
                            return;
                        }
                    }
                    applyConflictMarker(this.store, record.id, {
                        conflicted: true,
                        findings: [{ id: detailConflict.record.id, similarity: detailConflict.similarity }],
                        marker: {
                            conflictWith: [detailConflict.record.id],
                            conflictConfidence: Math.max(detailConflict.similarity, contradiction.confidence),
                        },
                        severity: contradiction.level,
                    });
                    this.store.scheduleFlush();
                }
            }
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
    }
    async backfillEmbeddings()                  {
        if (!this.cfg.vector.enabled || !this.cfg.vector.configured)
            return 0;
        if (!this.embed.isHealthy)
            return 0;
        let done = 0;
        const generation = this.vectorIdentityGeneration;
        for (const s of this.store.allScopes()) {
            if (s.embedPending.size === 0)
                continue;
            const texts           = [];
            const valid           = [];
            let chars = 0;
            for (const id of s.embedPending) {
                if (valid.length >= this.cfg.vector.backfillBatchSize)
                    break;
                const t = s.records.get(id)?.content;
                if (!t)
                    continue;
                if (valid.length > 0 && chars + t.length > this.cfg.vector.backfillMaxChars)
                    break;
                texts.push(`${this.cfg.vector.documentPrefix ?? ''}${t}`);
                valid.push(id);
                chars += t.length;
            }
            if (texts.length === 0)
                continue;
            const vecs                                    = await this.withDocEmbedSlot(() => (this.embed.embedBatch !== undefined
                ? this.embed.embedBatch(texts, undefined, { timeoutMs: this.cfg.vector.backfillTimeoutMs })
                : this.embed.embed(texts, undefined, { timeoutMs: this.cfg.vector.backfillTimeoutMs }))).catch(() => null);
            if (vecs === null)
                return done;
            if (generation !== this.vectorIdentityGeneration)
                return done;
            for (let i = 0; i < valid.length; i++) {
                const vector = vecs[i];
                if (s.records.has(valid[i] ) && vector) {
                    const normalized = normalizeInPlace(vector);
                    s.appendVector(valid[i] , normalized);
                    this.syncAnnIndex(s.scope, valid[i] , normalized);
                    this.embedCache?.putDocument(texts[i] , normalized);
                    s.embedPending.delete(valid[i] );
                    done++;
                }
            }
        }
        return done;
    }
    async reindexRecord(scope             , id        )                   {
        if (!this.cfg.vector.enabled || !this.cfg.vector.configured)
            return false;
        const s = this.store.peek(scope);
        const record = s?.records.get(id);
        if (!s || !record)
            return false;
        s.vectors.delete(id);
        s.vectorsDirty = true;
        s.embedPending.add(id);
        try {
            await this.embedRecord(record);
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        if (!s.vectors.has(id))
            return false;
        s.embedPending.delete(id);
        this.store.scheduleFlush();
        return true;
    }
    reindexAll()   
                      
                       
      {
        if (!this.cfg.vector.enabled || !this.cfg.vector.configured)
            return { total: 0, queued: this.pendingEmbedCount };
        this.discoverScopes();
        let total = 0;
        for (const s of this.store.allScopes()) {
            for (const id of s.records.keys()) {
                s.vectors.delete(id);
                s.embedPending.add(id);
                total += 1;
            }
            s.vectorsDirty = true;
        }
        this.store.scheduleFlush();
        void this.backfillAll({ throttleMs: 50 }).catch(() => { });
        return { total, queued: this.pendingEmbedCount };
    }
    async backfillAll(opts   
                             
                            
      = {})                  {
        const throttle = opts.throttleMs ?? 50;
        let done = 0;
        while (!opts.signal?.aborted) {
            const n = await this.backfillEmbeddings();
            done += n;
            if (n === 0)
                break;
            if (!this.embed.isHealthy)
                break;
            await new Promise((r) => setTimeout(r, throttle));
        }
        return done;
    }
    async search(query             )                       {
        const hits = await this.searchCore(query);
        const internal = query                   
                              
                                 
         ;
        if (internal.rewrite === false)
            return hits;
        if (!this.cfg.llm.enabled || !(this.cfg.llm.queryRewrite ?? true) || this.llmInvoke === null)
            return hits;
        const floor = this.cfg.llm.queryRewriteFloor ?? 0.35;
        if (hits.length > 0 && (hits[0]?.score ?? 0) >= floor)
            return hits;
        const text = typeof query.text === 'string' ? query.text.trim() : '';
        if (text.length < 2)
            return hits;
        const variants = await this.rewriteQuery(text, internal.signal);
        if (variants.length === 0)
            return hits;
        let merged = hits;
        for (const variant of variants) {
            try {
                const extra = await this.searchCore({
                    ...query,
                    text: variant,
                    touch: false,
                    explain: false,
                    diagnostics: undefined,
                    rewrite: false,
                }               );
                merged = this.mergeRewriteHits(merged, extra);
            }
            catch (error) { noteError('source/memory-local/src/index.ts:query-rewrite', error); }
        }
        return merged;
    }
            async rewriteQuery(text        , signal              )                    {
        const invoke = this.llmInvoke;
        if (invoke === null)
            return [];
        if (!this.rewriteBudget.trySpend(80))
            return [];
        const timeout = AbortSignal.timeout(Math.max(800, this.cfg.llm.timeoutMs * 2));
        const bounded = signal === undefined ? timeout : AbortSignal.any([signal, timeout]);
        const prompt = [
            `原始查询：${text.slice(0, 300)}`,
            '把它改写成 1~2 条更适合记忆检索的短查询：保留专有名词、数字、路径，补上可能的同义说法或关键词，每条不超过 40 字。',
            '只输出 JSON：{"queries":["查询1","查询2"]}',
        ].join('\n');
        try {
            const raw = await invoke({ system: '你是记忆检索查询改写器，只输出 JSON。', prompt, signal: bounded });
            const start = raw.indexOf('{');
            const end = raw.lastIndexOf('}');
            if (start < 0 || end <= start)
                return [];
            const parsed = JSON.parse(raw.slice(start, end + 1))     
                                  
             ;
            const list = Array.isArray(parsed.queries) ? parsed.queries : [];
            const seen = new Set        ([text]);
            const out           = [];
            for (const item of list) {
                if (typeof item !== 'string')
                    continue;
                const value = item.trim().slice(0, 120);
                if (value.length < 2 || seen.has(value))
                    continue;
                seen.add(value);
                out.push(value);
                if (out.length >= 2)
                    break;
            }
            return out;
        }
        catch (error) {
            const name = (error                     )?.name;
            if (name !== 'AbortError' && name !== 'TimeoutError')
                noteError('source/memory-local/src/index.ts:query-rewrite', error);
            return [];
        }
    }
            mergeRewriteHits(original             , extra             )              {
        if (extra.length === 0)
            return original;
        const byId = new Map                   ();
        const scores = new Map                ();
        for (const hit of original) {
            byId.set(hit.record.id, hit);
            scores.set(hit.record.id, hit.score);
        }
        for (const hit of extra) {
            const id = hit.record.id;
            if (scores.has(id)) {
                scores.set(id, Math.min(1, Math.max(scores.get(id) ?? 0, hit.score * 0.95) + 0.05));
                continue;
            }
            byId.set(id, hit);
            scores.set(id, hit.score * 0.95);
        }
        return [...byId.values()]
            .map((hit) => ({ ...hit, score: Math.round((scores.get(hit.record.id) ?? hit.score) * 10000) / 10000 }))
            .sort((a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id));
    }
            async searchCore(query             )                       {
        const queryScopes = (query                   
                                   
         ).scopes;
        if (query.scope === undefined && queryScopes !== undefined && queryScopes.length === 0)
            return [];
        const topK = query.topK ?? this.cfg.topK;
        const recallN = query.recallN ?? this.cfg.recallN;
        const asOfRaw = (query                   
                           
         ).asOf;
        const asOf = typeof asOfRaw === 'number' && Number.isFinite(asOfRaw) ? asOfRaw : undefined;
        if (asOf !== undefined)
            this.discoverScopes();
        const now = asOf ?? Date.now();
        const queryTokens = [...new Set(tokenize(query.text))];
        const analysis = analyzeQuery(query.text);
        const internal = query                   
                            
                             
                                        
                                     
                                     
                                        
                                                      
                            
                               
                              
                                            
                             
         ;
        const explainEnabled = internal.explain === true;
        const searchDiagnostics = internal.diagnostics;
        const searchStartedAt = performance.now();
        let belowFloorDropped = 0;
        const explicitSession = typeof internal.sessionId === 'string' && internal.sessionId !== '' ? internal.sessionId : undefined;
        const workingSetSession = asOf === undefined ? (explicitSession ?? this.rawSessionIdOf(internal.agent)) : undefined;
        const workingSetWeights = new Map                ();
        if (workingSetSession !== undefined) {
            const state = this.workingSets.get(workingSetSession);
            if (state !== undefined) {
                for (const id of state.ids) {
                    const activation = workingSetActivation(state.activatedAt?.[id] ?? state.updatedAt, now);
                    workingSetWeights.set(id, 1 + WORKING_SET_PRIMING_BOOST * activation);
                }
            }
        }
        const primingOf = (id        )         => workingSetWeights.get(id) ?? 1;
        const queryIsGenericOnly = isGenericOnlyQuery(queryTokens);
        let allowVector = !queryIsGenericOnly && internal.vector !== false && this.cfg.vector.enabled && this.cfg.vector.configured;
        const includeSuperseded = internal.includeSuperseded === true;
        const includeExpired = internal.includeExpired === true;
        const includeDormant = internal.includeDormant === true || asOf !== undefined;
        const includeTombstoned = internal.includeTombstoned === true || asOf !== undefined;
        const shapingEnabled = internal.shaping !== false && !includeExpired;
        const kindFilter = internal.kinds === undefined
            ? undefined
            : (scope        , kind        )          => {
                const allowed = internal.kinds [this.canonicalScope(scope)];
                return allowed === undefined || allowed.length === 0 || allowed.includes(kind);
            };
        const blockedFilter = this.blockFilter({
            ...(internal.agent !== undefined ? { agent: internal.agent } : {}),
            ...(internal.sessionId !== undefined ? { sessionId: internal.sessionId } : {}),
            ...(queryScopes !== undefined ? { scopes: queryScopes } : query.scope !== undefined ? { scopes: [query.scope] } : {}),
        });
        const wanted                = (query.scope
            ? [query.scope]
            : (queryScopes ?? []).length > 0
                ? queryScopes 
                : [this.defaultProjectScope, 'global']).map((scope) => this.canonicalScope(scope));
        const stores   
                              
                               
                              
            = [];
        const seen = new Set             ();
        const archivedScopes = this.archivedScopeKeys();
        for (const scope of wanted) {
            if (seen.has(scope))
                continue;
            seen.add(scope);
            if (archivedScopes.has(scope))
                continue;
            const store = this.store.peek(scope);
            if (!store)
                continue;
            stores.push({ store, scope, isGlobal: scope === 'global' });
        }
        const retired = new Set        (asOf === undefined ? this.supersededIds() : this.supersededIdsAt(asOf));
                     
                                 
                                
                              
                                         
                              
                              
                              
                                
                                    
          
        const candidates = new Map              ();
        for (const { store, isGlobal } of stores) {
            const lexHits = store.lex.search(queryTokens, Math.max(recallN * 6, 200));
            for (const lexHit of lexHits) {
                const rec = store.records.get(lexHit.id);
                if (rec === undefined)
                    continue;
                if (!includeExpired && rec.expiredAt && rec.expiredAt < now)
                    continue;
                if (!includeSuperseded && retired.has(rec.id))
                    continue;
                if (!isRecordVisible(rec, { includeDormant, includeTombstoned, includeExpired, now }))
                    continue;
                if (kindFilter !== undefined && !kindFilter(rec.scope, rec.kind))
                    continue;
                if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                    continue;
                const lex = store.lex.lexicalRatio(rec.id, queryTokens);
                if (lex <= 0)
                    continue;
                const floor = adaptiveScopeThreshold(query.text, rec.scope, {
                    globalThreshold: this.cfg.globalThreshold,
                    projectThreshold: this.cfg.projectThreshold,
                });
                if (!store.lex.hasContentHit(rec.id, queryTokens))
                    continue;
                const queryLength = Math.max(1, queryTokens.length);
                const lengthScale = Math.min(1, Math.max(0.5, Math.sqrt(8 / queryLength)));
                const effective = floor * lengthScale;
                const boost = entityBoost(rec.content, analysis.entities);
                if (lex < effective && boost === 1)
                    continue;
                const calibrated = calibrateScore(lex, rec.scope);
                const boosted = calibrated * boost * intentBoost(rec.kind, analysis.kindsPreferred);
                candidates.set(rec.id, { record: rec, recallScore: boosted, lexScore: calibrated, lexRatio: lex, isGlobal, vector: store.vectors.get(rec.id) ?? null });
            }
        }
        const fastLexical = [...candidates.values()].filter((c) => typeof c.lexRatio === 'number');
        const fastTop = fastLexical.reduce((best, c) => Math.max(best, c.lexRatio ?? 0), 0);
        const dualProcessThreshold = this.cfg.dualProcess.enabled
            ? this.effectiveDualProcessMinCoverage(now)
            : this.cfg.dualProcess.minCoverage;
        const dualFast = shapingEnabled && this.cfg.dualProcess.enabled
            && asOf === undefined
            && this.cfg.vector.enabled && this.cfg.vector.configured
            && fastLexical.length >= this.cfg.dualProcess.minCandidates
            && fastTop >= dualProcessThreshold;
        if (dualFast)
            allowVector = false;
        const warmElapsed = this.embedServerWarmSince === null ? 0 : Date.now() - this.embedServerWarmSince;
        const vectorWarming = this.cfg.vector.enabled && this.cfg.vector.configured && this.cfg.vector.spawnConfigured
            && this.embedServer !== null && !this.embedServerReady && !this.embedServer.unavailable
            && warmElapsed < WARMING_MAX_MS;
        if (vectorWarming && !this.warmSkipLogged) {
            this.warmSkipLogged = true;
            console.warn('[dsh-memory-local] 嵌入模型加载中：本轮语义召回先跳过，就绪后自动恢复（避免启动期超时刷屏）');
        }
        const queryText = `${this.cfg.vector.queryPrefix ?? ''}${query.text}`;
        const cachedQuery = allowVector && !vectorWarming ? (this.embedCache?.getQuery(queryText) ?? null) : null;
        let qvec                        = cachedQuery !== null ? [cachedQuery] : null;
        const embedQuerySerially = async (timeoutMs        )                                 => {
            const next = this.queryEmbedChain.then(() => this.embed.embed([queryText], query.signal, { timeoutMs }).catch(() => null));
            this.queryEmbedChain = next.then(() => undefined, () => undefined);
            return next;
        };
        const firstQueryTimeout = warmElapsed < 30_000 ? Math.max(this.queryTimeoutMs, 4000) : this.queryTimeoutMs;
        if (allowVector && !vectorWarming && qvec === null) {
            qvec = await embedQuerySerially(firstQueryTimeout);
        }
        if (allowVector && !vectorWarming && qvec === null) {
            const bumped = Math.min(8000, Math.max(1500, this.queryTimeoutMs * 4));
            if (bumped > this.queryTimeoutMs) {
                const startedAt = Date.now();
                this.queryTimeoutMs = bumped;
                this.embed.markUp();
                qvec = await embedQuerySerially(bumped);
                if (qvec !== null) {
                    this.queryTimeoutMs = Math.min(8000, Math.max(bumped, (Date.now() - startedAt) * 3));
                }
            }
        }
        if (qvec?.[0] !== undefined && cachedQuery === null)
            this.embedCache?.putQuery(queryText, qvec[0]);
        if (qvec?.[0]) {
            const vectorScores = new Map                ();
            let needAnnRefresh = false;
            for (const { store } of stores) {
                const ann = this.cfg.vector.ann.enabled ? this.annIndexes.get(store.scope) : undefined;
                if (ann !== undefined && ann.size === store.vectors.size) {
                    const hits = ann.index.search(qvec[0] , Math.max(recallN * 2, topK), {
                        threshold: this.cfg.vector.minScore,
                        ...(this.cfg.vector.ann.efSearch !== undefined ? { efSearch: this.cfg.vector.ann.efSearch } : {}),
                    });
                    for (const hit of hits) {
                        if (!store.records.has(hit.id))
                            continue;
                        vectorScores.set(hit.id, hit.score);
                    }
                    continue;
                }
                if (this.cfg.vector.ann.enabled)
                    needAnnRefresh = true;
                for (const [id, vec] of store.vectors) {
                    if (!store.records.has(id))
                        continue;
                    const sim = cosine(qvec[0] , vec);
                    if (sim >= this.cfg.vector.minScore)
                        vectorScores.set(id, sim);
                }
            }
            if (needAnnRefresh)
                void this.maintainAnnIndexes();
            for (const [id, sim] of vectorScores) {
                if (!includeSuperseded && retired.has(id))
                    continue;
                const existing = candidates.get(id);
                if (existing) {
                    existing.vecScore = Math.max(existing.vecScore ?? 0, sim);
                    continue;
                }
                const rec = this.findById(id);
                if (!rec)
                    continue;
                if (!includeExpired && rec.expiredAt !== undefined && rec.expiredAt < now)
                    continue;
                if (!isRecordVisible(rec, { includeDormant, includeTombstoned, includeExpired, now }))
                    continue;
                if (kindFilter !== undefined && !kindFilter(rec.scope, rec.kind))
                    continue;
                if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                    continue;
                if (!(rec.scope === 'global' && sim < this.cfg.globalThreshold)) {
                    const store = stores.find((s) => s.scope === rec.scope)?.store;
                    candidates.set(id, { record: rec, recallScore: sim, vecScore: sim, isGlobal: rec.scope === 'global', vector: store?.vectors.get(id) ?? null });
                }
            }
        }
        if (this.cfg.expansion.enabled && qvec?.[0] !== undefined && candidates.size > 0) {
            const topDocs = [...candidates.values()]
                .filter((c) => c.vector !== null && c.vector !== undefined)
                .sort((a, b) => (b.vecScore ?? 0) - (a.vecScore ?? 0))
                .slice(0, 5)
                .map((c) => c.vector );
            const expanded = expandQuery(qvec[0], topDocs, { alpha: 1, beta: this.cfg.expansion.beta });
            if (expanded !== null) {
                for (const { store } of stores) {
                    for (const [id, vec] of store.vectors) {
                        if (!store.records.has(id))
                            continue;
                        const record = store.records.get(id) ;
                        if (!isRecordVisible(record, { includeDormant, includeTombstoned, includeExpired, now }))
                            continue;
                        const sim = cosine(expanded, vec);
                        if (sim < this.cfg.vector.minScore)
                            continue;
                        const existing = candidates.get(id);
                        if (existing)
                            existing.vecScore = Math.max(existing.vecScore ?? 0, sim);
                        else
                            candidates.set(id, { record, recallScore: sim, vecScore: sim, isGlobal: record.scope === 'global', vector: vec });
                    }
                }
            }
        }
        let routedWindowLabel                    ;
        if (asOf === undefined) {
            const routedWindow = parseTimeWindow(query.text, now);
            if (routedWindow !== undefined) {
                const inWindow = new Map              ();
                for (const [id, cand] of candidates) {
                    const eventAt = (cand.record                    
                                          
                     ).eventAt;
                    const ts = typeof eventAt === 'number' && Number.isFinite(eventAt) ? eventAt : (cand.record.createdAt ?? 0);
                    if (ts >= routedWindow.from && ts < routedWindow.to)
                        inWindow.set(id, cand);
                }
                if (inWindow.size > 0) {
                    candidates.clear();
                    for (const [id, cand] of inWindow)
                        candidates.set(id, cand);
                    routedWindowLabel = routedWindow.label;
                }
            }
        }
        const profile = queryProfile(query.text);
        const hybrid = hybridWeights(profile);
        for (const cand of candidates.values()) {
            const lex = cand.lexScore;
            const vec = cand.vecScore;
            if (lex !== undefined && vec !== undefined)
                cand.recallScore = Math.max(vec, blendHybrid(lex, vec, hybrid));
            else if (lex !== undefined)
                cand.recallScore = lex;
            else if (vec !== undefined)
                cand.recallScore = vec;
        }
        let graphIds           = [];
        let queryEntitySeeded = false;
        const graphSettings = this.injectSettings().graph;
        let graphWeight = graphSettings.weight;
        if (this.cfg.graphExpansion.enabled && graphSettings.enabled) {
            graphWeight = graphSettings.weight * graphWeightFactor(profile);
            const graphPoolSize = stores.reduce((sum, { store }) => sum + store.records.size, 0);
            // 图扩展只看「命中候选 + 显式关联邻居 + 标签邻居」，避免每次查询都全量建图。
            const graphSeedLimit = Math.max(1, this.cfg.graphExpansion.seedCount);
            const graphSeeds = new Set        (
                [...candidates.values()]
                    .sort((a, b) => b.recallScore - a.recallScore || a.record.id.localeCompare(b.record.id))
                    .slice(0, graphSeedLimit)
                    .map((c) => c.record.id),
            );
            const linkNeighbors = new Map                     ();
            for (const [from, to] of this.links.edges()) {
                if (graphSeeds.has(from)) {
                    let set = linkNeighbors.get(from);
                    if (set === undefined) { set = new Set(); linkNeighbors.set(from, set); }
                    set.add(to);
                }
                if (graphSeeds.has(to)) {
                    let set = linkNeighbors.get(to);
                    if (set === undefined) { set = new Set(); linkNeighbors.set(to, set); }
                    set.add(from);
                }
            }
            const pickedIds = new Set        (graphSeeds);
            for (const neighbors of linkNeighbors.values())
                for (const id of neighbors)
                    pickedIds.add(id);
            const neighborCap = Math.max(16, Math.min(40, this.cfg.graphExpansion.limit * 5));
            const seedTags = new Set        ();
            for (const id of graphSeeds) {
                const rec = this.findById(id);
                for (const tag of rec?.tags ?? [])
                    seedTags.add(String(tag).toLowerCase());
            }
            if (seedTags.size > 0) {
                let added = 0;
                for (const { store } of stores) {
                    if (added >= neighborCap)
                        break;
                    for (const id of store.lex.byTags(seedTags, neighborCap - added)) {
                        if (pickedIds.has(id))
                            continue;
                        pickedIds.add(id);
                        added += 1;
                        if (added >= neighborCap)
                            break;
                    }
                }
            }
            // 实体桥接：用实体倒排找与 seed 共享实体的记录，只把这批邻域放进图，
            // 既保留多跳补召回，又不至于每次查询都为全库两两建边。
            const entityIndexes = stores.map(({ store }) => this.ensureEntityIndex(store));
            {
                const seedEntities = new Set        ();
                for (const id of graphSeeds) {
                    const rec = this.findById(id);
                    if (rec === undefined)
                        continue;
                    for (const entity of this.graphEntitiesFor(rec))
                        seedEntities.add(entityNodeId(entity.type, entity.normalized));
                }
                let added = 0;
                for (const key of seedEntities) {
                    for (const index of entityIndexes) {
                        for (const id of index.neighbors([key], neighborCap - added)) {
                            if (added >= neighborCap)
                                break;
                            if (pickedIds.has(id))
                                continue;
                            pickedIds.add(id);
                            added += 1;
                        }
                    }
                }
            }
            const eligible         
                           
                                
                                         
                                    
                              
               = [];
            for (const id of pickedIds) {
                let rec                          ;
                for (const { store } of stores) {
                    rec = store.records.get(id);
                    if (rec !== undefined)
                        break;
                }
                if (rec === undefined)
                    continue;
                if (!includeSuperseded && retired.has(rec.id))
                    continue;
                if (!isRecordVisible(rec, { includeDormant, includeTombstoned, includeExpired, now }))
                    continue;
                if (kindFilter !== undefined && !kindFilter(rec.scope, rec.kind))
                    continue;
                if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                    continue;
                const lineage = rec     
                                         
                 ;
                eligible.push({
                    id: rec.id,
                    content: rec.content,
                    ...(rec.tags !== undefined ? { tags: rec.tags } : {}),
                    ...(typeof lineage.supersedes === 'string' ? { supersedes: lineage.supersedes } : {}),
                    scope: rec.scope,
                });
            }
            if (graphPoolSize >= this.cfg.graphExpansion.minRecords) {
                const graph = buildAssociationGraph(eligible, { entitiesOf: (record) => this.graphEntitiesFor(record), extraEdges: this.links.edges() });
                const communities = detectCommunities(graph);
                const deficit = Math.max(0, topK - candidates.size);
                const budget = adaptiveExpansionBudget({
                    recordCount: graphPoolSize,
                    minRecords: this.cfg.graphExpansion.minRecords,
                    deficit,
                    limit: this.cfg.graphExpansion.limit,
                    seedCount: this.cfg.graphExpansion.seedCount,
                    minRelative: this.cfg.graphExpansion.minRelative,
                });
                const entitySeeds = queryEntitySeeds(query.text, graph);
                if (entitySeeds.length > 0)
                    queryEntitySeeded = true;
                const seeds                  
                           
                          
                   = [...candidates.values()]
                    .filter((cand) => cand.recallScore > 0)
                    .sort((a, b) => b.recallScore - a.recallScore || a.record.id.localeCompare(b.record.id))
                    .slice(0, budget.seedCount)
                    .map((cand) => [cand.record.id, cand.recallScore]         );
                for (const [id, weight] of entitySeeds) {
                    if (seeds.some((seed) => seed[0] === id))
                        continue;
                    seeds.push([id, weight * 0.8]         );
                }
                if (seeds.length > 0) {
                    const ppr = personalizedPageRank(graph, seeds, {
                        alpha: this.cfg.graphExpansion.alpha,
                        maxIterations: this.cfg.graphExpansion.iterations,
                    });
                    const picks = pickGraphExpansion({
                        ppr,
                        avoid: new Set(candidates.keys()),
                        limit: budget.limit,
                        minRelative: budget.minRelative,
                        community: { labels: communities, maxPerCommunity: this.cfg.graphExpansion.maxPerCommunity },
                    });
                    for (const hit of picks) {
                        const record = this.findById(hit.id);
                        if (record === undefined)
                            continue;
                        if (blockedFilter !== undefined && blockedFilter({ id: record.id, scope: record.scope }))
                            continue;
                        if (!isRecordVisible(record, { includeDormant, includeTombstoned, includeExpired, now }))
                            continue;
                        const store = stores.find((entry) => entry.scope === record.scope)?.store;
                        candidates.set(hit.id, {
                            record,
                            recallScore: Math.min(0.26, 0.22 + 0.38 * hit.relative),
                            isGlobal: record.scope === 'global',
                            vector: store?.vectors.get(hit.id) ?? null,
                            synthetic: true,
                            graphExpanded: true,
                        });
                        graphIds.push(hit.id);
                    }
                }
            }
        }
        const fusionBonus = new Map                ();
        if (this.cfg.bm25.enabled || this.cfg.fusion.enabled) {
            const perScope         
                                   
                                  
                                 
               = [];
            const isVisibleRecord = (rec              )          => {
                if (!includeSuperseded && retired.has(rec.id))
                    return false;
                if (!isRecordVisible(rec, { includeDormant, includeTombstoned, includeExpired, now }))
                    return false;
                if (kindFilter !== undefined && !kindFilter(rec.scope, rec.kind))
                    return false;
                if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                    return false;
                return true;
            };
            for (const { store, scope } of stores) {
                if (store.records.size === 0)
                    continue;
                const index = store.lex.asBm25();
                perScope.push({ scope, store, index });
            }
            const byLexical = [...candidates.values()]
                .filter((c) => c.lexScore !== undefined)
                .sort((a, b) => (b.lexScore ?? 0) - (a.lexScore ?? 0) || a.record.id.localeCompare(b.record.id))
                .map((c) => c.record.id);
            const byVector = [...candidates.values()]
                .filter((c) => c.vecScore !== undefined)
                .sort((a, b) => (b.vecScore ?? 0) - (a.vecScore ?? 0) || a.record.id.localeCompare(b.record.id))
                .map((c) => c.record.id);
            const bm25Ids           = [];
            if (this.cfg.bm25.enabled) {
                for (const part of perScope) {
                    let added = 0;
                    for (const hit of part.store.lex.search(queryTokens, recallN * 4)) {
                        const hitRecord = part.store.records.get(hit.id);
                        if (hitRecord === undefined || !isVisibleRecord(hitRecord))
                            continue;
                        bm25Ids.push(hit.id);
                        added += 1;
                        if (added >= recallN * 2)
                            break;
                    }
                }
            }
            let expandedIds           = [];
            if (this.cfg.variants.enabled && perScope.length > 0) {
                const neighbors = [...candidates.values()]
                    .sort((a, b) => b.recallScore - a.recallScore)
                    .slice(0, this.cfg.variants.maxNeighbors)
                    .map((c) => ({ content: c.record.content, tags: c.record.tags ?? [] }));
                const variants = expandQueries(query.text, { neighbors, maxVariants: this.cfg.variants.maxVariants });
                const seen = new Set        ();
                for (const variant of variants) {
                    if (variant.kind === 'original')
                        continue;
                    for (const part of perScope) {
                        let added = 0;
                        for (const hit of part.store.lex.search(variant.tokens, recallN * 4)) {
                            const variantRecord = part.store.records.get(hit.id);
                            if (variantRecord === undefined || !isVisibleRecord(variantRecord))
                                continue;
                            seen.add(hit.id);
                            added += 1;
                            if (added >= recallN * 2)
                                break;
                        }
                    }
                }
                expandedIds = [...seen];
            }
            let prfIds           = [];
            if (this.cfg.lexicalPrf.enabled && perScope.length > 0 && candidates.size <= this.cfg.lexicalPrf.maxCandidates) {
                const queryTokenSet = new Set(queryTokens);
                const seen = new Set        ();
                for (const part of perScope) {
                    const pseudo = [...candidates.values()]
                        .filter((cand) => {
                            const candidateRecord = part.store.records.get(cand.record.id);
                            return candidateRecord !== undefined && isVisibleRecord(candidateRecord);
                        })
                        .sort((a, b) => (b.lexScore ?? b.recallScore) - (a.lexScore ?? a.recallScore) || a.record.id.localeCompare(b.record.id))
                        .slice(0, 3)
                        .map((cand) => part.index.docs.get(cand.record.id))
                        .filter((doc)                                 => doc !== undefined);
                    if (pseudo.length === 0)
                        continue;
                    const extra = prfTokens(queryTokens, pseudo, part.index.df, part.index.n, {
                        maxTerms: this.cfg.lexicalPrf.maxTerms,
                        maxDfRatio: this.cfg.lexicalPrf.maxDfRatio,
                        maxDf: this.cfg.lexicalPrf.maxDf,
                    });
                    if (extra.length === 0)
                        continue;
                    const expandedTokens = [...queryTokenSet, ...extra];
                    let added = 0;
                    for (const hit of part.store.lex.search(expandedTokens, recallN * 4)) {
                        const expandedRecord = part.store.records.get(hit.id);
                        if (expandedRecord === undefined || !isVisibleRecord(expandedRecord))
                            continue;
                        seen.add(hit.id);
                        added += 1;
                        if (added >= recallN * 2)
                            break;
                    }
                }
                prfIds = [...seen];
            }
            const ensureCandidate = (id        )          => {
                if (candidates.has(id))
                    return true;
                for (const part of perScope) {
                    const rec = part.store.records.get(id);
                    if (rec === undefined || !isVisibleRecord(rec))
                        continue;
                    candidates.set(id, { record: rec, recallScore: 0.2, isGlobal: rec.scope === 'global', vector: part.store.vectors.get(id) ?? null, synthetic: true });
                    return true;
                }
                return false;
            };
            if (this.cfg.fusion.addCandidates)
                for (const id of [...bm25Ids, ...expandedIds])
                    ensureCandidate(id);
            for (const id of prfIds)
                ensureCandidate(id);
            if (this.cfg.fusion.enabled && candidates.size > 0 && perScope.length > 0) {
                const lexicalList = this.cfg.bm25.enabled && bm25Ids.length > 0 ? bm25Ids : byLexical;
                const lists = [
                    { name: 'lexical', ids: lexicalList, weight: this.cfg.fusion.weights.lexical },
                    { name: 'vector', ids: byVector, weight: this.cfg.fusion.weights.vector },
                    ...(expandedIds.length > 0 ? [{ name: 'expanded', ids: expandedIds, weight: this.cfg.fusion.weights.expanded }] : []),
                    ...(prfIds.length > 0 ? [{ name: 'prf', ids: prfIds, weight: this.cfg.lexicalPrf.weight }] : []),
                    ...(graphIds.length > 0 ? [{ name: 'graph', ids: graphIds, weight: graphWeight }] : []),
                ].filter((list) => list.ids.length > 0);
                if (lists.length > 0) {
                    const fused = reciprocalRankFusion(lists, { k: this.cfg.fusion.k, limit: Math.max(recallN * 3, candidates.size) });
                    const normalized = normalizeScores(fused.map((hit) => hit.score));
                    for (let i = 0; i < fused.length; i++) {
                        const id = fused[i] .id;
                        if (!candidates.has(id))
                            continue;
                        const bonus = Math.max(0, Math.min(1, normalized[i] ?? 0));
                        fusionBonus.set(id, bonus);
                        const cand = candidates.get(id);
                        if (cand !== undefined && cand.synthetic === true)
                            cand.recallScore = Math.min(cand.recallScore, 0.2 + 0.4 * bonus);
                    }
                }
            }
        }
        const fallbackIdSet = new Set        ();
        const associationExpandedIds = new Set        ();
        if (candidates.size === 0 && this.cfg.vector.recallFallback.enabled) {
            const fallback = this.cfg.vector.recallFallback;
            const rescueFloor = Math.max(fallback.noiseFloor, this.cfg.vector.minScore - fallback.relax);
            let best   
                                     
                              
                         ;
            if (allowVector && qvec?.[0] !== undefined) {
                for (const { store } of stores) {
                    for (const [id, vec] of store.vectors) {
                        const rec = store.records.get(id);
                        if (rec === undefined)
                            continue;
                        if (!includeSuperseded && retired.has(rec.id))
                            continue;
                        if (!isRecordVisible(rec, { includeDormant, includeTombstoned, includeExpired, now }))
                            continue;
                        if (kindFilter !== undefined && !kindFilter(rec.scope, rec.kind))
                            continue;
                        if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                            continue;
                        const sim = cosine(qvec[0] , vec);
                        if (sim < rescueFloor)
                            continue;
                        if (best === undefined || sim > best.score)
                            best = { record: rec, score: sim };
                    }
                }
                if (best !== undefined) {
                    const store = stores.find((entry) => entry.scope === best .record.scope)?.store;
                    candidates.set(best.record.id, {
                        record: best.record,
                        recallScore: best.score,
                        vecScore: best.score,
                        isGlobal: best.record.scope === 'global',
                        vector: store?.vectors.get(best.record.id) ?? null,
                    });
                    fallbackIdSet.add(best.record.id);
                }
            }
            if (candidates.size === 0) {
                let bestLex = 0;
                let bestRec                          ;
                for (const { store } of stores) {
                    for (const hit of store.lex.search(queryTokens, 20)) {
                        const rec = store.records.get(hit.id);
                        if (rec === undefined)
                            continue;
                        if (!includeSuperseded && retired.has(rec.id))
                            continue;
                        if (!isRecordVisible(rec, { includeDormant, includeTombstoned, includeExpired, now }))
                            continue;
                        if (kindFilter !== undefined && !kindFilter(rec.scope, rec.kind))
                            continue;
                        if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                            continue;
                        if (!store.lex.hasContentHit(rec.id, queryTokens))
                            continue;
                        const lex = store.lex.lexicalRatio(rec.id, queryTokens);
                        if (lex > bestLex) {
                            bestLex = lex;
                            bestRec = rec;
                        }
                    }
                }
                if (bestRec !== undefined) {
                    const store = stores.find((entry) => entry.scope === bestRec .scope)?.store;
                    candidates.set(bestRec.id, {
                        record: bestRec,
                        recallScore: bestLex,
                        isGlobal: bestRec.scope === 'global',
                        vector: store?.vectors.get(bestRec.id) ?? null,
                    });
                    fallbackIdSet.add(bestRec.id);
                }
            }
        }
        const preferredTypes                           = this.cfg.typedScoring
            ? [...new Set(analysis.kindsPreferred.map((kind) => inferMemoryType({ kind })))]
            : undefined;
        if (candidates.size > 0 && graphSettings.enabled) {
            const seeds = [...candidates.values()].sort((a, b) => b.recallScore - a.recallScore).slice(0, 5);
            for (const seed of seeds) {
                for (const neighbor of this.associations.neighbors(seed.record.id, 8, now)) {
                    if (candidates.has(neighbor.id))
                        continue;
                    let record                          ;
                    let vector                      = null;
                    let foundScope = '';
                    for (const entry of stores) {
                        const candidateRecord = entry.store.records.get(neighbor.id)                            ;
                        if (candidateRecord === undefined)
                            continue;
                        record = candidateRecord;
                        vector = entry.store.vectors.get(neighbor.id) ?? null;
                        foundScope = entry.store.scope;
                        break;
                    }
                    if (record === undefined)
                        continue;
                    if (!isRecordVisible(record, { includeDormant, includeTombstoned, includeExpired, now }))
                        continue;
                    if (kindFilter !== undefined && !kindFilter(foundScope, record.kind))
                        continue;
                    if (blockedFilter !== undefined && blockedFilter({ id: record.id, scope: record.scope }))
                        continue;
                    const score = Math.min(1, Math.max(0, seed.recallScore)) * (0.25 + 0.75 * neighbor.weight);
                    candidates.set(record.id, {
                        record, recallScore: score, isGlobal: record.scope === 'global', vector,
                    });
                    associationExpandedIds.add(record.id);
                }
            }
        }
        const associationAffinity = new Map                ();
        if (candidates.size > 1 && graphSettings.enabled) {
            for (const id of candidates.keys()) {
                let sum = 0;
                for (const neighbor of this.associations.neighbors(id, 8, now)) {
                    const other = candidates.get(neighbor.id);
                    if (other === undefined)
                        continue;
                    sum += neighbor.weight * Math.min(1, Math.max(0, other.recallScore));
                }
                if (sum > 0)
                    associationAffinity.set(id, Math.min(1, sum));
            }
        }
        const eventExpandedIds = new Set        ();
        if (candidates.size > 0 && graphSettings.enabled && (this.structuredGraphSeen || !this.structuredGraphChecked)) {
            let sawStructured = false;
            const locatedById = new Map          
                                     
                                  
              ();
            const byEpisode = new Map                  ();
            const episodeTimes = new Map                                      ();
            const timeOf = (record              )         => {
                const structured = record                    
                                      
                 ;
                if (typeof structured.eventAt === 'number' && Number.isFinite(structured.eventAt))
                    return structured.eventAt;
                if (typeof record.validFrom === 'number' && Number.isFinite(record.validFrom))
                    return record.validFrom;
                return typeof record.createdAt === 'number' && Number.isFinite(record.createdAt) ? record.createdAt : 0;
            };
            const effects = new Map                  ();
            const episodeTags = new Map                     ();
            const episodeKinds = new Map                     ();
            for (const { store } of stores) {
                for (const record of store.records.values()) {
                    locatedById.set(record.id, { record, store });
                    const structured = record                    
                                            
                                         
                     ;
                    if ((typeof structured.episodeId === 'string' && structured.episodeId !== '') || Array.isArray(structured.causes))
                        sawStructured = true;
                    if (typeof structured.episodeId === 'string' && structured.episodeId !== '') {
                        const list = byEpisode.get(structured.episodeId) ?? [];
                        list.push(record.id);
                        byEpisode.set(structured.episodeId, list);
                        const time = timeOf(record);
                        const span = episodeTimes.get(structured.episodeId) ?? { min: time, max: time };
                        span.min = Math.min(span.min, time);
                        span.max = Math.max(span.max, time);
                        episodeTimes.set(structured.episodeId, span);
                        const tags = episodeTags.get(structured.episodeId) ?? new Set        ();
                        if (Array.isArray(record.tags)) {
                            for (const tag of record.tags) {
                                if (typeof tag === 'string' && tag.trim() !== '')
                                    tags.add(tag.trim().toLowerCase());
                            }
                        }
                        episodeTags.set(structured.episodeId, tags);
                        const kinds = episodeKinds.get(structured.episodeId) ?? new Set        ();
                        if (typeof record.kind === 'string' && record.kind.trim() !== '')
                            kinds.add(record.kind.trim().toLowerCase());
                        episodeKinds.set(structured.episodeId, kinds);
                    }
                    if (Array.isArray(structured.causes)) {
                        for (const cause of structured.causes) {
                            if (typeof cause !== 'string' || cause === '')
                                continue;
                            const list = effects.get(cause) ?? [];
                            list.push(record.id);
                            effects.set(cause, list);
                        }
                    }
                }
            }
            this.structuredGraphSeen = this.structuredGraphSeen || sawStructured;
            this.structuredGraphChecked = true;
            const addNeighbor = (seedScore        , neighborId        , weight = 1)       => {
                if (candidates.has(neighborId) || eventExpandedIds.has(neighborId))
                    return;
                const located = locatedById.get(neighborId);
                if (located === undefined)
                    return;
                if (!isRecordVisible(located.record, { includeDormant, includeTombstoned, includeExpired, now }))
                    return;
                if (kindFilter !== undefined && !kindFilter(located.record.scope, located.record.kind))
                    return;
                if (blockedFilter !== undefined && blockedFilter({ id: located.record.id, scope: located.record.scope }))
                    return;
                candidates.set(located.record.id, {
                    record: located.record,
                    recallScore: Math.min(1, Math.max(0, seedScore)) * 0.45 * weight,
                    isGlobal: located.record.scope === 'global',
                    vector: located.store.vectors.get(located.record.id) ?? null,
                });
                eventExpandedIds.add(located.record.id);
            };
            const seeds = [...candidates.values()].sort((a, b) => b.recallScore - a.recallScore).slice(0, 5);
            for (const seed of seeds) {
                const structured = seed.record                    
                                        
                                     
                 ;
                if (typeof structured.episodeId === 'string' && structured.episodeId !== '') {
                    const span = episodeTimes.get(structured.episodeId);
                    const seedTime = timeOf(seed.record);
                    for (const id of byEpisode.get(structured.episodeId) ?? []) {
                        const neighbor = locatedById.get(id)?.record;
                        const proximity = neighbor !== undefined && span !== undefined && span.max > span.min
                            ? Math.max(0, 1 - Math.min(1, Math.abs(timeOf(neighbor) - seedTime) / (span.max - span.min)))
                            : 1;
                        addNeighbor(seed.recallScore, id, 0.55 + 0.45 * proximity);
                    }
                }
                if (Array.isArray(structured.causes)) {
                    for (const cause of structured.causes) {
                        if (typeof cause === 'string')
                            addNeighbor(seed.recallScore, cause);
                    }
                }
                for (const effect of effects.get(seed.record.id) ?? [])
                    addNeighbor(seed.recallScore, effect);
            }
            const jaccard = (a                     , b                     )         => {
                if (a.size === 0 || b.size === 0)
                    return 0;
                let intersection = 0;
                for (const item of a) {
                    if (b.has(item))
                        intersection += 1;
                }
                const union = a.size + b.size - intersection;
                return union > 0 ? intersection / union : 0;
            };
            for (const seed of seeds) {
                const seedEpisode = (seed.record                    
                                        
                 ).episodeId;
                if (typeof seedEpisode !== 'string' || seedEpisode === '')
                    continue;
                const seedTags = episodeTags.get(seedEpisode) ?? new Set        ();
                const seedKinds = episodeKinds.get(seedEpisode) ?? new Set        ();
                const analogies         
                               
                                  
                   = [];
                for (const otherId of byEpisode.keys()) {
                    if (otherId === seedEpisode)
                        continue;
                    const tagSim = jaccard(seedTags, episodeTags.get(otherId) ?? new Set        ());
                    if (tagSim <= 0)
                        continue;
                    const kindSim = jaccard(seedKinds, episodeKinds.get(otherId) ?? new Set        ());
                    const score = 0.7 * tagSim + 0.3 * kindSim;
                    if (score >= 0.3)
                        analogies.push({ id: otherId, score });
                }
                analogies.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
                for (const analog of analogies.slice(0, 2)) {
                    for (const id of byEpisode.get(analog.id) ?? [])
                        addNeighbor(seed.recallScore, id);
                }
            }
            for (const id of eventExpandedIds)
                associationAffinity.set(id, Math.max(associationAffinity.get(id) ?? 0, 0.6));
        }
        const relationExpandedIds = new Set        ();
        let relationDirectMatched = 0;
        if (this.cfg.analysis.expansion) {
            try {
                const confirmedRelations = this.analysisRepo.listRelations().filter((relation) => relation.status === 'confirmed');
                const queryEntities = new Set(extractEntities(query.text).map((entity) => entityNodeId(entity.type, entity.normalized)));
                if (confirmedRelations.length > 0 && queryEntities.size > 0 && (candidates.size > 0 || RELATION_QUERY_RE.test(query.text))) {
                    const related = confirmedRelations.filter((relation) => queryEntities.has(relation.sourceEntityId) || queryEntities.has(relation.targetEntityId));
                    const direct = RELATION_QUERY_RE.test(query.text)
                        ? related.filter((relation) => queryEntities.has(relation.sourceEntityId) && queryEntities.has(relation.targetEntityId))
                        : [];
                    if (related.length > 0 || direct.length > 0) {
                        const located = new Map          
                                                 
                                              
                          ();
                        for (const { store } of stores) {
                            for (const record of store.records.values())
                                located.set(record.id, { record, store });
                        }
                        let bestSeed = 0;
                        for (const candidate of candidates.values())
                            bestSeed = Math.max(bestSeed, candidate.recallScore);
                        if (candidates.size > 0) {
                            for (const relation of related) {
                                const weight = 0.6 + 0.4 * Math.max(0, Math.min(1, relation.confidenceScore));
                                for (const id of relation.sourceMemoryIds ?? []) {
                                    if (candidates.has(id) || relationExpandedIds.has(id))
                                        continue;
                                    const entry = located.get(id);
                                    if (entry === undefined)
                                        continue;
                                    if (!isRecordVisible(entry.record, { includeDormant, includeTombstoned, includeExpired, now }))
                                        continue;
                                    if (kindFilter !== undefined && !kindFilter(entry.record.scope, entry.record.kind))
                                        continue;
                                    if (blockedFilter !== undefined && blockedFilter({ id: entry.record.id, scope: entry.record.scope }))
                                        continue;
                                    candidates.set(entry.record.id, {
                                        record: entry.record,
                                        recallScore: Math.min(1, Math.max(0, bestSeed)) * 0.45 * weight,
                                        isGlobal: entry.record.scope === 'global',
                                        vector: entry.store.vectors.get(entry.record.id) ?? null,
                                        graphExpanded: true,
                                    });
                                    relationExpandedIds.add(entry.record.id);
                                }
                            }
                        }
                        for (const relation of direct) {
                            for (const id of relation.sourceMemoryIds ?? []) {
                                const existing = candidates.get(id);
                                if (existing !== undefined) {
                                    if (existing.recallScore < 0.85)
                                        existing.recallScore = 0.85;
                                    relationDirectMatched += 1;
                                    continue;
                                }
                                const entry = located.get(id);
                                if (entry === undefined)
                                    continue;
                                if (!isRecordVisible(entry.record, { includeDormant, includeTombstoned, includeExpired, now }))
                                    continue;
                                if (kindFilter !== undefined && !kindFilter(entry.record.scope, entry.record.kind))
                                    continue;
                                if (blockedFilter !== undefined && blockedFilter({ id: entry.record.id, scope: entry.record.scope }))
                                    continue;
                                candidates.set(entry.record.id, {
                                    record: entry.record,
                                    recallScore: 0.85,
                                    isGlobal: entry.record.scope === 'global',
                                    vector: entry.store.vectors.get(entry.record.id) ?? null,
                                    graphExpanded: true,
                                });
                                relationExpandedIds.add(entry.record.id);
                                relationDirectMatched += 1;
                            }
                        }
                        for (const id of relationExpandedIds)
                            associationAffinity.set(id, Math.max(associationAffinity.get(id) ?? 0, 0.5));
                    }
                }
            }
            catch (error) { noteError('source/memory-local/src/index.ts:relation-expansion', error); }
        }
        const rankBreakdownOf = (c      ) => {
            const rec = c.record                    
                                   
                                    
                                 
                                  
                                    
             ;
            return explainCandidate({
                id: rec.id,
                relevance: Math.min(1, Math.max(0, c.recallScore)),
                importance: rec.importance,
                content: rec.content,
                kind: rec.kind,
                accessCount: rec.accessCount,
                createdAt: rec.createdAt,
                ...(rec.stability !== undefined ? { stability: rec.stability } : {}),
                ...(rec.difficulty !== undefined ? { difficulty: rec.difficulty } : {}),
                ...(rec.utility !== undefined ? { utility: rec.utility } : {}),
                ...(rec.useCount !== undefined ? { useCount: rec.useCount } : {}),
                ...(rec.lastUsedAt !== undefined ? { lastUsedAt: rec.lastUsedAt } : {}),
                superseded: retired.has(rec.id),
            }, { now, halfLifeDays: this.cfg.halfLifeDays });
        };
        const strengthOf = (c      )         => rankBreakdownOf(c).score;
        const shape = (c      )         => {
            const base = asOf !== undefined
                ? c.recallScore
                : this.cfg.strengthRanking
                ? strengthOf(c)
                : recordScore(c.recallScore, c.record.importance, c.record.accessCount, c.record.lastAccessedAt, {
                    now,
                    halfLifeDays: this.cfg.halfLifeDays,
                    superseded: retired.has(c.record.id),
                });
            const temporal = includeExpired || !this.cfg.temporalWeighting ? 1 : temporalBoost(c.record, now);
            const weights = this.fusionWeights();
            const lexPart = c.lexScore !== undefined ? (weights.lexical - 1) : 0;
            const graphPart = c.graphExpanded === true ? (weights.graph - 1) : 0;
            const fusion = 1 + 0.1 * (fusionBonus.get(c.record.id) ?? 0) + 0.05 * (lexPart + graphPart);
            const semanticLayer = this.cfg.semanticLayerBoost > 0
                && Array.isArray(c.record.tags)
                && c.record.tags.some((tag) => String(tag).toLowerCase() === 'consolidated')
                ? 1 + this.cfg.semanticLayerBoost
                : 1;
            const explicitType = parseMemoryType(c.record.memoryType);
            const typeLayer = this.cfg.typedScoring && preferredTypes !== undefined && explicitType !== undefined
                ? typeIntentBoost(explicitType, preferredTypes)
                : 1;
            return base * temporal * fusion * semanticLayer * typeLayer * primingOf(c.record.id);
        };
        const activationInputOf = (c      )                  => {
            const rec = c.record                    
                                    
             ;
            const breakdown = rankBreakdownOf(c);
            const weights = this.fusionWeights();
            const lexPart = c.lexScore !== undefined ? (weights.lexical - 1) : 0;
            const graphPart = c.graphExpanded === true ? (weights.graph - 1) : 0;
            const bonusValue = fusionBonus.get(rec.id) ?? 0;
            const fusion = 1 + 0.1 * bonusValue + 0.05 * (lexPart + graphPart);
            const semanticLayer = this.cfg.semanticLayerBoost > 0
                && Array.isArray(rec.tags)
                && rec.tags.some((tag) => String(tag).toLowerCase() === 'consolidated')
                ? 1 + this.cfg.semanticLayerBoost
                : 1;
            const explicitType = parseMemoryType(rec.memoryType);
            const typeLayer = this.cfg.typedScoring && preferredTypes !== undefined && explicitType !== undefined
                ? typeIntentBoost(explicitType, preferredTypes)
                : 1;
            const temporal = includeExpired || !this.cfg.temporalWeighting ? 1 : temporalBoost(rec, now);
            const calibrated = this.calibration();
            const trustRaw = (rec                    
                                
             ).trust;
            const sourceKey = typeof trustRaw === 'string' && trustRaw.trim() !== ''
                ? trustRaw.trim()
                : typeof rec.source?.origin === 'string' ? rec.source.origin : 'unknown';
            const sourceStats = calibrated.sources[sourceKey];
            const baseConfidence = typeof (rec                    
                                     
             ).confidence === 'number' && Number.isFinite((rec                    
                                     
             ).confidence)
                ? Math.min(1, Math.max(0, Number((rec                    
                                             
                     ).confidence)))
                : 1;
            const confidence = sourceStats === undefined
                ? baseConfidence
                : Math.min(1, Math.max(0, baseConfidence * 0.5 + sourceStats.reliability * 0.5));
            return {
                relevance: Math.min(1, Math.max(0, c.recallScore)),
                importance: rec.importance ?? 0,
                retention: breakdown.retention,
                utility: breakdown.utility,
                confidence,
                association: associationAffinity.get(rec.id) ?? 0,
                goal: 0,
                temporal,
                contextBoost: fusion * semanticLayer * typeLayer * primingOf(rec.id),
                superseded: retired.has(rec.id),
            };
        };
        const lexOrder = [...candidates.values()]
            .sort((a, b) => (b.lexScore ?? 0) - (a.lexScore ?? 0))
            .map((c) => c.record.id);
        const graphOrder = [...fusionBonus.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
        const rankMap = new Map                                                ();
        const putRank = (id        , channel               , rank        )       => {
            const entry = rankMap.get(id) ?? {};
            entry[channel] = rank;
            rankMap.set(id, entry);
        };
        lexOrder.forEach((id, rank) => putRank(id, 'lexical', rank));
        graphOrder.forEach((id, rank) => putRank(id, 'graph', rank));
        this.lastSearchRanks = rankMap;
        if (asOf !== undefined) {
            for (const [id, candidate] of [...candidates.entries()]) {
                if ((candidate.record.createdAt ?? 0) > asOf)
                    candidates.delete(id);
            }
        }
        const ranked = [...candidates.values()]
            .sort((a, b) => shape(b) - shape(a)
            || scopeTier(a.record.scope) - scopeTier(b.record.scope)
            || a.record.id.localeCompare(b.record.id))
            .slice(0, recallN);
                                  
                       
                          
          
        let shaped               = ranked.map((c) => ({ ...c, id: c.record.id, score: shape(c) }));
        if (asOf !== undefined)
            shaped = shaped.filter((c) => this.recordValidAtImpl(c.record, asOf));
        const rerankAllowed = internal.rerank !== false;
        const httpRerankActive = rerankAllowed && this.cfg.rerank.enabled
            && resolveRerankEndpoint(this.cfg.rerank.endpoint) !== '';
        const llmRerankActive = rerankAllowed && this.cfg.llm.enabled && this.llmInvoke !== null;
        const mergedIds           = [];
        const activationBreakdowns = new Map                             ();
        if (shapingEnabled) {
            if (this.cfg.shaping.floor > 0) {
                const beforeFloor = shaped.length;
                shaped = shaped.filter((c) => c.recallScore >= this.cfg.shaping.floor || fallbackIdSet.has(c.id) || associationExpandedIds.has(c.id) || eventExpandedIds.has(c.id) || relationExpandedIds.has(c.id));
                belowFloorDropped = beforeFloor - shaped.length;
            }
            if (this.cfg.shaping.dedupeThreshold > 0 && shaped.length > 1 && asOf === undefined) {
                const dedupe = semanticDedupe(shaped, this.cfg.shaping.dedupeThreshold);
                shaped = dedupe.hits;
                mergedIds.push(...dedupe.merged);
            }
            const pickN = Math.min(shaped.length, topK);
            if (asOf !== undefined) {
                shaped = shaped.slice().sort((a, b) => b.score - a.score
                    || scopeTier(a.record.scope) - scopeTier(b.record.scope)
                    || a.record.id.localeCompare(b.record.id)).slice(0, pickN);
            }
            else if (this.cfg.strengthRanking && this.cfg.shaping.activationField && shaped.length > 1) {
                const tokenCache = new Map                     ();
                const tokensOf = (c            )              => {
                    let tokens = tokenCache.get(c.id);
                    if (tokens === undefined) {
                        tokens = new Set(tokenize(String(c.record.content ?? '')));
                        for (const tag of c.record.tags ?? [])
                            for (const token of tokenize(String(tag)))
                                tokens.add(token);
                        tokenCache.set(c.id, tokens);
                    }
                    return tokens;
                };
                const similarity = (a            , b            )         => {
                    const ta = tokensOf(a);
                    const tb = tokensOf(b);
                    if (ta.size === 0 || tb.size === 0)
                        return 0;
                    let intersection = 0;
                    for (const token of ta) {
                        if (tb.has(token))
                            intersection += 1;
                    }
                    const union = ta.size + tb.size - intersection;
                    return union > 0 ? intersection / union : 0;
                };
                const picks = activationFieldSelect            (shaped, {
                    input: activationInputOf,
                    similarity,
                    limit: pickN,
                    weights: this.cfg.cognitive.kernel.activation,
                });
                shaped = picks.map((pick) => {
                    activationBreakdowns.set(pick.item.id, pick.breakdown);
                    return { ...pick.item, score: pick.score };
                });
            }
            else {
                shaped = this.cfg.shaping.mmr && shaped.length > 1
                    ? mmrSelect(shaped, this.cfg.shaping.mmrLambda, pickN)
                    : shaped.slice(0, pickN);
            }
        }
        const preRerankRank = new Map                ();
        const preRerankScore = new Map                ();
        if (explainEnabled) {
            shaped.forEach((candidate, index) => {
                preRerankRank.set(candidate.record.id, index);
                preRerankScore.set(candidate.record.id, candidate.score);
            });
        }
        const finalScores = new Map                (shaped.map((c) => [c.record.id, c.score]));
        const guardIds = new Set(shaped.slice(0, Math.min(5, shaped.length, topK)).map((c) => c.record.id));
        let reranked = false;
        let rerankFailureReason                    ;
        const preScores = shaped.map((c) => c.score).sort((a, b) => b - a);
        const rerankGateBlocked = this.cfg.llm.rerankGate !== false
            && preScores.length >= 2
            && preScores[0] >= (this.cfg.llm.rerankGateTop ?? 0.85)
            && preScores[0] - preScores[1] >= (this.cfg.llm.rerankGateGap ?? 0.12);
        const rerankCoolingDown = this.cfg.llm.enabled && this.llmInvoke !== null
            && shaped.length >= 2 && Date.now() < this.rerankCooldownUntil;
        if (httpRerankActive && shaped.length >= 2) {
            const asCands = shaped.map((c) => ({ id: c.record.id, content: c.record.content, recallScore: finalScores.get(c.record.id)  }));
            const modelKey = this.cfg.rerank.model.trim() === ''
                ? this.cfg.rerank.endpoint
                : `${this.cfg.rerank.model}@${this.cfg.rerank.endpoint}`;
            const cacheKey = RerankCache.key(query.text, shaped.map((c) => c.record.id), `http:${modelKey}`);
            let cached = this.rerankCache.get(cacheKey);
            if (!cached) {
                const outcome = await httpRerank({
                    cfg: this.cfg.rerank,
                    query: query.text,
                    candidates: asCands,
                    ...(query.signal !== undefined ? { signal: query.signal } : {}),
                    ...(this.rerankFetch !== undefined ? { fetchImpl: this.rerankFetch } : {}),
                });
                if (outcome) {
                    cached = { scores: outcome.scores, tokensSpent: 0 };
                    this.rerankCache.set(cacheKey, cached);
                }
            }
            if (cached) {
                for (const { id, score } of blendHttpScores(asCands, cached.scores, this.cfg.rerank.weight)) {
                    finalScores.set(id, score);
                }
                reranked = true;
            }
        }
        else if (llmRerankActive && shaped.length >= 2 && !rerankGateBlocked && !rerankCoolingDown) {
            const asCands = shaped.map((c) => ({ id: c.record.id, content: c.record.content, recallScore: finalScores.get(c.record.id)  }));
            const cacheKey = RerankCache.key(query.text, shaped.map((c) => c.record.id), this.llmModelLabel());
            let outcome = this.rerankCache.get(cacheKey);
            if (!outcome) {
                const rerankTrace   
                                    
                  = {};
                outcome = await rerank({
                    invoke: this.llmInvoke ,
                    cfg: { ...this.cfg.llm, timeoutMs: this.cfg.llm.rerankTimeoutMs ?? this.cfg.llm.timeoutMs },
                    query: query.text,
                    candidates: asCands,
                    budget: this.rerankBudget,
                    signal: query.signal,
                    trace: rerankTrace,
                });
                if (outcome)
                    this.rerankCache.set(cacheKey, outcome);
                else if (rerankTrace.reason !== undefined) {
                    rerankFailureReason = rerankTrace.reason;
                    if (rerankTrace.reason.startsWith('invoke-error'))
                        this.rerankCooldownUntil = Date.now() + (this.cfg.llm.rerankCooldownMs ?? 300000);
                }
            }
            if (outcome) {
                for (const { id, score } of blendScores(asCands, outcome, this.cfg.llm.weight)) {
                    finalScores.set(id, score);
                }
                reranked = true;
            }
        }
        else if (llmRerankActive && shaped.length >= 2 && !rerankGateBlocked && rerankCoolingDown)
            rerankFailureReason = 'llm-cooldown';
        if (reranked) {
            const byScore = (a            , b            )         => finalScores.get(b.record.id)  - finalScores.get(a.record.id) 
                || scopeTier(a.record.scope) - scopeTier(b.record.scope)
                || a.record.id.localeCompare(b.record.id);
            const guarded = shaped.filter((c) => guardIds.has(c.record.id)).sort(byScore);
            const rest = shaped.filter((c) => !guardIds.has(c.record.id)).sort(byScore);
            shaped = [...guarded, ...rest];
        }
        if (this.cfg.abstention.enabled && shaped.length > 0) {
            const direct = shaped.find((c) => c.graphExpanded !== true && c.synthetic !== true);
            if (direct !== undefined
                && !queryEntitySeeded
                && !fallbackIdSet.has(direct.record.id)
                && (direct.lexRatio ?? 0) < this.cfg.abstention.minLexRatio
                && (direct.vecScore ?? 0) < this.cfg.abstention.minVector)
                shaped = [];
        }
        const hits              = shaped.map((c, index) => ({
            record: internal.touch === false ? c.record : touch(c.record),
            score: round4(finalScores.get(c.record.id) ?? c.score),
            ...(dualFast ? { fastPath: true } : {}),
            ...(candidates.get(c.record.id)?.graphExpanded === true ? { graphExpanded: true } : {}),
            ...(activationBreakdowns.has(c.record.id) ? { activation: activationBreakdowns.get(c.record.id) } : {}),
            ...(explainEnabled ? {
                trace: {
                    ...(c.lexScore !== undefined || c.lexRatio !== undefined ? {
                        lexical: {
                            ...(c.lexScore !== undefined ? { score: round4(c.lexScore) } : {}),
                            ...(c.lexRatio !== undefined ? { ratio: round4(c.lexRatio) } : {}),
                        },
                    } : {}),
                    ...(c.vecScore !== undefined ? { vector: { score: round4(c.vecScore) } } : {}),
                    graphExpanded: c.graphExpanded === true,
                    recallScore: round4(c.recallScore),
                    rank: index + 1,
                    ...(preRerankRank.has(c.record.id) ? {
                        rankBeforeRerank: preRerankRank.get(c.record.id)  + 1,
                        scoreBeforeRerank: round4(preRerankScore.get(c.record.id) ),
                    } : {}),
                    ...(reranked ? { reranked: true } : {}),
                },
            } : {}),
        }));
        if (internal.touch !== false) {
            for (const hit of hits)
                if (isDormantRecord(hit.record))
                    revive(this.store, hit.record.id);
        }
        if (internal.touch !== false)
            for (const hit of hits)
                this.store.touch(hit.record);
        const recalled = hits.slice(0, topK);
        if (shapingEnabled && asOf === undefined)
            this.rememberDualProcessPaths(recalled.map((hit) => hit.record.id), dualFast ? 'fast' : 'slow', now);
        if (internal.touch !== false && asOf === undefined && recalled.length > 1)
            this.associations.strengthen(recalled.map((hit) => hit.record.id), 0.1, now);
        const graphExpandedHits = recalled.filter((hit) => candidates.get(hit.record.id)?.graphExpanded === true).length;
        this.lastSearchModeValue = qvec?.[0] !== undefined ? 'vector' : 'lexical';
        this.events.recalled({
            query: query.text,
            hits: recalled.length,
            mode: this.lastSearchModeValue,
            topScopes: [...new Set(recalled.map((hit) => hit.record.scope))],
            vector: qvec?.[0] !== undefined,
            ...(mergedIds.length > 0 ? { merged: mergedIds.length } : {}),
            ...(graphExpandedHits > 0 ? { graphExpanded: graphExpandedHits } : {}),
        });
        if (searchDiagnostics !== undefined) {
            searchDiagnostics.latencyMs = Math.round((performance.now() - searchStartedAt) * 100) / 100;
            searchDiagnostics.fastPath = dualFast;
            searchDiagnostics.vectorUsed = qvec?.[0] !== undefined;
            searchDiagnostics.candidateCount = candidates.size;
            searchDiagnostics.rankedCount = ranked.length;
            searchDiagnostics.belowFloorDropped = belowFloorDropped;
            searchDiagnostics.dedupeMerged = mergedIds.length;
            searchDiagnostics.returned = recalled.length;
            searchDiagnostics.effectiveMinCoverage = dualProcessThreshold;
            searchDiagnostics.rerank = reranked ? (httpRerankActive ? 'http' : llmRerankActive ? 'llm' : 'none') : 'none';
            if (searchDiagnostics.rerank === 'none' && rerankFailureReason !== undefined)
                searchDiagnostics.rerankReason = rerankFailureReason;
            if (routedWindowLabel !== undefined)
                searchDiagnostics.timeWindow = routedWindowLabel;
            if (relationDirectMatched > 0)
                searchDiagnostics.relationDirect = relationDirectMatched;
        }
        this.store.scheduleFlush();
        return recalled;
    }
    async searchForPanel(input   
                     
                              
                      
     )                             {
        const scopes                = [];
        const seen = new Set             ();
        let total = 0;
        let embedded = 0;
        for (const raw of input.scopes) {
            const scope = this.canonicalScope(raw);
            if (seen.has(scope))
                continue;
            seen.add(scope);
            const store = this.store.peek(scope);
            if (!store)
                continue;
            scopes.push(scope);
            total += store.records.size;
            embedded += store.vectors.size;
        }
        const configured = this.cfg.vector.enabled && this.cfg.vector.configured;
        if (scopes.length === 0) {
            return {
                hits: [],
                mode: 'lexical',
                reason: 'no-records',
                embedded: 0,
                total: 0,
            };
        }
        const vector = configured && embedded > 0 && this.embed.isHealthy;
        const diagnostics                    = {};
        const hits = await this.search({
            text: input.text,
            scopes,
            topK: input.topK ?? 20,
            includeSuperseded: true,
            includeExpired: true,
            rewrite: false,
            rerank: false,
            includeDormant: true,
            includeTombstoned: true,
            shaping: false,
            vector,
            touch: false,
            explain: true,
            diagnostics,
        }                   
                            
                           
                                       
                                    
                                    
                                       
                             
                             
                                           
         );
        const vectorRan = vector && this.embed.isHealthy;
        return {
            hits,
            mode: vectorRan ? 'vector' : 'lexical',
            ...(vectorRan ? {} : { reason: !configured ? 'vector-disabled'          : total === 0 ? 'no-records'          : embedded === 0 ? 'no-vectors'          : 'embed-failed'          }),
            embedded,
            total,
            diagnostics,
        };
    }
            findById(id        )                           {
        for (const s of this.store.allScopes()) {
            const r = s.records.get(id);
            if (r)
                return r;
        }
        return undefined;
    }
    async forget(input   
                    
                       
                            
                               
                        
                                     
     )           
                        
                      
       {
        const guardAgent = input.agent;
        const approved = input.visibilityApproved === true;
        const operable = (scope             )          => guardAgent === undefined || approved || this.isScopeOperable(guardAgent, scope);
        const ids           = [];
        const removedByScope   
                          
                          
            = [];
        if (input.id) {
            const located = this.store.scopeOf(input.id);
            if (located !== undefined && operable(located.store.scope)) {
                const t = tombstone(this.store, input.id, { days: this.cfg.cognitive.tombstoneDays, reason: 'forget' });
                if (t.ok && t.reason !== 'already-tombstoned') {
                    ids.push(input.id);
                    removedByScope.push({ scope: located.store.scope, ids: [input.id] });
                    this.ledger.append('forget', input.id, located.store.scope);
                }
            }
            if (ids.length === 0)
                throw memoryError('RECORD_NOT_FOUND', `id ${input.id} not found`);
        }
        else if (input.query) {
            const targets = (input.scope !== undefined
                ? [input.scope]
                : (input.scopes ?? []).length > 0
                    ? input.scopes 
                    : [this.defaultProjectScope]).map((scope) => this.canonicalScope(scope));
            const seen = new Set             ();
            for (const scope of targets) {
                if (seen.has(scope))
                    continue;
                seen.add(scope);
                if (!operable(scope))
                    continue;
                const store = this.store.peek(scope);
                if (!store)
                    continue;
                const hit = this.store.findIdsByQuery(scope, input.query);
                const removedHere           = [];
                for (const id of hit) {
                    const rec = store.records.get(id);
                    if (rec === undefined || isTombstonedRecord(rec))
                        continue;
                    const t = tombstone(this.store, id, { days: this.cfg.cognitive.tombstoneDays, reason: 'forget' });
                    if (t.ok) {
                        removedHere.push(id);
                        this.ledger.append('forget', id, scope);
                    }
                }
                if (removedHere.length > 0) {
                    ids.push(...removedHere);
                    removedByScope.push({ scope, ids: removedHere });
                }
            }
            if (ids.length === 0)
                throw memoryError('RECORD_NOT_FOUND', `no record matching query in ${targets.join(', ')}`);
        }
        else {
            throw memoryError('RECORD_NOT_FOUND', 'forget requires id or query');
        }
        for (const group of removedByScope)
            this.events.forgotten(group);
        this.associations.forget(ids);
        this.store.scheduleFlush();
        return { removed: ids.length, ids };
    }
    restoreRecord(id        , opts   
                        
      = {})   
                          
                        
      {
        const result = restoreTombstoned(this.store, id, opts.force === true ? { force: true } : {});
        if (result.ok) {
            this.ledger.append('restore', id);
            this.store.scheduleFlush();
        }
        return { restored: result.ok, ...(result.reason !== undefined ? { reason: result.reason } : {}) };
    }
    restoreValidity(id        )   
                          
                        
      {
        const located = this.store.scopeOf(id);
        if (located === undefined)
            return { restored: false, reason: 'not-found' };
        const record = located.record                    
                                
                                    
                                        
                               
                                
                                
         ;
        const now = Date.now();
        // Do not report success when another lifecycle state keeps the record hidden.
        if (isTombstonedRecord(record))
            return { restored: false, reason: 'tombstoned' };
        if (isQuarantinedRecord(record))
            return { restored: false, reason: 'quarantined' };
        if (record.candidate === true)
            return { restored: false, reason: 'candidate' };
        if (record.expiredAt !== undefined && record.expiredAt < now)
            return { restored: false, reason: 'expired' };
        if (this.supersededIds([located.store.scope]).includes(id))
            return { restored: false, reason: 'superseded' };
        const hasValidity = typeof record.validUntil === 'number';
        const hasConflict = Array.isArray(record.conflictWith) && record.conflictWith.length > 0;
        const hasDormant = typeof record.dormantAt === 'number';
        if (!hasValidity && !hasConflict && !hasDormant)
            return { restored: false, reason: 'not-invalidated' };
        const next = { ...record };
        delete next.validUntil;
        delete next.conflictWith;
        delete next.conflictConfidence;
        delete next.dormantAt;
        delete (next                    
                                   
         ).dormantReason;
        next.restoredAt = now;
        located.store.insert(next);
        this.ledger.append('restore', id, located.store.scope);
        this.store.scheduleFlush();
        return { restored: true };
    }
            analysisRepoInstance                            = null;
            analysisTask                      = null;
            analysisPauseRequested = false;
            get analysisRepo()                     {
        if (this.analysisRepoInstance === null)
            this.analysisRepoInstance = new AnalysisRepository(this.cfg.storeDir);
        return this.analysisRepoInstance;
    }
            get analysisSnapshotPath()         {
        return join(this.cfg.storeDir, 'analysis', 'snapshot.json');
    }
            readAnalysisSnapshot()   
                                     
                             
                               
                        
                         
                            
                        
                        
                      
      {
        try {
            const raw = JSON.parse(readFileSync(this.analysisSnapshotPath, 'utf8'))                           ;
            return {
                clusters: Array.isArray(raw.clusters) ? raw.clusters                       : [],
                evolution: Array.isArray(raw.evolution) ? raw.evolution : [],
                paths: Array.isArray(raw.paths) ? raw.paths                    : [],
                stats: raw.stats,
                ...(typeof raw.version === 'string' ? { version: raw.version } : {}),
                ...(typeof raw.analyzedAt === 'number' ? { analyzedAt: raw.analyzedAt } : {}),
                ...(typeof raw.engine === 'string' ? { engine: raw.engine } : {}),
                ...(typeof raw.fullAt === 'number' ? { fullAt: raw.fullAt } : {}),
                ...(typeof raw.mode === 'string' ? { mode: raw.mode } : {}),
            };
        }
        catch {
            return { clusters: [], evolution: [], paths: [] };
        }
    }
            writeAnalysisSnapshot(value                         )       {
        try {
            mkdirSync(dirname(this.analysisSnapshotPath), { recursive: true });
            const tmp = `${this.analysisSnapshotPath}.tmp-${process.pid}`;
            writeFileSync(tmp, JSON.stringify(value), 'utf8');
            renameSync(tmp, this.analysisSnapshotPath);
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
    }
            collectAnalysisMemories(scopes           )   
                                   
                                           
      {
        this.discoverScopes();
        const wanted = scopes !== undefined && scopes.length > 0
            ? scopes.map((scope) => this.canonicalScope(scope               ))
            : undefined;
        const memories                   = [];
        const vectors = new Map                      ();
        for (const scopeStore of this.store.allScopes()) {
            if (wanted !== undefined && !wanted.includes(scopeStore.scope))
                continue;
            for (const rec of scopeStore.records.values()) {
                const extra = rec                    
                              
                                        
                      
                                        
                                        
                                       
                                          
                 ;
                memories.push({
                    id: rec.id,
                    scope: rec.scope,
                    kind: rec.kind,
                    content: rec.content,
                    tags: rec.tags ?? [],
                    createdAt: rec.createdAt,
                    updatedAt: rec.updatedAt,
                    importance: rec.importance,
                    ...(extra.source?.origin !== undefined ? { sourceOrigin: extra.source.origin } : {}),
                    ...(extra.supersedes !== undefined ? { supersedes: extra.supersedes } : {}),
                    ...(extra.validUntil !== undefined ? { validUntil: extra.validUntil } : {}),
                    ...(extra.expiredAt !== undefined ? { expiredAt: extra.expiredAt } : {}),
                    ...(extra.tombstonedAt !== undefined ? { tombstonedAt: extra.tombstonedAt } : {}),
                });
                const vec = scopeStore.vectors.get(rec.id);
                if (vec !== undefined)
                    vectors.set(rec.id, vec);
            }
        }
        return { memories, vectors };
    }
    analysisOverview()   
                                 
                              
                          
                          
                          
                                 
                         
                                
                                
                                     
      {
        const repo = this.analysisRepo;
        const { memories } = this.collectAnalysisMemories();
        const before = repo.loadState();
        if (this.cfg.analysis.auto && !this.analysisBusy() && this.analysisStale(before, memories))
            void this.analysisRun({ mode: this.analysisNeedsFull(before) ? 'full' : 'incremental' }).catch(() => { });
        const state = repo.loadState();
        const relations = repo.listRelations();
        const conflicts = repo.listConflicts();
        const snapshot = this.readAnalysisSnapshot();
        let analyzedMemories = 0;
        for (const memory of memories) {
            if (state.fingerprints[memory.id] === memoryFingerprint(memory.content, memory.updatedAt))
                analyzedMemories += 1;
        }
        return {
            analyzedMemories,
            totalMemories: memories.length,
            relations: relations.filter((item) => item.status === 'confirmed' || item.status === 'suggested').length,
            suggested: relations.filter((item) => item.status === 'suggested').length,
            confirmed: relations.filter((item) => item.status === 'confirmed').length,
            conflictsPending: conflicts.filter((item) => item.status === 'new' || item.status === 'pending_review').length,
            clusters: snapshot.clusters.length,
            ...(state.lastAnalyzedAt !== undefined ? { lastAnalyzedAt: state.lastAnalyzedAt } : {}),
            analysisVersion: state.lastAnalyzedAt !== undefined ? String(state.version ?? snapshot.version ?? '1') : '—',
            running: this.analysisTask !== null && (this.analysisTask.status === 'running' || this.analysisTask.status === 'queued') ? this.analysisTask : null,
        };
    }
            analysisBusy()          {
        const task = this.analysisTask;
        return task !== null && (task.status === 'running' || task.status === 'queued');
    }
            analysisStale(state               , memories                           )          {
        if (state.lastAnalyzedAt === undefined || this.analysisNeedsFull(state))
            return memories.length > 0;
        for (const memory of memories) {
            if (state.fingerprints[memory.id] !== memoryFingerprint(memory.content, memory.updatedAt))
                return true;
        }
        const currentIds = new Set(memories.map((memory) => memory.id));
        for (const id of Object.keys(state.fingerprints)) {
            if (!currentIds.has(id))
                return true;
        }
        return false;
    }
            analysisNeedsFull(state               )          {
        if (state.lastAnalyzedAt === undefined)
            return true;
        const snapshot = this.readAnalysisSnapshot();
        if (snapshot.engine !== ANALYSIS_ENGINE_VERSION)
            return true;
        if (typeof snapshot.fullAt !== 'number' || !Number.isFinite(snapshot.fullAt))
            return true;
        return Date.now() - snapshot.fullAt > 24 * 3600000;
    }
            analysisRunnerUsed                             = null;
            persistAttachments(raw         )                     {
        if (!Array.isArray(raw))
            throw memoryError('ATTACHMENT_INVALID', 'attachments 需要数组');
        if (raw.length > ATTACHMENT_LIMIT)
            throw memoryError('ATTACHMENT_LIMIT', `一条记忆最多 ${ATTACHMENT_LIMIT} 个附件`);
        const dir = join(this.cfg.storeDir, 'attachments');
        const out                     = [];
        for (const item of raw) {
            if (item === null || typeof item !== 'object')
                throw memoryError('ATTACHMENT_INVALID', '附件格式不对');
            const entry = item     
                               
                                  
                                 
                               
                               
                                  
             ;
            let bytes            ;
            let declaredMime                    ;
            let name                    ;
            if (typeof entry.path === 'string' && entry.path.trim() !== '') {
                const filePath = resolve(entry.path.trim());
                if (!existsSync(filePath) || !statSync(filePath).isFile())
                    throw memoryError('ATTACHMENT_NOT_FOUND', `附件文件不存在：${entry.path}`);
                if (statSync(filePath).size > ATTACHMENT_MAX_BYTES)
                    throw memoryError('ATTACHMENT_TOO_LARGE', `附件超过 ${ATTACHMENT_MAX_BYTES} 字节：${entry.path}`);
                bytes = readFileSync(filePath);
                name = basename(filePath);
            }
            else {
                const dataRaw = typeof entry.dataUrl === 'string' ? entry.dataUrl : typeof entry.base64 === 'string' ? entry.base64 : undefined;
                if (dataRaw === undefined || dataRaw.trim() === '')
                    throw memoryError('ATTACHMENT_INVALID', '附件需要 path 或 dataUrl/base64');
                let encoded = dataRaw.trim();
                const header = /^data:([^;,]+)?;base64,/.exec(encoded);
                if (header !== null) {
                    declaredMime = header[1];
                    encoded = encoded.slice(header[0].length);
                }
                if (typeof entry.mime === 'string' && entry.mime.trim() !== '')
                    declaredMime = entry.mime.trim().toLowerCase();
                bytes = Buffer.from(encoded, 'base64');
                if (bytes.length === 0)
                    throw memoryError('ATTACHMENT_INVALID', '附件内容为空');
                if (bytes.length > ATTACHMENT_MAX_BYTES)
                    throw memoryError('ATTACHMENT_TOO_LARGE', `附件超过 ${ATTACHMENT_MAX_BYTES} 字节`);
                if (typeof entry.name === 'string' && entry.name.trim() !== '')
                    name = basename(entry.name.trim()).slice(0, 120);
            }
            const sniffed = sniffAttachmentMime(bytes);
            const mime = sniffed !== undefined
                ? sniffed
                : declaredMime !== undefined && ATTACHMENT_MIME_EXT[declaredMime] !== undefined ? declaredMime : undefined;
            if (mime === undefined)
                throw memoryError('ATTACHMENT_UNSUPPORTED', '只支持图片（png/jpg/webp/gif）与 pdf 附件');
            const sha256 = createHash('sha256').update(bytes).digest('hex');
            const ext = ATTACHMENT_MIME_EXT[mime];
            mkdirSync(dir, { recursive: true });
            const file = join(dir, `${sha256}${ext}`);
            if (!existsSync(file))
                writeFileSync(file, bytes);
            out.push({
                id: sha256,
                sha256,
                mime,
                bytes: bytes.length,
                ...(name !== undefined && name !== '' ? { name } : {}),
                ...(typeof entry.caption === 'string' && entry.caption.trim() !== '' ? { caption: entry.caption.trim().slice(0, 500) } : {}),
                createdAt: Date.now(),
            });
        }
        return out;
    }
    readAttachment(sha256        )   
                          
                     
                     
                  {
        if (!/^[a-f0-9]{64}$/.test(sha256))
            return undefined;
        const dir = join(this.cfg.storeDir, 'attachments');
        if (!existsSync(dir))
            return undefined;
        for (const name of readdirSync(dir)) {
            if (!name.startsWith(`${sha256}.`))
                continue;
            const ext = name.slice(sha256.length);
            const mime = Object.entries(ATTACHMENT_MIME_EXT).find(([, value]) => value === ext)?.[0];
            if (mime === undefined)
                continue;
            try {
                return { bytes: readFileSync(join(dir, name)), mime, name };
            }
            catch {
                return undefined;
            }
        }
        return undefined;
    }
            collectGarbageAttachments()         {
        const dir = join(this.cfg.storeDir, 'attachments');
        if (!existsSync(dir))
            return 0;
        const referenced = new Set        ();
        for (const scopeStore of this.store.allScopes()) {
            for (const record of scopeStore.records.values()) {
                const items = (record                    
                                          
                 ).attachments;
                if (!Array.isArray(items))
                    continue;
                for (const item of items) {
                    if (item !== null && typeof item === 'object' && typeof (item     
                                         
                     ).sha256 === 'string')
                        referenced.add((item     
                                           
                         ).sha256);
                }
            }
        }
        let removed = 0;
        for (const name of readdirSync(dir)) {
            const sha = name.split('.')[0] ?? '';
            if (referenced.has(sha))
                continue;
            try {
                rmSync(join(dir, name), { force: true });
                removed += 1;
            }
            catch (error) {
                noteError('source/memory-local/src/index.ts:attachment-gc', error);
            }
        }
        return removed;
    }
    attachmentFilePath(sha256        )                     {
        const found = this.readAttachment(sha256);
        return found === undefined ? undefined : join(this.cfg.storeDir, 'attachments', found.name);
    }
    analysisRunner()                             {
        return this.analysisRunnerUsed;
    }
    analysisAutoTick()   
                         
      {
        if (!this.cfg.analysis.auto)
            return { running: false };
        if (this.analysisBusy())
            return { running: true };
        const repo = this.analysisRepo;
        const state = repo.loadState();
        const { memories } = this.collectAnalysisMemories();
        if (!this.analysisStale(state, memories))
            return { running: false };
        try {
            void this.analysisRun({ mode: this.analysisNeedsFull(state) ? 'full' : 'incremental' }).catch(() => { });
        }
        catch (error) { noteError('source/memory-local/src/index.ts:analysis-auto', error); }
        return { running: true };
    }
            autoAdjudicateAnalysisRelations(relations                           , now        )                   {
        const threshold = this.cfg.analysis.autoConfirmThreshold;
        const ignoreBelow = this.cfg.analysis.autoIgnoreBelow >= threshold
            ? Math.max(0, threshold - 0.2)
            : this.cfg.analysis.autoIgnoreBelow;
        return relations.map((relation) => {
            if (relation.status !== 'suggested')
                return relation;
            if (relation.confidenceScore >= threshold)
                return { ...relation, status: 'confirmed', updatedAt: now, note: relation.note ?? 'auto-confirmed' };
            if (relation.confidenceScore < ignoreBelow)
                return { ...relation, status: 'ignored', updatedAt: now, note: relation.note ?? 'auto-ignored' };
            return relation;
        });
    }
            async autoAdjudicateAnalysisConflicts(conflicts                           , now        )                            {
        const floor = this.cfg.analysis.conflictMinSimilarity;
        const minConfidence = this.injectSettings().autoAdjudicate.minConfidence;
        const out                   = [];
        for (const conflict of conflicts) {
            const similarity = typeof conflict.similarity === 'number' && Number.isFinite(conflict.similarity) ? conflict.similarity : 0;
            if (similarity < floor) {
                out.push({
                    ...conflict,
                    status: 'ignored',
                    updatedAt: conflict.status === 'new' || conflict.status === 'pending_review' ? now : conflict.updatedAt,
                    note: conflict.note ?? 'low-similarity',
                    resolution: { decision: 'low-similarity', decidedAt: now, applied: false },
                });
                continue;
            }
            if (conflict.status !== 'new' && conflict.status !== 'pending_review') {
                out.push(conflict);
                continue;
            }
            const oldRec = this.store.scopeOf(conflict.oldMemoryId)?.record;
            const newRec = this.store.scopeOf(conflict.newMemoryId)?.record;
            if (oldRec === undefined || newRec === undefined) {
                out.push({ ...conflict, status: 'ignored', updatedAt: now, resolution: { decision: 'missing-record', decidedAt: now, applied: false } });
                continue;
            }
            const newer = oldRec.updatedAt >= newRec.updatedAt ? oldRec : newRec;
            const older = newer === oldRec ? newRec : oldRec;
            try {
                let decision = resolveConflict({
                    newer,
                    older,
                    evidence: { similarity: conflict.similarity, contradiction: conflict.contradiction },
                    options: this.conflictResolveOptions(),
                });
                if (this.cfg.analysis.conflictLlmReview && this.cfg.llm.enabled && this.llmInvoke !== null
                    && (decision.action === 'merge' || decision.action === 'invalidate-old')) {
                    const verdict = await this.askLlmForConflictDecision(newer, older, decision);
                    decision = verdict.decision ?? { ...decision, action: 'keep-both', confidence: 0, reason: 'llm-review-declined' };
                }
                let applied = false;
                let appliedReason = decision.action === 'keep-both' ? 'keep-both' : 'not-applied';
                if ((decision.action === 'invalidate-old' || decision.action === 'merge') && decision.confidence >= minConfidence) {
                    const result = applyConflictResolution(this.store, decision);
                    applied = result.applied;
                    appliedReason = result.reason;
                    if (applied) {
                        for (const id of [newer.id, older.id]) {
                            const located = this.store.scopeOf(id);
                            if (located !== undefined) {
                                clearConflict(located.record);
                                located.store.insert(located.record);
                            }
                        }
                        this.store.scheduleFlush();
                    }
                }
                out.push({
                    ...conflict,
                    status: 'resolved',
                    updatedAt: now,
                    resolution: { decision: decision.action, reason: decision.reason, confidence: decision.confidence, decidedAt: now, applied, appliedReason },
                });
            }
            catch (error) {
                noteError('source/memory-local/src/index.ts:analysis-conflict', error);
                out.push({ ...conflict, status: 'resolved', updatedAt: now, resolution: { decision: 'error', decidedAt: now, applied: false } });
            }
        }
        return out;
    }
    analysisLatestTask()                      {
        return this.analysisTask ?? this.analysisRepo.listTasks(1)[0] ?? null;
    }
    analysisHistory(input   
                       
      = {})                 {
        const limit = Math.max(1, Math.min(500, Math.floor(Number(input.limit) || 20)));
        const rows = this.analysisRepo.listTasks(Math.min(500, limit * 10));
        const byId = new Map                      ();
        for (const row of rows)
            byId.set(row.id, row);
        return [...byId.values()].slice(-limit);
    }
    analysisPause()   
                        
      {
        this.analysisPauseRequested = true;
        return { paused: true };
    }
    async analysisRun(input   
                            
                          
                               
                       
                       
      = {})                        {
        const running = this.analysisTask;
        if (running !== null && (running.status === 'running' || running.status === 'queued')) {
            throw memoryError('ANALYSIS_BUSY', '已有分析任务在运行，请等待完成或暂停。');
        }
        const mode               = input.mode === 'incremental' ? 'incremental' : 'full';
        const task               = {
            id: `ana-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
            mode,
            status: 'running',
            progress: 0,
            total: 0,
            analyzed: 0,
            startedAt: Date.now(),
            options: {
                ...(Array.isArray(input.scopes) && input.scopes.length > 0 ? { scopes: input.scopes.map(String) } : {}),
                ...(Array.isArray(input.entityTypes) && input.entityTypes.length > 0 ? { entityTypes: input.entityTypes.map(String) } : {}),
                ...(typeof input.since === 'number' ? { since: input.since } : {}),
                ...(typeof input.until === 'number' ? { until: input.until } : {}),
            },
        };
        this.analysisPauseRequested = false;
        this.analysisTask = task;
        this.analysisRepo.appendTask({ ...task });
        const startTimer = setTimeout(() => {
            void this.executeAnalysis(task, input).catch(() => { });
        }, 0);
        startTimer.unref?.();
        return task;
    }
            async executeAnalysis(task              , input   
                          
                               
                       
                       
     )                {
        const repo = this.analysisRepo;
        const finish = (patch                       )               => {
            const next = { ...task, ...patch };
            this.analysisTask = next;
            repo.appendTask(next);
            return next;
        };
        try {
            const { memories, vectors } = this.collectAnalysisMemories(input.scopes);
            task.total = memories.length;
            task.progress = 0.05;
            repo.appendTask({ ...task });
            const state = repo.loadState();
            const analysisInput = {
                memories,
                vectors,
                previousFingerprints: task.mode === 'incremental' ? state.fingerprints : undefined,
                existingRelations: repo.listRelations(),
                existingConflicts: repo.listConflicts(),
                options: {
                    mode: task.mode,
                    ...(input.entityTypes !== undefined ? { entityTypes: input.entityTypes } : {}),
                    ...(input.since !== undefined ? { since: input.since } : {}),
                    ...(input.until !== undefined ? { until: input.until } : {}),
                    conflictMinSimilarity: this.cfg.analysis.conflictMinSimilarity,
                    analysisVersion: '1',
                },
            };
            let result                ;
            try {
                result = await analyzeMemoriesInWorker(analysisInput, { timeoutMs: 300000 });
                this.analysisRunnerUsed = 'worker';
            }
            catch (error) {
                noteError('source/memory-local/src/index.ts:analysis-worker', error);
                result = await analyzeMemories(analysisInput);
                this.analysisRunnerUsed = 'inline';
            }
            task.progress = 0.9;
            const adjudicatedAt = Date.now();
            let mergedRelations = mergeAnalysisRelations(repo.listRelations(), result.relations, result.preservedRelations, task.mode);
            let mergedConflicts = mergeAnalysisConflicts(repo.listConflicts(), result.conflicts, result.preservedConflicts, this.cfg.analysis.maxConflicts);
            if (this.cfg.analysis.autoAdjudicate) {
                mergedRelations = this.autoAdjudicateAnalysisRelations(mergedRelations, adjudicatedAt);
                mergedConflicts = await this.autoAdjudicateAnalysisConflicts(mergedConflicts, adjudicatedAt);
            }
            repo.saveRelations(mergedRelations);
            repo.saveConflicts(mergedConflicts);
            const nextState                = {
                version: 1,
                fingerprints: result.fingerprints,
                lastAnalyzedAt: Date.now(),
            };
            repo.saveState(nextState);
            const previousSnapshot = this.readAnalysisSnapshot();
            const incrementalSnapshot = task.mode === 'incremental';
            const snapshotClusters = incrementalSnapshot ? previousSnapshot.clusters : result.clusters;
            const snapshotPaths = incrementalSnapshot ? previousSnapshot.paths : result.paths;
            const snapshotEvolution = incrementalSnapshot ? previousSnapshot.evolution : result.evolution;
            const fullAt = incrementalSnapshot ? previousSnapshot.fullAt : Date.now();
            this.writeAnalysisSnapshot({
                version: '1',
                engine: ANALYSIS_ENGINE_VERSION,
                analyzedAt: nextState.lastAnalyzedAt,
                mode: task.mode,
                ...(typeof fullAt === 'number' ? { fullAt } : {}),
                stats: {
                    ...result.stats,
                    clusters: snapshotClusters.length,
                    paths: snapshotPaths.length,
                    evolution: snapshotEvolution.length,
                },
                clusters: snapshotClusters,
                evolution: snapshotEvolution,
                paths: snapshotPaths,
            });
            finish({
                status: this.analysisPauseRequested ? 'paused' : 'done',
                progress: 1,
                analyzed: result.stats.analyzed,
                finishedAt: Date.now(),
            });
        }
        catch (error) {
            finish({ status: 'failed', error: String((error         )?.message ?? error), finishedAt: Date.now() });
        }
    }
    analysisRelations(input   
                        
                       
      = {})                   {
        const limit = Math.max(1, Math.min(500, Math.floor(Number(input.limit) || 200)));
        const status = typeof input.status === 'string' && input.status !== '' ? input.status : undefined;
        return this.analysisRepo.listRelations()
            .filter((item) => status === undefined || item.status === status)
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, limit);
    }
    analysisRelationAction(input   
                   
                       
                                  
                      
     )                 {
        const repo = this.analysisRepo;
        const relations = repo.listRelations();
        const index = relations.findIndex((item) => item.id === input.id);
        if (index < 0)
            throw memoryError('RELATION_NOT_FOUND', `关系 ${input.id} 不存在`);
        const current = relations[index] ;
        const statusMap                                 = { confirm: 'confirmed', reject: 'rejected', ignore: 'ignored', reopen: 'suggested', pending: 'pending_review' };
        const status = statusMap[input.action];
        if (status === undefined)
            throw memoryError('RELATION_ACTION_INVALID', `不支持的关系操作：${input.action}`);
        const relationshipType = typeof input.relationshipType === 'string' && input.relationshipType !== ''
            ? input.relationshipType                
            : current.relationshipType;
        const next                 = {
            ...current,
            status,
            relationshipType,
            ...(typeof input.note === 'string' ? { note: input.note } : {}),
            updatedAt: Date.now(),
        };
        relations[index] = next;
        repo.saveRelations(relations);
        return next;
    }
    analysisCreateRelation(input   
                               
                               
                                  
                              
                                   
     )                 {
        if (typeof input.sourceEntityId !== 'string' || input.sourceEntityId === '' || typeof input.targetEntityId !== 'string' || input.targetEntityId === '') {
            throw memoryError('RELATION_INPUT_INVALID', 'sourceEntityId / targetEntityId 必填');
        }
        const repo = this.analysisRepo;
        const relations = repo.listRelations();
        const type = (input.relationshipType ?? 'manual')                ;
        const existing = relations.find((item) => ((item.sourceEntityId === input.sourceEntityId && item.targetEntityId === input.targetEntityId)
            || (item.sourceEntityId === input.targetEntityId && item.targetEntityId === input.sourceEntityId)) && item.relationshipType === type);
        if (existing !== undefined)
            throw memoryError('RELATION_EXISTS', '这两个实体之间已存在同类型关系');
        const now = Date.now();
        const record                 = {
            id: `rel-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
            sourceEntityId: input.sourceEntityId,
            targetEntityId: input.targetEntityId,
            relationshipType: type,
            status: 'confirmed',
            confidenceScore: type === 'manual' ? 1 : 0.8,
            strength: type === 'manual' ? 'strong' : 'medium',
            evidence: [{ kind: type === 'reasoning' ? 'reasoning' : 'manual', text: input.evidenceText ?? '用户手动建立的关系', memoryIds: Array.isArray(input.sourceMemoryIds) ? input.sourceMemoryIds.map(String) : [] }],
            sourceMemoryIds: Array.isArray(input.sourceMemoryIds) ? input.sourceMemoryIds.map(String) : [],
            inferred: type === 'reasoning',
            analysisVersion: '1',
            createdAt: now,
            updatedAt: now,
        };
        relations.push(record);
        repo.saveRelations(relations);
        return record;
    }
    analysisConflicts(input   
                        
                       
      = {})                   {
        const limit = Math.max(1, Math.min(500, Math.floor(Number(input.limit) || 200)));
        const status = typeof input.status === 'string' && input.status !== '' ? input.status : undefined;
        return this.analysisRepo.listConflicts()
            .filter((item) => status === undefined || item.status === status)
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, limit);
    }
    analysisConflictAction(input   
                   
                       
                             
     )                 {
        const repo = this.analysisRepo;
        const conflicts = repo.listConflicts();
        const index = conflicts.findIndex((item) => item.id === input.id);
        if (index < 0)
            throw memoryError('CONFLICT_NOT_FOUND', `冲突 ${input.id} 不存在`);
        const statusMap                                           = { confirmed: 'confirmed', resolved: 'resolved', ignored: 'ignored', pending: 'pending_review' };
        const status = statusMap[input.action];
        if (status === undefined)
            throw memoryError('CONFLICT_ACTION_INVALID', `不支持的冲突操作：${input.action}`);
        const current = conflicts[index] ;
        const next                 = {
            ...current,
            status,
            updatedAt: Date.now(),
            ...(status === 'resolved' ? { resolution: { action: 'resolved', note: typeof input.resolution === 'string' ? input.resolution : undefined, decidedAt: Date.now() } } : {}),
        };
        conflicts[index] = next;
        repo.saveConflicts(conflicts);
        return next;
    }
    analysisClusters()                     {
        return this.readAnalysisSnapshot().clusters;
    }
    analysisEvolution(input   
                        
                       
      = {})            {
        const limit = Math.max(1, Math.min(500, Math.floor(Number(input.limit) || 200)));
        const tracks = this.readAnalysisSnapshot().evolution           
                              
          ;
        const entity = typeof input.entity === 'string' && input.entity !== '' ? input.entity : undefined;
        return tracks.filter((track) => entity === undefined || track.entityId === entity).slice(0, limit);
    }
    analysisPaths(input   
                     
                   
                         
     )   
                               
      {
        if (typeof input.from !== 'string' || input.from === '' || typeof input.to !== 'string' || input.to === '') {
            throw memoryError('ANALYSIS_INPUT_INVALID', 'from / to 必填');
        }
        const from = input.from, to = input.to;
        if (from === to)
            return { paths: [] };
        const maxHops = Math.max(2, Math.min(3, Math.floor(Number(input.maxHops) || 3)));
        const graph = this.analysisGraph();
        const labelOf = new Map(graph.nodes.map((node) => [node.id, node.label]));
        if (!labelOf.has(from) || !labelOf.has(to))
            return { paths: [] };
        const adjacency = new Map                
                       
                               
                               
           ();
        for (const edge of graph.edges) {
            const entry = { to: edge.b, confidence: edge.confidence, confirmed: edge.status === 'confirmed' };
            const reverse = { to: edge.a, confidence: edge.confidence, confirmed: edge.status === 'confirmed' };
            if (!adjacency.has(edge.a))
                adjacency.set(edge.a, []);
            if (!adjacency.has(edge.b))
                adjacency.set(edge.b, []);
            adjacency.get(edge.a) .push(entry);
            adjacency.get(edge.b) .push(reverse);
        }
        const found         
                          
                               
                               
           = [];
                     
                       
                          
                               
                               
          
        let frontier         = [{ id: from, ids: [from], confidence: 1, confirmed: true }];
        const seenDepth = new Map                ([[from, 0]]);
        for (let hop = 1; hop <= maxHops && found.length < 5; hop++) {
            const next         = [];
            for (const node of frontier) {
                for (const edge of adjacency.get(node.id) ?? []) {
                    if (node.ids.includes(edge.to))
                        continue;
                    const candidate       = {
                        id: edge.to,
                        ids: [...node.ids, edge.to],
                        confidence: node.confidence * edge.confidence,
                        confirmed: node.confirmed && edge.confirmed,
                    };
                    if (edge.to === to) {
                        found.push({ ids: candidate.ids, confidence: candidate.confidence, confirmed: candidate.confirmed });
                        continue;
                    }
                    const previousDepth = seenDepth.get(edge.to);
                    if (previousDepth !== undefined && previousDepth <= hop)
                        continue;
                    seenDepth.set(edge.to, hop);
                    next.push(candidate);
                }
            }
            frontier = next;
        }
        const now = Date.now();
        return {
            paths: found.slice(0, 5).map((item) => ({
                id: `path-${item.ids.join('-')}`,
                fromEntityId: from,
                toEntityId: to,
                path: item.ids,
                labels: item.ids.map((id) => labelOf.get(id) ?? id),
                confidence: Math.min(1, item.confidence),
                inferred: !item.confirmed,
                relationshipType: 'reasoning',
                evidence: [{ kind: 'reasoning', text: `多跳路径：${item.ids.map((id) => labelOf.get(id) ?? id).join(' → ')}`, memoryIds: [] }],
                sourceMemoryIds: [],
                analysisVersion: '1',
                createdAt: now,
                updatedAt: now,
            })),
        };
    }
            buildAnalysisGraph()   
                      
                       
                          
                         
                          
           
                      
                      
                      
                           
                           
                         
                               
                              
           
                             
      {
        this.discoverScopes();
        const now = Date.now();
        const nodeById = new Map          
                       
                          
                         
                          
          ();
        const seenMemoryIds = new Set        ();
        for (const scopeStore of this.store.allScopes()) {
            for (const rec of scopeStore.records.values()) {
                if (!isRecordVisible(rec, { now, includeDormant: true }))
                    continue;
                if (seenMemoryIds.has(rec.id))
                    continue;
                seenMemoryIds.add(rec.id);
                for (const entity of extractEntities(rec.content, { tags: rec.tags })) {
                    const id = entityNodeId(entity.type, entity.normalized);
                    const node = nodeById.get(id);
                    if (node === undefined)
                        nodeById.set(id, { id, label: entity.label, type: entity.type, count: 1 });
                    else
                        node.count++;
                }
            }
        }
        const relations = this.analysisRepo.listRelations().filter((item) => item.status === 'confirmed' || item.status === 'suggested');
        const degree = new Map                ();
        for (const relation of relations) {
            degree.set(relation.sourceEntityId, (degree.get(relation.sourceEntityId) ?? 0) + 1);
            degree.set(relation.targetEntityId, (degree.get(relation.targetEntityId) ?? 0) + 1);
        }
        const connected = [...nodeById.values()].filter((node) => (degree.get(node.id) ?? 0) > 0);
        const pool = connected.length > 0 ? connected : [...nodeById.values()];
        const nodes = pool
            .sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0)
            || b.count - a.count
            || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
            .slice(0, 300);
        const nodeIds = new Set(nodes.map((node) => node.id));
        const edges = relations
            .filter((relation) => nodeIds.has(relation.sourceEntityId) && nodeIds.has(relation.targetEntityId))
            .map((relation) => ({ a: relation.sourceEntityId, b: relation.targetEntityId, weight: Math.max(1, Math.round(relation.confidenceScore * 10)), status: relation.status, type: relation.relationshipType, confidence: relation.confidenceScore, inferred: relation.inferred }));
        return { nodes, edges, generatedAt: Date.now() };
    }
    analysisGraph()   
                      
                       
                          
                         
                          
           
                      
                      
                      
                           
                           
                         
                               
                              
           
      {
        return this.buildAnalysisGraph();
    }
    candidateRecords()                 {
        this.discoverScopes();
        const out                 = [];
        for (const scopeStore of this.store.allScopes()) {
            for (const rec of scopeStore.records.values()) {
                if (isCandidateRecord(rec) && !isTombstonedRecord(rec))
                    out.push(rec);
            }
        }
        out.sort((a, b) => b.updatedAt - a.updatedAt);
        return out;
    }
            ensureMetacognitionLoaded()       {
        if (this.metacognitionLoaded)
            return;
        this.metacognitionLoaded = true;
        this.calibrationCache = null;
        const file = join(this.cfg.storeDir, 'metacognition.json');
        try {
            if (!existsSync(file))
                return;
            const parsed = JSON.parse(readFileSync(file, 'utf8'))     
                                  
             ;
            if (!Array.isArray(parsed.samples))
                return;
            this.metacognitionSamples = parsed.samples
                .filter((sample)                                => sample !== null && typeof sample === 'object'
                    && typeof (sample     
                                             
                     ).confidence === 'number'
                    && typeof (sample     
                                          
                     ).correct === 'boolean')
                .slice(-2000)
                .map((sample) => ({
                    confidence: sample.confidence,
                    correct: sample.correct,
                    source: typeof sample.source === 'string' ? sample.source : 'unknown',
                    ...(typeof sample.at === 'number' ? { at: sample.at } : {}),
                }));
        }
        catch {
            this.metacognitionSamples = [];
        }
    }
            recordCandidateOutcome(record              , accepted         )       {
        this.ensureMetacognitionLoaded();
        const confidence = typeof (record     
                                 
         ).confidence === 'number' && Number.isFinite((record     
                                 
         ).confidence)
            ? Number((record     
                                         
                 ).confidence)
            : 0.5;
        const trust = (record     
                            
         ).trust;
        const source = typeof trust === 'string' && trust.trim() !== ''
            ? trust.trim()
            : typeof record.source?.origin === 'string' ? record.source.origin : 'unknown';
        this.metacognitionSamples.push({
            confidence: Math.min(1, Math.max(0, confidence)),
            correct: accepted,
            source,
            at: Date.now(),
        });
        if (this.metacognitionSamples.length > 2000)
            this.metacognitionSamples = this.metacognitionSamples.slice(-2000);
        this.calibrationCache = null;
        try {
            mkdirSync(this.cfg.storeDir, { recursive: true });
            const file = join(this.cfg.storeDir, 'metacognition.json');
            const tmp = `${file}.${process.pid}.tmp`;
            writeFileSync(tmp, `${JSON.stringify({ version: 1, samples: this.metacognitionSamples }, null, 2)}\n`, 'utf8');
            renameSync(tmp, file);
        }
        catch (error) { noteError('source/memory-local/src/index.ts:metacognition', error); }
    }
            calibration()                    {
        this.ensureMetacognitionLoaded();
        if (this.calibrationCache === null)
            this.calibrationCache = calibrationReport(this.metacognitionSamples);
        return this.calibrationCache;
    }
    metacognitionReport()                    {
        return this.calibration();
    }
    readRuntimeState(key        )          {
        if (this.runtimeStateCache === null) {
            this.runtimeStateCache = {};
            try {
                const file = join(this.cfg.storeDir, 'runtime-state.json');
                if (existsSync(file)) {
                    const parsed = JSON.parse(readFileSync(file, 'utf8'))           ;
                    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed))
                        this.runtimeStateCache = parsed                           ;
                }
            }
            catch {
                this.runtimeStateCache = {};
            }
        }
        return this.runtimeStateCache[key];
    }
    writeRuntimeState(key        , value         )       {
        this.readRuntimeState('');
        if (value === undefined)
            delete this.runtimeStateCache [key];
        else
            this.runtimeStateCache [key] = value;
        try {
            mkdirSync(this.cfg.storeDir, { recursive: true });
            const file = join(this.cfg.storeDir, 'runtime-state.json');
            const tmp = `${file}.${process.pid}.tmp`;
            writeFileSync(tmp, `${JSON.stringify(this.runtimeStateCache, null, 2)}\n`, 'utf8');
            renameSync(tmp, file);
        }
        catch (error) { noteError('source/memory-local/src/index.ts:runtime-state', error); }
    }
    approveCandidate(id        )                           {
        const located = this.store.scopeOf(id);
        if (located === undefined || (located.record                                          ).candidate !== true)
            return undefined;
        const target = located.store.records.get(id);
        if (target === undefined)
            return undefined;
        const reflection = (target                                                       ).reflection;
        if (reflection !== undefined && reflection.status === 'candidate')
            (target                                                       ).reflection = { ...reflection, status: 'adopted' };
        delete (target                                          ).candidate;
        this.recordCandidateOutcome(target, true);
        target.updatedAt = Date.now();
        located.store.insert(target);
        this.store.scheduleFlush();
        this.ledger.append('save', target.id, target.scope);
        this.events.saved({ scope: target.scope, id: target.id, kind: target.kind, chars: target.content.length, deduped: false });
        return target;
    }
    rejectCandidate(id        )                      {
        const located = this.store.scopeOf(id);
        if (located === undefined || (located.record                                          ).candidate !== true)
            return { removed: 0 };
        const removed = located.store.remove(id) ? 1 : 0;
        if (removed > 0) {
            this.recordCandidateOutcome(located.record, false);
            this.ledger.append('forget', id, located.store.scope);
            this.events.forgotten({ scope: located.store.scope, ids: [id] });
            this.associations.forget([id]);
            this.store.scheduleFlush();
        }
        return { removed };
    }
    prospectiveRecords(input   
                     
                           
                                        
                        
      = {})                 {
        const now = input.now ?? Date.now();
        const horizon = Math.max(0, input.horizonMs ?? 3 * 86400000);
        this.discoverScopes();
        const wanted = input.scopes !== undefined ? new Set(input.scopes.map((scope) => this.canonicalScope(scope))) : undefined;
        const archived = this.archivedScopeKeys();
        const visibleFilter = input.agent !== undefined ? this.visibilityFilterFor(input.agent) : undefined;
        const blockedFilter = this.blockFilter({
            ...(input.agent !== undefined ? { agent: input.agent } : {}),
            ...(input.scopes !== undefined ? { scopes: [...input.scopes] } : {}),
        });
        const out                 = [];
        for (const scopeStore of this.store.allScopes()) {
            if (wanted !== undefined && !wanted.has(scopeStore.scope))
                continue;
            if (archived.has(scopeStore.scope))
                continue;
            for (const rec of scopeStore.records.values()) {
                const due = (rec                                      ).dueAt;
                if (typeof due !== 'number' || !Number.isFinite(due) || due > now + horizon)
                    continue;
                if (!isRecordVisible(rec, { now }))
                    continue;
                if (visibleFilter !== undefined && !visibleFilter(rec.scope, rec.kind))
                    continue;
                if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                    continue;
                out.push(rec);
            }
        }
        out.sort((a, b) => (a                                     ).dueAt  - (b                                     ).dueAt );
        return out;
    }
    migratePiiEncryption(options   
                         
      = {})   
                        
                        
                         
                       
                      
                                        
      {
        if (!this.cfg.security.encryptSecrets)
            return { scanned: 0, matched: 0, wouldTag: 0, tagged: 0, ids: [], skipped: 'encryption_disabled' };
        this.discoverScopes();
        const dryRun = options.dryRun === true;
        if (!dryRun && !this.cfg.security.encryptTags.includes('pii'))
            this.cfg.security.encryptTags.push('pii');
        let scanned = 0;
        let matched = 0;
        const ids           = [];
        const touchedScopes = new Set             ();
        for (const scopeStore of this.store.allScopes()) {
            for (const record of [...scopeStore.records.values()]) {
                scanned += 1;
                const text = typeof record.content === 'string' ? record.content : '';
                if (text === '' || text === '[已加密，缺少密钥]')
                    continue;
                const pii = scanMemoryContent(text, { source: { origin: 'explicit' } }).pii;
                if (pii === undefined || pii.length === 0)
                    continue;
                matched += 1;
                const tags = Array.isArray(record.tags) ? record.tags.map(String) : [];
                if (tags.includes('pii'))
                    continue;
                ids.push(record.id);
                if (!dryRun) {
                    scopeStore.insert({ ...record, tags: [...tags, 'pii'] });
                    touchedScopes.add(record.scope);
                }
            }
        }
        if (!dryRun) {
            for (const scope of touchedScopes)
                this.store.compactScope(scope);
        }
        return {
            scanned, matched,
            wouldTag: ids.length,
            tagged: dryRun ? 0 : ids.length,
            ids: ids.slice(0, 50),
        };
    }
    migrateEncryptionAll(options   
                         
      = {})   
                       
                        
                          
                                                                 
      {
        if (!this.cfg.security.encryptSecrets)
            return { scopes: 0, records: 0, rewritten: 0, skipped: 'encryption_disabled' };
        if (!this.cfg.security.encryptAll)
            return { scopes: 0, records: 0, rewritten: 0, skipped: 'encrypt_all_disabled' };
        this.discoverScopes();
        const scopes = this.store.allScopes();
        let records = 0;
        for (const scopeStore of scopes)
            records += scopeStore.records.size;
        if (options.dryRun !== true) {
            for (const scopeStore of scopes) {
                if (scopeStore.records.size > 0)
                    this.store.compactScope(scopeStore.scope);
            }
        }
        return { scopes: scopes.length, records, rewritten: options.dryRun === true ? 0 : records };
    }
    healthReport()               {
        this.discoverScopes();
        const records                 = [];
        const vectors = new Map                      ();
        const retired = new Set        ();
        for (const scopeStore of this.store.allScopes()) {
            for (const rec of scopeStore.records.values()) {
                if (isCandidateRecord(rec))
                    continue;
                records.push(rec);
                if (rec.supersedes !== undefined)
                    retired.add(rec.supersedes);
            }
            for (const [id, vec] of scopeStore.vectors)
                vectors.set(id, vec);
        }
        return computeHealth(records, { vectors, now: Date.now(), excludeFromDuplicates: retired, isMergeable: (a, b) => !hasCriticalDetailConflict(a.content, b.content) });
    }
    async qualitySnapshot(options   
                       
                     
                         
      = {})           
                        
                          
                           
                         
                    
                          
                      
                   {
        this.discoverScopes();
        const now = options.now ?? Date.now();
        const records                 = [];
        for (const scopeStore of this.store.allScopes()) {
            for (const record of scopeStore.records.values()) {
                if (isCandidateRecord(record) || isTombstonedRecord(record))
                    continue;
                records.push(record);
            }
        }
        const limit = Math.max(1, Math.min(30, Math.floor(Number.isFinite(options.limit) ? options.limit           : 8)));
        const samples = buildHardReplaySamples(records, {
            limit,
            now,
            styles: ['window', 'chars', 'common2'],
        });
        if (samples.length === 0)
            return undefined;
        const startedAt = Date.now();
        try {
            const report = await evaluateReplay(async (text, scopes) => (await this.search({
                text,
                scopes: scopes         ,
                topK: 10,
                touch: false,
                rewrite: false,
                rerank: options.rerank === true,
            })).map((hit) => ({ id: hit.record.id })), samples);
            return {
                sampled: report.sampled,
                recallAt5: report.recallAt5,
                recallAt10: report.recallAt10,
                ndcgAt10: report.ndcgAt10,
                mrr: report.mrr,
                latencyMs: Date.now() - startedAt,
                score: report.recallAt5 * 0.5 + report.ndcgAt10 * 0.5,
            };
        }
        catch (error) {
            noteError('source/memory-local/src/index.ts:quality', error);
            return undefined;
        }
    }
    async calibrateAbstention(options   
                       
      = {})                                 {
        this.discoverScopes();
        const now = Date.now();
        const records                 = [];
        for (const scopeStore of this.store.allScopes()) {
            for (const record of scopeStore.records.values()) {
                if (isCandidateRecord(record) || isTombstonedRecord(record))
                    continue;
                records.push(record);
            }
        }
        const before = { minLexRatio: this.cfg.abstention.minLexRatio, minVector: this.cfg.abstention.minVector };
        const limit = Math.max(1, Math.min(8, Math.floor(Number.isFinite(options.limit) ? options.limit           : 3)));
        const positives = buildHardReplaySamples(records, { limit, now, styles: ['window', 'chars', 'common2'] });
        const scopesAll = [...new Set(records.map((record) => record.scope))];
        const probes         
                        
                          
                             
                              
           = positives.map((sample) => ({
            id: sample.id,
            query: sample.query,
            scopes: (sample.scopes ?? [sample.scope])            ,
            negative: false,
        }));
        for (const text of NEGATIVE_QUERIES)
            probes.push({ query: text, scopes: scopesAll, negative: true });
        if (records.length === 0 || probes.length === 0)
            return { samples: 0, llmJudged: 0, baseline: { ...before, accuracy: 0 }, chosen: null, applied: false };
        const invoke = this.llmInvoke;
        const judge = async (query        , content        )                               => {
            if (invoke === null || !this.cfg.llm.enabled)
                return undefined;
            try {
                const text = await invoke({
                    system: '你是记忆检索评审，只输出 JSON。',
                    prompt: `问题：${query}\n候选记忆：${redactSecrets(content).slice(0, 400)}\n这条记忆是否直接回答问题或高度相关？只输出 {"relevant":0或1}`,
                    signal: AbortSignal.timeout(Math.max(1000, this.cfg.llm.timeoutMs * 2)),
                });
                const start = text.indexOf('{');
                const end = text.lastIndexOf('}');
                if (start < 0 || end <= start)
                    return undefined;
                const parsed = JSON.parse(text.slice(start, end + 1))     
                                       
                 ;
                if (parsed.relevant === 1 || parsed.relevant === '1')
                    return true;
                if (parsed.relevant === 0 || parsed.relevant === '0')
                    return false;
                return undefined;
            }
            catch (error) { noteError('source/memory-local/src/index.ts:calibrate-judge', error); return undefined; }
        };
        const rows         
                        
                        
                           
                            
           = [];
        const previousEnabled = this.cfg.abstention.enabled;
        this.cfg.abstention.enabled = false;
        try {
            for (const probe of probes) {
                const hits = await this.search({
                    text: probe.query,
                    scopes: probe.scopes         ,
                    topK: 3,
                    touch: false,
                    rewrite: false,
                    rerank: false,
                    explain: true,
                }         );
                const top = hits[0];
                if (top === undefined)
                    continue;
                const verdict = await judge(probe.query, top.record.content);
                rows.push({
                    lex: top.trace?.lexical?.ratio ?? 0,
                    vec: top.trace?.vector?.score ?? 0,
                    label: verdict ?? (probe.negative ? false : top.record.id === probe.id),
                    judged: verdict !== undefined,
                });
            }
        }
        finally {
            this.cfg.abstention.enabled = previousEnabled;
        }
        const lexGrid = [0.02, 0.04, 0.06, 0.08, 0.12, 0.16];
        const vecGrid = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65];
        const accuracyAt = (minLexRatio        , minVector            
                             
                       
        ) => {
            let correct = 0;
            let tp = 0;
            let fp = 0;
            let fn = 0;
            for (const row of rows) {
                const keep = !(row.lex < minLexRatio && row.vec < minVector);
                if (keep === row.label)
                    correct += 1;
                if (keep && row.label)
                    tp += 1;
                else if (keep)
                    fp += 1;
                else if (row.label)
                    fn += 1;
            }
            const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
            const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
            const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
            return { accuracy: rows.length > 0 ? correct / rows.length : 0, f1 };
        };
        const baselineScore = accuracyAt(before.minLexRatio, before.minVector);
        let chosen   
                                
                              
                             
                       
                 = null;
        for (const minLexRatio of lexGrid) {
            for (const minVector of vecGrid) {
                const score = accuracyAt(minLexRatio, minVector);
                if (chosen === null
                    || score.accuracy > chosen.accuracy
                    || (score.accuracy === chosen.accuracy && score.f1 > chosen.f1))
                    chosen = { minLexRatio, minVector, ...score };
            }
        }
        let applied = false;
        if (chosen !== null && rows.length >= 4 && chosen.accuracy >= baselineScore.accuracy + 0.05) {
            const lexResult = this.setTunableValue('core.abstention.minLexRatio', chosen.minLexRatio);
            const vecResult = this.setTunableValue('core.abstention.minVector', chosen.minVector);
            applied = lexResult.ok && vecResult.ok;
            if (applied)
                this.recordPanelAction('abstention-calibration', {
                    before,
                    chosen: { minLexRatio: chosen.minLexRatio, minVector: chosen.minVector },
                    accuracy: chosen.accuracy,
                    baselineAccuracy: baselineScore.accuracy,
                    samples: rows.length,
                });
        }
        return {
            samples: rows.length,
            llmJudged: rows.filter((row) => row.judged).length,
            baseline: { ...before, accuracy: baselineScore.accuracy },
            chosen,
            applied,
        };
    }
    async rerankComparison(options   
                       
                     
      = {})           
                        
              
                              
                               
                             
                        
                              
                          
          
             
                              
                               
                             
                        
                              
                          
          
                           
                   {
        if (this.llmInvoke === null || !this.cfg.llm.enabled)
            return undefined;
        this.discoverScopes();
        const now = options.now ?? Date.now();
        const records                 = [];
        for (const scopeStore of this.store.allScopes()) {
            for (const record of scopeStore.records.values()) {
                if (isCandidateRecord(record) || isTombstonedRecord(record))
                    continue;
                records.push(record);
            }
        }
        const limit = Math.max(1, Math.min(10, Math.floor(Number.isFinite(options.limit) ? options.limit           : 5)));
        const samples = buildHardReplaySamples(records, {
            limit,
            now,
            styles: ['window', 'chars', 'common2', 'question', 'synonym'],
        });
        if (samples.length === 0)
            return undefined;
        const run = async (rerank         ) => {
            const startedAt = Date.now();
            const report = await evaluateReplay(async (text, scopes) => (await this.search({
                text,
                scopes: scopes         ,
                topK: 10,
                touch: false,
                rewrite: false,
                rerank,
            })).map((hit) => ({ id: hit.record.id })), samples);
            return {
                recallAt5: report.recallAt5,
                recallAt10: report.recallAt10,
                ndcgAt10: report.ndcgAt10,
                mrr: report.mrr,
                latencyMs: Date.now() - startedAt,
                score: report.recallAt5 * 0.5 + report.ndcgAt10 * 0.5,
            };
        };
        const off = await run(false);
        const on = await run(true);
        return {
            sampled: samples.length,
            off,
            on,
            deltaScore: Number((on.score - off.score).toFixed(4)),
        };
    }
    async associativeRecall(input   
                      
                       
      = {})                 
                   
                      
                     
                        
                      
        {
        const blocks = this.coreBlocks();
        const parts = [blocks.goal?.content, blocks.profile?.content, blocks.identity?.content]
            .map((part) => (part ?? '').trim())
            .filter((part) => part !== '');
        const seed = (input.seed ?? parts.join(' ')).trim();
        if (seed === '')
            return [];
        const limit = Math.max(1, Math.min(10, Math.floor(input.limit ?? 3)));
        const hits = await this.search({ text: seed, topK: limit, touch: false, rewrite: false, rerank: false }         );
        return hits.map((hit) => ({
            id: hit.record.id,
            scope: hit.record.scope,
            kind: hit.record.kind,
            content: hit.record.content.length > 120 ? `${hit.record.content.slice(0, 120)}…` : hit.record.content,
            score: hit.score,
        }));
    }
    async proactiveTick(options   
                     
                                
                                
                               
      = {})           
                           
                              
                              
                  
                         
                          
                            
          
                                           
       {
        const now = options.now ?? Date.now();
        const statePath = join(this.cfg.storeDir, 'proactive.json');
        let state              = {};
        try {
            state = JSON.parse(readFileSync(statePath, 'utf8'))               ;
        }
        catch {
            state = {};
        }
        const out   
                               
                                  
                                  
                      
                             
                              
                                
              
                                               
          = { reflected: false, proposalIds: [] };
        if (reflectionDue(state, { now, ...(options.reflectEveryMs !== undefined ? { reflectEveryMs: options.reflectEveryMs } : {}) })) {
            this.runHousekeeping();
            const report = this.insightReport();
            const active = report.signals.filter((signal) => signal.severity !== 'ok');
            if (active.length > 0) {
                const conclusion = report.suggestions[0] ?? '节律自省未发现需要立即处理的问题';
                const recent = this.store.allScopes()
                    .flatMap((scopeStore) => [...scopeStore.records.values()])
                    .filter((record) => !isCandidateRecord(record));
                const seen = hasRecentCandidate(recent.map((record) => ({
                    kind: record.kind,
                    content: record.content,
                    updatedAt: record.updatedAt,
                    ...(record     
                                      
                                                
                          
                     ).reflection?.conclusion !== undefined
                        ? { conclusion: (record     
                                              
                                                        
                                  
                             ).reflection .conclusion  }
                        : {},
                })), conclusion, { now });
                if (!seen) {
                    const saved = await this.save({
                        scope: 'global',
                        kind: 'reflection',
                        content: [
                            `节律自省（${new Date(now).toISOString().slice(0, 10)}）：共 ${report.totals.records} 条记忆。`,
                            ...active.map((signal) => `- ${signal.label}：${signal.detail}`),
                            ...(report.suggestions.length > 0 ? [`建议：${report.suggestions.join(' ')}`] : []),
                        ].join('\n'),
                        importance: 0.5,
                        reflection: JSON.stringify({
                            status: 'candidate',
                            conclusion: report.suggestions[0] ?? '节律自省未发现需要立即处理的问题',
                            evidence: active.map((signal) => `${signal.label}：${signal.detail}`),
                            confidence: 0.6,
                            kindHint: 'note',
                        }),
                    });
                    out.reflectionId = saved.id;
                }
            }
            out.reflected = true;
            state.lastReflectAt = now;
        }
        if (proposalDue(state, { now, ...(options.proposeEveryMs !== undefined ? { proposeEveryMs: options.proposeEveryMs } : {}) })) {
            this.discoverScopes();
            const records         
                           
                             
                                
                                   
                                  
               = [];
            for (const scopeStore of this.store.allScopes()) {
                for (const record of scopeStore.records.values()) {
                    if (isCandidateRecord(record))
                        continue;
                    records.push({ id: record.id, kind: record.kind, content: record.content, importance: record.importance, updatedAt: record.updatedAt });
                }
            }
            for (const candidate of inferGoalCandidates(records, { now })) {
                const saved = await this.save({
                    scope: 'global',
                    kind: 'reflection',
                    content: `候选目标：${candidate.conclusion}`,
                    importance: 0.5,
                    reflection: JSON.stringify({
                        status: 'candidate',
                        conclusion: candidate.conclusion,
                        evidence: candidate.evidence,
                        confidence: candidate.confidence,
                        kindHint: 'goal',
                    }),
                });
                out.proposalIds.push(saved.id);
            }
            state.lastProposeAt = now;
        }
        if (this.cfg.backup.enabled
            && backupDue(state, { now, backupEveryMs: options.backupEveryMs ?? this.cfg.backup.intervalHours * 3600000 })) {
            try {
                const created = this.createBackup(now);
                this.pruneBackups(this.cfg.backup.keep);
                out.backup = created;
                state.lastBackupAt = now;
            }
            catch (error) { noteError("source/memory-local/src/index.ts:backup-tick", error); }
        }
        if (this.cfg.abstention.calibrate && this.cfg.llm.enabled && this.llmInvoke !== null
            && (state.lastCalibrateAt === undefined || now - state.lastCalibrateAt >= 86400000)) {
            try {
                out.abstention = await this.calibrateAbstention();
                state.lastCalibrateAt = now;
            }
            catch (error) { noteError("source/memory-local/src/index.ts:abstention-calibrate", error); }
        }
        try {
            writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        return out;
    }
    eventGraph(scopes                )             {
        this.discoverScopes();
        const stores = scopes === undefined
            ? this.store.allScopes()
            : scopes.map((scope) => this.store.peek(this.canonicalScope(scope))).filter((store)                                     => store !== undefined);
        const key = stores.map((store) => store.scope).sort().join('\u0000');
        const signature = stores
            .map((store) => `${store.scope}:${store.eventVersion}`)
            .sort()
            .join('\u0000');
        const persistable = stores.every((store) => !store.dirty && store.stamp !== '' && store.stamp !== 'missing');
        const diskSignature = persistable ? this.eventGraphDiskSignature(stores) : '';
        const cached = this.eventGraphCache.get(key);
        if (cached !== undefined && cached.signature === signature) {
            if (persistable && cached.persistedSignature !== diskSignature) {
                if (this.writeEventGraphSnapshot(diskSignature, cached.graph))
                    cached.persistedSignature = diskSignature;
            }
            return cached.graph;
        }
        if (persistable) {
            const snapshot = this.readEventGraphSnapshot(diskSignature);
            if (snapshot !== null) {
                this.eventGraphCache.set(key, { signature, graph: snapshot, persistedSignature: diskSignature });
                while (this.eventGraphCache.size > 32)
                    this.eventGraphCache.delete(this.eventGraphCache.keys().next().value          );
                return snapshot;
            }
        }
        const records                 = [];
        for (const store of stores)
            for (const record of store.records.values())
                records.push(record);
        const graph = buildEventGraph(records);
        const entry   
                              
                                        
                              
          = { signature, graph };
        if (persistable && this.writeEventGraphSnapshot(diskSignature, graph))
            entry.persistedSignature = diskSignature;
        this.eventGraphCache.set(key, entry);
        while (this.eventGraphCache.size > 32)
            this.eventGraphCache.delete(this.eventGraphCache.keys().next().value          );
        return graph;
    }
            eventGraphCachePath()         {
        return join(this.cfg.storeDir, 'event-graph-cache.json');
    }
            eventGraphDiskSignature(stores              )         {
        return stores
            .map((store) => `${store.scope}:${store.stamp}`)
            .sort()
            .join('\u0000');
    }
            readEventGraphSnapshot(signature        )                    {
        const file = this.eventGraphCachePath();
        if (!existsSync(file))
            return null;
        try {
            const raw = JSON.parse(readFileSync(file, 'utf8'))     
                                  
                                    
                                
             ;
            if (raw.version !== 1 || typeof raw.signature !== 'string' || raw.signature !== signature)
                return null;
            const graph = raw.graph                                   ;
            if (graph === undefined || !Array.isArray(graph.facts) || !Array.isArray(graph.episodes) || !Array.isArray(graph.causalEdges))
                return null;
            return graph              ;
        }
        catch (error) {
            noteError('source/memory-local/src/index.ts:event-graph-cache-read', error);
            return null;
        }
    }
            writeEventGraphSnapshot(signature        , graph            )          {
        const file = this.eventGraphCachePath();
        const tmp = `${file}.tmp`;
        try {
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(tmp, JSON.stringify({ version: 1, signature, graph }), 'utf8');
            renameSync(tmp, file);
            return true;
        }
        catch (error) {
            noteError('source/memory-local/src/index.ts:event-graph-cache-write', error);
            try {
                rmSync(tmp, { force: true });
            }
            catch (cleanupError) { noteError('source/memory-local/src/index.ts:event-graph-cache-cleanup', cleanupError); }
            return false;
        }
    }
    eventGraphView(input   
                               
                        
                                 
                                    
                                 
                                    
                                    
      = {})   
                          
                      
                        
      {
        this.discoverScopes();
        const wanted = input.scopes === undefined
            ? this.store.allScopes().map((store) => store.scope)
            : input.scopes.map((scope) => this.canonicalScope(scope));
        const archivedScopes = this.archivedScopeKeys();
        const stores               = [];
        const seen = new Set             ();
        for (const scope of wanted) {
            if (seen.has(scope))
                continue;
            seen.add(scope);
            if (archivedScopes.has(scope))
                continue;
            const store = this.store.peek(scope);
            if (store !== undefined)
                stores.push(store);
        }
        const visibleFilter = input.agent !== undefined ? this.visibilityFilterFor(input.agent) : undefined;
        const blockedFilter = this.blockFilter({
            ...(input.agent !== undefined ? { agent: input.agent } : {}),
            ...(input.scopes !== undefined ? { scopes: wanted } : {}),
        });
        const retired = input.includeSuperseded === true ? new Set        () : new Set(this.supersededIds(wanted));
        const now = Date.now();
        const records                 = [];
        for (const store of stores) {
            for (const record of store.records.values()) {
                if (retired.has(record.id))
                    continue;
                if (input.includeExpired !== true && record.expiredAt !== undefined && record.expiredAt < now)
                    continue;
                if (!isRecordVisible(record, {
                    includeDormant: input.includeDormant === true,
                    includeTombstoned: input.includeTombstoned === true,
                    includeExpired: input.includeExpired === true,
                    includeCandidates: input.includeCandidates === true,
                    now,
                }))
                    continue;
                if (visibleFilter !== undefined && !visibleFilter(record.scope, record.kind))
                    continue;
                if (blockedFilter !== undefined && blockedFilter({ id: record.id, scope: record.scope }))
                    continue;
                records.push(record);
            }
        }
        const graph = buildEventGraph(records);
        return { graph, total: records.length, visible: graph.facts.length };
    }
    eventTimeline(query   
                               
                           
                      
                    
                    
                          
                       
      = {})                   {
        return queryEventTimeline(this.eventGraph(query.scopes), query);
    }
    insightReport()                                       {
        this.discoverScopes();
        const records                 = [];
        for (const scopeStore of this.store.allScopes()) {
            for (const record of scopeStore.records.values())
                if (!isCandidateRecord(record))
                    records.push(record);
        }
        const conflicts = this.listConflicts().length;
        let healthScore                    ;
        try {
            healthScore = this.healthReport().score;
        }
        catch {
            healthScore = undefined;
        }
        return buildInsight(records, {
            conflicts,
            ...(healthScore !== undefined ? { healthScore } : {}),
        });
    }
    listConflicts()         
                   
                      
                        
                               
                                   
                          
       {
        this.discoverScopes();
        const out         
                       
                          
                            
                                   
                                       
                              
           = [];
        for (const scopeStore of this.store.allScopes()) {
            for (const rec of scopeStore.records.values()) {
                if (isCandidateRecord(rec))
                    continue;
                const cognitive = rec     
                                            
                                                
                 ;
                if (!Array.isArray(cognitive.conflictWith) || cognitive.conflictWith.length === 0)
                    continue;
                out.push({
                    id: rec.id,
                    scope: rec.scope,
                    content: rec.content,
                    conflictWith: cognitive.conflictWith,
                    conflictConfidence: Number.isFinite(cognitive.conflictConfidence) ? Number(cognitive.conflictConfidence) : 0,
                    updatedAt: rec.updatedAt,
                });
            }
        }
        return out.sort((a, b) => b.conflictConfidence - a.conflictConfidence || b.updatedAt - a.updatedAt);
    }
    resolveConflictRecord(id        )   
                         
                       
                       
                           
                          
      {
        const located = this.store.scopeOf(id);
        if (located === undefined)
            throw memoryError('RECORD_NOT_FOUND', `id ${id} not found`);
        const record = located.record                    
                                    
         ;
        const targetId = (record.conflictWith ?? [])[0];
        if (targetId === undefined)
            throw memoryError('CONFLICT_NOT_FOUND', `record ${id} has no conflict target`);
        const older = this.store.scopeOf(targetId)?.record;
        if (older === undefined)
            throw memoryError('CONFLICT_NOT_FOUND', `conflict target ${targetId} not found`);
        const decision = resolveConflict({ newer: record, older, options: this.conflictResolveOptions() });
        const applied = applyConflictResolution(this.store, decision);
        if (applied.applied) {
            const current = this.store.scopeOf(id)?.record                    
                                        
                                            
             ;
            if (current !== undefined && applied.action !== 'keep-both') {
                const next = { ...current };
                delete next.conflictWith;
                delete next.conflictConfidence;
                this.store.scopeOf(id)?.store.insert(next);
            }
            this.store.scheduleFlush();
        }
        return { applied: applied.applied, action: applied.action, reason: applied.reason, confidence: decision.confidence, updated: applied.updated };
    }
            conflictResolveOptions()                 {
        const kernel = this.cfg.cognitive.kernel.resolve;
        return {
            evidenceWeight: kernel.evidenceWeight,
            credibilityWeight: kernel.credibilityWeight,
            timeWeight: kernel.timeWeight,
            invalidateThreshold: kernel.invalidateThreshold,
            keepThreshold: kernel.keepThreshold,
            highContradiction: kernel.highContradiction,
            lowContradiction: kernel.lowContradiction,
            ...resolveOptionsForPolicy(this.cfg.cognitive.conflictInvalidation),
        };
    }
            async askLlmForConflictDecision(newer              , older              , ruleDecision                  )           
                                    
                       
       {
        const invoke = this.llmInvoke;
        if (invoke === null || !this.cfg.llm.enabled)
            return { reason: '' };
        try {
            const settings = this.injectSettings().autoAdjudicate;
            const prompt = [
                `新记忆（${newer.id}）：${String(newer.content ?? '').slice(0, 600)}`,
                `旧记忆（${older.id}）：${String(older.content ?? '').slice(0, 600)}`,
                `规则初判：${ruleDecision.action}，置信度 ${ruleDecision.confidence.toFixed(2)}，原因 ${ruleDecision.reason}`,
                '判断两条记忆的关系，action 只能取：invalidate-old（旧记忆过时或被新记忆纠正）、merge（两条合成一条更完整的新内容，必须给出 content）、keep-both（互补，都保留）。',
                '只输出一行 JSON，不要解释：{"action":"invalidate-old|merge|keep-both","confidence":0到1,"reason":"一句话理由","content":"仅 merge 时提供合并后的正文"}',
            ].join('\n');
            const text = await invoke({
                system: '你是记忆冲突仲裁器，只输出 JSON。',
                prompt,
                signal: AbortSignal.timeout(Math.max(1000, this.cfg.llm.timeoutMs * 2)),
            });
            const start = text.indexOf('{');
            const end = text.lastIndexOf('}');
            if (start < 0 || end <= start)
                return { reason: '' };
            const parsed = JSON.parse(text.slice(start, end + 1))     
                                 
                                     
                                 
                                  
             ;
            const action = parsed.action;
            if (action !== 'invalidate-old' && action !== 'merge' && action !== 'keep-both')
                return { reason: '' };
            const reason = typeof parsed.reason === 'string' ? parsed.reason.slice(0, 200) : '';
            if (action === 'keep-both')
                return { reason };
            const confidence = typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
                ? Math.min(1, Math.max(0, parsed.confidence))
                : 0;
            if (confidence < settings.minConfidence)
                return { reason };
            const decision                   = { ...ruleDecision, action, confidence };
            if (action === 'invalidate-old')
                decision.validUntil = Date.now();
            if (action === 'merge') {
                const merged = typeof parsed.content === 'string' ? parsed.content.trim() : '';
                const tags = [...new Set([...(newer.tags ?? []), ...(older.tags ?? [])].map(String))];
                const importance = Math.max(newer.importance ?? 0, older.importance ?? 0);
                decision.merge = merged !== ''
                    ? { content: merged.slice(0, 1200), tags, importance }
                    : { content: String(newer.content ?? ''), tags, importance };
            }
            return { decision, reason };
        }
        catch (error) { noteError('source/memory-local/src/index.ts:conflict-llm', error); return { reason: '' }; }
    }
            async arbitrateConflictWithLlm(newer              , older              , ruleDecision                  )                {
        if (this.llmInvoke === null)
            return;
        const verdict = await this.askLlmForConflictDecision(newer, older, ruleDecision);
        const decision = verdict.decision;
        if (decision === undefined)
            return;
        const applied = applyConflictResolution(this.store, decision);
        this.recordPanelAction('ai-conflict-arbitration', {
            action: decision.action,
            confidence: decision.confidence,
            reason: verdict.reason,
            newerId: newer.id,
            olderId: older.id,
            rule: { action: ruleDecision.action, confidence: ruleDecision.confidence },
            applied: applied.applied,
            appliedReason: applied.reason,
        });
        if (applied.applied) {
            for (const id of [newer.id, older.id]) {
                const located = this.store.scopeOf(id);
                if (located !== undefined) {
                    clearConflict(located.record);
                    located.store.insert(located.record);
                }
            }
            this.store.scheduleFlush();
        }
    }
    autoAdjudicate(now = Date.now())   
                    
                            
                            
                         
          
                     
                             
                             
          
                      
                            
                             
          
      {
        const settings = this.injectSettings().autoAdjudicate;
        const conflicts = { scanned: 0, applied: 0, kept: 0 };
        const candidates = { approved: 0, rejected: 0 };
        const reflections = { adopted: 0, rejected: 0 };
        this.discoverScopes();
        if (settings.conflicts) {
            for (const scopeStore of this.store.allScopes()) {
                for (const rec of [...scopeStore.records.values()]) {
                    const ids = (rec                   ).conflictWith;
                    if (!Array.isArray(ids) || ids.length === 0 || isTombstonedRecord(rec))
                        continue;
                    conflicts.scanned += 1;
                    let appliedAny = false;
                    let uncertain   
                                            
                                            
                                                   
                                 ;
                    for (const otherId of ids) {
                        if (typeof otherId !== 'string' || otherId === '' || otherId === rec.id)
                            continue;
                        const other = this.store.scopeOf(otherId)?.record;
                        if (other === undefined)
                            continue;
                        const newer = rec.updatedAt >= other.updatedAt ? rec : other;
                        const older = newer.id === rec.id ? other : rec;
                        try {
                            const similarity = (rec                   ).conflictConfidence;
                            const decision = resolveConflict({
                                newer,
                                older,
                                ...(typeof similarity === 'number' && Number.isFinite(similarity) ? { evidence: { similarity } } : {}),
                                options: this.conflictResolveOptions(),
                            });
                            if ((decision.action === 'invalidate-old' || decision.action === 'merge')
                                && decision.confidence >= settings.minConfidence) {
                                const applied = applyConflictResolution(this.store, decision);
                                if (applied.applied) {
                                    appliedAny = true;
                                    conflicts.applied += 1;
                                    break;
                                }
                            }
                            else if (uncertain === undefined) {
                                uncertain = { newer, older, decision };
                            }
                        }
                        catch (error) { noteError("source/memory-local/src/index.ts", error); }
                    }
                    const located = this.store.scopeOf(rec.id);
                    if (located !== undefined) {
                        clearConflict(located.record);
                        located.store.insert(located.record);
                    }
                    if (!appliedAny) {
                        conflicts.kept += 1;
                        if (settings.llmArbitration && this.llmInvoke !== null && uncertain !== undefined
                            && (uncertain.decision.action === 'keep-both' || uncertain.decision.confidence < settings.minConfidence))
                            void this.arbitrateConflictWithLlm(uncertain.newer, uncertain.older, uncertain.decision);
                    }
                }
            }
            this.store.scheduleFlush();
        }
        if (settings.candidates || settings.reflections) {
            const pending = this.store.allScopes()
                .flatMap((scopeStore) => [...scopeStore.records.values()])
                .filter((rec) => isCandidateRecord(rec) && !isTombstonedRecord(rec));
            for (const rec of pending) {
                const reflection = (rec                                                                            ).reflection;
                const isReflection = reflection !== undefined && reflection.status === 'candidate';
                if (isReflection ? !settings.reflections : !settings.candidates)
                    continue;
                const confidence = typeof (rec                                           ).confidence === 'number'
                    ? Number((rec                                         ).confidence)
                    : typeof reflection?.confidence === 'number' ? reflection.confidence : 0.5;
                const conflictIds = (rec                   ).conflictWith;
                const conflicted = Array.isArray(conflictIds) && conflictIds.length > 0;
                if (confidence >= settings.minConfidence && !conflicted) {
                    this.approveCandidate(rec.id);
                    if (isReflection)
                        reflections.adopted += 1;
                    else
                        candidates.approved += 1;
                }
                else {
                    this.rejectCandidate(rec.id);
                    if (isReflection)
                        reflections.rejected += 1;
                    else
                        candidates.rejected += 1;
                }
            }
        }
        this.recordPanelAction('auto-adjudicate', { at: now, result: { conflicts, candidates, reflections } });
        return { conflicts, candidates, reflections };
    }
    releaseQuarantine(id        )   
                          
      {
        const released = clearQuarantine(this.store, id);
        if (released)
            this.store.scheduleFlush();
        return { released };
    }
    get backupDir()         {
        return join(this.cfg.storeDir, 'backups');
    }
    listBackups()         
                     
                      
                          
       {
        const dir = this.backupDir;
        const out         
                         
                          
                              
           = [];
        try {
            for (const name of readdirSync(dir)) {
                if (!name.endsWith('.jsonl.gz') && !name.endsWith('.jsonl'))
                    continue;
                try {
                    const stat = statSync(join(dir, name));
                    out.push({ name, bytes: stat.size, createdAt: stat.mtimeMs });
                }
                catch (error) { noteError("source/memory-local/src/index.ts", error); }
            }
        }
        catch (error) {
            if ((error                         )?.code !== 'ENOENT')
                noteError("source/memory-local/src/index.ts", error);
        }
        return out.sort((a, b) => b.createdAt - a.createdAt);
    }
    pruneBackups(limit = 20)         {
        const keep = Math.max(1, Math.floor(limit));
        const snapshots = this.listBackups().filter((backup) => backup.name.startsWith('snapshot-'));
        const stale = snapshots.slice(keep);
        let removed = 0;
        for (const backup of stale) {
            try {
                rmSync(join(this.backupDir, backup.name), { force: true });
                removed += 1;
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        }
        return removed;
    }
    createBackup(now = Date.now())   
                     
                      
                        
      {
        const dir = this.backupDir;
        mkdirSync(dir, { recursive: true });
        const name = `snapshot-${new Date(now).toISOString().replace(/[:.]/g, '-')}.jsonl.gz`;
        const file = join(dir, name);
        const result = this.snapshotStore(file);
        try {
            const stamp = name.replace(/^snapshot-/, '').replace(/\.jsonl\.gz$/, '');
            writeFileSync(join(dir, `core-${stamp}.json`), `${JSON.stringify(this.core.snapshot(), null, 2)}\n`, 'utf8');
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        return { name, bytes: result.bytes, records: result.records };
    }
            resolveBackup(name        )   
                     
                     
      {
        const base = basename(String(name ?? ''));
        if (base === '' || base !== name || !/^[\w.\-]+\.jsonl(\.gz)?$/.test(base))
            throw memoryError('BACKUP_NAME_INVALID', `备份文件名非法：${String(name)}`);
        return { base, file: join(this.backupDir, base) };
    }
    restoreBackup(name        )   
                         
                        
      {
        const { base, file } = this.resolveBackup(name);
        const result = this.restoreStore(file);
        const stamp = base.replace(/^snapshot-/, '').replace(/\.jsonl(\.gz)?$/, '');
        const corePath = join(this.backupDir, `core-${stamp}.json`);
        try {
            if (existsSync(corePath))
                this.core.replaceAll(JSON.parse(readFileSync(corePath, 'utf8')));
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        return result;
    }
    readBackup(name        )   
                     
                      
                     
      {
        const { base, file } = this.resolveBackup(name);
        if (!existsSync(file))
            throw memoryError('BACKUP_NOT_FOUND', `备份不存在：${base}`);
        const data = readFileSync(file);
        return { name: base, bytes: data.length, data };
    }
    deleteBackup(name        )   
                     
                         
                        
      {
        const { base, file } = this.resolveBackup(name);
        if (!existsSync(file))
            return { name: base, deleted: false, reason: 'not-found' };
        rmSync(file, { force: true });
        if (base.startsWith('snapshot-')) {
            const stamp = base.replace(/^snapshot-/, '').replace(/\.jsonl(\.gz)?$/, '');
            rmSync(join(this.backupDir, `core-${stamp}.json`), { force: true });
        }
        return { name: base, deleted: true };
    }
    snapshotStore(file        , opts   
                               
                                    
      = {})   
                     
                        
                      
      {
        const result = writeSnapshot(this.store, file, opts);
        return { file: result.file, records: result.records, bytes: result.bytes };
    }
    restoreStore(file        , opts   
                                  
                            
      = {})   
                         
                        
      {
        const result = readSnapshotFile(this.store, file, opts);
        this.store.scheduleFlush();
        return { imported: result.imported, skipped: result.skipped };
    }
    async list(input                  = {})                          {
        const internal = input                       
                                     
                                        
                                        
                            
                               
         ;
        const visibleFilter = internal.agent !== undefined ? this.visibilityFilterFor(internal.agent) : undefined;
        const blockedFilter = this.blockFilter({
            ...(internal.agent !== undefined ? { agent: internal.agent } : {}),
            ...(internal.sessionId !== undefined ? { sessionId: internal.sessionId } : {}),
            ...(input.scope !== undefined ? { scopes: [input.scope] } : input.scopes !== undefined ? { scopes: input.scopes } : {}),
        });
        if (input.scope === undefined && input.scopes !== undefined && input.scopes.length === 0)
            return [];
        const wanted = (input.scope !== undefined
            ? [input.scope]
            : (input.scopes ?? []).length > 0
                ? input.scopes 
                : [this.defaultProjectScope]).map((scope) => this.canonicalScope(scope));
        const seen = new Set             ();
        const stores               = [];
        const archivedScopes = this.archivedScopeKeys();
        for (const scope of wanted) {
            if (seen.has(scope))
                continue;
            seen.add(scope);
            if (archivedScopes.has(scope))
                continue;
            const store = this.store.peek(scope);
            if (store)
                stores.push(store);
        }
        const retired = internal.includeSuperseded ? new Set        () : new Set(this.supersededIds(wanted));
        const now = Date.now();
        const includeDormant = (input     
                                     
         ).includeDormant === true;
        const includeTombstoned = (input     
                                        
         ).includeTombstoned === true;
        const includeCandidates = internal.includeCandidates === true;
        let records                 = [];
        for (const store of stores) {
            for (const rec of store.records.values()) {
                if (retired.has(rec.id))
                    continue;
                if (internal.includeExpired !== true && rec.expiredAt !== undefined && rec.expiredAt < now)
                    continue;
                if (!isRecordVisible(rec, { includeDormant, includeTombstoned, includeExpired: internal.includeExpired === true, includeCandidates, now }))
                    continue;
                records.push(rec);
            }
        }
        if (input.kind)
            records = records.filter((r) => r.kind === input.kind);
        if (visibleFilter !== undefined)
            records = records.filter((r) => visibleFilter(r.scope, r.kind));
        if (blockedFilter !== undefined)
            records = records.filter((r) => !blockedFilter({ id: r.id, scope: r.scope }));
        records.sort((a, b) => b.updatedAt - a.updatedAt);
        return records.slice(0, input.limit ?? 50);
    }
    getByIds(ids          , agentOrOpts          )                 {
        const isTrackUseOpts = agentOrOpts !== null && typeof agentOrOpts === 'object' && 'trackUse' in (agentOrOpts                           );
        const opts = (isTrackUseOpts ? agentOrOpts : {})     
                               
                             
         ;
        const quality = Math.min(5, Math.max(1, typeof opts.quality === 'number' && Number.isFinite(opts.quality) ? opts.quality : 3));
        const agent = isTrackUseOpts ? undefined : agentOrOpts;
        this.discoverScopes();
        const scopes = this.store.allScopes();
        const archivedScopes = this.archivedScopeKeys();
        const blockedFilter = agent !== undefined ? this.blockFilter({ agent }) : undefined;
        const out                 = [];
        const seen = new Set        ();
        for (const token of ids) {
            if (typeof token !== 'string' || token.length === 0)
                continue;
            for (const s of scopes) {
                if (archivedScopes.has(s.scope))
                    continue;
                for (const rec of s.records.values()) {
                    if (seen.has(rec.id))
                        continue;
                    if (rec.id === token || rec.id.startsWith(token)) {
                        if (blockedFilter !== undefined && blockedFilter({ id: rec.id, scope: rec.scope }))
                            continue;
                        seen.add(rec.id);
                        out.push(rec);
                    }
                }
            }
        }
        if (opts.trackUse === true && out.length > 0) {
            if (this.lastSearchRanks.size > 0) {
                this.recordFusionFeedback(this.lastSearchRanks, out.map((record) => record.id));
                this.lastSearchRanks = new Map();
            }
            const now = Date.now();
            if (out.length > 1)
                this.associations.strengthen(out.map((record) => record.id), 1, now);
            for (const rec of out) {
                if (!isRecordVisible(rec, { now }))
                    continue;
                try {
                    const next = updateAfterUse({
                        stability: (rec     
                                               
                         ).stability,
                        difficulty: (rec     
                                                
                         ).difficulty,
                        utility: (rec     
                                             
                         ).utility,
                        useCount: (rec     
                                              
                         ).useCount,
                        lastUsedAt: (rec     
                                                
                         ).lastUsedAt,
                    }, quality, now);
                    this.store.updateMetrics(rec.id, next);
                }
                catch (error) { noteError("source/memory-local/src/index.ts", error); }
            }
            this.store.scheduleFlush();
        }
        return out;
    }
    recordOutcome(ids                   , quality = 3)                                     {
        const wanted = new Set(ids.filter((id)               => typeof id === 'string' && id !== ''));
        if (wanted.size === 0)
            return { updated: 0, ids: [] };
        this.discoverScopes();
        const archived = this.archivedScopeKeys();
        const now = Date.now();
        const q = Math.min(5, Math.max(1, typeof quality === 'number' && Number.isFinite(quality) ? quality : 3));
        const updatedIds           = [];
        const observations                           = [];
        for (const s of this.store.allScopes()) {
            if (archived.has(s.scope))
                continue;
            for (const rec of s.records.values()) {
                if (!wanted.has(rec.id) || updatedIds.includes(rec.id))
                    continue;
                if (!isRecordVisible(rec, { now }))
                    continue;
                try {
                    const next = updateAfterUse({
                        stability: (rec     
                                               
                         ).stability,
                        difficulty: (rec     
                                                
                         ).difficulty,
                        utility: (rec     
                                             
                         ).utility,
                        useCount: (rec     
                                              
                         ).useCount,
                        lastUsedAt: (rec     
                                                
                         ).lastUsedAt,
                    }, q, now);
                    this.store.updateMetrics(rec.id, next);
                    updatedIds.push(rec.id);
                    const trace = this.dualProcessTrace.get(rec.id);
                    if (trace !== undefined) {
                        if (this.cfg.dualProcess.enabled && this.cfg.dualProcess.adaptive && now - trace.at <= DUAL_PROCESS_TRACE_TTL_MS)
                            observations.push({ path: trace.path, quality: q, at: now });
                        this.dualProcessTrace.delete(rec.id);
                    }
                }
                catch (error) { noteError("source/memory-local/src/index.ts", error); }
            }
        }
        if (observations.length > 0) {
            this.ensureDualProcessStats();
            this.dualProcessObservations = appendDualProcessObservations(this.dualProcessObservations, observations, now);
            this.persistDualProcessStats();
        }
        if (updatedIds.length > 0)
            this.store.scheduleFlush();
        return { updated: updatedIds.length, ids: updatedIds };
    }
    async createRecord(input   
                       
                      
                         
                        
                            
                       
                           
     )                        {
        const normalized = normalizeScopeInput(input.scope);
        if (!normalized.ok)
            throw memoryError('SCOPE_INVALID', normalized.message);
        if (normalized.scope === undefined) {
            throw memoryError('SCOPE_INVALID', '面板写入需要明确的 scope(global / project:<路径> / session:<id> / 自定义名)');
        }
        return this.save({
            scope: normalized.scope               ,
            kind: (input.kind ?? 'note')                        ,
            content: String(input.content ?? ''),
            ...(input.tags !== undefined ? { tags: input.tags } : {}),
            ...(input.importance !== undefined ? { importance: input.importance } : {}),
            ...(input.ttlMs !== undefined ? { ttlMs: input.ttlMs } : {}),
            ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
        }                   );
    }
    async reviseRecord(input   
                   
                         
                      
                        
                            
                            
                                  
                       
     )           
                             
                           
       {
        this.discoverScopes();
        let found   
                              
                                 
                     ;
        for (const store of this.store.allScopes()) {
            const record = store.records.get(input.id);
            if (record !== undefined) {
                found = { store, record };
                break;
            }
        }
        if (found === undefined)
            throw memoryError('RECORD_NOT_FOUND', `no record ${input.id}`);
        const { store, record: old } = found;
        let content = input.content !== undefined ? String(input.content).trim() : old.content;
        if (content === '')
            throw memoryError('CONTENT_EMPTY', 'content must be a non-empty string');
        if (content.length > this.cfg.maxRecordChars) {
            throw memoryError('CONTENT_TOO_LONG', `content exceeds ${this.cfg.maxRecordChars} chars`);
        }
        if (this.cfg.secrets.enabled) {
            const findings = scanSecrets(content);
            if (findings.length > 0) {
                if (this.cfg.secrets.mode === 'refuse') {
                    throw memoryError('SECRET_DETECTED', `content matches credential denylist: ${[...new Set(findings.map((f) => f.kind))].join(', ')}`);
                }
                content = redactSecrets(content);
            }
        }
        const now = Date.now();
        const kind = (input.kind !== undefined ? String(input.kind) : old.kind)                        ;
        const next               = {
            id: newId(),
            scope: old.scope,
            kind,
            content,
            tags: input.tags !== undefined ? input.tags.map(String) : [...old.tags],
            source: { origin: 'explicit' },
            createdAt: now,
            updatedAt: now,
            lastAccessedAt: now,
            accessCount: 0,
            importance: input.importance !== undefined
                ? Math.min(1, Math.max(0, Number(input.importance) || 0))
                : old.importance,
            supersedes: old.id,
        };
        const triggers = input.triggers !== undefined
            ? input.triggers.map(String)
            : (old                    
                                    
             ).triggers;
        if (Array.isArray(triggers))
            (next                    
                                    
             ).triggers = [...triggers];
        if ((old                    
                              
         ).initial === true) {
            ;
            (next                    
                                  
             ).initial = true;
        }
        if (input.expiresAt === null) {
        }
        else if (typeof input.expiresAt === 'number' && Number.isFinite(input.expiresAt)) {
            next.expiredAt = input.expiresAt;
        }
        else if (typeof input.ttlMs === 'number' && Number.isFinite(input.ttlMs) && input.ttlMs > 0) {
            next.expiredAt = now + input.ttlMs;
        }
        else if (old.expiredAt !== undefined) {
            next.expiredAt = old.expiredAt;
        }
        store.insert(next);
        this.store.scheduleFlush();
        void this.embedRecord(next).catch(() => { });
        return { record: next, superseded: old.id };
    }
    exportAll(now = Date.now())   
                   
                           
                        
                               
                         
                            
                           
                               
                              
                              
                                
                               
                              
                                  
           
      {
        this.discoverScopes();
        const records = [];
        for (const s of this.store.allScopes()) {
            for (const rec of s.records.values()) {
                records.push({
                    scope: rec.scope,
                    kind: rec.kind,
                    content: rec.content,
                    tags: rec.tags,
                    importance: rec.importance,
                    createdAt: rec.createdAt,
                    updatedAt: rec.updatedAt,
                    ...(Array.isArray((rec                    
                                           
                     ).triggers)
                        ? { triggers: ((rec                    
                                                   
                             ).triggers             ).map(String) }
                        : {}),
                    ...(rec.expiredAt !== undefined ? { expiredAt: rec.expiredAt } : {}),
                    ...((rec                    
                                          
                     ).initial === true ? { initial: true } : {}),
                    ...(rec.supersedes !== undefined ? { supersedes: rec.supersedes } : {}),
                    ...((rec                    
                                             
                     ).generation !== undefined ? { generation: (rec                    
                                                 
                         ).generation } : {}),
                    ...((rec                    
                                          
                     ).profile !== undefined ? { profile: (rec                    
                                              
                         ).profile } : {}),
                    ...((rec                    
                                             
                     ).reflection !== undefined ? { reflection: (rec                    
                                                 
                         ).reflection } : {}),
                    ...(typeof (rec                    
                                               
                     ).hierarchyKey === 'string' && ((rec                    
                                               
                     ).hierarchyKey          ).trim() !== ''
                        ? { hierarchyKey: ((rec                    
                                                       
                             ).hierarchyKey          ).trim() }
                        : {}),
                });
            }
        }
        records.sort((a, b) => a.scope.localeCompare(b.scope) || a.createdAt - b.createdAt);
        return { version: 2, exportedAt: now, records };
    }
    async importRecords(input         )           
                         
                        
                         
                         
       {
        const list = Array.isArray(input)
            ? input
            : (input && typeof input === 'object' && Array.isArray((input     
                                  
             ).records))
                ? (input     
                                       
                 ).records
                : null;
        if (list === null)
            throw memoryError('IMPORT_INVALID', '导入格式不对:需要 {version, records:[...]} 或记录数组');
        if (list.length > 5000)
            throw memoryError('IMPORT_TOO_LARGE', `一次最多导入 5000 条(收到 ${list.length} 条)`);
        let imported = 0;
        let skipped = 0;
        let rejected = 0;
        const errors           = [];
        for (const [index, raw] of list.entries()) {
            try {
                const rec = raw     
                                    
                                   
                                      
                                   
                                         
                                       
                                        
                                      
                                           
                 ;
                const content = typeof rec.content === 'string' ? rec.content : '';
                if (content.trim().length === 0)
                    throw new Error('content 为空');
                const normalized = normalizeScopeInput(typeof rec.scope === 'string' ? rec.scope : undefined);
                if (!normalized.ok)
                    throw new Error(normalized.message);
                if (normalized.scope === undefined)
                    throw new Error('缺少明确的 scope');
                const scope = normalized.scope               ;
                if (this.store.hasContent(scope, content)) {
                    skipped += 1;
                    continue;
                }
                await this.save({
                    scope,
                    kind: (typeof rec.kind === 'string' && rec.kind.length > 0 ? rec.kind : 'note')                        ,
                    content,
                    ...(Array.isArray(rec.tags) ? { tags: rec.tags.map(String) } : {}),
                    ...(typeof rec.importance === 'number' ? { importance: rec.importance } : {}),
                    ...(Array.isArray(rec.triggers) ? { triggers: rec.triggers.map(String) } : {}),
                    ...(typeof rec.expiredAt === 'number' && Number.isFinite(rec.expiredAt) ? { expiresAt: rec.expiredAt } : {}),
                    ...(rec.initial === true ? { initial: true } : {}),
                    ...(typeof rec.hierarchyKey === 'string' && rec.hierarchyKey.trim() !== '' ? { hierarchyKey: rec.hierarchyKey.trim() } : {}),
                }                   );
                imported += 1;
            }
            catch (error) {
                rejected += 1;
                if (errors.length < 20)
                    errors.push(`#${index}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        this.store.scheduleFlush();
        return { imported, skipped, rejected, errors };
    }
    ruleStats()   
                      
                       
      {
        this.discoverScopes();
        const retired = new Set(this.supersededIds());
        let total = 0;
        let scopes = 0;
        for (const s of this.store.allScopes()) {
            const n = [...s.records.values()].filter((r) => r.kind === 'rule' && !retired.has(r.id)).length;
            if (n > 0) {
                total += n;
                scopes += 1;
            }
        }
        return { total, scopes };
    }
    scopeName(scope             )                     {
        return this.names.nameOf(scope);
    }
    scopeMeta(scope             )                        {
        return this.meta.get(this.canonicalScope(scope));
    }
    describeScope(scope             , description        , by        )            {
        const key = this.canonicalScope(scope);
        this.assertScopeAllowed(key);
        this.assertCustomScopeBudget(key);
        const text = typeof description === 'string' ? description.replace(/\s+/g, ' ').trim() : '';
        if (text.length > MAX_SCOPE_DESCRIPTION_CHARS) {
            throw memoryError('SCOPE_DESCRIPTION_TOO_LONG', `作用域用途最多 ${MAX_SCOPE_DESCRIPTION_CHARS} 字`);
        }
        return this.meta.put(key, { description: text, createdBy: by, status: 'ready' });
    }
    renameScope(scope             , name                           )   
                           
                      
      {
        const key = this.canonicalScope(scope);
        this.assertScopeAllowed(key);
        const kind = scopeKind(key);
        if (kind === 'global' || kind === 'session') {
            throw memoryError('SCOPE_NAME_UNSUPPORTED', 'global 与 session 作用域不支持别名：它们的显示名跟随类型与会话 id（项目 / 自定义作用域可以设别名）');
        }
        const text = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
        if (text === '') {
            this.names.release(key);
            return { scope: key };
        }
        return { scope: key, name: this.names.claim(key, text) };
    }
    scopeKeyForName(name        )                          {
        return this.names.scopeOf(name)                           ;
    }
            entityFilePath(scope             )         {
        return join(this.cfg.storeDir, scopeFileName(scope).replace(/\.jsonl$/, '.entity.json.gz'));
    }

            ensureEntityIndex(store            )              {
        const cached = this.entityIndexCache.get(store.scope);
        if (cached !== undefined && cached.version === store.structureVersion)
            return cached.index;
        const index = new EntityIndex();
        const path = this.entityFilePath(store.scope);
        let restored = false;
        let trusted = false;
        try {
            if (existsSync(path)) {
                const raw = JSON.parse(gunzipSync(readFileSync(path)).toString('utf8'))     
                               
                                   
                                   
                                    
                 ;
                if (raw.v === 2 && typeof raw.stamp === 'string' && typeof raw.count === 'number') {
                    trusted = raw.stamp === store.stamp && raw.count === store.records.size && index.restore(raw.index);
                }
                else {
                    index.restore(raw);
                }
                restored = true;
            }
        }
        catch (error) {
            noteError('source/memory-local/src/index.ts:entity-index', error);
            index.clear();
        }
        const changed = trusted ? 0 : index.reconcile(store.records.values(), (record) => this.graphEntitiesFor(record)
            .map((entity) => entityNodeId(entity.type, entity.normalized)));
        this.entityIndexCache.set(store.scope, { version: store.structureVersion, index, dirty: restored || changed > 0 });
        return index;
    }

            flushEntityIndexes()       {
        for (const [scope, entry] of this.entityIndexCache) {
            if (!entry.dirty)
                continue;
            try {
                const path = this.entityFilePath(scope               );
                const tmp = `${path}.tmp`;
                const store = this.store.peek(scope               );
                writeFileSync(tmp, gzipSync(JSON.stringify({ v: 2, stamp: store?.stamp ?? '', count: store?.records.size ?? 0, index: entry.index.snapshot() })), 'utf8');
                renameSync(tmp, path);
                entry.dirty = false;
            }
            catch (error) {
                noteError('source/memory-local/src/index.ts:entity-index', error);
            }
        }
    }

            graphEntitiesFor(record   
                    
                         
                                 
                           
     )           {
        const recordId = record.id ?? '';
        const recordContent = record.content ?? '';
        const tags = (record.tags ?? []).join('\u0000');
        const stamp = `${record.updatedAt ?? 0}|${recordContent.length}|${tags}`;
        const cached = this.entityCache.get(recordId);
        if (cached !== undefined && cached.stamp === stamp)
            return cached.entities;
        if (this.entityCache.size > 20000)
            this.entityCache.clear();
        const entities = extractEntities(recordContent, { ...(record.tags !== undefined ? { tags: [...record.tags] } : {}) });
        this.entityCache.set(recordId, { stamp, entities });
        return entities;
    }
            canonicalScope(scope             )              {
        if (scope === 'global' || scope.startsWith('session:'))
            return scope;
        if (scope.startsWith('project:')) {
            const path = scope.slice('project:'.length);
            if (path === '')
                return scope;
            const canonical = canonicalWorkspacePath(path);
            return (canonical === path ? scope : `project:${canonical}`)               ;
        }
        const bare = normalizeScopeKey(scope);
        if (bare !== scope)
            return (this.names.scopeOf(bare)                           ) ?? (bare               );
        return (this.names.scopeOf(scope)                           ) ?? scope;
    }
    scopeStats()         
                           
                      
                        
                              
                          
                           
       {
        this.discoverScopes();
        try {
            this.reconcileArchivedScopesNow();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        const archived = this.archivedScopeKeys();
        return this.store.allScopes()
            .map((s) => {
            const live = [...s.records.values()].filter((r) => !isTombstonedRecord(r));
            const pending = [...s.embedPending].filter((id) => {
                const rec = s.records.get(id);
                return rec !== undefined && !isTombstonedRecord(rec);
            });
            return {
                scope: s.scope,
                ...(this.names.nameOf(s.scope) !== undefined ? { name: this.names.nameOf(s.scope) } : {}),
                records: live.length,
                pendingEmbeds: pending.length,
                updatedAt: live.reduce((max, r) => Math.max(max, r.updatedAt), 0),
                ...(archived.has(s.scope) ? { archived: true } : {}),
            };
        })
            .sort((a, b) => b.updatedAt - a.updatedAt || b.records - a.records || a.scope.localeCompare(b.scope));
    }
            initialRecordsOf(scope             , blocked             
                   
                      
                 )         
                   
                     
                        
                            
                   {
        const store = this.store.peek(scope);
        if (store === undefined)
            return undefined;
        const out         
                       
                         
                            
                                
           = [];
        for (const record of store.records.values()) {
            if ((record                    
                                  
             ).initial !== true)
                continue;
            if (blocked !== undefined && blocked({ id: record.id, scope: record.scope }))
                continue;
            const content = record.content.trim();
            out.push({
                id: record.id,
                kind: record.kind,
                content: content.length > 800 ? `${content.slice(0, 800)}…` : content,
                ...(content.length > 800 ? { truncated: true } : {}),
            });
            if (out.length >= 3)
                break;
        }
        return out.length > 0 ? out : undefined;
    }
    scopeCatalog(agent         )                      {
        const policy = this.visibilityPolicy(agent);
        try {
            this.reconcileArchivedScopesNow();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        const stats = new Map(this.scopeStats().map((item) => [this.canonicalScope(item.scope), item]));
        const metas = new Map(this.meta.list().map((item) => [this.canonicalScope(item.scope), item]));
        const keys = new Set             ();
        for (const scope of this.baseDefaultScopes(agent))
            keys.add(this.canonicalScope(scope));
        for (const scope of this.bindings.get(this.workspaceKeyFor(agent)))
            keys.add(this.canonicalScope(scope));
        for (const scope of stats.keys())
            keys.add(this.canonicalScope(scope));
        for (const scope of metas.keys())
            keys.add(scope);
        const out                      = [];
        const evaluate = this.accessEvaluator(agent);
        const archivedScopes = this.archivedScopeKeys();
        const blocks = this.blocksFor(agent);
        const blockedScopes = new Map                    ();
        for (const block of blocks) {
            if (block.scope === undefined)
                continue;
            const key = this.canonicalScope(block.scope);
            if (blockedScopes.get(key) !== 'workspace')
                blockedScopes.set(key, block.level);
        }
        for (const scope of keys) {
            if (!evaluate({ scope, action: 'discover' }).allowed)
                continue;
            const meta = metas.get(scope);
            const stat = stats.get(scope);
            const rule = policy.scopes.find((item) => this.canonicalScope(item.scope) === scope);
            const inScope = policy.level === 'none' || rule !== undefined;
            if (!inScope && meta === undefined && scopeKind(scope) === 'session')
                continue;
            const archived = archivedScopes.has(scope);
            const blockedLevel = blockedScopes.get(scope);
            const readDecision = evaluate({ scope, action: 'read' });
            const writeDecision = evaluate({ scope, action: 'write' });
            const readable = !archived && readDecision.allowed;
            const writable = !archived && writeDecision.allowed;
            const canRequestRead = !archived && !readable && readDecision.requestable;
            const canRequestWrite = !archived && !writable && writeDecision.requestable;
            const accessStatus                                    = archived
                ? 'archived'
                : !inScope
                    ? readable && writable
                        ? 'read-write'
                        : readable
                            ? 'read-only'
                            : 'restricted'
                    : policy.source === 'default'
                        ? 'default'
                        : readable && writable
                            ? 'read-write'
                            : readable
                                ? 'read-only'
                                : 'restricted';
            const name = meta?.name ?? this.names.nameOf(scope);
            const initialRecords = policy.level === 'absolute'
                ? undefined
                : this.initialRecordsOf(scope, this.blockFilter({ agent }));
            const written = typeof meta?.description === 'string' ? meta.description.trim() : '';
            const description = written !== '' ? written : defaultScopeDescription(scope);
            out.push({
                scope,
                ...(name !== undefined ? { name } : {}),
                ...(description !== '' ? { description } : {}),
                origin: meta?.origin ?? scopeKind(scope),
                ...(inScope || archived ? { records: stat?.records ?? 0 } : {}),
                inScope,
                readable,
                writable,
                canRequestRead,
                canRequestWrite,
                accessStatus,
                updatedAt: stat?.updatedAt ?? meta?.updatedAt ?? 0,
                ...(archived ? { archived: true, archivedKind: this.isArchivedSessionScope(scope) ? 'session' : 'project' } : {}),
                ...(blockedLevel !== undefined ? { blocked: true, blockedLevel } : {}),
                ...(initialRecords !== undefined ? { initialRecords } : {}),
            });
        }
        return out.sort((a, b) => Number(b.inScope) - Number(a.inScope)
            || (b.records ?? 0) - (a.records ?? 0)
            || b.updatedAt - a.updatedAt
            || a.scope.localeCompare(b.scope));
    }
    knownScopes()                {
        return this.store.allScopes().map((s) => s.scope);
    }
    discoverScopes()                {
        const now = Date.now();
        if (this.discoveredAt === 0 || now - this.discoveredAt >= DISCOVER_TTL_MS) {
            this.discoveredAt = now;
            try {
                this.store.loadDiscovered();
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
            try {
                this.reconcileScopes();
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        }
        return this.knownScopes();
    }
    reconcileScopes()   
                       
      {
        if (this.scopesReconciled)
            return { merged: 0 };
        this.scopesReconciled = true;
        if (this.discoveredAt === 0) {
            this.discoveredAt = Date.now();
            try {
                this.store.loadDiscovered();
            }
            catch (error) { noteError("source/memory-local/src/index.ts", error); }
        }
        const groups = new Map          
                               
                              
                            
            ();
        for (const store of this.store.allScopes()) {
            if (!store.scope.startsWith('project:'))
                continue;
            const path = store.scope.slice('project:'.length);
            if (path === '')
                continue;
            const identity = projectScopeIdentity(path);
            const list = groups.get(identity);
            const entry = { scope: store.scope, store, records: store.records.size };
            if (list === undefined)
                groups.set(identity, [entry]);
            else
                list.push(entry);
        }
        let merged = 0;
        for (const list of groups.values()) {
            const canonicalOf = (scope             )              => `project:${canonicalWorkspacePath(scope.slice('project:'.length))}`               ;
            list.sort((a, b) => Number(canonicalOf(b.scope) === b.scope) - Number(canonicalOf(a.scope) === a.scope)
                || b.records - a.records
                || a.scope.localeCompare(b.scope));
            const targetScope = list[0] .scope;
            const canonicalTarget = canonicalOf(targetScope);
            const finalTarget = canonicalTarget === targetScope ? targetScope : canonicalTarget;
            const sources = list.filter((entry) => entry.scope !== finalTarget);
            if (sources.length === 0)
                continue;
            const targetStore = this.store.scope(finalTarget);
            for (const source of sources) {
                for (const record of [...source.store.records.values()]) {
                    if (!targetStore.records.has(record.id)) {
                        targetStore.insert({ ...record, scope: finalTarget });
                        const vector = source.store.vectors.get(record.id);
                        if (vector !== undefined && vector.length === this.cfg.vector.dims) {
                            targetStore.setVector(record.id, vector);
                        }
                    }
                    source.store.remove(record.id);
                }
                const alias = this.names.nameOf(source.scope);
                if (alias !== undefined) {
                    this.names.release(source.scope);
                    if (this.names.nameOf(finalTarget) === undefined) {
                        try {
                            this.names.claim(finalTarget, alias);
                        }
                        catch (error) { noteError("source/memory-local/src/index.ts", error); }
                    }
                }
                merged += 1;
            }
        }
        if (merged > 0) {
            this.store.flush();
            console.warn(`[dsh-memory-local] 已合并 ${merged} 个"同一目录不同写法"的项目作用域`);
        }
        return { merged };
    }
    flushSync()       {
        this.shuttingDown = true;
        this.capabilityChangeQueue?.cancel();
        try {
            this.injectAuditSink?.dispose?.();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        this.injectAuditSink = null;
        if (this.maintenanceTimer) {
            clearInterval(this.maintenanceTimer);
            this.maintenanceTimer = null;
        }
        if (this.embedRetryTimer) {
            clearInterval(this.embedRetryTimer);
            this.embedRetryTimer = null;
        }
        if (this.initialDrainTimer) {
            clearTimeout(this.initialDrainTimer);
            this.initialDrainTimer = null;
        }
        if (this.capabilityProbeTimer) {
            clearInterval(this.capabilityProbeTimer);
            this.capabilityProbeTimer = null;
        }
        this.embedKeepAlive?.stop();
        this.embedKeepAlive = null;
        try {
            this.embedCache?.dispose();
        }
        catch (error) { noteError("source/memory-local/src/index.ts", error); }
        this.embedCache = null;
        if (this.embedServer)
            this.embedServer.stop();
        if (this.exitHook) {
            process.removeListener('exit', this.exitHook);
            this.exitHook = null;
        }
        const frozen = (scope        )          => this.isArchivedScope(scope);
        this.store.purgeExpired(undefined, frozen);
        this.store.enforceLimit(this.cfg.maxRecordsPerScope, undefined, frozen);
        this.store.flush();
        this.associations.flush();
        this.flushEntityIndexes();
        this.store.close();
        if (this.instanceLockAcquired) {
            try {
                releaseInstanceLock(this.cfg.storeDir);
            }
            catch (error) { noteError('source/memory-local/src/index.ts:instance-lock', error); }
        }
    }
    get pendingEmbedCount()         {
        return this.store.allScopes().reduce((n, s) => n + s.embedPending.size, 0);
    }
}
function touch(record              )               {
    record.lastAccessedAt = Date.now();
    record.accessCount += 1;
    return record;
}
function round4(n        )         {
    return Math.round(n * 10000) / 10000;
}
function portOf(endpoint        )                {
    try {
        const port = new URL(endpoint).port;
        return port ? Number.parseInt(port, 10) : null;
    }
    catch {
        return null;
    }
}
const WARMING_MAX_MS = 180000;
const CAPABILITY_PROBE_TTL_MS = 30000;
function memoryError(code        , message        )           
                 
  {
    const err = new Error(`[memory:${code}] ${message}`)             
                     
     ;
    err.code = code;
    return err;
}
export function resolveHookSettings(raw         )               {
    const base               = { ...DEFAULT_HOOK_SETTINGS };
    if (typeof raw === 'boolean')
        return { ...base, enabled: raw };
    if (raw === null || raw === undefined || typeof raw !== 'object')
        return base;
    const value = raw                           ;
    if (typeof value.enabled === 'boolean')
        base.enabled = value.enabled;
    if (typeof value.requireApproval === 'boolean')
        base.requireApproval = value.requireApproval;
    if (typeof value.maxCodeChars === 'number' && Number.isFinite(value.maxCodeChars)) {
        base.maxCodeChars = Math.max(500, Math.min(200000, Math.round(value.maxCodeChars)));
    }
    if (typeof value.timeoutMs === 'number' && Number.isFinite(value.timeoutMs)) {
        base.timeoutMs = Math.max(20, Math.min(5000, Math.round(value.timeoutMs)));
    }
    return base;
}
function normalizeScopeDescription(raw         )         {
    return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}
const DISCOVER_TTL_MS = 3000;
function mergeAnalysisRelations(existing                           , fresh                           , preserved                           , mode         = 'full')                   {
    const map = new Map                        ();
    for (const item of existing)
        map.set(item.id, item);
    if (mode === 'full') {
        const freshIds = new Set(fresh.map((item) => item.id));
        for (const item of existing) {
            if (freshIds.has(item.id) || item.relationshipType === 'manual')
                continue;
            if (item.status === 'suggested' || item.note === 'auto-confirmed' || item.note === 'auto-ignored')
                map.delete(item.id);
        }
    }
    for (const item of [...fresh, ...preserved]) {
        const previous = map.get(item.id);
        if (previous !== undefined && previous.status !== 'suggested' && previous.note !== 'auto-confirmed' && previous.note !== 'auto-ignored')
            continue;
        map.set(item.id, item);
    }
    const merged = [...map.values()];
    if (merged.length <= MAX_RELATIONS)
        return merged;
    const isAuto = (item                )          => item.relationshipType !== 'manual'
        && (item.status === 'suggested' || item.note === 'auto-confirmed' || item.note === 'auto-ignored');
    const fixed = merged.filter((item) => !isAuto(item));
    const auto = merged.filter(isAuto);
    const rank = (item                )         => item.status === 'confirmed' ? 0 : item.status === 'suggested' ? 1 : 2;
    auto.sort((a, b) => rank(a) - rank(b) || b.confidenceScore - a.confidenceScore || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
    const keep = Math.max(0, MAX_RELATIONS - fixed.length);
    return [...fixed, ...auto.slice(0, keep)];
}
function mergeAnalysisConflicts(existing                           , fresh                           , preserved                           , maxConflicts = 500)                   {
    const map = new Map                        ();
    for (const item of existing)
        map.set(item.id, item);
    for (const item of [...fresh, ...preserved]) {
        const previous = map.get(item.id);
        if (previous !== undefined && previous.status !== 'new' && previous.status !== 'pending_review')
            continue;
        map.set(item.id, item);
    }
    const merged = [...map.values()];
    if (merged.length <= maxConflicts)
        return merged;
    const open = (item                )          => item.status === 'new' || item.status === 'pending_review';
    const sorted = [...merged].sort((a, b) => {
        if (open(a) !== open(b))
            return open(a) ? -1 : 1;
        return (b.updatedAt ?? 0) - (a.updatedAt ?? 0)
            || (b.similarity ?? 0) - (a.similarity ?? 0)
            || a.id.localeCompare(b.id);
    });
    return sorted.slice(0, Math.max(1, Math.floor(maxConflicts)));
}


//# sourceURL=source/memory-local/src/index.ts