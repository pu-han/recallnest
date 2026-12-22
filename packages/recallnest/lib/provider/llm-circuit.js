                                     
                     
                     
                     
 

export class LlmCircuitBreaker {
                     states = new Map          
                         
                          
      ();
                     failureThreshold        ;
                     cooldownMs        ;
    constructor(failureThreshold = 3, cooldownMs = 60000) {
        this.failureThreshold = failureThreshold;
        this.cooldownMs = cooldownMs;
    }
            key(provider        , model        )         {
        return `${provider}\u0000${model}`;
    }
    snapshot(provider        , model        , now = Date.now())                     {
        const key = this.key(provider, model);
        const state = this.states.get(key);
        if (state === undefined)
            return { allowed: true, failures: 0 };
        const allowed = now >= state.openUntil;
        return {
            allowed,
            failures: state.failures,
            ...(state.openUntil > now ? { retryAt: state.openUntil } : {}),
        };
    }
    allow(provider        , model        , now = Date.now())          {
        return this.snapshot(provider, model, now).allowed;
    }
    success(provider        , model        )          {
        const key = this.key(provider, model);
        const state = this.states.get(key);
        if (state === undefined)
            return false;
        this.states.delete(key);
        return state.failures > 0 || state.openUntil > 0;
    }
    failure(provider        , model        , now = Date.now())          {
        const key = this.key(provider, model);
        const previous = this.states.get(key);
        const wasOpen = previous !== undefined && previous.openUntil > now;
        const failures = (previous?.failures ?? 0) + 1;
        const openUntil = failures >= this.failureThreshold ? now + this.cooldownMs : 0;
        this.states.set(key, { failures, openUntil });
        return !wasOpen && openUntil > now;
    }
}


//# sourceURL=source/memory-local/src/llm-circuit.ts