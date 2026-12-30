import { BruteAnnIndex } from './brute.ts';
import { HnswLiteIndex } from './hnsw-lite.ts';
import { HnswlibIndex, type HnswlibModuleLike } from './hnswlib.ts';
import type { AnnIndex, AnnKind } from './types.ts';
export * from './types.ts';
export { BruteAnnIndex } from './brute.ts';
export { HnswLiteIndex } from './hnsw-lite.ts';
export { HnswlibIndex, loadHnswlib, resetHnswlibCache } from './hnswlib.ts';
export type { HnswlibIndexOptions, HnswlibInstanceLike, HnswlibModuleLike } from './hnswlib.ts';
export type { HnswLiteOptions } from './hnsw-lite.ts';
export const ANN_MIN_SIZE = 2000;
export function shouldUseAnn(size: number, threshold = ANN_MIN_SIZE): boolean {
    return size >= threshold;
}
export interface AnnFactoryOptions {
    dims: number;
    M?: number;
    efConstruction?: number;
    efSearch?: number;
    maxElements?: number;
    seed?: number;
    prefer?: AnnKind | 'auto';
    log?: (message: string) => void;
    hnswlibModule?: HnswlibModuleLike;
}
export async function createAnnIndex(opts: AnnFactoryOptions): Promise<AnnIndex> {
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
        (opts.log ?? ((message: string) => console.warn(`[dsh-memory-local] ${message}`)))('可选依赖 hnswlib-node 不可用（未安装或原生加载失败），回退纯 JS HNSW');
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
