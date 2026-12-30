export interface ProfileField {
    readonly schema: 1;
    readonly type: 'preference' | 'trait' | 'habit' | 'constraint' | 'skill' | 'event';
    readonly topic: string;
    readonly statement: string;
    readonly confidence: number;
    readonly evidence: ReadonlyArray<string>;
}
const PROFILE_TYPES = new Set(['preference', 'trait', 'habit', 'constraint', 'skill', 'event']);
export class ProfileInvalid extends Error {
    readonly code = 'PROFILE_INVALID';
    constructor(reason: string) {
        super(`画像字段不合法：${reason}`);
    }
}
export function parseProfileField(raw: unknown): ProfileField {
    let value: unknown = raw;
    if (typeof raw === 'string') {
        try {
            value = JSON.parse(raw);
        }
        catch {
            throw new ProfileInvalid('不是合法 JSON');
        }
    }
    if (value === null || typeof value !== 'object')
        throw new ProfileInvalid('必须是对象');
    const obj = value as Record<string, unknown>;
    const type = String(obj.type ?? '');
    if (!PROFILE_TYPES.has(type))
        throw new ProfileInvalid(`type 只能是 ${[...PROFILE_TYPES].join(' / ')}`);
    const topic = String(obj.topic ?? '').trim();
    if (topic === '')
        throw new ProfileInvalid('topic 不能为空');
    const statement = String(obj.statement ?? '').trim();
    if (statement === '')
        throw new ProfileInvalid('statement 不能为空');
    const confidence = typeof obj.confidence === 'number' && Number.isFinite(obj.confidence)
        ? Math.min(1, Math.max(0, obj.confidence))
        : 0.6;
    const evidence = Array.isArray(obj.evidence) ? obj.evidence.map(String).slice(0, 20) : [];
    return {
        schema: 1,
        type: type as ProfileField['type'],
        topic,
        statement,
        confidence,
        evidence,
    };
}
