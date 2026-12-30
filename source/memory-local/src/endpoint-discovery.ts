import { noteError } from './errors.ts';
export interface DiscoveredEndpoint {
    provider: 'openai' | 'ollama';
    endpoint: string;
    model: string;
    dims: number;
    label: string;
}
export interface EndpointProbeSpec {
    port: number;
    provider: 'openai' | 'ollama';
    label: string;
    modelsPath: string;
    embedPath: string;
}
export const DEFAULT_ENDPOINT_SPECS: readonly EndpointProbeSpec[] = [
    { port: 11434, provider: 'ollama', label: 'Ollama', modelsPath: '/api/tags', embedPath: '/api/embeddings' },
    { port: 1234, provider: 'openai', label: 'LM Studio', modelsPath: '/v1/models', embedPath: '/v1/embeddings' },
    { port: 8080, provider: 'openai', label: 'llama.cpp (8080)', modelsPath: '/v1/models', embedPath: '/v1/embeddings' },
    { port: 8000, provider: 'openai', label: 'OpenAI 兼容服务 (8000)', modelsPath: '/v1/models', embedPath: '/v1/embeddings' },
];
export interface DiscoverOptions {
    expectedDims: number;
    modelHint?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    specs?: readonly EndpointProbeSpec[];
}
const EMBEDDING_MODEL_HINT = /embed|bge|nomic|e5|gte|jina|voyage|qwen3-embedding|text-embedding/iu;
async function fetchWithTimeout(impl: typeof fetch, url: string, init: RequestInit, timeoutMs: number): Promise<Response | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    timer.unref?.();
    try {
        return await impl(url, { ...init, signal: controller.signal });
    }
    catch {
        return null;
    }
    finally {
        clearTimeout(timer);
    }
}
function modelNames(provider: 'openai' | 'ollama', body: unknown): string[] {
    const record = body as {
        data?: unknown;
        models?: unknown;
    };
    const list = provider === 'ollama' ? record.models : record.data;
    if (!Array.isArray(list))
        return [];
    const names: string[] = [];
    for (const item of list) {
        const entry = item as {
            id?: unknown;
            name?: unknown;
        };
        const name = typeof entry.id === 'string' ? entry.id : typeof entry.name === 'string' ? entry.name : '';
        if (name !== '')
            names.push(name);
    }
    return names;
}
export function pickEmbeddingModel(names: readonly string[], hint: string | undefined): string | null {
    if (names.length === 0)
        return null;
    const wanted = (hint ?? '').trim().toLowerCase();
    if (wanted !== '') {
        const exact = names.find((name) => name.toLowerCase() === wanted);
        if (exact !== undefined)
            return exact;
        const prefixed = names.find((name) => name.toLowerCase().startsWith(`${wanted}:`) || name.toLowerCase().startsWith(`${wanted}-`));
        if (prefixed !== undefined)
            return prefixed;
    }
    const embeddingish = names.find((name) => EMBEDDING_MODEL_HINT.test(name));
    return embeddingish ?? names[0] ?? null;
}
function embedRequest(provider: 'openai' | 'ollama', model: string): {
    body: string;
} {
    return {
        body: JSON.stringify(provider === 'ollama' ? { model, prompt: 'ping' } : { model, input: 'ping' }),
    };
}
function embeddingOf(provider: 'openai' | 'ollama', body: unknown): number[] | null {
    const record = body as {
        data?: unknown;
        embedding?: unknown;
    };
    if (provider === 'ollama') {
        return Array.isArray(record.embedding) ? (record.embedding as number[]) : null;
    }
    const first = Array.isArray(record.data) ? (record.data[0] as {
        embedding?: unknown;
    } | undefined) : undefined;
    return Array.isArray(first?.embedding) ? (first?.embedding as number[]) : null;
}
async function probeOne(spec: EndpointProbeSpec, options: DiscoverOptions): Promise<DiscoveredEndpoint | null> {
    const base = `http://127.0.0.1:${spec.port}`;
    const impl = options.fetchImpl ?? fetch;
    const timeoutMs = options.timeoutMs ?? 600;
    const listRes = await fetchWithTimeout(impl, `${base}${spec.modelsPath}`, { method: 'GET' }, timeoutMs);
    if (listRes === null || !listRes.ok)
        return null;
    let listed: unknown;
    try {
        listed = await listRes.json();
    }
    catch {
        return null;
    }
    const model = pickEmbeddingModel(modelNames(spec.provider, listed), options.modelHint);
    if (model === null)
        return null;
    const request = embedRequest(spec.provider, model);
    const embedRes = await fetchWithTimeout(impl, `${base}${spec.embedPath}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: request.body,
    }, timeoutMs);
    if (embedRes === null || !embedRes.ok)
        return null;
    let embedded: unknown;
    try {
        embedded = await embedRes.json();
    }
    catch {
        return null;
    }
    const vector = embeddingOf(spec.provider, embedded);
    if (vector === null || vector.length !== options.expectedDims)
        return null;
    return {
        provider: spec.provider,
        endpoint: `${base}${spec.embedPath}`,
        model,
        dims: vector.length,
        label: `${spec.label}（127.0.0.1:${spec.port}）`,
    };
}
export async function discoverLocalEndpoint(options: DiscoverOptions): Promise<DiscoveredEndpoint | null> {
    for (const spec of options.specs ?? DEFAULT_ENDPOINT_SPECS) {
        try {
            const found = await probeOne(spec, options);
            if (found !== null)
                return found;
        }
        catch (error) { noteError("source/memory-local/src/endpoint-discovery.ts", error); }
    }
    return null;
}
