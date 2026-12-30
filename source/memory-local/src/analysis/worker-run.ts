import { Worker } from 'node:worker_threads';
import type { AnalysisResult, AnalyzeInput } from './types.ts';
import { noteError } from '../errors.ts';

interface WorkerMessage {
    ok?: boolean;
    result?: AnalysisResult;
    error?: string;
}

export async function analyzeMemoriesInWorker(input: AnalyzeInput, options: {
    timeoutMs?: number;
} = {}): Promise<AnalysisResult> {
    if (process.env.RECALLNEST_ANALYSIS_INLINE === '1')
        throw new Error('analysis worker disabled by RECALLNEST_ANALYSIS_INLINE');
    const workerFile = import.meta.url.endsWith('.ts') ? './worker-entry.ts' : './worker-entry.js';
    const payload = {
        memories: input.memories ?? [],
        vectorEntries: input.vectors !== undefined ? [...input.vectors.entries()].map(([id, vec]) => [id, new Float32Array(vec)] as [string, Float32Array]) : [],
        ...(input.previousFingerprints !== undefined ? { previousFingerprints: input.previousFingerprints } : {}),
        ...(input.existingRelations !== undefined ? { existingRelations: input.existingRelations } : {}),
        ...(input.existingConflicts !== undefined ? { existingConflicts: input.existingConflicts } : {}),
        ...(input.options !== undefined ? { options: input.options } : {}),
    };
    return await new Promise<AnalysisResult>((resolve, reject) => {
        let worker: Worker;
        try {
            worker = new Worker(new URL(workerFile, import.meta.url), { workerData: payload });
        }
        catch (error) {
            reject(error);
            return;
        }
        let settled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const finish = (action: () => void): void => {
            if (settled)
                return;
            settled = true;
            if (timer !== undefined)
                clearTimeout(timer);
            try {
                void worker.terminate();
            }
            catch (error) {
                noteError('source/memory-local/src/analysis/worker-run.ts:terminate', error);
            }
            action();
        };
        const timeoutMs = options.timeoutMs;
        if (timeoutMs !== undefined && timeoutMs > 0) {
            timer = setTimeout(() => finish(() => reject(new Error('analysis worker timeout'))), timeoutMs);
            timer.unref?.();
        }
        worker.once('message', (message: WorkerMessage) => {
            if (message !== null && typeof message === 'object' && message.ok === true && message.result !== undefined)
                finish(() => resolve(message.result as AnalysisResult));
            else
                finish(() => reject(new Error(typeof message?.error === 'string' ? message.error : 'analysis worker failed')));
        });
        worker.once('error', (error) => finish(() => reject(error)));
        worker.once('exit', (code) => {
            if (code !== 0 && !settled)
                finish(() => reject(new Error(`analysis worker exited with code ${code}`)));
        });
    });
}
