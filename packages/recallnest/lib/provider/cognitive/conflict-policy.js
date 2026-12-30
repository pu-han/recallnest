                                                   
                                                                                    
export function resolveOptionsForPolicy(policy                            )                 {
    if (policy === 'aggressive')
        return { highContradiction: 0.5, invalidateThreshold: 0.45, keepThreshold: 0.3 };
    if (policy === 'conservative')
        return { highContradiction: 0.75, invalidateThreshold: 0.85, keepThreshold: 0.6 };
    return {};
}


//# sourceURL=source/memory-local/src/cognitive/conflict-policy.ts