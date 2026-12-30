export interface HttpRerankConfig {
    enabled: boolean;
    endpoint: string;
    model: string;
    apiKey: string;
    topN: number;
    weight: number;
    timeoutMs: number;
}
export const defaultHttpRerankConfig: HttpRerankConfig = {
    enabled: false,
    endpoint: '',
    model: '',
    apiKey: '',
    topN: 20,
    weight: 0.7,
    timeoutMs: 2000,
};
export interface HttpRerankCandidate {
    id: string;
    content: string;
    recallScore: number;
}
export interface HttpRerankOutcome {
    scores: Map<string, number>;
    model: string;
}
export interface HttpRerankOptions {
    cfg: HttpRerankConfig;
    query: string;
    candidates: HttpRerankCandidate[];
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
}
export function resolveRerankEndpoint(endpoint: string): string {
    const trimmed = endpoint.trim();
    if (trimmed === '')
        return '';
    try {
        const url = new URL(trimmed);
        if (url.pathname === '' || url.pathname === '/')
            url.pathname = '/v1/rerank';
        return url.toString();
    }
    catch {
        return '';
    }
}
export function buildHttpRerankBody(cfg: HttpRerankConfig, query: string, candidates: HttpRerankCandidate[]): {
    model?: string;
    query: string;
    documents: string[];
    top_n: number;
} {
    return {
        ...(cfg.model.trim() !== '' ? { model: cfg.model } : {}),
        query,
        documents: candidates.map((candidate) => candidate.content),
        top_n: candidates.length,
    };
}
interface RawRerankItem {
    index?: unknown;
    score?: unknown;
    relevance_score?: unknown;
}
export function extractRawRerankItems(payload: unknown): RawRerankItem[] {
    if (Array.isArray(payload))
        return payload.filter((item): item is RawRerankItem => typeof item === 'object' && item !== null);
    if (typeof payload !== 'object' || payload === null)
        return [];
    const record = payload as {
        results?: unknown;
        data?: unknown;
        rerank?: unknown;
    };
    for (const field of [record.results, record.data, record.rerank]) {
        if (Array.isArray(field))
            return field.filter((item): item is RawRerankItem => typeof item === 'object' && item !== null);
    }
    return [];
}
export function normalizeRerankScores(raw: ReadonlyMap<string, number>): Map<string, number> {
    const out = new Map<string, number>();
    if (raw.size === 0)
        return out;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const value of raw.values()) {
        if (value < min)
            min = value;
        if (value > max)
            max = value;
    }
    const inUnitRange = min >= 0 && max <= 1;
    if (inUnitRange) {
        for (const [id, value] of raw)
            out.set(id, value);
        return out;
    }
    const span = max - min;
    for (const [id, value] of raw)
        out.set(id, span <= 0 ? 0.5 : (value - min) / span);
    return out;
}
export function parseHttpRerankResponse(payload: unknown, candidates: readonly HttpRerankCandidate[]): Map<string, number> {
    const items = extractRawRerankItems(payload);
    const raw = new Map<string, number>();
    for (const item of items) {
        const index = typeof item.index === 'number' ? item.index : Number(item.index);
        if (!Number.isInteger(index) || index < 0 || index >= candidates.length)
            continue;
        const candidate = candidates[index];
        if (candidate === undefined)
            continue;
        const value = typeof item.relevance_score === 'number'
            ? item.relevance_score
            : typeof item.score === 'number'
                ? item.score
                : Number(item.relevance_score ?? item.score);
        if (!Number.isFinite(value))
            continue;
        raw.set(candidate.id, value);
    }
    return normalizeRerankScores(raw);
}
export async function httpRerank(opts: HttpRerankOptions): Promise<HttpRerankOutcome | null> {
    const { cfg, query, candidates } = opts;
    if (!cfg.enabled)
        return null;
    const endpoint = resolveRerankEndpoint(cfg.endpoint);
    if (endpoint === '')
        return null;
    if (candidates.length < 2)
        return null;
    const batch = candidates.slice(0, Math.max(2, cfg.topN));
    const body = buildHttpRerankBody(cfg, query, batch);
    const timeout = AbortSignal.timeout(Math.max(1, cfg.timeoutMs));
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
    const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
    if (typeof fetchImpl !== 'function')
        return null;
    let response: Response;
    try {
        response = await fetchImpl(endpoint, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                ...(cfg.apiKey.trim() !== '' ? { authorization: `Bearer ${cfg.apiKey.trim()}` } : {}),
            },
            body: JSON.stringify(body),
            signal,
        });
    }
    catch {
        return null;
    }
    if (!response.ok)
        return null;
    let payload: unknown;
    try {
        payload = await response.json();
    }
    catch {
        return null;
    }
    const scores = parseHttpRerankResponse(payload, batch);
    if (scores.size === 0)
        return null;
    return { scores, model: cfg.model.trim() === '' ? endpoint : `${cfg.model}@${endpoint}` };
}
export function blendHttpScores(candidates: readonly HttpRerankCandidate[], scores: ReadonlyMap<string, number>, weight: number): Array<{
    id: string;
    score: number;
}> {
    const w = Math.min(1, Math.max(0, weight));
    return candidates.map((candidate) => {
        const reranked = scores.get(candidate.id);
        return {
            id: candidate.id,
            score: reranked === undefined ? candidate.recallScore : (1 - w) * candidate.recallScore + w * reranked,
        };
    });
}
