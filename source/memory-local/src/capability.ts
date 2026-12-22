export type CapabilityMode = 'full' | 'local' | 'minimal' | 'llm-only';

export type CapabilityRequirement = 'llm' | 'vector' | 'core';

export interface CapabilityVectorInput {
    enabled: boolean;
    configured: boolean;
    healthy: boolean;
    warming?: boolean;
    model?: string;
    dims?: number;
}

export interface CapabilityLlmInput {
    enabled?: boolean;
    available: boolean;
    provider?: string;
    model?: string;
    source?: 'current' | 'selected' | 'none';
    reason?: string;
}

export interface CapabilityFeatureInput {
    enabled: boolean;
    requires: CapabilityRequirement;
}

export interface CapabilityInputs {
    vector: CapabilityVectorInput;
    llm?: CapabilityLlmInput;
    features?: Record<string, CapabilityFeatureInput>;
}

export interface CapabilityVectorState extends CapabilityVectorInput {
    available: boolean;
    reason: string;
}

export interface CapabilityLlmState extends CapabilityLlmInput {
    enabled: boolean;
    available: boolean;
    reason?: string;
}

export interface CapabilityFeatureState {
    enabled: boolean;
    available: boolean;
    requires: CapabilityRequirement;
    reason?: string;
}

export interface CapabilitySnapshot {
    schemaVersion: 1;
    revision: number;
    generatedAt: number;
    mode: CapabilityMode;
    label: string;
    vector: CapabilityVectorState;
    llm: CapabilityLlmState;
    features: Record<string, CapabilityFeatureState>;
    reasons: string[];
    cause?: string;
}

export interface CapabilityContext {
    now?: number;
    revision?: number;
    reasons?: readonly string[];
    cause?: string;
}

const MODE_LABELS: Readonly<Record<CapabilityMode, string>> = {
    full: '全开',
    local: '纯本地',
    minimal: '底线',
    'llm-only': 'LLM 单开（降级）',
};

export function capabilityModeLabel(mode: CapabilityMode): string {
    return MODE_LABELS[mode];
}

export function resolveCapabilitySnapshot(input: CapabilityInputs, context: CapabilityContext = {}): CapabilitySnapshot {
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
    const features: Record<string, CapabilityFeatureState> = {};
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
    const mode: CapabilityMode = vectorAvailable
        ? (llmActive ? 'full' : 'local')
        : (llmActive ? 'llm-only' : 'minimal');
    const reasons: string[] = [];
    const addReason = (reason: string | undefined): void => {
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
