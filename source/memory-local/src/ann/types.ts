export interface AnnItem {
    id: string;
    vector: Float32Array;
}
export interface AnnHit {
    id: string;
    score: number;
}
export interface AnnSearchOptions {
    threshold?: number;
    efSearch?: number;
}
export interface AnnStats {
    kind: AnnKind;
    size: number;
    nodes?: number;
    dims: number;
    maxLevel?: number;
    buildMs?: number;
}
export type AnnKind = 'hnswlib' | 'hnswlite' | 'brute';
export interface AnnIndex {
    readonly kind: AnnKind;
    readonly dims: number;
    readonly size: number;
    build(items: readonly AnnItem[]): void;
    search(query: Float32Array, k: number, opts?: AnnSearchOptions): AnnHit[];
    insert(id: string, vector: Float32Array): boolean;
    update(id: string, vector: Float32Array): boolean;
    remove(id: string): boolean;
    has(id: string): boolean;
    clear(): void;
    stats(): AnnStats;
}
export function prepareAnnVector(vector: Float32Array, dims: number): Float32Array {
    if (!(vector instanceof Float32Array)) {
        throw new TypeError('ANN 向量必须是 Float32Array');
    }
    if (vector.length !== dims) {
        throw new Error(`ANN 向量维度不符：收到 ${vector.length}，期望 ${dims}`);
    }
    const copy = new Float32Array(vector);
    let sum = 0;
    for (let i = 0; i < copy.length; i++)
        sum += copy[i]! * copy[i]!;
    const norm = Math.sqrt(sum);
    if (norm > 0)
        for (let i = 0; i < copy.length; i++)
            copy[i] = copy[i]! / norm;
    return copy;
}
