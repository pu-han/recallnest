import { parentPort, workerData } from 'node:worker_threads';
import { analyzeMemories } from './engine.ts';
import type { AnalysisMemory, AnalysisResult, AnalyzeInput, ConflictRecord, RelationRecord } from './types.ts';

interface WorkerRequest {
    memories: AnalysisMemory[];
    vectorEntries: Array<[string, Float32Array]>;
    previousFingerprints?: Record<string, string>;
    existingRelations?: RelationRecord[];
    existingConflicts?: ConflictRecord[];
    options?: AnalyzeInput['options'];
}
const request = workerData as WorkerRequest;
try {
    const result: AnalysisResult = await analyzeMemories({
        memories: request.memories,
        vectors: new Map(request.vectorEntries),
        ...(request.previousFingerprints !== undefined ? { previousFingerprints: request.previousFingerprints } : {}),
        ...(request.existingRelations !== undefined ? { existingRelations: request.existingRelations } : {}),
        ...(request.existingConflicts !== undefined ? { existingConflicts: request.existingConflicts } : {}),
        ...(request.options !== undefined ? { options: request.options } : {}),
    });
    parentPort?.postMessage({ ok: true, result });
}
catch (error) {
    parentPort?.postMessage({ ok: false, error: error instanceof Error ? (error.message || error.name) : String(error) });
}
