                                   
                                                              
                                                                        
 

                                
                                                                                                              
 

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
        try {
            for await (const chunk of host.stream(options))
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