import { prepareAnnVector, type AnnHit, type AnnItem, type AnnIndex, type AnnSearchOptions, type AnnStats, } from './types.ts';
export interface HnswLiteOptions {
    dims: number;
    M?: number;
    efConstruction?: number;
    efSearch?: number;
    maxElements?: number;
    seed?: number;
    levelMult?: number;
    log?: (message: string) => void;
}
interface DistItem {
    label: number;
    dist: number;
}
class MinHeap {
    private labels: number[] = [];
    private dists: number[] = [];
    get size(): number {
        return this.labels.length;
    }
    push(label: number, dist: number): void {
        this.labels.push(label);
        this.dists.push(dist);
        let i = this.labels.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (this.dists[parent]! <= this.dists[i]!)
                break;
            const tmpL = this.labels[parent]!;
            const tmpD = this.dists[parent]!;
            this.labels[parent] = this.labels[i]!;
            this.dists[parent] = this.dists[i]!;
            this.labels[i] = tmpL;
            this.dists[i] = tmpD;
            i = parent;
        }
    }
    pop(): DistItem | null {
        if (this.labels.length === 0)
            return null;
        const label = this.labels[0]!;
        const dist = this.dists[0]!;
        const lastLabel = this.labels.pop()!;
        const lastDist = this.dists.pop()!;
        if (this.labels.length > 0) {
            this.labels[0] = lastLabel;
            this.dists[0] = lastDist;
            let i = 0;
            for (;;) {
                const left = i * 2 + 1;
                const right = left + 1;
                let smallest = i;
                if (left < this.labels.length && this.dists[left]! < this.dists[smallest]!)
                    smallest = left;
                if (right < this.labels.length && this.dists[right]! < this.dists[smallest]!)
                    smallest = right;
                if (smallest === i)
                    break;
                const tmpL = this.labels[i]!;
                const tmpD = this.dists[i]!;
                this.labels[i] = this.labels[smallest]!;
                this.dists[i] = this.dists[smallest]!;
                this.labels[smallest] = tmpL;
                this.dists[smallest] = tmpD;
                i = smallest;
            }
        }
        return { label, dist };
    }
}
function insertSorted(list: DistItem[], item: DistItem): void {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (list[mid]!.dist <= item.dist)
            lo = mid + 1;
        else
            hi = mid;
    }
    list.splice(lo, 0, item);
}
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
export class HnswLiteIndex implements AnnIndex {
    readonly kind = 'hnswlite' as const;
    readonly dims: number;
    private readonly M: number;
    private readonly M0: number;
    private readonly efConstruction: number;
    private efSearch: number;
    private readonly levelMult: number;
    private readonly random: () => number;
    private vectors: Float32Array[] = [];
    private levels: number[] = [];
    private alive: boolean[] = [];
    private ids: string[] = [];
    private labels = new Map<string, number>();
    private links: Array<Map<number, number[]>> = [];
    private entry = -1;
    private maxLevel = -1;
    private aliveCount = 0;
    private lastBuildMs: number | undefined;
    constructor(opts: HnswLiteOptions) {
        if (!Number.isInteger(opts.dims) || opts.dims <= 0)
            throw new Error(`ANN dims 非法：${String(opts.dims)}`);
        this.dims = opts.dims;
        this.M = Math.max(4, Math.floor(opts.M ?? 24));
        this.M0 = this.M * 2;
        this.efConstruction = Math.max(this.M, Math.floor(opts.efConstruction ?? 200));
        this.efSearch = Math.max(1, Math.floor(opts.efSearch ?? 128));
        this.levelMult = opts.levelMult ?? 1 / Math.log(this.M);
        this.random = opts.seed === undefined ? Math.random : mulberry32(opts.seed);
    }
    get size(): number {
        return this.aliveCount;
    }
    get nodeCount(): number {
        return this.vectors.length;
    }
    toJSON(): { version: 1; dims: number; M: number; ids: string[]; levels: number[]; alive: boolean[]; vectors: number[][]; links: Array<Array<[number, number[]]>>; entry: number; maxLevel: number; aliveCount: number } {
        return {
            version: 1,
            dims: this.dims,
            M: this.M,
            ids: [...this.ids],
            levels: [...this.levels],
            alive: [...this.alive],
            vectors: this.vectors.map((vector) => [...vector]),
            links: this.links.map((level) => [...level.entries()].map(([node, neighbors]) => [node, [...neighbors]] as [number, number[]])),
            entry: this.entry,
            maxLevel: this.maxLevel,
            aliveCount: this.aliveCount,
        };
    }
    static fromJSON(data: ReturnType<HnswLiteIndex['toJSON']>, opts: HnswLiteOptions): HnswLiteIndex {
        const index = new HnswLiteIndex({ ...opts, dims: data.dims, M: data.M });
        index.ids = [...data.ids];
        index.levels = [...data.levels];
        index.alive = [...data.alive];
        index.vectors = data.vectors.map((vector) => Float32Array.from(vector));
        index.links = data.links.map((level) => new Map(level.map(([node, neighbors]) => [node, [...neighbors]])));
        index.labels = new Map(index.ids.map((id, node) => [id, node]));
        index.entry = data.entry;
        index.maxLevel = data.maxLevel;
        index.aliveCount = data.aliveCount;
        return index;
    }
    build(items: readonly AnnItem[]): void {
        const started = Date.now();
        this.clear();
        for (const item of items)
            this.insertNode(item.id, prepareAnnVector(item.vector, this.dims));
        this.lastBuildMs = Date.now() - started;
    }
    insert(id: string, vector: Float32Array): boolean {
        if (this.labels.has(id))
            return false;
        this.insertNode(id, prepareAnnVector(vector, this.dims));
        return true;
    }
    update(id: string, vector: Float32Array): boolean {
        if (!this.labels.has(id))
            return false;
        const prepared = prepareAnnVector(vector, this.dims);
        this.remove(id);
        this.insertNode(id, prepared);
        return true;
    }
    remove(id: string): boolean {
        const label = this.labels.get(id);
        if (label === undefined)
            return false;
        this.labels.delete(id);
        this.alive[label] = false;
        this.aliveCount -= 1;
        return true;
    }
    has(id: string): boolean {
        return this.labels.has(id);
    }
    clear(): void {
        this.vectors = [];
        this.levels = [];
        this.alive = [];
        this.ids = [];
        this.labels.clear();
        this.links = [];
        this.entry = -1;
        this.maxLevel = -1;
        this.aliveCount = 0;
        this.lastBuildMs = undefined;
    }
    search(query: Float32Array, k: number, opts?: AnnSearchOptions): AnnHit[] {
        if (k <= 0 || this.aliveCount === 0 || this.entry < 0)
            return [];
        const q = prepareAnnVector(query, this.dims);
        const ef = Math.max(1, Math.floor(opts?.efSearch ?? this.efSearch), Math.min(k, this.aliveCount));
        let ep = this.entry;
        for (let level = this.maxLevel; level > 0; level--)
            ep = this.greedySearch(q, ep, level);
        const results = this.searchLayer(q, [ep], ef, 0);
        const threshold = opts?.threshold;
        const hits: AnnHit[] = [];
        for (const result of results) {
            if (!this.alive[result.label])
                continue;
            const score = 1 - result.dist;
            if (threshold !== undefined && score < threshold)
                continue;
            hits.push({ id: this.ids[result.label]!, score });
            if (hits.length >= k)
                break;
        }
        return hits;
    }
    stats(): AnnStats {
        return {
            kind: this.kind,
            size: this.aliveCount,
            nodes: this.vectors.length,
            dims: this.dims,
            maxLevel: this.maxLevel,
            buildMs: this.lastBuildMs,
        };
    }
    private distance(a: Float32Array, b: Float32Array): number {
        const dims = this.dims;
        let dot = 0;
        for (let i = 0; i < dims; i++)
            dot += a[i]! * b[i]!;
        return 1 - dot;
    }
    private randomLevel(): number {
        const u = Math.max(this.random(), 1e-12);
        return Math.min(Math.floor(-Math.log(u) * this.levelMult), 32);
    }
    private ensureLinks(maxLevel: number): void {
        while (this.links.length <= maxLevel)
            this.links.push(new Map());
    }
    private insertNode(id: string, vector: Float32Array): void {
        const level = this.randomLevel();
        const label = this.vectors.length;
        this.vectors.push(vector);
        this.levels.push(level);
        this.alive.push(true);
        this.ids.push(id);
        this.labels.set(id, label);
        this.aliveCount += 1;
        if (this.entry < 0) {
            this.entry = label;
            this.maxLevel = level;
            this.ensureLinks(level);
            return;
        }
        this.ensureLinks(Math.max(this.maxLevel, level));
        let ep = this.entry;
        for (let l = this.maxLevel; l > level; l--)
            ep = this.greedySearch(vector, ep, l);
        for (let l = Math.min(level, this.maxLevel); l >= 0; l--) {
            const candidates = this.searchLayer(vector, [ep], this.efConstruction, l);
            const selected = candidates.slice(0, this.M).map((c) => c.label);
            this.links[l]!.set(label, selected);
            for (const neighbor of selected)
                this.addLink(l, neighbor, label);
            if (candidates.length > 0)
                ep = candidates[0]!.label;
        }
        if (level > this.maxLevel) {
            this.maxLevel = level;
            this.entry = label;
        }
    }
    private addLink(level: number, from: number, to: number): void {
        const map = this.links[level]!;
        const list = map.get(from);
        if (list === undefined) {
            map.set(from, [to]);
            return;
        }
        if (list.includes(to))
            return;
        list.push(to);
        const max = level === 0 ? this.M0 : this.M;
        if (list.length <= max)
            return;
        const base = this.vectors[from]!;
        const scored = list.map((label) => ({ label, dist: this.distance(base, this.vectors[label]!) }));
        scored.sort((a, b) => a.dist - b.dist);
        map.set(from, scored.slice(0, max).map((entry) => entry.label));
    }
    private greedySearch(query: Float32Array, entry: number, level: number): number {
        let current = entry;
        let currentDist = this.distance(query, this.vectors[current]!);
        let improved = true;
        while (improved) {
            improved = false;
            const neighbors = this.links[level]?.get(current);
            if (neighbors === undefined)
                break;
            for (const neighbor of neighbors) {
                const dist = this.distance(query, this.vectors[neighbor]!);
                if (dist < currentDist) {
                    current = neighbor;
                    currentDist = dist;
                    improved = true;
                }
            }
        }
        return current;
    }
    private searchLayer(query: Float32Array, entries: readonly number[], ef: number, level: number): DistItem[] {
        const visited = new Set<number>();
        const candidates = new MinHeap();
        const results: DistItem[] = [];
        for (const entry of entries) {
            if (visited.has(entry))
                continue;
            visited.add(entry);
            const dist = this.distance(query, this.vectors[entry]!);
            candidates.push(entry, dist);
            insertSorted(results, { label: entry, dist });
            if (results.length > ef)
                results.pop();
        }
        while (candidates.size > 0) {
            const current = candidates.pop()!;
            const farthest = results[results.length - 1];
            if (results.length >= ef && farthest !== undefined && current.dist > farthest.dist)
                break;
            const neighbors = this.links[level]?.get(current.label);
            if (neighbors === undefined)
                continue;
            for (const neighbor of neighbors) {
                if (visited.has(neighbor))
                    continue;
                visited.add(neighbor);
                const dist = this.distance(query, this.vectors[neighbor]!);
                const worst = results.length >= ef ? results[results.length - 1]!.dist : Infinity;
                if (results.length < ef || dist < worst) {
                    candidates.push(neighbor, dist);
                    insertSorted(results, { label: neighbor, dist });
                    if (results.length > ef)
                        results.pop();
                }
            }
        }
        return results;
    }
}
