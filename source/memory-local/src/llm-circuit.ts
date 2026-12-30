export interface LlmCircuitSnapshot {
    allowed: boolean;
    failures: number;
    retryAt?: number;
}

export class LlmCircuitBreaker {
    private readonly states = new Map<string, {
        failures: number;
        openUntil: number;
    }>();
    private readonly failureThreshold: number;
    private readonly cooldownMs: number;
    constructor(failureThreshold = 3, cooldownMs = 60000) {
        this.failureThreshold = failureThreshold;
        this.cooldownMs = cooldownMs;
    }
    private key(provider: string, model: string): string {
        return `${provider}\u0000${model}`;
    }
    snapshot(provider: string, model: string, now = Date.now()): LlmCircuitSnapshot {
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
    allow(provider: string, model: string, now = Date.now()): boolean {
        return this.snapshot(provider, model, now).allowed;
    }
    success(provider: string, model: string): boolean {
        const key = this.key(provider, model);
        const state = this.states.get(key);
        if (state === undefined)
            return false;
        this.states.delete(key);
        return state.failures > 0 || state.openUntil > 0;
    }
    failure(provider: string, model: string, now = Date.now()): boolean {
        const key = this.key(provider, model);
        const previous = this.states.get(key);
        const wasOpen = previous !== undefined && previous.openUntil > now;
        const failures = (previous?.failures ?? 0) + 1;
        const openUntil = failures >= this.failureThreshold ? now + this.cooldownMs : 0;
        this.states.set(key, { failures, openUntil });
        return !wasOpen && openUntil > now;
    }
}
