                                                                       

                                                              

                                        
                     
                        
                     
                      
                   
                  
 

                                     
                      
                       
                      
                   
                                             
                    
 

                                         
                     
                                    
 

                                        
               
                  
                                    
 

export const MEMORY_FEATURE_SPECS                                   = [
    { id: 'vectorSearch', label: '向量检索', requires: 'vector' },
    { id: 'dualProcess', label: '双过程快路径', requires: 'vector' },
    { id: 'graphExpansion', label: '图扩展', requires: 'core' },
    { id: 'rerank', label: 'LLM 重排', requires: 'llm' },
    { id: 'extract', label: 'LLM 自动抽取', requires: 'llm' },
    { id: 'selfTune', label: 'LLM 自动调参', requires: 'llm' },
    { id: 'replay', label: 'LLM 回放巩固', requires: 'llm' },
    { id: 'induction', label: 'LLM 归纳', requires: 'llm' },
];

                                   
                                  
                             
                                                      
 

                                                                      
                       
                   
 

                                                                
                     
                       
                    
 

                                         
                     
                       
                                    
                    
 

                                  
                 
                               
                    
 

                                     
                     
                     
                        
                         
                  
                                  
                            
                                                     
                      
                   
                              
             
              
                                 
                              
          
                   
                            
                                    
                          
                              
                              
                              
                            
                                     
                             
                          
          
                     
                      
                               
                              
                                  
              
                        
                                
                                       
              
                      
                                
                                       
              
                         
                                
                                       
              
          
      
 

                                    
                 
                      
                                
                   
 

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
    const issues                    = [];
    if (input.vector.dims !== undefined && (!Number.isFinite(input.vector.dims) || input.vector.dims <= 0))
        issues.push({ code: 'vector-invalid-dims', severity: 'error', message: `向量维度无效：${String(input.vector.dims)}` });
    if (input.vector.enabled && !input.vector.configured)
        issues.push({ code: 'vector-unconfigured', severity: 'warn', message: '向量检索已开启，但后端尚未配置' });
    if (input.vector.enabled && input.vector.configured && !input.vector.healthy)
        issues.push({
            code: input.vector.warming === true ? 'vector-warming' : 'vector-unavailable',
            severity: 'warn',
            message: input.vector.warming === true ? '向量服务正在加载模型' : '向量服务当前不可用，检索将降级',
        });
    if (llmEnabled && !llmAvailable)
        issues.push({ code: 'llm-unavailable', severity: 'warn', message: `LLM 已启用但不可用：${llm.reason ?? 'llm-unavailable'}` });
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
        issues,
    };
}


//# sourceURL=source/memory-local/src/capability.ts