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

export interface CapabilityFeatureSpec {
    id: string;
    label: string;
    requires: CapabilityRequirement;
}

export const MEMORY_FEATURE_SPECS: readonly CapabilityFeatureSpec[] = [
    { id: 'vectorSearch', label: '向量检索', requires: 'vector' },
    { id: 'dualProcess', label: '双过程快路径', requires: 'vector' },
    { id: 'graphExpansion', label: '图扩展', requires: 'core' },
    { id: 'rerank', label: 'LLM 重排', requires: 'llm' },
    { id: 'extract', label: 'LLM 自动抽取', requires: 'llm' },
    { id: 'selfTune', label: 'LLM 自动调参', requires: 'llm' },
    { id: 'replay', label: 'LLM 回放巩固', requires: 'llm' },
    { id: 'induction', label: 'LLM 归纳', requires: 'llm' },
];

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

export interface CapabilityIssue {
    code: string;
    severity: 'warn' | 'error';
    message: string;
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
    issues: CapabilityIssue[];
    usage?: {
        llm: {
            budgetTokens: number;
            usedToday: number;
        };
        analysis: {
            engine?: string;
            lastAnalyzedAt?: number;
            mode?: string;
            relations: number;
            confirmed: number;
            suggested: number;
            ignored: number;
            conflictsPending: number;
            clusters: number;
            paths: number;
        };
        background: {
            extract: {
                dayKey: string;
                count: number;
                maxPerDay: number;
            };
            selfTune?: {
                lastAt?: number;
                intervalHours?: number;
            };
            replay?: {
                lastAt?: number;
                intervalHours?: number;
            };
            induction?: {
                lastAt?: number;
                intervalHours?: number;
            };
        };
    };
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
    const issues: CapabilityIssue[] = [];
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
