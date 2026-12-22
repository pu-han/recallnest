                                                                       

                                                              

                                        
                     
                        
                     
                      
                   
                  
 

                                     
                      
                       
                      
                   
                                             
                    
 

                                         
                     
                                    
 

                                   
                                  
                             
                                                      
 

                                                                      
                       
                   
 

                                                                
                     
                       
                    
 

                                         
                     
                       
                                    
                    
 

                                     
                     
                     
                        
                         
                  
                                  
                            
                                                     
                      
                   
 

                                    
                 
                      
                                
                   
 

const MODE_LABELS                                           = {
    full: '全开',
    local: '纯本地',
    minimal: '底线',
    'llm-only': 'LLM 单开（降级）',
};

export function capabilityModeLabel(mode                )         {
    return MODE_LABELS[mode];
}

export function resolveCapabilitySnapshot(input                  , context                    = {})                     {
    const vectorAvailable = input.vector.enabled && input.vector.configured && input.vector.healthy;
    const vectorReason = !input.vector.enabled
        ? 'vector-disabled'
        : !input.vector.configured
            ? 'vector-unconfigured'
            : input.vector.healthy
                ? 'ok'
                : input.vector.warming === true
                    ? 'vector-warming'
                    : 'vector-unhealthy';
    const llm = input.llm ?? { available: false, reason: 'llm-unavailable' };
    const featureInputs = input.features ?? {};
    let llmRequestedByFeature = false;
    const features                                         = {};
    for (const [name, feature] of Object.entries(featureInputs)) {
        if (feature.requires === 'llm' && feature.enabled)
            llmRequestedByFeature = true;
        const available = feature.enabled
            && (feature.requires === 'llm'
                ? llm.available
                : feature.requires === 'vector'
                    ? vectorAvailable
                    : true);
        const reason = !feature.enabled || available
            ? undefined
            : feature.requires === 'llm'
                ? (llm.reason ?? 'llm-unavailable')
                : feature.requires === 'vector'
                    ? vectorReason
                    : undefined;
        features[name] = {
            enabled: feature.enabled,
            available,
            requires: feature.requires,
            ...(reason !== undefined ? { reason } : {}),
        };
    }
    const llmEnabled = llm.enabled ?? llmRequestedByFeature;
    const llmAvailable = llm.available === true;
    const llmActive = llmEnabled && llmAvailable;
    const mode                 = vectorAvailable
        ? (llmActive ? 'full' : 'local')
        : (llmActive ? 'llm-only' : 'minimal');
    const reasons           = [];
    const addReason = (reason                    )       => {
        if (reason !== undefined && reason !== '' && reason !== 'ok' && !reasons.includes(reason))
            reasons.push(reason);
    };
    if (!vectorAvailable)
        addReason(vectorReason);
    if (llmEnabled && !llmAvailable)
        addReason(llm.reason ?? 'llm-unavailable');
    for (const reason of context.reasons ?? [])
        addReason(reason);
    return {
        schemaVersion: 1,
        revision: context.revision ?? 0,
        generatedAt: context.now ?? Date.now(),
        mode,
        label: capabilityModeLabel(mode),
        vector: {
            ...input.vector,
            available: vectorAvailable,
            reason: vectorReason,
        },
        llm: {
            ...llm,
            enabled: llmEnabled,
            available: llmAvailable,
            ...(llmEnabled && !llmAvailable ? { reason: llm.reason ?? 'llm-unavailable' } : {}),
        },
        features,
        reasons,
        ...(context.cause !== undefined ? { cause: context.cause } : {}),
    };
}


//# sourceURL=source/memory-local/src/capability.ts