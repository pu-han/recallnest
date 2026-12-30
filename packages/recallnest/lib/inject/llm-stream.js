import { redactSecrets } from '../provider/kernel.js';

                                   
                                                              
                                                                        
 

                                
                                                                                                              
 

export function createGuardedLlmStream(
    getMemory                                    ,
    getHost                                 ,
) {
    return (options                                                             )                     => (async function* () {
        const memory = getMemory();
        if (memory?.llmCallAllowed !== undefined && !memory.llmCallAllowed(options.provider, options.model))
            throw new Error('llm_circuit_open');
        const host = getHost();
        if (typeof host?.stream !== 'function')
            throw new Error('llm_unavailable');
        const redact = (value         )          => {
            if (typeof value === 'string')
                return redactSecrets(value);
            if (Array.isArray(value))
                return value.map(redact);
            if (value !== null && typeof value === 'object') {
                const proto = Object.getPrototypeOf(value);
                if (proto !== Object.prototype && proto !== null)
                    return value;
                const out                          = {};
                for (const [key, entry] of Object.entries(value                           ))
                    out[key] = redact(entry);
                return out;
            }
            return value;
        };
        const safeOptions = redact(options)                  ;
        try {
            for await (const chunk of host.stream(safeOptions))
                yield chunk;
            memory?.noteLlmOutcome?.(options.provider, options.model, true);
        }
        catch (error) {
            memory?.noteLlmOutcome?.(options.provider, options.model, false);
            throw error;
        }
    })();
}


//# sourceURL=source/memory-inject/src/llm-stream.ts