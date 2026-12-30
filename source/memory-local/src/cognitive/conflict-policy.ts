import type { ResolveOptions } from './resolve.ts';
export type ConflictInvalidationPolicy = 'aggressive' | 'balanced' | 'conservative';
export function resolveOptionsForPolicy(policy: ConflictInvalidationPolicy): ResolveOptions {
    if (policy === 'aggressive')
        return { highContradiction: 0.5, invalidateThreshold: 0.45, keepThreshold: 0.3 };
    if (policy === 'conservative')
        return { highContradiction: 0.75, invalidateThreshold: 0.85, keepThreshold: 0.6 };
    return {};
}
