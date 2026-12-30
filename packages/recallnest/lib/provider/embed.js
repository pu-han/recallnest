const HEALTH_PROBE_TEXT = 'ping';
const ITEM_SCOPED_STATUS = new Set([400, 413, 422]);
const ITEM_SCOPED_BODY = /input is too large|too large to process|too long|context (?:length|size|window)|exceeds the context|prompt is too long/i;
function isItemScopedFailure(status        , body        )          {
    if (ITEM_SCOPED_STATUS.has(status))
        return true;
    return ITEM_SCOPED_BODY.test(body);
}
export const DEFAULT_MAX_BATCH_SIZE = 32;
export const DEFAULT_MAX_BATCH_CHARS = 16000;
                                     
                     
                  
                 
                      
                    
                         
                                    
                          
                           
 
                                    
                       
                          
                           
 
                                  
                     
                          
                             
                   
                     
                        
                           
 
                        
             
                            
     
              
                        
                   
                            
export function toUnitVector(values          )               {
    const v = new Float32Array(values);
    let norm = 0;
    for (let i = 0; i < v.length; i++)
        norm += v[i]  * v[i] ;
    const n = Math.sqrt(norm);
    if (n > 0)
        for (let i = 0; i < v.length; i++)
            v[i] = v[i]  / n;
    return v;
}
                                  
                      
                    
 
export function splitBatchGroups(texts                   , maxBatchSize         = DEFAULT_MAX_BATCH_SIZE, maxBatchChars         = DEFAULT_MAX_BATCH_CHARS)                    {
    const size = Math.max(1, Math.floor(maxBatchSize));
    const groups                    = [];
    let current                  = { indexes: [], texts: [] };
    let chars = 0;
    for (let i = 0; i < texts.length; i++) {
        const text = texts[i] ;
        const overCount = current.texts.length >= size;
        const overChars = maxBatchChars > 0 && current.texts.length > 0 && chars + text.length > maxBatchChars;
        if (current.texts.length > 0 && (overCount || overChars)) {
            groups.push(current);
            current = { indexes: [], texts: [] };
            chars = 0;
        }
        current.indexes.push(i);
        current.texts.push(text);
        chars += text.length;
    }
    if (current.texts.length > 0)
        groups.push(current);
    return groups;
}
const emptyStats = ()                  => ({
    requests: 0,
    batchRequests: 0,
    fallbackRequests: 0,
    inputs: 0,
    failures: 0,
    failedItems: 0,
    fallbackGroups: 0,
});
export class EmbedClient {
            healthy = true;
            lastProbe = 0;
            lastWarnAt = 0;
            backoffMs = 1000;
                     opts                    ;
                     maxBatchSize        ;
                     maxBatchChars        ;
            stats                  = emptyStats();
    constructor(opts                    ) {
        this.opts = opts;
        this.maxBatchSize = opts.maxBatchSize ?? DEFAULT_MAX_BATCH_SIZE;
        this.maxBatchChars = opts.maxBatchChars ?? DEFAULT_MAX_BATCH_CHARS;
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
            warn(message        )       {
        const now = Date.now();
        if (now - this.lastWarnAt < 60000)
            return;
        this.lastWarnAt = now;
        (this.opts.log ?? ((text        ) => console.warn(`[dsh-memory-local] ${text}`)))(message);
    }
    markDown()       {
        this.healthy = false;
        this.lastProbe = Date.now();
    }
    markUp()       {
        this.healthy = true;
        this.backoffMs = 1000;
    }
    get isHealthy()          {
        return this.healthy;
    }
    get embedStats()                  {
        return { ...this.stats };
    }
    resetEmbedStats()       {
        this.stats = emptyStats();
    }
            headers()                         {
        const headers                         = { 'content-type': 'application/json' };
        if (this.opts.apiKey)
            headers.authorization = `Bearer ${this.opts.apiKey}`;
        return headers;
    }
            async requestBatch(texts                   , signal                         , timeoutMs        , fallback = false)                          {
        this.stats.requests += 1;
        if (texts.length > 1)
            this.stats.batchRequests += 1;
        if (fallback)
            this.stats.fallbackRequests += 1;
        const timeout = AbortSignal.timeout(timeoutMs);
        const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
        const doFetch = this.opts.fetch ?? fetch;
        const send = () => doFetch(this.opts.endpoint, {
            method: 'POST',
            headers: this.headers(),
            body: JSON.stringify({ input: texts, model: this.opts.model }),
            signal: combined,
        });
        try {
            let res = await send();
            for (let attempt = 0; attempt < 60 && res.status === 503; attempt += 1) {
                const peek = typeof res.clone === 'function' ? await res.clone().text().catch(() => '') : '';
                if (!/loading model/i.test(peek))
                    break;
                if (combined.aborted)
                    break;
                await new Promise(resolve => setTimeout(resolve, 500));
                if (combined.aborted)
                    break;
                res = await send();
            }
            if (!res.ok) {
                const body = await res.text().catch(() => '');
                const reason = `嵌入失败 HTTP ${res.status}（${this.opts.endpoint}）：${body.slice(0, 200)}`;
                this.warn(reason);
                return { ok: false, itemScoped: isItemScopedFailure(res.status, body), reason };
            }
            const json = (await res.json())     
                              
                                         
                   
             ;
            const data = json.data;
            if (!Array.isArray(data) || data.length !== texts.length) {
                const reason = `嵌入响应不符合预期：data=${Array.isArray(data) ? data.length : typeof data}，期望 ${texts.length} 条`;
                this.warn(reason);
                return { ok: false, itemScoped: false, reason };
            }
            const out                 = [];
            for (const item of data) {
                const arr = item.embedding;
                if (!Array.isArray(arr) || arr.length !== this.opts.dims) {
                    const reason = `嵌入维度不符：收到 ${Array.isArray(arr) ? arr.length : typeof arr}，期望 ${this.opts.dims}（模型/后端不匹配？）`;
                    this.warn(reason);
                    return { ok: false, itemScoped: false, reason };
                }
                out.push(toUnitVector(arr));
            }
            return { ok: true, vectors: out };
        }
        catch (error) {
            const message = (error         )?.name === 'TimeoutError' || (error         )?.name === 'AbortError'
                ? `嵌入请求超时（预算 ${timeoutMs}ms）`
                : `嵌入请求失败：${(error         )?.message ?? String(error)}`;
            this.warn(message);
            return { ok: false, itemScoped: false, reason: message };
        }
    }
    async embedBatch(texts          , signal              , opts                    )                                             {
        if (texts.length === 0)
            return [];
        if (!this.usable)
            return null;
        const timeoutMs = opts?.timeoutMs ?? this.opts.timeoutMs;
        const groups = splitBatchGroups(texts, opts?.maxBatchSize ?? this.maxBatchSize, opts?.maxBatchChars ?? this.maxBatchChars);
        const out                             = new Array(texts.length).fill(null);
        let down = false;
        for (const group of groups) {
            const res = await this.requestBatch(group.texts, signal, timeoutMs);
            if (res.ok) {
                for (let i = 0; i < group.indexes.length; i++)
                    out[group.indexes[i] ] = res.vectors[i] ;
                continue;
            }
            this.stats.failures += 1;
            if (res.itemScoped && group.texts.length > 1) {
                this.stats.fallbackGroups += 1;
                let groupOk = 0;
                for (let j = 0; j < group.texts.length; j++) {
                    const one = await this.requestBatch([group.texts[j] ], signal, timeoutMs, true);
                    if (one.ok) {
                        out[group.indexes[j] ] = one.vectors[0] ;
                        groupOk += 1;
                        continue;
                    }
                    this.stats.failedItems += 1;
                    if (!one.itemScoped) {
                        down = true;
                        break;
                    }
                }
                if (down)
                    break;
                if (groupOk === 0) {
                    down = true;
                    break;
                }
                continue;
            }
            this.stats.failedItems += group.indexes.length;
            down = true;
            break;
        }
        this.stats.inputs += texts.length;
        if (down)
            this.markDown();
        else
            this.markUp();
        return out;
    }
    async embed(texts          , signal              , opts    
                           
     )                                 {
        const batch = await this.embedBatch(texts, signal, opts);
        if (batch === null)
            return null;
        for (const vector of batch)
            if (vector === null)
                return null;
        return batch                  ;
    }
    async healthCheck(timeoutMs = this.opts.timeoutMs)                   {
        this.markUp();
        const batch = await this.embedBatch([HEALTH_PROBE_TEXT], undefined, { timeoutMs });
        return batch !== null && batch[0] !== null && batch[0] !== undefined;
    }
}
                               
                                
                                                         
                           
                                       
                                                       
                    
 
                                        
                         
                        
                           
                            
                        
                                    
 
                                      
                    
                           
                   
                          
                        
                     
                       
                     
 
export class EmbedKeepAlive {
                     target              ;
                     baseIntervalMs        ;
                     maxIntervalMs        ;
                     probeTimeoutMs        ;
                     warmupText        ;
                     log                           ;
            running = false;
            currentIntervalMs        ;
            timer                                       = null;
            wake                      = null;
            stats                     ;
    constructor(opts                       ) {
        this.target = opts.target;
        this.baseIntervalMs = Math.max(1, opts.intervalMs ?? 30000);
        this.maxIntervalMs = Math.max(this.baseIntervalMs, opts.maxIntervalMs ?? 300000);
        this.probeTimeoutMs = Math.max(1, opts.probeTimeoutMs ?? 1500);
        this.warmupText = opts.warmupText ?? HEALTH_PROBE_TEXT;
        this.log = opts.log ?? ((message        ) => console.warn(`[dsh-memory-local] ${message}`));
        this.currentIntervalMs = this.baseIntervalMs;
        this.stats = {
            warmups: 0,
            warmupFailures: 0,
            probes: 0,
            probeFailures: 0,
            lastProbeAt: 0,
            lastOkAt: 0,
            intervalMs: this.currentIntervalMs,
            running: false,
        };
    }
    start()       {
        if (this.running)
            return;
        this.running = true;
        this.stats.running = true;
        void this.loop().catch(() => {
        });
    }
    stop()       {
        if (!this.running)
            return;
        this.running = false;
        this.stats.running = false;
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        const wake = this.wake;
        this.wake = null;
        wake?.();
    }
    get isRunning()          {
        return this.running;
    }
    get keepAliveStats()                      {
        return { ...this.stats };
    }
    async warmup()                   {
        this.stats.warmups += 1;
        this.stats.lastProbeAt = Date.now();
        let ok = false;
        try {
            const result = await this.target.embed([this.warmupText], undefined, { timeoutMs: this.probeTimeoutMs });
            ok = result !== null && result[0] !== null && result[0] !== undefined;
        }
        catch {
            ok = false;
        }
        if (ok) {
            this.stats.lastOkAt = Date.now();
            this.target.markUp?.();
        }
        else {
            this.stats.warmupFailures += 1;
            this.log('嵌入后端预热失败（首条查询可能吃冷启动延迟）');
        }
        return ok;
    }
    async probe()                   {
        this.stats.probes += 1;
        this.stats.lastProbeAt = Date.now();
        let ok = false;
        try {
            ok = this.target.healthCheck
                ? await this.target.healthCheck(this.probeTimeoutMs)
                : ((await this.target.embed([this.warmupText], undefined, { timeoutMs: this.probeTimeoutMs })) !== null);
        }
        catch {
            ok = false;
        }
        if (ok) {
            this.stats.lastOkAt = Date.now();
            this.target.markUp?.();
        }
        else {
            this.stats.probeFailures += 1;
        }
        return ok;
    }
            applyBackoff(ok         )         {
        this.currentIntervalMs = ok
            ? this.baseIntervalMs
            : Math.min(this.maxIntervalMs, Math.max(this.baseIntervalMs, this.currentIntervalMs * 2));
        this.stats.intervalMs = this.currentIntervalMs;
        return this.currentIntervalMs;
    }
            async loop()                {
        let first = true;
        while (this.running) {
            const ok = first ? await this.warmup() : await this.probe();
            first = false;
            if (!this.running)
                break;
            const wait = this.applyBackoff(ok);
            await this.sleep(wait);
        }
    }
            sleep(ms        )                {
        return new Promise      ((resolve) => {
            this.wake = () => {
                this.timer = null;
                this.wake = null;
                resolve();
            };
            const timer = setTimeout(() => {
                this.timer = null;
                const wake = this.wake;
                this.wake = null;
                wake?.();
            }, ms);
            timer.unref?.();
            this.timer = timer;
        });
    }
}


//# sourceURL=source/memory-local/src/embed.ts