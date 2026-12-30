export const STRUCTURED_OUTPUT_TIMEOUT_MS = 60000;
export const STRUCTURED_OUTPUT_MAX_CHARS = 20000;

                                          
                     
                  
                   
                     
                     
                        
                         
                         
           
       
                      
                        
 

                                        
                  
                  
                       
              
                      
      
 

                                                                                                          

                                
                
                 
                                                               
 

export async function readLlmText(input   
                             
                     
                  
                   
                                                  
                      
                       
                      
 )                         {
    const controller = new AbortController();
    const timeoutMs = input.timeoutMs ?? STRUCTURED_OUTPUT_TIMEOUT_MS;
    const maxChars = input.maxChars ?? STRUCTURED_OUTPUT_MAX_CHARS;
    const timer = setTimeout(() => { controller.abort(); }, timeoutMs);
    timer.unref?.();
    let raw = '';
    try {
        for await (const chunk of input.stream({
            provider: input.provider,
            model: input.model,
            system: input.system,
            messages: input.messages,
            maxTokens: input.maxTokens,
            signal: controller.signal,
        })) {
            if (chunk?.type === 'text-delta') {
                const text = typeof chunk.text === 'string'
                    ? chunk.text
                    : typeof chunk.textDelta === 'string' ? chunk.textDelta : '';
                if (text !== '') {
                    raw += text;
                    if (raw.length > maxChars)
                        return { ok: false, text: raw.slice(0, maxChars), reasonCode: 'output_too_large' };
                }
            }
            else if (chunk?.type === 'finish' && chunk.reason?.kind === 'error') {
                return { ok: false, text: raw, reasonCode: 'llm_failed' };
            }
        }
        if (controller.signal.aborted)
            return { ok: false, text: raw, reasonCode: 'timeout' };
        return { ok: true, text: raw };
    }
    catch {
        return {
            ok: false,
            text: raw,
            reasonCode: controller.signal.aborted ? 'timeout' : 'llm_failed',
        };
    }
    finally {
        clearTimeout(timer);
    }
}

export function classifyStructuredOutput(raw        , container                    )   
                                          
                   
  {
    const text = String(raw ?? '').trim();
    if (text === '')
        return { status: 'empty' };
    let body = text;
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
    if (fence !== null && fence[1] !== undefined) {
        body = fence[1];
    }
    else {
        const open = container === 'array' ? '[' : '{';
        const close = container === 'array' ? ']' : '}';
        const start = text.indexOf(open);
        const end = text.lastIndexOf(close);
        if (start >= 0 && end > start)
            body = text.slice(start, end + 1);
    }
    let parsed         ;
    try {
        parsed = JSON.parse(body);
    }
    catch {
        return { status: 'invalid' };
    }
    if (container === 'array') {
        if (!Array.isArray(parsed))
            return { status: 'invalid' };
        return { status: 'valid', count: parsed.length };
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))
        return { status: 'invalid' };
    return { status: 'valid' };
}


//# sourceURL=source/memory-inject/src/llm-output.ts