                                    
                                 
                     
                  
 

                                   
                     
                  
                                   
 

export function resolveLlmRoute(
    selection                   ,
    current         
                         
                      
                 ,
)                               {
    if (selection.mode === 'selected' && selection.provider !== '' && selection.model !== '') {
        return {
            provider: selection.provider,
            model: selection.model,
            source: 'selected',
        };
    }
    const fallback = current();
    return fallback === undefined
        ? undefined
        : { provider: fallback.provider, model: fallback.model, source: 'current' };
}


//# sourceURL=source/memory-local/src/llm-route.ts