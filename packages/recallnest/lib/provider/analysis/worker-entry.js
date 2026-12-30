import { parentPort, workerData } from 'node:worker_threads';
import { analyzeMemories } from './engine.js';
                                                                                                               

                         
                               
                                                 
                                                  
                                         
                                         
                                      
 
const request = workerData                 ;
try {
    const result                 = await analyzeMemories({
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


//# sourceURL=source/memory-local/src/analysis/worker-entry.ts