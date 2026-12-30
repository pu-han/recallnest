import { Worker } from 'node:worker_threads';
                                                               
import { noteError } from '../errors.js';

                         
                 
                            
                   
 

export async function analyzeMemoriesInWorker(input              , options   
                       
  = {})                          {
    if (process.env.RECALLNEST_ANALYSIS_INLINE === '1')
        throw new Error('analysis worker disabled by RECALLNEST_ANALYSIS_INLINE');
    const workerFile = import.meta.url.endsWith('.ts') ? './worker-entry.ts' : './worker-entry.js';
    const payload = {
        memories: input.memories ?? [],
        vectorEntries: input.vectors !== undefined ? [...input.vectors.entries()].map(([id, vec]) => [id, new Float32Array(vec)]                          ) : [],
        ...(input.previousFingerprints !== undefined ? { previousFingerprints: input.previousFingerprints } : {}),
        ...(input.existingRelations !== undefined ? { existingRelations: input.existingRelations } : {}),
        ...(input.existingConflicts !== undefined ? { existingConflicts: input.existingConflicts } : {}),
        ...(input.options !== undefined ? { options: input.options } : {}),
    };
    return await new Promise                ((resolve, reject) => {
        let worker        ;
        try {
            worker = new Worker(new URL(workerFile, import.meta.url), { workerData: payload });
        }
        catch (error) {
            reject(error);
            return;
        }
        let settled = false;
        let timer                                           ;
        const finish = (action            )       => {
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
        worker.once('message', (message               ) => {
            if (message !== null && typeof message === 'object' && message.ok === true && message.result !== undefined)
                finish(() => resolve(message.result                  ));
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


//# sourceURL=source/memory-local/src/analysis/worker-run.ts