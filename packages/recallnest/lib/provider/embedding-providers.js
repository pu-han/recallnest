import { EmbedClient, toUnitVector } from './embed.js';
                                                                          
                                            
                  
                 
                     
 
                                    
                                         
                                    
                                                 
                                
                                                         
                           
                                       
                                                               
                           
                              
                               
                                                   
                                                      
                   
                     
 
                                           
                                
                     
                  
                 
                     
                    
                      
                           
                         
                                    
 
const WARN_INTERVAL_MS = 60000;
const MAX_REASON_CHARS = 200;
const HEALTH_PROBE_TEXT = 'ping';
function defaultWarnSink(message        )       {
    console.warn(`[dsh-memory-local] ${message}`);
}
function reasonOf(error         )         {
    const message = (error                            )?.message ?? String(error);
    return message.slice(0, MAX_REASON_CHARS);
}
class WarnThrottle {
            lastWarnAt = 0;
                     kind                       ;
                     log                            ;
    constructor(kind                       , log                            ) {
        this.kind = kind;
        this.log = log;
    }
    warn(detail        )       {
        const now = Date.now();
        if (now - this.lastWarnAt < WARN_INTERVAL_MS)
            return;
        this.lastWarnAt = now;
        (this.log ?? defaultWarnSink)(`[embedding-provider:${this.kind}] ${detail}`);
    }
}
function identityOf(opts                          )                            {
    return opts.pooling === undefined
        ? { model: opts.model, dims: opts.dims }
        : { model: opts.model, dims: opts.dims, pooling: opts.pooling };
}
class OpenAiCompatibleProvider                              {
             kind                       ;
             isLocalServer         ;
             identity                           ;
                     timeoutMs        ;
                     client             ;
    constructor(kind                    , opts                          ) {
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
    get isHealthy()          {
        return this.client.isHealthy;
    }
    embed(texts          , signal              , opts    
                           
     )                                 {
        return this.client.embed(texts, signal, opts);
    }
    embedBatch(texts          , signal              , opts    
                           
                              
                               
     )                                             {
        return this.client.embedBatch(texts, signal, opts);
    }
    async healthCheck(timeoutMs = this.timeoutMs)                   {
        this.client.markUp();
        const result = await this.client.embed([HEALTH_PROBE_TEXT], undefined, { timeoutMs });
        return result !== null;
    }
    markUp()       {
        this.client.markUp();
    }
    markDown()       {
        this.client.markDown();
    }
}
function ollamaEmbeddingsUrl(endpoint        )         {
    const trimmed = endpoint.trim().replace(/\/+$/, '');
    if (trimmed === '')
        return '/api/embeddings';
    return trimmed.endsWith('/api/embeddings') ? trimmed : `${trimmed}/api/embeddings`;
}
class OllamaProvider                              {
             kind = 'ollama'         ;
             isLocalServer = false;
             identity                           ;
                     endpoint        ;
                     model        ;
                     dims        ;
                     timeoutMs        ;
                     fetchImpl              ;
                     warn              ;
            healthy = true;
            lastProbe = 0;
            backoffMs = 1000;
    constructor(opts                          ) {
        this.identity = identityOf(opts);
        this.endpoint = ollamaEmbeddingsUrl(opts.endpoint);
        this.model = opts.model;
        this.dims = opts.dims;
        this.timeoutMs = opts.timeoutMs;
        this.fetchImpl = opts.fetch ?? fetch;
        this.warn = new WarnThrottle('ollama', opts.log);
    }
            get usable()          {
        const now = Date.now();
        if (this.healthy)
            return true;
        if (now - this.lastProbe >= this.backoffMs) {
            this.backoffMs = Math.min(this.backoffMs * 2, 30000);
            return true;
        }
        return false;
    }
    get isHealthy()          {
        return this.healthy;
    }
    markUp()       {
        this.healthy = true;
        this.backoffMs = 1000;
    }
    markDown()       {
        this.healthy = false;
        this.lastProbe = Date.now();
    }
    async embed(texts          , signal              , opts    
                           
     )                                 {
        if (texts.length === 0)
            return [];
        if (!this.usable)
            return null;
        const timeoutMs = opts?.timeoutMs ?? this.timeoutMs;
        const out                 = [];
        for (const text of texts) {
            const value = await this.embedOne(text, signal, timeoutMs);
            if (value === null)
                return null;
            out.push(value);
        }
        this.markUp();
        return out;
    }
    async embedBatch(texts          , signal              , opts    
                           
                              
                               
     )                                             {
        if (texts.length === 0)
            return [];
        if (!this.usable)
            return null;
        const timeoutMs = opts?.timeoutMs ?? this.timeoutMs;
        const out                             = [];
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
            async embedOne(text        , signal                         , timeoutMs        )                               {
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
            const json = (await res.json())     
                                    
             ;
            const embedding = json.embedding;
            if (!Array.isArray(embedding) || embedding.length !== this.dims) {
                this.warn.warn(`嵌入维度不符：收到 ${Array.isArray(embedding) ? embedding.length : typeof embedding}，期望 ${this.dims}（模型/后端不匹配？）`);
                this.markDown();
                return null;
            }
            return toUnitVector(embedding            );
        }
        catch (error) {
            const name = (error                            )?.name;
            const detail = name === 'TimeoutError' || name === 'AbortError'
                ? `嵌入请求超时（预算 ${timeoutMs}ms）`
                : `嵌入请求失败：${reasonOf(error)}`;
            this.warn.warn(detail);
            this.markDown();
            return null;
        }
    }
    async healthCheck(timeoutMs = this.timeoutMs)                   {
        const value = await this.embedOne(HEALTH_PROBE_TEXT, undefined, timeoutMs);
        if (value === null)
            return false;
        this.markUp();
        return true;
    }
}
class OffEmbeddingProvider                              {
             kind = 'off'         ;
             isLocalServer = false;
             identity                           ;
    constructor(opts                          ) {
        this.identity = identityOf(opts);
    }
    get isHealthy()          {
        return false;
    }
    async embed(_texts          , _signal              , _opts    
                           
     )                                 {
        return null;
    }
    async healthCheck(_timeoutMs         )                   {
        return false;
    }
    markUp()       {
    }
    markDown()       {
    }
}
export function createEmbeddingProvider(opts                          )                    {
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
            throw new Error(`未知的嵌入后端 kind=${String((opts     
                               
             ).kind)}（支持 local/openai/ollama/off）`);
    }
}


//# sourceURL=source/memory-local/src/embedding-providers.ts