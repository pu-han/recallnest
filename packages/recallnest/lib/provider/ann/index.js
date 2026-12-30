import { BruteAnnIndex } from './brute.js';
import { HnswLiteIndex } from './hnsw-lite.js';
import { HnswlibIndex,                        } from './hnswlib.js';
                                                    
export * from './types.js';
export { BruteAnnIndex } from './brute.js';
export { HnswLiteIndex } from './hnsw-lite.js';
export { HnswlibIndex, loadHnswlib, resetHnswlibCache } from './hnswlib.js';
                                                                                                
                                                      
export const ANN_MIN_SIZE = 2000;
export function shouldUseAnn(size        , threshold = ANN_MIN_SIZE)          {
    return size >= threshold;
}
                                    
                 
               
                            
                      
                         
                  
                              
                                    
                                      
 
export async function createAnnIndex(opts                   )                    {
    const prefer = opts.prefer ?? 'auto';
    if (prefer === 'brute')
        return new BruteAnnIndex(opts.dims);
    if (prefer === 'auto' || prefer === 'hnswlite') {
        return new HnswLiteIndex({
            dims: opts.dims,
            ...(opts.M !== undefined ? { M: opts.M } : {}),
            ...(opts.efConstruction !== undefined ? { efConstruction: opts.efConstruction } : {}),
            ...(opts.efSearch !== undefined ? { efSearch: opts.efSearch } : {}),
            ...(opts.maxElements !== undefined ? { maxElements: opts.maxElements } : {}),
            ...(opts.seed !== undefined ? { seed: opts.seed } : {}),
        });
    }
    if (prefer === 'hnswlib') {
        const native = await HnswlibIndex.create({
            dims: opts.dims,
            M: opts.M ?? 24,
            ...(opts.efConstruction !== undefined ? { efConstruction: opts.efConstruction } : {}),
            ...(opts.efSearch !== undefined ? { efSearch: opts.efSearch } : {}),
            ...(opts.maxElements !== undefined ? { maxElements: opts.maxElements } : {}),
        }, opts.hnswlibModule);
        if (native !== null)
            return native;
        (opts.log ?? ((message        ) => console.warn(`[dsh-memory-local] ${message}`)))('可选依赖 hnswlib-node 不可用（未安装或原生加载失败），回退纯 JS HNSW');
        return new HnswLiteIndex({
            dims: opts.dims,
            ...(opts.M !== undefined ? { M: opts.M } : {}),
            ...(opts.efConstruction !== undefined ? { efConstruction: opts.efConstruction } : {}),
            ...(opts.efSearch !== undefined ? { efSearch: opts.efSearch } : {}),
            ...(opts.seed !== undefined ? { seed: opts.seed } : {}),
        });
    }
    throw new Error(`未知的 ANN 选型 prefer=${String(prefer)}（支持 auto/hnswlite/hnswlib/brute）`);
}


//# sourceURL=source/memory-local/src/ann/index.ts