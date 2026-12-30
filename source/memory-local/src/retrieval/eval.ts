export interface EvalQuery {
    query: string;
    relevant: readonly string[];
    ranked: readonly string[];
}
export interface QueryMetrics {
    query: string;
    recallAtK: number;
    reciprocalRank: number;
    ndcgAtK: number;
}
export interface EvalReport {
    k: number;
    queries: number;
    recallAtK: number;
    mrr: number;
    ndcgAtK: number;
    perQuery: QueryMetrics[];
}
function uniqueIds(ids: readonly string[]): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
        if (typeof id !== 'string' || id.length === 0 || seen.has(id))
            continue;
        seen.add(id);
        out.push(id);
    }
    return out;
}
function clampK(k: number): number {
    if (Number.isNaN(k))
        return 0;
    if (!Number.isFinite(k))
        return Number.MAX_SAFE_INTEGER;
    return Math.max(0, Math.floor(k));
}
function hitsAtK(ranked: readonly string[], relevant: ReadonlySet<string>, k: number): number {
    let hit = 0;
    for (const id of uniqueIds(ranked).slice(0, k))
        if (relevant.has(id))
            hit += 1;
    return hit;
}
export function recallAtK(ranked: readonly string[], relevant: readonly string[], k = 10): number {
    const rel = new Set(uniqueIds(relevant));
    if (rel.size === 0)
        return 0;
    return hitsAtK(ranked, rel, clampK(k)) / rel.size;
}
export function reciprocalRank(ranked: readonly string[], relevant: readonly string[], k = Number.POSITIVE_INFINITY): number {
    const rel = new Set(uniqueIds(relevant));
    if (rel.size === 0)
        return 0;
    const top = uniqueIds(ranked).slice(0, clampK(k));
    for (let i = 0; i < top.length; i++) {
        if (rel.has(top[i]!))
            return 1 / (i + 1);
    }
    return 0;
}
export function dcgAtK(gains: readonly number[], k = 10): number {
    const depth = Math.min(clampK(k), gains.length);
    let sum = 0;
    for (let i = 0; i < depth; i++) {
        const gain = gains[i]!;
        if (!(gain > 0))
            continue;
        sum += (Math.pow(2, gain) - 1) / Math.log2(i + 2);
    }
    return sum;
}
export function ndcgAtK(ranked: readonly string[], relevant: readonly string[], k = 10): number {
    const rel = new Set(uniqueIds(relevant));
    if (rel.size === 0)
        return 0;
    const depth = clampK(k);
    const gains = uniqueIds(ranked).slice(0, depth).map((id) => (rel.has(id) ? 1 : 0));
    const ideal = new Array<number>(Math.min(rel.size, depth)).fill(1);
    const idcg = dcgAtK(ideal, depth);
    return idcg === 0 ? 0 : dcgAtK(gains, depth) / idcg;
}
export function evaluateQuery(query: EvalQuery, k = 10): QueryMetrics {
    const depth = clampK(k);
    return {
        query: query.query,
        recallAtK: recallAtK(query.ranked, query.relevant, depth),
        reciprocalRank: reciprocalRank(query.ranked, query.relevant, depth),
        ndcgAtK: ndcgAtK(query.ranked, query.relevant, depth),
    };
}
export function evaluate(queries: readonly EvalQuery[], k = 10): EvalReport {
    const depth = clampK(k);
    const perQuery = queries.map((query) => evaluateQuery(query, depth));
    const mean = (pick: (row: QueryMetrics) => number): number => perQuery.length === 0 ? 0 : perQuery.reduce((sum, row) => sum + pick(row), 0) / perQuery.length;
    return {
        k: depth,
        queries: perQuery.length,
        recallAtK: mean((row) => row.recallAtK),
        mrr: mean((row) => row.reciprocalRank),
        ndcgAtK: mean((row) => row.ndcgAtK),
        perQuery,
    };
}
function csvField(value: string): string {
    return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
function fixed(value: number): string {
    return (Number.isFinite(value) ? value : 0).toFixed(6);
}
export function toCsv(report: EvalReport): string {
    const header = ['query', `recall@${report.k}`, 'rr', `ndcg@${report.k}`].join(',');
    const rows = report.perQuery.map((row) => [
        csvField(row.query),
        fixed(row.recallAtK),
        fixed(row.reciprocalRank),
        fixed(row.ndcgAtK),
    ].join(','));
    rows.push([
        csvField('__aggregate__'),
        fixed(report.recallAtK),
        fixed(report.mrr),
        fixed(report.ndcgAtK),
    ].join(','));
    return `${[header, ...rows].join('\n')}\n`;
}
