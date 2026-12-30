import { noteError } from './errors.js';
                                     
                                  
                     
                  
                 
                  
 
                                    
                 
                                  
                  
                       
                      
 
export const DEFAULT_ENDPOINT_SPECS                               = [
    { port: 11434, provider: 'ollama', label: 'Ollama', modelsPath: '/api/tags', embedPath: '/api/embeddings' },
    { port: 1234, provider: 'openai', label: 'LM Studio', modelsPath: '/v1/models', embedPath: '/v1/embeddings' },
    { port: 8080, provider: 'openai', label: 'llama.cpp (8080)', modelsPath: '/v1/models', embedPath: '/v1/embeddings' },
    { port: 8000, provider: 'openai', label: 'OpenAI 兼容服务 (8000)', modelsPath: '/v1/models', embedPath: '/v1/embeddings' },
];
                                  
                         
                       
                             
                       
                                         
 
const EMBEDDING_MODEL_HINT = /embed|bge|nomic|e5|gte|jina|voyage|qwen3-embedding|text-embedding/iu;
async function fetchWithTimeout(impl              , url        , init             , timeoutMs        )                           {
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
function modelNames(provider                     , body         )           {
    const record = body     
                       
                         
     ;
    const list = provider === 'ollama' ? record.models : record.data;
    if (!Array.isArray(list))
        return [];
    const names           = [];
    for (const item of list) {
        const entry = item     
                         
                           
         ;
        const name = typeof entry.id === 'string' ? entry.id : typeof entry.name === 'string' ? entry.name : '';
        if (name !== '')
            names.push(name);
    }
    return names;
}
export function pickEmbeddingModel(names                   , hint                    )                {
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
function embedRequest(provider                     , model        )   
                 
  {
    return {
        body: JSON.stringify(provider === 'ollama' ? { model, prompt: 'ping' } : { model, input: 'ping' }),
    };
}
function embeddingOf(provider                     , body         )                  {
    const record = body     
                       
                            
     ;
    if (provider === 'ollama') {
        return Array.isArray(record.embedding) ? (record.embedding            ) : null;
    }
    const first = Array.isArray(record.data) ? (record.data[0]     
                            
                 ) : undefined;
    return Array.isArray(first?.embedding) ? (first?.embedding            ) : null;
}
async function probeOne(spec                   , options                 )                                     {
    const base = `http://127.0.0.1:${spec.port}`;
    const impl = options.fetchImpl ?? fetch;
    const timeoutMs = options.timeoutMs ?? 600;
    const listRes = await fetchWithTimeout(impl, `${base}${spec.modelsPath}`, { method: 'GET' }, timeoutMs);
    if (listRes === null || !listRes.ok)
        return null;
    let listed         ;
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
    let embedded         ;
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
export async function discoverLocalEndpoint(options                 )                                     {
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


//# sourceURL=source/memory-local/src/endpoint-discovery.ts