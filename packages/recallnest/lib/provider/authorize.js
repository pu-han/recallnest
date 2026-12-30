                                                                               
                                            
                                                                    
                                
                  
                         
                  
 
                                                                                                                                                                           
                                 
                       
                     
                              
                          
                                                                 
                          
 
                            
                  
                                               
 
                                
                           
                                      
                                        
                                       
                                  
                                         
 
function outsideDecision(level                 )                 {
    return level === 'absolute'
        ? { allowed: false, reason: 'ABSOLUTE_ISOLATION', requestable: false }
        : { allowed: false, reason: 'SCOPE_NOT_IN_RANGE', requestable: level === 'normal' };
}
export function authorize(request               , context               )                 {
    if (!context.enabled[context.originOf(request.scope)]) {
        return { allowed: false, reason: 'SCOPE_DISABLED', requestable: false };
    }
    if (context.archivedScopes?.has(request.scope) === true) {
        if (request.action === 'discover')
            return { allowed: true, source: 'directory' };
        return { allowed: false, reason: 'SCOPE_ARCHIVED', requestable: false };
    }
    if (request.action === 'discover') {
        return { allowed: true, source: 'directory' };
    }
    if (context.level === 'none') {
        return { allowed: true, source: 'unrestricted' };
    }
    const rule = context.scopes.find((item) => item.scope === request.scope);
    const granted = (permission                  )          => context.level === 'normal' && context.grants?.some((grant) => grant.scope === request.scope && grant.permissions.includes(permission)) === true;
    if (request.action === 'read') {
        if (rule === undefined) {
            return granted('read')
                ? { allowed: true, source: 'grant' }
                : outsideDecision(context.level);
        }
        if (rule.read === false)
            return { allowed: false, reason: 'READ_DISABLED', requestable: false, rule };
        if (rule.kinds !== undefined && rule.kinds.length > 0
            && (request.kind === undefined || !rule.kinds.includes(request.kind))) {
            return { allowed: false, reason: 'KIND_NOT_ALLOWED', requestable: false, rule };
        }
        return { allowed: true, source: 'in-range', rule };
    }
    if (rule === undefined) {
        return granted('write')
            ? { allowed: true, source: 'grant' }
            : outsideDecision(context.level);
    }
    if (rule.write === false)
        return { allowed: false, reason: 'WRITE_DISABLED', requestable: false, rule };
    return { allowed: true, source: 'in-range', rule };
}


//# sourceURL=source/memory-local/src/authorize.ts