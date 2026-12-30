import type { VisibilityLevel, VisibilityRule } from './session-visibility.ts';
import type { ScopeKind } from './scope.ts';
export type MemoryAction = 'discover' | 'read' | 'write' | 'delete';
export interface AccessRequest {
    scope: string;
    action: MemoryAction;
    kind?: string;
}
export type AccessDenyReason = 'SCOPE_DISABLED' | 'SCOPE_NOT_IN_RANGE' | 'READ_DISABLED' | 'WRITE_DISABLED' | 'KIND_NOT_ALLOWED' | 'ABSOLUTE_ISOLATION' | 'SCOPE_ARCHIVED';
export interface AccessDecision {
    [key: string]: any;
    allowed: boolean;
    reason?: AccessDenyReason;
    requestable?: boolean;
    source?: 'unrestricted' | 'in-range' | 'directory' | 'grant';
    rule?: VisibilityRule;
}
export interface GrantView {
    scope: string;
    permissions: readonly ('read' | 'write')[];
}
export interface AccessContext {
    level: VisibilityLevel;
    scopes: readonly VisibilityRule[];
    enabled: Record<ScopeKind, boolean>;
    originOf(scope: string): ScopeKind;
    grants?: readonly GrantView[];
    archivedScopes?: ReadonlySet<string>;
}
function outsideDecision(level: VisibilityLevel): AccessDecision {
    return level === 'absolute'
        ? { allowed: false, reason: 'ABSOLUTE_ISOLATION', requestable: false }
        : { allowed: false, reason: 'SCOPE_NOT_IN_RANGE', requestable: level === 'normal' };
}
export function authorize(request: AccessRequest, context: AccessContext): AccessDecision {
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
    const granted = (permission: 'read' | 'write'): boolean => context.level === 'normal' && context.grants?.some((grant) => grant.scope === request.scope && grant.permissions.includes(permission)) === true;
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
