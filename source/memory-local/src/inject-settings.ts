export interface RecallSettings {
    enabled: boolean;
    topK: number;
    tokenBudget: number;
}
export interface DigestSettings {
    enabled: boolean;
    topK: number;
    tokenBudget: number;
    hintBudget: number;
    hintMaxItems: number;
}
export interface ImpressionSettings {
    enabled: boolean;
    chars: number;
    dynamic: boolean;
}
export interface PolicySettings {
    enabled: boolean;
}
export interface StateSettings {
    ttlMs: number;
}
export interface ProceduresSettings {
    enabled: boolean;
    maxItems: number;
    tokenBudget: number;
}
export interface RulesSettings {
    enabled: boolean;
    maxItems: number;
    tokenBudget: number;
    delta: boolean;
}
export interface AutoRecallSettings {
    enabled: boolean;
    useToolDescription: boolean;
    maxQueryChars: number;
    tags: string[];
    useMemoryTags: boolean;
}
export const DEFAULT_AUTO_RECALL_TAGS: string[] = [
    'release', 'publish', 'deploy', 'deployment', 'rollback', 'restore', 'backup',
    'database', 'migration', 'migrate', 'schema', 'credentials', 'credential', 'auth', 'token',
    'secret', 'login', 'permission', 'security', 'destructive', 'delete', 'drop', 'truncate',
    'install', 'upgrade', 'network', 'ssh', 'server', 'git', 'push', 'github', 'npm',
    'devcred', 'docker', 'kubectl', 'terraform', 'production', 'prod',
    '发布', '推送', '部署', '回滚', '恢复', '备份', '数据库', '迁移', '凭据', '认证',
    '权限', '安全', '删除', '清空', '安装', '升级', '网络', '服务器', '生产',
];
export interface TurnEndSettings {
    enabled: boolean;
}
export interface SidebarSettings {
    enabled: boolean;
}
export interface GraphSettings {
    enabled: boolean;
    weight: number;
}
export interface ExtractSettings {
    enabled: boolean;
    scope: 'project' | 'global';
    maxItems: number;
    minChars: number;
    maxPerDay: number;
}
export interface InductionSettings {
    enabled: boolean;
    intervalHours: number;
    minEpisodes: number;
    maxItems: number;
}
export interface ReplaySettings {
    enabled: boolean;
    intervalHours: number;
    maxItems: number;
    batchSize: number;
}
export interface SelfTuneSettings {
    enabled: boolean;
    intervalHours: number;
    maxChanges: number;
}
export interface LlmModelSettings {
    mode: 'current' | 'selected';
    provider: string;
    model: string;
}
export interface InjectSettings {
    llm: LlmModelSettings;
    recall: RecallSettings;
    digest: DigestSettings;
    impression: ImpressionSettings;
    policy: PolicySettings;
    state: StateSettings;
    procedures: ProceduresSettings;
    rules: RulesSettings;
    autoRecall: AutoRecallSettings;
    turnEnd: TurnEndSettings;
    sidebar: SidebarSettings;
    graph: GraphSettings;
    extract: ExtractSettings;
    selfTune: SelfTuneSettings;
    replay: ReplaySettings;
    induction: InductionSettings;
}
export const DEFAULT_STATE_TTL_MS = 7 * 86400000;
export const defaultInjectSettings: InjectSettings = {
    llm: { mode: 'current', provider: '', model: '' },
    graph: { enabled: true, weight: 0.8 },
    extract: { enabled: false, scope: 'project', maxItems: 3, minChars: 300, maxPerDay: 20 },
    selfTune: { enabled: false, intervalHours: 24, maxChanges: 5 },
    replay: { enabled: false, intervalHours: 24, maxItems: 3, batchSize: 8 },
    induction: { enabled: false, intervalHours: 24, minEpisodes: 3, maxItems: 2 },
    recall: { enabled: true, topK: 5, tokenBudget: 500 },
    digest: { enabled: true, topK: 8, tokenBudget: 800, hintBudget: 160, hintMaxItems: 6 },
    impression: { enabled: true, chars: 120, dynamic: true },
    policy: { enabled: true },
    state: { ttlMs: DEFAULT_STATE_TTL_MS },
    procedures: { enabled: true, maxItems: 10, tokenBudget: 500 },
    rules: { enabled: true, maxItems: 10, tokenBudget: 300, delta: true },
    autoRecall: {
        enabled: true,
        useToolDescription: true,
        maxQueryChars: 240,
        tags: DEFAULT_AUTO_RECALL_TAGS,
        useMemoryTags: true,
    },
    turnEnd: { enabled: true },
    sidebar: { enabled: true },
};
const clampInt = (value: unknown, min: number, max: number, fallback: number): number => {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n))
        return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
};
const bool = (value: unknown, fallback: boolean): boolean => typeof value === 'boolean' ? value : fallback;
export function normalizeInjectSettings(raw: unknown, base: InjectSettings = defaultInjectSettings): InjectSettings {
    let r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const legacy = r as {
        enabled?: unknown;
        topK?: unknown;
        tokenBudget?: unknown;
    };
    if (legacy.enabled !== undefined || legacy.topK !== undefined || legacy.tokenBudget !== undefined) {
        r = {
            ...r,
            recall: {
                ...(legacy.enabled !== undefined ? { enabled: legacy.enabled } : {}),
                ...(legacy.topK !== undefined ? { topK: legacy.topK } : {}),
                ...(legacy.tokenBudget !== undefined ? { tokenBudget: legacy.tokenBudget } : {}),
                ...((r.recall && typeof r.recall === 'object' ? r.recall : {}) as Record<string, unknown>),
            },
        };
    }
    const clampNumber = (value: unknown, min: number, max: number, fallback: number): number => {
        if (typeof value !== 'number' || !Number.isFinite(value))
            return fallback;
        return Math.min(max, Math.max(min, value));
    };
    const section = (key: keyof InjectSettings): Record<string, unknown> => {
        const value = r[key];
        return (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    };
    const recall = section('recall');
    const llm = section('llm');
    const digest = section('digest');
    const impression = section('impression');
    const policy = section('policy');
    const state = section('state');
    const procedures = section('procedures');
    const rules = section('rules');
    const autoRecall = section('autoRecall');
    const turnEnd = section('turnEnd');
    const sidebar = section('sidebar');
    const extract = section('extract');
    const selfTune = section('selfTune');
    const replay = section('replay');
    const induction = section('induction');
    const legacyStateTtl = (r as {
        stateTtlMs?: unknown;
    }).stateTtlMs;
    const stateTtlInput = state.ttlMs ?? legacyStateTtl;
    const rawTags = Array.isArray(autoRecall.tags) ? autoRecall.tags : base.autoRecall.tags;
    const normalizedTags: string[] = [];
    const seenTags = new Set<string>();
    for (const raw of rawTags.slice(0, 60)) {
        if (typeof raw !== 'string')
            continue;
        const tag = raw.trim();
        if (tag === '')
            continue;
        const key = tag.toLowerCase();
        if (seenTags.has(key))
            continue;
        seenTags.add(key);
        normalizedTags.push(tag);
    }
    return {
        llm: (() => {
            const provider = typeof llm.provider === 'string' ? llm.provider.trim().slice(0, 200) : base.llm.provider;
            const model = typeof llm.model === 'string' ? llm.model.trim().slice(0, 200) : base.llm.model;
            return {
                mode: llm.mode === 'selected' && provider !== '' && model !== '' ? 'selected' : 'current',
                provider,
                model,
            };
        })(),
        recall: {
            enabled: bool(recall.enabled, base.recall.enabled),
            topK: clampInt(recall.topK, 1, 20, base.recall.topK),
            tokenBudget: clampInt(recall.tokenBudget, 50, 4000, base.recall.tokenBudget),
        },
        digest: {
            enabled: bool(digest.enabled, base.digest.enabled),
            topK: clampInt(digest.topK, 1, 30, base.digest.topK),
            tokenBudget: clampInt(digest.tokenBudget, 50, 4000, base.digest.tokenBudget),
            hintBudget: clampInt(digest.hintBudget, 30, 1000, base.digest.hintBudget),
            hintMaxItems: clampInt(digest.hintMaxItems, 1, 30, base.digest.hintMaxItems),
        },
        impression: {
            enabled: bool(impression.enabled, base.impression.enabled),
            chars: clampInt(impression.chars, 40, 800, base.impression.chars),
            dynamic: bool(impression.dynamic, base.impression.dynamic),
        },
        policy: { enabled: bool(policy.enabled, base.policy.enabled) },
        state: {
            ttlMs: clampInt(stateTtlInput, 60000, 365 * 86400000, base.state.ttlMs),
        },
        procedures: {
            enabled: bool(procedures.enabled, base.procedures.enabled),
            maxItems: clampInt(procedures.maxItems, 1, 30, base.procedures.maxItems),
            tokenBudget: clampInt(procedures.tokenBudget, 50, 4000, base.procedures.tokenBudget),
        },
        rules: {
            enabled: bool(rules.enabled, base.rules.enabled),
            maxItems: clampInt(rules.maxItems, 1, 40, base.rules.maxItems),
            tokenBudget: clampInt(rules.tokenBudget, 50, 4000, base.rules.tokenBudget),
            delta: bool(rules.delta, base.rules.delta),
        },
        autoRecall: {
            enabled: bool(autoRecall.enabled, base.autoRecall.enabled),
            useToolDescription: bool(autoRecall.useToolDescription, base.autoRecall.useToolDescription),
            maxQueryChars: clampInt(autoRecall.maxQueryChars, 40, 500, base.autoRecall.maxQueryChars),
            tags: normalizedTags,
            useMemoryTags: bool(autoRecall.useMemoryTags, base.autoRecall.useMemoryTags),
        },
        turnEnd: { enabled: bool(turnEnd.enabled, base.turnEnd.enabled) },
        graph: {
            enabled: bool(section('graph').enabled, base.graph.enabled),
            weight: clampNumber(section('graph').weight, 0.2, 1.5, base.graph.weight),
        },
        sidebar: { enabled: bool(sidebar.enabled, base.sidebar.enabled) },
        extract: {
            enabled: bool(extract.enabled, base.extract.enabled),
            scope: extract.scope === 'global' || (extract.scope === undefined && base.extract.scope === 'global') ? 'global' : 'project',
            maxItems: clampInt(extract.maxItems, 1, 10, base.extract.maxItems),
            minChars: clampInt(extract.minChars, 100, 5000, base.extract.minChars),
            maxPerDay: clampInt(extract.maxPerDay, 1, 200, base.extract.maxPerDay),
        },
        selfTune: {
            enabled: bool(selfTune.enabled, base.selfTune.enabled),
            intervalHours: clampInt(selfTune.intervalHours, 1, 168, base.selfTune.intervalHours),
            maxChanges: clampInt(selfTune.maxChanges, 1, 10, base.selfTune.maxChanges),
        },
        replay: {
            enabled: bool(replay.enabled, base.replay.enabled),
            intervalHours: clampInt(replay.intervalHours, 1, 168, base.replay.intervalHours),
            maxItems: clampInt(replay.maxItems, 1, 10, base.replay.maxItems),
            batchSize: clampInt(replay.batchSize, 2, 30, base.replay.batchSize),
        },
        induction: {
            enabled: bool(induction.enabled, base.induction.enabled),
            intervalHours: clampInt(induction.intervalHours, 1, 168, base.induction.intervalHours),
            minEpisodes: clampInt(induction.minEpisodes, 2, 10, base.induction.minEpisodes),
            maxItems: clampInt(induction.maxItems, 1, 5, base.induction.maxItems),
        },
    };
}
export function mergeInjectSettings(current: InjectSettings, patch: unknown): InjectSettings {
    const p = (patch && typeof patch === 'object' ? patch : {}) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...current };
    for (const key of Object.keys(defaultInjectSettings) as Array<keyof InjectSettings>) {
        if (p[key] && typeof p[key] === 'object')
            merged[key] = { ...current[key], ...(p[key] as Record<string, unknown>) };
    }
    return normalizeInjectSettings(merged, current);
}
