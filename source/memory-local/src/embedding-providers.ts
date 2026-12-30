import { EmbedClient, toUnitVector } from './embed.ts';
export type EmbeddingProviderKind = 'local' | 'openai' | 'ollama' | 'off';
export interface EmbeddingProviderIdentity {
    model: string;
    dims: number;
    pooling?: string;
}
export interface EmbeddingProvider {
    readonly kind: EmbeddingProviderKind;
    readonly isLocalServer: boolean;
    readonly identity: EmbeddingProviderIdentity;
    readonly isHealthy: boolean;
    embed(texts: string[], signal?: AbortSignal, opts?: {
        timeoutMs?: number;
    }): Promise<Float32Array[] | null>;
    embedBatch?(texts: string[], signal?: AbortSignal, opts?: {
        timeoutMs?: number;
        maxBatchSize?: number;
        maxBatchChars?: number;
    }): Promise<Array<Float32Array | null> | null>;
    healthCheck(timeoutMs?: number): Promise<boolean>;
    markUp(): void;
    markDown(): void;
}
export interface EmbeddingProviderOptions {
    kind: EmbeddingProviderKind;
    endpoint: string;
    model: string;
    dims: number;
    pooling?: string;
    apiKey?: string;
    timeoutMs: number;
    writeTimeoutMs: number;
    fetch?: typeof fetch;
    log?: (message: string) => void;
}
const WARN_INTERVAL_MS = 60000;
const MAX_REASON_CHARS = 200;
const HEALTH_PROBE_TEXT = 'ping';
function defaultWarnSink(message: string): void {
    console.warn(`[dsh-memory-local] ${message}`);
}
function reasonOf(error: unknown): string {
    const message = (error as Error | null | undefined)?.message ?? String(error);
    return message.slice(0, MAX_REASON_CHARS);
}
class WarnThrottle {
    private lastWarnAt = 0;
    private readonly kind: EmbeddingProviderKind;
    private readonly log?: (message: string) => void;
    constructor(kind: EmbeddingProviderKind, log?: (message: string) => void) {
        this.kind = kind;
        this.log = log;
    }
    warn(detail: string): void {
        const now = Date.now();
        if (now - this.lastWarnAt < WARN_INTERVAL_MS)
            return;
        this.lastWarnAt = now;
        (this.log ?? defaultWarnSink)(`[embedding-provider:${this.kind}] ${detail}`);
    }
}
function identityOf(opts: EmbeddingProviderOptions): EmbeddingProviderIdentity {
    return opts.pooling === undefined
        ? { model: opts.model, dims: opts.dims }
        : { model: opts.model, dims: opts.dims, pooling: opts.pooling };
}
class OpenAiCompatibleProvider implements EmbeddingProvider {
    readonly kind: EmbeddingProviderKind;
    readonly isLocalServer: boolean;
    readonly identity: EmbeddingProviderIdentity;
    private readonly timeoutMs: number;
    private readonly client: EmbedClient;
    constructor(kind: 'local' | 'openai', opts: EmbeddingProviderOptions) {
        this.kind = kind;
        this.isLocalServer = kind === 'local';
        this.identity = identityOf(opts);
        this.timeoutMs = opts.timeoutMs;
        const warn = new WarnThrottle(kind, opts.log);
        this.client = new EmbedClient({
            endpoint: opts.endpoint,
            model: opts.model,
            dims: opts.dims,
            timeoutMs: opts.timeoutMs,
            apiKey: opts.apiKey,
            fetch: opts.fetch,
            log: (message) => warn.warn(message),
        });
    }
    get isHealthy(): boolean {
        return this.client.isHealthy;
    }
    embed(texts: string[], signal?: AbortSignal, opts?: {
        timeoutMs?: number;
    }): Promise<Float32Array[] | null> {
        return this.client.embed(texts, signal, opts);
    }
    embedBatch(texts: string[], signal?: AbortSignal, opts?: {
        timeoutMs?: number;
        maxBatchSize?: number;
        maxBatchChars?: number;
    }): Promise<Array<Float32Array | null> | null> {
        return this.client.embedBatch(texts, signal, opts);
    }
    async healthCheck(timeoutMs = this.timeoutMs): Promise<boolean> {
        this.client.markUp();
        const result = await this.client.embed([HEALTH_PROBE_TEXT], undefined, { timeoutMs });
        return result !== null;
    }
    markUp(): void {
        this.client.markUp();
    }
    markDown(): void {
        this.client.markDown();
    }
}
function ollamaEmbeddingsUrl(endpoint: string): string {
    const trimmed = endpoint.trim().replace(/\/+$/, '');
    if (trimmed === '')
        return '/api/embeddings';
    return trimmed.endsWith('/api/embeddings') ? trimmed : `${trimmed}/api/embeddings`;
}
class OllamaProvider implements EmbeddingProvider {
    readonly kind = 'ollama' as const;
    readonly isLocalServer = false;
    readonly identity: EmbeddingProviderIdentity;
    private readonly endpoint: string;
    private readonly model: string;
    private readonly dims: number;
    private readonly timeoutMs: number;
    private readonly fetchImpl: typeof fetch;
    private readonly warn: WarnThrottle;
    private healthy = true;
    private lastProbe = 0;
    private backoffMs = 1000;
    constructor(opts: EmbeddingProviderOptions) {
        this.identity = identityOf(opts);
        this.endpoint = ollamaEmbeddingsUrl(opts.endpoint);
        this.model = opts.model;
        this.dims = opts.dims;
        this.timeoutMs = opts.timeoutMs;
        this.fetchImpl = opts.fetch ?? fetch;
        this.warn = new WarnThrottle('ollama', opts.log);
    }
    private get usable(): boolean {
        const now = Date.now();
        if (this.healthy)
            return true;
        if (now - this.lastProbe >= this.backoffMs) {
            this.backoffMs = Math.min(this.backoffMs * 2, 30000);
            return true;
        }
        return false;
    }
    get isHealthy(): boolean {
        return this.healthy;
    }
    markUp(): void {
        this.healthy = true;
        this.backoffMs = 1000;
    }
    markDown(): void {
        this.healthy = false;
        this.lastProbe = Date.now();
    }
    async embed(texts: string[], signal?: AbortSignal, opts?: {
        timeoutMs?: number;
    }): Promise<Float32Array[] | null> {
        if (texts.length === 0)
            return [];
        if (!this.usable)
            return null;
        const timeoutMs = opts?.timeoutMs ?? this.timeoutMs;
        const out: Float32Array[] = [];
        for (const text of texts) {
            const value = await this.embedOne(text, signal, timeoutMs);
            if (value === null)
                return null;
            out.push(value);
        }
        this.markUp();
        return out;
    }
    async embedBatch(texts: string[], signal?: AbortSignal, opts?: {
        timeoutMs?: number;
        maxBatchSize?: number;
        maxBatchChars?: number;
    }): Promise<Array<Float32Array | null> | null> {
        if (texts.length === 0)
            return [];
        if (!this.usable)
            return null;
        const timeoutMs = opts?.timeoutMs ?? this.timeoutMs;
        const out: Array<Float32Array | null> = [];
        let ok = 0;
        for (const text of texts) {
            const value = await this.embedOne(text, signal, timeoutMs);
            if (value !== null)
                ok += 1;
            out.push(value);
        }
        if (ok > 0)
            this.markUp();
        return out;
    }
    private async embedOne(text: string, signal: AbortSignal | undefined, timeoutMs: number): Promise<Float32Array | null> {
        const timeout = AbortSignal.timeout(timeoutMs);
        const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
        try {
            const res = await this.fetchImpl(this.endpoint, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ model: this.model, prompt: text }),
                signal: combined,
            });
            if (!res.ok) {
                const body = await res.text().catch(() => '');
                this.warn.warn(`嵌入失败 HTTP ${res.status}（${this.endpoint}）：${body.slice(0, MAX_REASON_CHARS)}`);
                this.markDown();
                return null;
            }
            const json = (await res.json()) as {
                embedding?: unknown;
            };
            const embedding = json.embedding;
            if (!Array.isArray(embedding) || embedding.length !== this.dims) {
                this.warn.warn(`嵌入维度不符：收到 ${Array.isArray(embedding) ? embedding.length : typeof embedding}，期望 ${this.dims}（模型/后端不匹配？）`);
                this.markDown();
                return null;
            }
            return toUnitVector(embedding as number[]);
        }
        catch (error) {
            const name = (error as Error | null | undefined)?.name;
            const detail = name === 'TimeoutError' || name === 'AbortError'
                ? `嵌入请求超时（预算 ${timeoutMs}ms）`
                : `嵌入请求失败：${reasonOf(error)}`;
            this.warn.warn(detail);
            this.markDown();
            return null;
        }
    }
    async healthCheck(timeoutMs = this.timeoutMs): Promise<boolean> {
        const value = await this.embedOne(HEALTH_PROBE_TEXT, undefined, timeoutMs);
        if (value === null)
            return false;
        this.markUp();
        return true;
    }
}
class OffEmbeddingProvider implements EmbeddingProvider {
    readonly kind = 'off' as const;
    readonly isLocalServer = false;
    readonly identity: EmbeddingProviderIdentity;
    constructor(opts: EmbeddingProviderOptions) {
        this.identity = identityOf(opts);
    }
    get isHealthy(): boolean {
        return false;
    }
    async embed(_texts: string[], _signal?: AbortSignal, _opts?: {
        timeoutMs?: number;
    }): Promise<Float32Array[] | null> {
        return null;
    }
    async healthCheck(_timeoutMs?: number): Promise<boolean> {
        return false;
    }
    markUp(): void {
    }
    markDown(): void {
    }
}
export function createEmbeddingProvider(opts: EmbeddingProviderOptions): EmbeddingProvider {
    switch (opts.kind) {
        case 'local':
            return new OpenAiCompatibleProvider('local', opts);
        case 'openai':
            return new OpenAiCompatibleProvider('openai', opts);
        case 'ollama':
            return new OllamaProvider(opts);
        case 'off':
            return new OffEmbeddingProvider(opts);
        default:
            throw new Error(`未知的嵌入后端 kind=${String((opts as {
                kind?: unknown;
            }).kind)}（支持 local/openai/ollama/off）`);
    }
}
