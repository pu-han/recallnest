const panelErrorStats = new Map();
let panelErrorTotal = 0;
function notePanelError(op, error) {
    try {
        panelErrorTotal += 1;
        const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        const prev = panelErrorStats.get(op);
        panelErrorStats.set(op, { count: (prev?.count ?? 0) + 1, lastMessage: message, lastAt: Date.now() });
        if (panelErrorTotal === 1) console.warn(`[dsh-memory-panel] 已忽略的错误 ${op}: ${message}`);
    } catch { void error; }
}
import { normalizeScopeInput, resolveCurrentScopes, scopeDisplayName, sessionShortId } from './provider/kernel.js';
import { createRequire } from 'node:module';
function writeJson(res, body, status = 200) {
    try {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
    }
    catch (error) { notePanelError('panel', error); }
}
const CLIENT_ERROR_CODES = new Set([
    'SCOPE_INVALID', 'SCOPE_DISABLED', 'CONTENT_EMPTY', 'CONTENT_TOO_LONG',
    'SECRET_DETECTED', 'IMPORT_INVALID', 'IMPORT_TOO_LARGE', 'KIND_INVALID',
    'QUERY_EMPTY', 'QUERY_INVALID', 'SESSION_REQUIRED', 'SCOPE_EMPTY', 'SCOPE_NOT_VISIBLE',
    'SCOPE_NAME_INVALID', 'SCOPE_NAME_TAKEN', 'SCOPE_NAME_UNSUPPORTED', 'SCOPE_DESCRIPTION_TOO_LONG',
    'SCOPE_ARCHIVED', 'SCOPE_NOT_ARCHIVABLE', 'SCOPE_BLOCKED',
    'BACKUP_NAME_INVALID',
]);
function writeError(res, error) {
    const code = typeof error?.code === 'string' ? error.code : 'internal';
    const status = Number(error?.status) || (CLIENT_ERROR_CODES.has(code) ? 400 : code === 'SCOPE_LIMIT' ? 409 : 500);
    writeJson(res, { ok: false, error: { code, message: error?.message || String(error) } }, status);
}
class ApiError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}
const UPDATE_REPO = 'pu-han/recallnest';
const UPDATE_NPM_PACKAGE = '@pu-han/recallnest';
const UPDATE_CACHE_MS = 10 * 60 * 1000;
let updateCache = null;
const panelRequire = createRequire(import.meta.url);
let panelVersion = null;
function panelSelfVersion() {
    if (panelVersion !== null)
        return panelVersion;
    try {
        const pkg = panelRequire('../package.json');
        panelVersion = typeof pkg.version === 'string' ? pkg.version : '';
    }
    catch {
        panelVersion = '';
    }
    return panelVersion;
}
function compareVersionText(left, right) {
    const parse = (text) => String(text).replace(/^v/, '').split(/[^0-9]+/).filter((part) => part !== '').map((part) => Number(part));
    const a = parse(left);
    const b = parse(right);
    const len = Math.max(a.length, b.length);
    for (let i = 0; i < len; i += 1) {
        const x = a[i] ?? 0;
        const y = b[i] ?? 0;
        if (x !== y)
            return x > y ? 1 : -1;
    }
    return 0;
}
function versionsDiffer(left, right) {
    return compareVersionText(left, right) !== 0;
}
async function checkNpmLatest() {
    const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(UPDATE_NPM_PACKAGE)}/latest`, {
        headers: { accept: 'application/json', 'user-agent': 'recallnest-panel' },
        signal: AbortSignal.timeout(8000),
    });
    if (!res.ok)
        throw new Error(`npm HTTP ${res.status}`);
    const data = await res.json();
    const version = typeof data?.version === 'string' ? data.version.trim().replace(/^v/, '') : '';
    if (version === '')
        throw new Error('npm 返回缺少 version');
    return { latest: version, htmlUrl: `https://www.npmjs.com/package/${UPDATE_NPM_PACKAGE}` };
}
async function checkForUpdate() {
    const current = panelSelfVersion();
    const now = Date.now();
    if (updateCache !== null && now - updateCache.at < UPDATE_CACHE_MS)
        return updateCache.value;
    const result = { current, latest: '', htmlUrl: '', publishedAt: '', source: '', updateAvailable: false, error: '' };
    try {
        const res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
            headers: { accept: 'application/vnd.github+json', 'user-agent': 'recallnest-panel' },
            signal: AbortSignal.timeout(8000),
        });
        if (!res.ok)
            throw new Error(`GitHub HTTP ${res.status}`);
        const data = await res.json();
        const tag = typeof data?.tag_name === 'string' ? data.tag_name.trim() : '';
        if (tag === '')
            throw new Error('GitHub release 缺少 tag_name');
        result.latest = tag.replace(/^v/, '');
        result.htmlUrl = typeof data.html_url === 'string' ? data.html_url : '';
        result.publishedAt = typeof data.published_at === 'string' ? data.published_at : '';
        result.source = 'github';
        result.updateAvailable = current !== '' && versionsDiffer(result.latest, current);
    }
    catch (error) {
        const githubError = error instanceof Error ? error.message : String(error);
        try {
            const npm = await checkNpmLatest();
            result.latest = npm.latest;
            result.htmlUrl = npm.htmlUrl;
            result.source = 'npm';
            result.updateAvailable = current !== '' && versionsDiffer(npm.latest, current);
        }
        catch (npmError) {
            const npmMessage = npmError instanceof Error ? npmError.message : String(npmError);
            result.error = `GitHub：${githubError}；npm：${npmMessage}`;
        }
    }
    updateCache = { at: now, value: result };
    return result;
}
const LOOPBACK_AUTHORITY = /^(?:127(?:\.\d{1,3}){3}|\[::1\]|::1|localhost)(?::\d+)?$/i;
function hostHeader(req) {
    const value = req?.headers?.host;
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
}
function trustedAuthorities(ctx) {
    try {
        const connection = ctx?.get?.('connection');
        return Array.isArray(connection?.trustedHosts)
            ? connection.trustedHosts.filter((entry) => typeof entry === 'string').map((entry) => entry.toLowerCase())
            : [];
    }
    catch {
        return [];
    }
}
export function refuseRequest(ctx, req) {
    let connection;
    try {
        connection = ctx?.get?.('connection');
    }
    catch {
        connection = undefined;
    }
    const gate = connection?.requestRejection;
    if (typeof gate === 'function') {
        try {
            const status = gate.call(connection, req);
            return typeof status === 'number' ? status : undefined;
        }
        catch {
            return 403;
        }
    }
    const host = hostHeader(req);
    if (host === '')
        return 403;
    if (!LOOPBACK_AUTHORITY.test(host) && !trustedAuthorities(ctx).includes(host))
        return 403;
    if (String(req?.headers?.['sec-fetch-site'] ?? '').toLowerCase() === 'cross-site')
        return 403;
    const origin = req?.headers?.origin;
    if (origin !== undefined) {
        try {
            if (new URL(String(origin)).host.toLowerCase() !== host)
                return 403;
        }
        catch {
            return 403;
        }
    }
    return undefined;
}
function writeRefusal(res, status) {
    writeJson(res, {
        ok: false,
        error: {
            code: status === 401 ? 'LOGIN_REQUIRED' : 'UNTRUSTED_REQUEST',
            message: status === 401
                ? '需要先登录 DSH:请重新打开启动时打印的那个网址。'
                : '这个请求来自不受信任的来源,已拒绝。',
        },
    }, status);
}
const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;
async function readJsonBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > MAX_JSON_BODY_BYTES)
            throw new ApiError(413, 'BODY_TOO_LARGE', `请求体超过 ${MAX_JSON_BODY_BYTES} 字节上限`);
        chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    if (raw.length === 0)
        return {};
    try {
        return JSON.parse(raw);
    }
    catch {
        throw new ApiError(400, 'BODY_INVALID', '请求体不是合法 JSON');
    }
}
function fallbackScopeLabel(scope) {
    return scopeDisplayName(scope);
}
function scopeLabel(ctx, scope) {
    if (!scope.startsWith('session:'))
        return scopeDisplayName(scope);
    const id = scope.slice('session:'.length);
    const short = sessionShortId(id);
    try {
        const session = ctx?.get?.('sessions')?.get?.(id);
        if (session !== undefined) {
            const title = ctx.get('sessionTitle')?.get?.(session)?.title;
            if (typeof title === 'string' && title.length > 0)
                return scopeDisplayName(scope, `${title}(${short})`);
        }
    }
    catch (error) { notePanelError('panel', error); }
    return scopeDisplayName(scope);
}
const TITLE_LOOKUP_LIMIT = 50;
const DISCOVER_CACHE_MS = 3000;
const discoveryCache = new WeakMap();
function discoverScopes(memory, store) {
    const now = Date.now();
    const cached = discoveryCache.get(memory);
    if (cached !== undefined && now - cached.at < DISCOVER_CACHE_MS)
        return;
    discoveryCache.set(memory, { at: now });
    try {
        if (typeof memory.discoverScopes === 'function')
            memory.discoverScopes();
        else
            store.loadDiscovered?.();
    }
    catch (error) { notePanelError('panel', error); }
}
function wireRecord(rec, scopeStore, supersededBy = null) {
    return {
        id: rec.id,
        scope: rec.scope,
        kind: rec.kind,
        content: rec.content,
        tags: rec.tags ?? [],
        importance: rec.importance,
        createdAt: rec.createdAt,
        updatedAt: rec.updatedAt,
        accessCount: rec.accessCount ?? 0,
        supersededBy,
        supersedes: rec.supersedes ?? null,
        triggers: rec.triggers ?? [],
        expiredAt: rec.expiredAt ?? null,
        expired: rec.expiredAt !== undefined && rec.expiredAt < Date.now(),
        embedded: !scopeStore.embedPending.has(rec.id) && scopeStore.vectors.has(rec.id),
        tombstoned: rec.tombstonedAt !== undefined,
        quarantined: rec.quarantinedAt !== undefined,
        quarantineReasons: rec.quarantineReasons ?? [],
        tombstoneExpiresAt: rec.tombstoneExpiresAt ?? null,
        dormant: rec.dormantAt !== undefined,
        validUntil: rec.validUntil ?? null,
        invalidated: typeof rec.validUntil === 'number' && rec.validUntil <= Date.now(),
        conflictWith: rec.conflictWith ?? [],
        conflictConfidence: rec.conflictConfidence ?? null,
        generation: rec.generation ?? 1,
        consolidatedFrom: rec.consolidatedFrom ?? [],
        stability: rec.stability ?? null,
        difficulty: rec.difficulty ?? null,
        utility: rec.utility ?? null,
        useCount: rec.useCount ?? 0,
        attachments: Array.isArray(rec.attachments) ? rec.attachments : [],
    };
}
function collectScope(scopeStore) {
    const correctedBy = new Map();
    for (const rec of scopeStore.records.values()) {
        if (rec.supersedes)
            correctedBy.set(rec.supersedes, rec.id);
    }
    const out = [];
    for (const rec of scopeStore.records.values())
        out.push(wireRecord(rec, scopeStore, correctedBy.get(rec.id) ?? null));
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
}
function parseAuditTime(value, name) {
    if (value === null || value === undefined || value === '')
        return undefined;
    const numeric = Number(value);
    if (Number.isFinite(numeric))
        return numeric;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed))
        return parsed;
    throw new ApiError(400, 'AUDIT_QUERY_INVALID', `${name} 必须是毫秒时间戳或 ISO 时间`);
}
const AUDIT_CHANNELS = new Set(['digest', 'recall', 'rules', 'rules_delta', 'policy', 'nudge', 'signal', 'lifecycle']);
const AUDIT_OUTCOMES = new Set(['success', 'failed', 'skipped', 'partial', 'unknown']);
function parseAuditQuery(url) {
    const text = (name) => {
        const value = url.searchParams.get(name);
        const trimmed = value === null ? '' : value.trim();
        return trimmed === '' ? undefined : trimmed;
    };
    const limitRaw = text('limit');
    let limit;
    if (limitRaw !== undefined) {
        if (!/^\d+$/.test(limitRaw))
            throw new ApiError(400, 'AUDIT_QUERY_INVALID', 'limit 必须是 1..200 的整数');
        limit = Number(limitRaw);
        if (limit < 1 || limit > 200)
            throw new ApiError(400, 'AUDIT_QUERY_INVALID', 'limit 必须在 1..200 之间');
    }
    const cursor = text('cursor');
    if (cursor !== undefined && !/^\d+$/.test(cursor)) {
        throw new ApiError(400, 'AUDIT_CURSOR_INVALID', 'cursor 必须是 seq 数字');
    }
    const channel = text('channel');
    if (channel !== undefined && !AUDIT_CHANNELS.has(channel)) {
        throw new ApiError(400, 'AUDIT_QUERY_INVALID', `未知 channel: ${channel}`);
    }
    const outcome = text('outcome');
    if (outcome !== undefined && !AUDIT_OUTCOMES.has(outcome)) {
        throw new ApiError(400, 'AUDIT_QUERY_INVALID', `未知 outcome: ${outcome}`);
    }
    const since = parseAuditTime(text('since'), 'since');
    const until = parseAuditTime(text('until'), 'until');
    if (since !== undefined && until !== undefined && since > until) {
        throw new ApiError(400, 'AUDIT_QUERY_INVALID', 'since 不能晚于 until');
    }
    return {
        ...(text('session') !== undefined ? { sessionId: text('session') } : {}),
        ...(text('trace') !== undefined ? { traceId: text('trace') } : {}),
        ...(text('operation') !== undefined ? { operationId: text('operation') } : {}),
        ...(text('memory') !== undefined ? { memoryId: text('memory') } : {}),
        ...(channel !== undefined ? { channel } : {}),
        ...(text('trigger') !== undefined ? { trigger: text('trigger') } : {}),
        ...(outcome !== undefined ? { outcome } : {}),
        ...(url.searchParams.get('problem') === '1' ? { problem: true } : {}),
        ...(since !== undefined ? { since } : {}),
        ...(until !== undefined ? { until } : {}),
        ...(limit !== undefined ? { limit } : {}),
        ...(cursor !== undefined ? { cursor } : {}),
    };
}
function publicAuditQuery(query) {
    return {
        ...(query.sessionId !== undefined ? { sessionId: query.sessionId } : {}),
        ...(query.traceId !== undefined ? { traceId: query.traceId } : {}),
        ...(query.operationId !== undefined ? { operationId: query.operationId } : {}),
        ...(query.memoryId !== undefined ? { memoryId: query.memoryId } : {}),
        ...(query.channel !== undefined ? { channel: query.channel } : {}),
        ...(query.trigger !== undefined ? { trigger: query.trigger } : {}),
        ...(query.outcome !== undefined ? { outcome: query.outcome } : {}),
        ...(query.problem === true ? { problem: true } : {}),
        ...(query.since !== undefined ? { since: query.since } : {}),
        ...(query.until !== undefined ? { until: query.until } : {}),
        limit: query.limit ?? 50,
        ...(query.cursor !== undefined ? { cursor: query.cursor } : {}),
        scope: query.sessionId !== undefined ? 'session' : 'all',
    };
}
function emptyAuditStats() {
    return {
        entries: 0, capacity: 0, perSessionCapacity: 0, dropped: 0,
        writeErrors: 0, persistence: 'memory',
    };
}
function auditStats(memory) {
    try {
        const stats = typeof memory?.injectAuditStats === 'function' ? memory.injectAuditStats() : undefined;
        return stats && typeof stats === 'object' ? stats : emptyAuditStats();
    }
    catch {
        return { ...emptyAuditStats(), persistence: 'degraded' };
    }
}
function legacyAuditPage(memory, query) {
    const all = (() => {
        try {
            return typeof memory?.injectAudit === 'function' ? memory.injectAudit(query.sessionId) : [];
        }
        catch {
            return [];
        }
    })();
    const entries = Array.isArray(all) ? all : [];
    const filtered = entries.filter((entry) => {
        if (!entry || typeof entry !== 'object')
            return false;
        if (query.channel !== undefined && entry.channel !== query.channel)
            return false;
        if (query.trigger !== undefined && entry.trigger !== query.trigger)
            return false;
        if (query.outcome !== undefined && entry.outcome !== query.outcome)
            return false;
        if (query.problem === true) {
            const delivery = entry.delivery;
            const omitted = Array.isArray(entry.omitted) ? entry.omitted.length : 0;
            if (!(entry.outcome === 'failed' || entry.outcome === 'partial' || omitted > 0 || (delivery && delivery.status !== 'appended' && delivery.status !== 'unknown')))
                return false;
        }
        if (query.memoryId !== undefined) {
            const ids = [
                ...(entry.contentIds ?? []), ...(entry.hintIds ?? []),
                ...((entry.selected && entry.selected.contentIds) ?? []),
                ...((entry.omitted ?? []).map((item) => item.id)),
            ];
            if (!ids.includes(query.memoryId))
                return false;
        }
        if (query.since !== undefined && !(entry.at >= query.since))
            return false;
        if (query.until !== undefined && !(entry.at <= query.until))
            return false;
        return true;
    });
    const limit = query.limit ?? 50;
    const start = query.cursor === undefined ? 0 : Number(query.cursor);
    const page = filtered.slice(start, start + limit);
    return {
        entries: page,
        total: filtered.length,
        ...(start + limit < filtered.length ? { nextCursor: String(start + limit) } : {}),
        stats: emptyAuditStats(),
    };
}
export function findTrajectoryAnchor(ctx, query) {
    const sessionId = typeof query?.sessionId === 'string' ? query.sessionId.trim() : '';
    if (sessionId === '')
        return { callId: null, reason: 'session_required' };
    let session;
    try {
        session = ctx?.get?.('sessions')?.get?.(sessionId);
    }
    catch {
        session = undefined;
    }
    if (session === undefined || typeof session?.ownEvents !== 'function') {
        return { callId: null, reason: 'session_unavailable' };
    }
    const turn = typeof query.turn === 'number' ? query.turn : undefined;
    const step = typeof query.step === 'number' ? query.step : undefined;
    const wanted = typeof query.callId === 'string' && query.callId !== '' ? query.callId : undefined;
    try {
        for (const event of session.ownEvents()) {
            if (event?.type !== 'tool/call')
                continue;
            const data = event.data ?? {};
            if (turn !== undefined && data.turn !== turn)
                continue;
            if (step !== undefined && data.step !== step)
                continue;
            const callId = typeof data.callId === 'string' ? data.callId : undefined;
            if (callId === undefined)
                continue;
            if (wanted !== undefined && callId !== wanted)
                continue;
            return {
                callId,
                tool: typeof data.name === 'string' ? data.name : undefined,
                turn: typeof data.turn === 'number' ? data.turn : undefined,
                step: typeof data.step === 'number' ? data.step : undefined,
                reason: wanted !== undefined ? 'operation' : 'step_tool',
            };
        }
    }
    catch (error) { notePanelError('panel', error); }
    return { callId: null, reason: wanted !== undefined ? 'operation_not_found' : 'no_tool_in_step' };
}
function auditPage(memory, query) {
    if (memory === undefined || memory === null) {
        throw new ApiError(503, 'AUDIT_UNAVAILABLE', 'memory provider 未加载');
    }
    try {
        if (typeof memory.injectAuditPage === 'function') {
            const page = memory.injectAuditPage(query);
            if (page && typeof page === 'object' && Array.isArray(page.entries)) {
                return {
                    entries: page.entries,
                    total: typeof page.total === 'number' ? page.total : page.entries.length,
                    ...(typeof page.nextCursor === 'string' ? { nextCursor: page.nextCursor } : {}),
                    stats: page.stats && typeof page.stats === 'object' ? page.stats : emptyAuditStats(),
                };
            }
        }
        if (typeof memory.injectAudit === 'function')
            return legacyAuditPage(memory, query);
        throw new ApiError(503, 'AUDIT_UNAVAILABLE', 'provider 未提供注入审计接口（请升级 @pu-han/recallnest）');
    }
    catch (error) {
        if (error instanceof ApiError)
            throw error;
        if (error && typeof error.code === 'string' && error.code.startsWith('AUDIT_')) {
            throw new ApiError(400, error.code, error.message || '审计查询参数无效');
        }
        throw error;
    }
}
function collectAuditEntries(memory, query) {
    const out = [];
    let cursor;
    for (let i = 0; i < 50; i++) {
        const page = auditPage(memory, { ...query, ...(cursor !== undefined ? { cursor } : {}), limit: 200 });
        out.push(...page.entries);
        if (page.nextCursor === undefined)
            break;
        cursor = page.nextCursor;
    }
    return out;
}
function selectedStores(store, selection) {
    if (selection === null)
        return store.allScopes();
    return (Array.isArray(selection) ? selection : [selection])
        .map((s) => store.peek(s))
        .filter((s) => s !== undefined);
}
function resolveScopeSelection(memory, rawScope) {
    if (rawScope === null || rawScope === undefined || rawScope.trim() === '')
        return null;
    const normalized = normalizeScopeInput(rawScope);
    if (!normalized.ok)
        throw new ApiError(400, normalized.code, normalized.message);
    if (normalized.kind === 'all')
        return null;
    if (normalized.kind === 'current-session' || normalized.kind === 'current-project') {
        const refs = typeof memory.resolveReadScopes === 'function' ? memory.resolveReadScopes(undefined) : [];
        return refs.length > 0 ? refs : null;
    }
    return normalized.scope ?? null;
}
function visibilityPayload(ctx, memory, sessionId) {
    let session;
    try {
        session = ctx.get('sessions')?.get?.(sessionId);
    }
    catch {
        session = undefined;
    }
    const agentLike = { session: session !== undefined ? session : { id: sessionId } };
    const own = typeof memory.sessionVisibility === 'function' ? memory.sessionVisibility(sessionId) : null;
    let effective = null;
    let inherited = false;
    let source = own === null ? 'default' : 'explicit';
    try {
        if (typeof memory.visibilityPolicy === 'function') {
            const policy = memory.visibilityPolicy(agentLike);
            if (policy !== undefined && policy !== null) {
                effective = policy;
                source = policy.source === 'explicit' || policy.source === 'inherited' || policy.source === 'default'
                    ? policy.source
                    : (own === null ? 'default' : 'explicit');
                inherited = source === 'inherited';
            }
        }
    }
    catch (error) { notePanelError('panel', error); }
    let refs;
    try {
        if (session !== undefined)
            refs = resolveCurrentScopes({ session });
    }
    catch {
        refs = undefined;
    }
    let defaults = [];
    try {
        const resolved = memory.resolveReadScopes?.(agentLike);
        if (Array.isArray(resolved))
            defaults = resolved;
    }
    catch (error) { notePanelError('panel', error); }
    let workspace = null;
    let bindings = [];
    try {
        if (typeof memory.projectKeyFor === 'function')
            workspace = memory.projectKeyFor(agentLike);
        if (typeof memory.workspaceBindings === 'function') {
            const list = memory.workspaceBindings(agentLike);
            if (Array.isArray(list))
                bindings = list;
        }
    }
    catch (error) { notePanelError('panel', error); }
    const bound = new Set(bindings);
    const rules = new Map();
    for (const rule of (Array.isArray(effective?.scopes) ? effective.scopes : [])) {
        if (rule && typeof rule.scope === 'string' && !rules.has(rule.scope))
            rules.set(rule.scope, rule);
    }
    const stats = typeof memory.scopeStats === 'function' ? memory.scopeStats() : [];
    const byScope = new Map();
    for (const item of Array.isArray(stats) ? stats : []) {
        if (item && typeof item.scope === 'string')
            byScope.set(item.scope, { ...item });
    }
    const ensure = (scope) => {
        if (typeof scope === 'string' && scope !== '' && !byScope.has(scope)) {
            byScope.set(scope, { scope, records: 0, pendingEmbeds: 0 });
        }
    };
    const sessionScope = refs?.session ?? defaults.find((scope) => scope.startsWith('session:'));
    const projectScope = refs?.project ?? defaults.find((scope) => scope.startsWith('project:'));
    let defaultScopes = [];
    try {
        const list = typeof memory.defaultScopes === 'function' ? memory.defaultScopes(agentLike) : undefined;
        if (Array.isArray(list))
            defaultScopes = list.filter((scope) => typeof scope === 'string' && scope !== '');
    }
    catch (error) { notePanelError('panel', error); }
    if (defaultScopes.length === 0) {
        defaultScopes = [sessionScope, projectScope, 'global'].filter((scope) => typeof scope === 'string' && scope !== '');
    }
    const defaultBound = new Set(defaultScopes);
    ensure(sessionScope);
    ensure(projectScope);
    ensure('global');
    for (const scope of defaults)
        ensure(scope);
    for (const scope of bindings)
        ensure(scope);
    const rank = (scope) => scope === sessionScope ? 0 : scope === projectScope ? 1 : scope === 'global' ? 2 : 3;
    const scopes = [...byScope.values()]
        .sort((a, b) => rank(a.scope) - rank(b.scope) || String(a.scope).localeCompare(String(b.scope)))
        .map((item) => {
        const rule = rules.get(item.scope);
        return {
            ...item,
            label: typeof item.name === 'string' && item.name !== ''
                ? scopeDisplayName(item.scope, item.name)
                : scopeLabel(ctx, item.scope),
            read: rule === undefined ? true : rule.read !== false,
            write: rule === undefined ? true : rule.write !== false,
            bound: bound.has(item.scope) || defaultBound.has(item.scope),
            defaultBound: defaultBound.has(item.scope),
            bindable: !String(item.scope).startsWith('session:') && !defaultBound.has(item.scope),
        };
    });
    return {
        sessionId,
        override: own,
        effective,
        inherited,
        source,
        defaults,
        defaultScopes,
        workspace,
        bindings: [...bound],
        scopes,
    };
}
function normalizeBindings(rawBindings) {
    if (!Array.isArray(rawBindings))
        throw new ApiError(400, 'SCOPE_INVALID', 'bindings 必须是字符串数组');
    const bindings = [];
    for (const raw of rawBindings) {
        if (typeof raw !== 'string' || raw.trim() === '')
            throw new ApiError(400, 'SCOPE_INVALID', '绑定项必须是非空字符串');
        const normalized = normalizeScopeInput(raw);
        if (!normalized.ok)
            throw new ApiError(400, normalized.code, normalized.message);
        if (normalized.kind === 'all' || normalized.kind === 'current-project' || normalized.kind === 'current-session' || normalized.scope === undefined) {
            throw new ApiError(400, 'SCOPE_INVALID', `绑定必须是具体作用域键: ${JSON.stringify(raw)}`);
        }
        if (normalized.scope.startsWith('session:')) {
            throw new ApiError(400, 'SCOPE_INVALID', '会话作用域不能绑定到工作区');
        }
        if (!bindings.includes(normalized.scope))
            bindings.push(normalized.scope);
    }
    return bindings;
}
function grantsPayload(ctx, memory, sessionId) {
    const list = [];
    let grants = [];
    try {
        grants = typeof memory.sessionGrants === 'function' ? memory.sessionGrants(sessionId) : [];
    }
    catch {
        grants = [];
    }
    for (const grant of Array.isArray(grants) ? grants : []) {
        if (!grant || typeof grant.scope !== 'string' || grant.scope === '')
            continue;
        const permissions = Array.isArray(grant.permissions)
            ? grant.permissions.filter((permission) => permission === 'read' || permission === 'write')
            : [];
        if (permissions.length === 0)
            continue;
        const ownerSession = typeof grant.sessionId === 'string' && grant.sessionId !== '' ? grant.sessionId : sessionId;
        list.push({
            id: typeof grant.id === 'string' ? grant.id : '',
            scope: grant.scope,
            label: scopeLabel(ctx, grant.scope),
            permissions,
            grantedAt: typeof grant.grantedAt === 'number' ? grant.grantedAt : 0,
            ownerSession,
            inherited: ownerSession !== sessionId,
        });
    }
    list.sort((a, b) => a.grantedAt - b.grantedAt || a.scope.localeCompare(b.scope));
    return { sessionId, grants: list };
}
function analysisInputError(field, message) {
    return new ApiError(400, 'ANALYSIS_INPUT_INVALID', message ?? `${field} 不合法`);
}
function analysisMethod(memory, name) {
    const fn = memory?.[name];
    if (typeof fn !== 'function') {
        throw new ApiError(501, 'NOT_SUPPORTED', `provider 未提供智能关系分析接口（${name}，请升级 @pu-han/recallnest）`);
    }
    return fn;
}
function requireText(value, field) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (text === '')
        throw analysisInputError(field, `缺少 ${field}`);
    return text;
}
function optionalText(value) {
    if (typeof value !== 'string')
        return undefined;
    const text = value.trim();
    return text === '' ? undefined : text;
}
function optionalTextArray(value, field) {
    if (value === undefined || value === null)
        return undefined;
    if (!Array.isArray(value))
        throw analysisInputError(field, `${field} 必须是字符串数组`);
    return value.map((item) => {
        const text = optionalText(item);
        if (text === undefined)
            throw analysisInputError(field, `${field} 只能包含非空字符串`);
        return text;
    });
}
const ANALYSIS_LIMIT_MAX = 500;
function analysisLimit(url) {
    const raw = (url.searchParams.get('limit') ?? '').trim();
    if (raw === '')
        return undefined;
    if (!/^\d+$/.test(raw))
        throw analysisInputError('limit', 'limit 必须是 1..500 的整数');
    return Math.min(ANALYSIS_LIMIT_MAX, Math.max(1, Number(raw)));
}
function analysisStatus(url) {
    return optionalText(url.searchParams.get('status'));
}
function analysisTime(value, field) {
    if (value === undefined || value === null || value === '')
        return undefined;
    if (typeof value === 'number' && Number.isFinite(value))
        return value;
    if (typeof value === 'string') {
        const numeric = Number(value);
        if (Number.isFinite(numeric))
            return numeric;
        const parsed = Date.parse(value);
        if (Number.isFinite(parsed))
            return parsed;
    }
    throw analysisInputError(field, `${field} 必须是毫秒时间戳或 ISO 时间`);
}
function copyDefined(target, source, field) {
    if (source?.[field] !== undefined)
        target[field] = source[field];
    return target;
}
async function handle(ctx, routePath, req, res) {
    const url = new URL(req.url ?? '/', 'http://dsh.local');
    const path = url.pathname.slice(routePath.length) || '/';
    const method = req.method ?? 'GET';
    const refused = refuseRequest(ctx, req);
    if (refused !== undefined) {
        writeRefusal(res, refused);
        return;
    }
    try {
        const memory = ctx.get('memory');
        if (method === 'GET' && path === '/audit') {
            const query = parseAuditQuery(url);
            const value = auditPage(memory, query);
            writeJson(res, { ok: true, value: { ...value, query: publicAuditQuery(query) } });
            return;
        }
        if (method === 'POST' && path === '/provider') {
            const body = await readJsonBody(req);
            const provider = typeof body?.provider === 'string' ? body.provider.trim() : '';
            if (!['local', 'openai', 'ollama', 'off'].includes(provider)) {
                throw new ApiError(400, 'PROVIDER_INVALID', 'provider 必须是 local / openai / ollama / off');
            }
            if (typeof memory?.setEmbeddingProvider !== 'function') {
                writeJson(res, { ok: true, value: { ok: false, provider, message: '当前 provider 不支持运行时切换' } });
                return;
            }
            writeJson(res, { ok: true, value: await memory.setEmbeddingProvider(provider) });
            return;
        }
        if (method === 'GET' && path === '/selfcheck') {
            const report = typeof memory?.selfCheck === 'function' ? await memory.selfCheck() : null;
            writeJson(res, { ok: true, value: report });
            return;
        }
        if (method === 'GET' && path === '/audit/stats') {
            writeJson(res, { ok: true, value: auditStats(memory) });
            return;
        }
        if (method === 'GET' && path === '/anchor') {
            const numeric = (name) => {
                const raw = url.searchParams.get(name);
                if (raw === null || raw.trim() === '')
                    return undefined;
                if (!/^-?\d+$/.test(raw.trim()))
                    throw new ApiError(400, 'ANCHOR_QUERY_INVALID', `${name} 必须是整数`);
                return Number(raw);
            };
            const query = {
                sessionId: url.searchParams.get('session') ?? '',
                turn: numeric('turn'),
                step: numeric('step'),
                callId: url.searchParams.get('callId') ?? undefined,
            };
            writeJson(res, { ok: true, value: findTrajectoryAnchor(ctx, query) });
            return;
        }
        if (method === 'GET' && path === '/audit/export') {
            const query = parseAuditQuery(url);
            const format = url.searchParams.get('format') === 'jsonl' ? 'jsonl' : 'json';
            const entries = collectAuditEntries(memory, query);
            const body = format === 'jsonl'
                ? entries.map((entry) => JSON.stringify(entry)).join('\n') + (entries.length > 0 ? '\n' : '')
                : JSON.stringify({
                    schemaVersion: 2,
                    exportedAt: Date.now(),
                    query: publicAuditQuery(query),
                    count: entries.length,
                    entries,
                }, null, 2) + '\n';
            try {
                res.writeHead(200, {
                    'content-type': format === 'jsonl' ? 'application/x-ndjson; charset=utf-8' : 'application/json; charset=utf-8',
                    'content-disposition': `attachment; filename="dsh-memory-audit.${format === 'jsonl' ? 'jsonl' : 'json'}"`,
                    'cache-control': 'no-store',
                });
                res.end(body);
            }
            catch (error) { notePanelError('panel', error); }
            return;
        }
        if (!memory?.store)
            throw new ApiError(503, 'MEMORY_UNAVAILABLE', 'memory provider 未加载');
        const store = memory.store;
        discoverScopes(memory, store);
        if (method === 'GET' && path === '/visibility') {
            if (typeof memory.sessionVisibility !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供会话可见范围接口（请升级 @pu-han/recallnest）');
            }
            const sessionId = (url.searchParams.get('session') ?? '').trim();
            if (sessionId === '')
                throw new ApiError(400, 'SESSION_REQUIRED', 'session 参数不能为空');
            try { memory.recordPanelAction?.('panel:visibility', { session: sessionId }); } catch (error) { notePanelError('panel', error); }
            writeJson(res, { ok: true, value: visibilityPayload(ctx, memory, sessionId) });
            return;
        }
        if (method === 'POST' && path === '/visibility') {
            if (typeof memory.setSessionVisibility !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供会话可见范围接口（请升级 @pu-han/recallnest）');
            }
            const body = await readJsonBody(req);
            const sessionId = typeof body?.session === 'string' ? body.session.trim() : '';
            if (sessionId === '')
                throw new ApiError(400, 'SESSION_REQUIRED', 'session 不能为空');
            let next = null;
            const rawConfig = body?.visibility;
            const rawScopes = rawConfig !== null && rawConfig !== undefined && typeof rawConfig === 'object'
                ? rawConfig.scopes
                : body?.scopes;
            if (rawScopes !== null && rawScopes !== undefined) {
                if (!Array.isArray(rawScopes))
                    throw new ApiError(400, 'SCOPE_INVALID', 'scopes 必须是数组或 null');
                if (rawScopes.length === 0)
                    throw new ApiError(400, 'SCOPE_EMPTY', '至少选择一个可见范围');
                const scopes = [];
                for (const raw of rawScopes) {
                    const scopeRaw = typeof raw === 'string' ? raw : raw?.scope;
                    if (typeof scopeRaw !== 'string' || scopeRaw.trim() === '') {
                        throw new ApiError(400, 'SCOPE_INVALID', 'scope 必须是非空字符串');
                    }
                    const normalized = normalizeScopeInput(scopeRaw);
                    if (!normalized.ok)
                        throw new ApiError(400, normalized.code, normalized.message);
                    if (normalized.kind === 'all' || normalized.kind === 'current-project' || normalized.kind === 'current-session') {
                        throw new ApiError(400, 'SCOPE_INVALID', `可见范围必须是具体作用域键: ${JSON.stringify(scopeRaw)}`);
                    }
                    if (normalized.scope === undefined || scopes.some((item) => item.scope === normalized.scope))
                        continue;
                    const read = typeof raw === 'object' && raw !== null && raw.read === false;
                    const write = typeof raw === 'object' && raw !== null && raw.write === false;
                    scopes.push({
                        scope: normalized.scope,
                        ...(read ? { read: false } : {}),
                        ...(write ? { write: false } : {}),
                    });
                }
                const levelRaw = rawConfig !== null && rawConfig !== undefined && typeof rawConfig === 'object' ? rawConfig.level : 'absolute';
                const level = levelRaw === 'normal' || levelRaw === 'none' ? levelRaw : 'absolute';
                next = { scopes, level };
            }
            const rawBindings = body?.bindings;
            if (rawBindings !== undefined && typeof memory.setWorkspaceBindings !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供工作区绑定接口（请升级 @pu-han/recallnest）');
            }
            const before = typeof memory.sessionVisibility === 'function' ? memory.sessionVisibility(sessionId) : null;
            memory.setSessionVisibility(sessionId, next);
            if (rawBindings !== undefined) {
                try {
                    const bindings = normalizeBindings(rawBindings);
                    let session;
                    try {
                        session = ctx.get('sessions')?.get?.(sessionId);
                    }
                    catch {
                        session = undefined;
                    }
                    memory.setWorkspaceBindings({ session: session !== undefined ? session : { id: sessionId } }, bindings);
                }
                catch (error) {
                    try {
                        memory.setSessionVisibility(sessionId, before);
                    }
                    catch (error) { notePanelError('panel', error); }
                    throw error;
                }
            }
            try { memory.recordPanelAction?.('panel:visibility', { session: sessionId }); } catch (error) { notePanelError('panel', error); }
            writeJson(res, { ok: true, value: visibilityPayload(ctx, memory, sessionId) });
            return;
        }
        if (method === 'POST' && path === '/bindings') {
            if (typeof memory.setWorkspaceBindings !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供工作区绑定接口（请升级 @pu-han/recallnest）');
            }
            const body = await readJsonBody(req);
            const sessionId = typeof body?.session === 'string' ? body.session.trim() : '';
            if (sessionId === '')
                throw new ApiError(400, 'SESSION_REQUIRED', 'session 不能为空');
            const bindings = normalizeBindings(body?.bindings);
            let session;
            try {
                session = ctx.get('sessions')?.get?.(sessionId);
            }
            catch {
                session = undefined;
            }
            const written = memory.setWorkspaceBindings({ session: session !== undefined ? session : { id: sessionId } }, bindings);
            writeJson(res, {
                ok: true,
                value: { sessionId, bindings: Array.isArray(written) ? written : bindings },
            });
            return;
        }
        if (method === 'GET' && path === '/approvals') {
            if (typeof memory.pendingVisibilityApprovals !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供可见域审批接口（请升级 @pu-han/recallnest）');
            }
            const sessionId = (url.searchParams.get('session') ?? '').trim();
            const summary = url.searchParams.get('summary') === '1';
            const approvals = summary && typeof memory.pendingVisibilityApprovalPresence === 'function'
                ? memory.pendingVisibilityApprovalPresence(sessionId === '' ? undefined : sessionId)
                : memory.pendingVisibilityApprovals(sessionId === '' ? undefined : sessionId);
            writeJson(res, { ok: true, value: { approvals } });
            return;
        }
        if (method === 'POST' && path === '/approvals') {
            if (typeof memory.answerVisibilityApproval !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供可见域审批接口（请升级 @pu-han/recallnest）');
            }
            const body = await readJsonBody(req);
            const id = typeof body?.id === 'string' ? body.id.trim() : '';
            if (id === '')
                throw new ApiError(400, 'APPROVAL_ID_REQUIRED', 'id 不能为空');
            const outcome = body?.outcome === 'allowed-once' ? 'allowed-once' : body?.outcome === 'rejected' ? 'rejected' : '';
            if (outcome === '')
                throw new ApiError(400, 'APPROVAL_OUTCOME_INVALID', 'outcome 必须是 allowed-once 或 rejected');
            const rawIds = body?.allowedIds;
            if (rawIds !== undefined && rawIds !== null && !Array.isArray(rawIds)) {
                throw new ApiError(400, 'APPROVAL_IDS_INVALID', 'allowedIds 必须是字符串数组');
            }
            const allowedIds = Array.isArray(rawIds) ? rawIds.filter((value) => typeof value === 'string' && value !== '') : undefined;
            const answered = allowedIds === undefined
                ? memory.answerVisibilityApproval(id, outcome)
                : memory.answerVisibilityApproval(id, outcome, allowedIds);
            writeJson(res, { ok: true, value: { answered } });
            return;
        }
        if (method === 'GET' && path === '/grants') {
            if (typeof memory.sessionGrants !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供会话授权接口（请升级 @pu-han/recallnest）');
            }
            const sessionId = (url.searchParams.get('session') ?? '').trim();
            if (sessionId === '')
                throw new ApiError(400, 'SESSION_REQUIRED', 'session 参数不能为空');
            writeJson(res, { ok: true, value: grantsPayload(ctx, memory, sessionId) });
            return;
        }
        if (method === 'POST' && path === '/grants') {
            if (typeof memory.revokeGrant !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供授权撤销接口（请升级 @pu-han/recallnest）');
            }
            const body = await readJsonBody(req);
            const sessionId = typeof body?.session === 'string' ? body.session.trim() : '';
            const id = typeof body?.id === 'string' ? body.id.trim() : '';
            if (sessionId === '')
                throw new ApiError(400, 'SESSION_REQUIRED', 'session 不能为空');
            if (id === '')
                throw new ApiError(400, 'GRANT_ID_REQUIRED', 'id 不能为空');
            const revoked = memory.revokeGrant(sessionId, id);
            if (!revoked)
                throw new ApiError(404, 'GRANT_NOT_FOUND', '没有找到这条授权（可能已撤销或已过期）');
            const view = typeof body?.view === 'string' && body.view.trim() !== '' ? body.view.trim() : sessionId;
            writeJson(res, { ok: true, value: grantsPayload(ctx, memory, view) });
            return;
        }
        if (method === 'GET' && path === '/status') {
            const stats = typeof memory.scopeStats === 'function'
                ? memory.scopeStats()
                : store.allScopes().map((s) => ({ scope: s.scope, records: s.records.size, pendingEmbeds: s.embedPending.size }));
            const catalog = new Map();
            try {
                if (typeof memory.scopeCatalog === 'function') {
                    for (const entry of memory.scopeCatalog(undefined) ?? []) {
                        if (entry && typeof entry.scope === 'string')
                            catalog.set(entry.scope, entry);
                    }
                }
            }
            catch (error) { notePanelError('panel', error); }
            const customDescriptionOf = (scope) => {
                try {
                    const meta = typeof memory.scopeMeta === 'function' ? memory.scopeMeta(scope) : undefined;
                    return typeof meta?.description === 'string' ? meta.description.trim() : '';
                }
                catch {
                    return '';
                }
            };
            const scopes = stats.map((s, index) => {
                const entry = catalog.get(s.scope);
                const custom = customDescriptionOf(s.scope);
                return {
                    ...s,
                    label: typeof s.name === 'string' && s.name !== ''
                        ? scopeDisplayName(s.scope, s.name)
                        : (index < TITLE_LOOKUP_LIMIT ? scopeLabel(ctx, s.scope) : fallbackScopeLabel(s.scope)),
                    ...(custom !== ''
                        ? { description: custom, descriptionSource: 'custom' }
                        : entry !== undefined && typeof entry.description === 'string' && entry.description.trim() !== ''
                            ? { description: entry.description.trim(), descriptionSource: 'default' }
                            : {}),
                    ...(entry !== undefined && typeof entry.origin === 'string' ? { origin: entry.origin } : {}),
                    ...(entry !== undefined && entry.archived === true ? { archived: true } : {}),
                    ...(entry !== undefined && typeof entry.archivedKind === 'string' ? { archivedKind: entry.archivedKind } : {}),
                };
            });
            const seen = new Set(scopes.map((s) => s.scope));
            for (const [key, entry] of catalog) {
                if (seen.has(key) || key.startsWith('session:'))
                    continue;
                if (typeof entry.description !== 'string' || entry.description.trim() === '')
                    continue;
                if (!(typeof entry.updatedAt === 'number' && entry.updatedAt > 0))
                    continue;
                scopes.push({
                    scope: key,
                    records: 0,
                    pendingEmbeds: 0,
                    updatedAt: entry.updatedAt,
                    ...(typeof entry.name === 'string' && entry.name !== '' ? { name: entry.name } : {}),
                    label: typeof entry.name === 'string' && entry.name !== ''
                        ? scopeDisplayName(key, entry.name)
                        : fallbackScopeLabel(key),
                    description: entry.description.trim(),
                    descriptionSource: customDescriptionOf(key) !== '' ? 'custom' : 'default',
                    ...(typeof entry.origin === 'string' ? { origin: entry.origin } : {}),
                    ...(entry.archived === true ? { archived: true } : {}),
                    ...(typeof entry.archivedKind === 'string' ? { archivedKind: entry.archivedKind } : {}),
                });
            }
            let embedServer = null;
            try {
                embedServer = (await memory.embedServerStatus?.()) ?? null;
            }
            catch {
                embedServer = null;
            }
            let rules = null;
            try {
                rules = typeof memory.ruleStats === 'function' ? memory.ruleStats() : null;
            }
            catch {
                rules = null;
            }
            let capabilities = null;
            try {
                capabilities = typeof memory.capabilities === 'function' ? memory.capabilities() : null;
            }
            catch (error) {
                notePanelError('panel', error);
                capabilities = null;
            }
            writeJson(res, { ok: true, value: { scopes, embedServer, rules, capabilities } });
            return;
        }
        if (method === 'GET' && path === '/capabilities') {
            if (typeof memory.capabilities !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供能力快照接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: memory.capabilities() });
            return;
        }
        if (method === 'GET' && path === '/archive') {
            const archived = typeof memory.archivedProjectScopes === 'function'
                ? memory.archivedProjectScopes()
                : [];
            let sessionArchived = [];
            if (typeof memory.scopeCatalog === 'function') {
                try {
                    sessionArchived = (memory.scopeCatalog(undefined) ?? [])
                        .filter((item) => item?.archived === true && item?.archivedKind === 'session')
                        .map((item) => item.scope);
                }
                catch {
                    sessionArchived = [];
                }
            }
            writeJson(res, {
                ok: true,
                value: {
                    project: archived.map((entry) => ({
                        scope: entry.scope,
                        label: scopeDisplayName(entry.scope),
                        archivedAt: entry.archivedAt,
                        createdBy: entry.createdBy,
                        ...(typeof entry.note === 'string' && entry.note !== '' ? { note: entry.note } : {}),
                        ...(entry.dormant === true ? { dormant: true } : {}),
                    })),
                    session: sessionArchived,
                },
            });
            return;
        }
        if (method === 'POST' && path === '/archive') {
            const body = await readJsonBody(req);
            const scope = typeof body?.scope === 'string' ? body.scope.trim() : '';
            if (scope === '')
                throw new ApiError(400, 'SCOPE_INVALID', 'scope 不能为空');
            const restore = body?.restore === true;
            if (restore) {
                if (typeof memory.restoreScope !== 'function')
                    throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供归档解除接口（请升级 @pu-han/recallnest）');
                writeJson(res, { ok: true, value: { scope, restored: memory.restoreScope(scope) } });
                return;
            }
            if (typeof memory.archiveScope !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供归档接口（请升级 @pu-han/recallnest）');
            const entry = memory.archiveScope(scope, 'user', typeof body?.note === 'string' ? body.note : undefined);
            writeJson(res, { ok: true, value: { scope, entry } });
            return;
        }
        if (method === 'GET' && path === '/blocks') {
            if (typeof memory.listBlocks !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供屏蔽接口（请升级 @pu-han/recallnest）');
            }
            const sessionId = (url.searchParams.get('session') ?? '').trim();
            const workspace = (url.searchParams.get('workspace') ?? '').trim();
            const value = {
                session: sessionId !== '' && typeof memory.sessionBlocks === 'function' ? memory.sessionBlocks(sessionId) : [],
                workspace: workspace !== '' && typeof memory.workspaceBlocks === 'function' ? memory.workspaceBlocks(workspace) : [],
            };
            writeJson(res, { ok: true, value });
            return;
        }
        if (method === 'POST' && path === '/blocks') {
            const body = await readJsonBody(req);
            const level = body?.level === 'workspace' ? 'workspace' : 'session';
            const sessionId = typeof body?.session === 'string' ? body.session.trim() : '';
            const workspace = typeof body?.workspace === 'string' ? body.workspace.trim() : '';
            const target = level === 'session' ? sessionId : workspace;
            if (target === '') {
                throw new ApiError(400, 'SESSION_REQUIRED', level === 'session' ? 'session 不能为空' : 'workspace 不能为空');
            }
            if (body?.restore === true) {
                if (typeof memory.unblock !== 'function')
                    throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供解除屏蔽接口（请升级 @pu-han/recallnest）');
                const match = {
                    level,
                    key: target,
                    ...(typeof body?.id === 'string' && body.id !== '' ? { id: body.id } : {}),
                    ...(typeof body?.scope === 'string' && body.scope !== '' ? { scope: body.scope } : {}),
                    ...(typeof body?.recordId === 'string' && body.recordId !== '' ? { recordId: body.recordId } : {}),
                };
                const removed = memory.unblock(undefined, match);
                writeJson(res, { ok: true, value: { removed } });
                return;
            }
            if (typeof memory.requestBlock !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供屏蔽接口（请升级 @pu-han/recallnest）');
            const workspacePath = workspace.startsWith('project:') ? workspace.slice('project:'.length) : workspace;
            const result = await memory.requestBlock(level === 'session'
                ? { session: { header: { id: sessionId } } }
                : { session: { header: { id: sessionId, cwd: workspacePath } } }, {
                ...(typeof body?.scope === 'string' && body.scope !== '' ? { scope: body.scope } : {}),
                ...(typeof body?.id === 'string' && body.id !== '' ? { id: body.id } : {}),
                level,
                tool: 'panel',
                approvedBy: 'user',
                description: typeof body?.reason === 'string' ? body.reason : undefined,
            });
            writeJson(res, { ok: true, value: result });
            return;
        }
        if (method === 'GET' && path === '/session-records') {
            const sessionId = (url.searchParams.get('session') ?? '').trim();
            if (sessionId === '')
                throw new ApiError(400, 'SESSION_REQUIRED', 'session 参数不能为空');
            const includeBlocked = url.searchParams.get('blocked') === '1';
            const query = url.searchParams.get('q') ?? '';
            let session;
            try {
                session = ctx.get('sessions')?.get?.(sessionId);
            }
            catch {
                session = undefined;
            }
            const agentLike = { session: session !== undefined ? session : { id: sessionId } };
            let scopes = [];
            try {
                const resolved = typeof memory.resolveReadScopes === 'function' ? memory.resolveReadScopes(agentLike) : [];
                if (Array.isArray(resolved))
                    scopes = resolved.filter((scope) => typeof scope === 'string' && scope !== '');
            }
            catch {
                scopes = [];
            }
            const catalog = new Map();
            try {
                if (typeof memory.scopeCatalog === 'function') {
                    for (const entry of memory.scopeCatalog(agentLike) ?? []) {
                        if (entry && typeof entry.scope === 'string')
                            catalog.set(entry.scope, entry);
                    }
                }
            }
            catch (error) { notePanelError('panel', error); }
            const archived = new Set();
            for (const [key, entry] of catalog)
                if (entry.archived === true)
                    archived.add(key);
            const liveScopes = scopes.filter((scope) => !archived.has(scope));
            const blockedScopes = new Map();
            const blockedRecords = new Map();
            const blockedPrefixes = [];
            try {
                const blocks = typeof memory.listBlocks === 'function' ? memory.listBlocks(agentLike) : [];
                for (const block of Array.isArray(blocks) ? blocks : []) {
                    if (!block)
                        continue;
                    const level = block.level === 'workspace' ? 'workspace' : 'session';
                    const hit = { id: typeof block.id === 'string' ? block.id : undefined, level };
                    if (typeof block.scope === 'string' && block.scope !== '') {
                        if (level === 'workspace' || !blockedScopes.has(block.scope))
                            blockedScopes.set(block.scope, hit);
                    }
                    else if (typeof block.recordId === 'string' && block.recordId !== '') {
                        blockedRecords.set(block.recordId, hit);
                    }
                    else if (typeof block.prefix === 'string' && block.prefix !== '') {
                        blockedPrefixes.push({ prefix: block.prefix, ...hit });
                    }
                }
            }
            catch (error) { notePanelError('panel', error); }
            const blockOf = (record) => {
                const scopeHit = blockedScopes.get(record.scope);
                if (scopeHit !== undefined)
                    return scopeHit;
                const recordHit = blockedRecords.get(record.id);
                if (recordHit !== undefined)
                    return recordHit;
                for (const { prefix, ...hit } of blockedPrefixes) {
                    if (record.id.startsWith(prefix))
                        return hit;
                }
                return undefined;
            };
            const rows = [];
            let records = [];
            let blockedCount = 0;
            for (const scope of liveScopes) {
                const scopeStore = store.peek(scope);
                const scopeHit = blockedScopes.get(scope);
                rows.push({
                    scope,
                    label: scopeLabel(ctx, scope),
                    records: scopeStore !== undefined ? scopeStore.records.size : 0,
                    ...(scopeHit !== undefined ? { blocked: true, blockedLevel: scopeHit.level } : {}),
                });
                if (scopeStore === undefined)
                    continue;
                for (const rec of collectScope(scopeStore)) {
                    const hit = blockOf(rec);
                    if (hit !== undefined) {
                        blockedCount += 1;
                        if (!includeBlocked)
                            continue;
                        records.push({
                            ...rec,
                            blocked: true,
                            blockedLevel: hit.level,
                            ...(hit.id !== undefined ? { blockedId: hit.id } : {}),
                        });
                        continue;
                    }
                    records.push(rec);
                }
            }
            if (query !== '') {
                const needle = query.trim().toLowerCase();
                records = records.filter((r) => r.content.toLowerCase().includes(needle)
                    || r.kind.toLowerCase().includes(needle)
                    || r.tags.some((tag) => tag.toLowerCase().includes(needle)));
            }
            records.sort((a, b) => b.updatedAt - a.updatedAt);
            let workspace = null;
            try {
                if (typeof memory.projectKeyFor === 'function')
                    workspace = memory.projectKeyFor(agentLike);
            }
            catch {
                workspace = null;
            }
            writeJson(res, {
                ok: true,
                value: {
                    session: sessionId,
                    workspace,
                    scopes: rows,
                    records,
                    blockedCount,
                },
            });
            return;
        }
        if (method === 'POST' && path === '/scope-meta') {
            if (typeof memory.describeScope !== 'function' && typeof memory.renameScope !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供作用域编辑接口（请升级 @pu-han/recallnest）');
            }
            const body = await readJsonBody(req);
            const scope = typeof body?.scope === 'string' ? body.scope.trim() : '';
            if (scope === '')
                throw new ApiError(400, 'SCOPE_INVALID', 'scope 不能为空');
            const wantDescription = typeof body?.description === 'string';
            const wantName = typeof body?.name === 'string';
            if (!wantDescription && !wantName) {
                throw new ApiError(400, 'SCOPE_NOTHING_TO_UPDATE', '至少提供 description（用途）或 name（别名）之一');
            }
            if (typeof memory.scopeCatalog === 'function') {
                let known = false;
                try {
                    known = (memory.scopeCatalog(undefined) ?? []).some((item) => item?.scope === scope);
                }
                catch {
                    known = true;
                }
                if (!known)
                    throw new ApiError(404, 'SCOPE_UNKNOWN', `目录里没有作用域 ${scope}（可能刚被删除或改名）`);
            }
            let previousName = null;
            if (wantName) {
                try {
                    const entry = (memory.scopeCatalog?.(undefined) ?? []).find((item) => item?.scope === scope);
                    previousName = typeof entry?.name === 'string' ? entry.name : null;
                }
                catch {
                    previousName = null;
                }
            }
            let name;
            let descriptionValue;
            let renamed = false;
            try {
                if (wantName) {
                    if (typeof memory.renameScope !== 'function')
                        throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供作用域别名编辑接口');
                    name = memory.renameScope(scope, String(body.name)).name ?? '';
                    renamed = true;
                }
                if (wantDescription) {
                    if (typeof memory.describeScope !== 'function')
                        throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供作用域用途编辑接口');
                    descriptionValue = memory.describeScope(scope, String(body.description), 'user').description;
                }
            }
            catch (error) {
                if (renamed) {
                    try {
                        memory.renameScope(scope, previousName);
                    }
                    catch (error) { notePanelError('panel', error); }
                }
                throw error;
            }
            writeJson(res, {
                ok: true,
                value: {
                    scope,
                    ...(wantDescription ? { description: descriptionValue } : {}),
                    ...(wantName ? { name } : {}),
                },
            });
            return;
        }
        if (method === 'GET' && path === '/settings') {
            if (typeof memory.injectSettings !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供注入设置接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: memory.injectSettings() });
            return;
        }
        if (method === 'GET' && path === '/llm/models') {
            if (typeof memory.llmCatalog !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供宿主 LLM 模型目录接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: await memory.llmCatalog() });
            return;
        }
        if (method === 'POST' && path === '/settings') {
            if (typeof memory.updateInjectSettings !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供注入设置接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            writeJson(res, { ok: true, value: memory.updateInjectSettings(body) });
            return;
        }
        if (method === 'GET' && path === '/hooks') {
            if (typeof memory.listHooks !== 'function') {
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供记忆钩子接口（请升级 @pu-han/recallnest）');
            }
            const pending = typeof memory.hookPendingApproval === 'function';
            writeJson(res, {
                ok: true,
                value: {
                    hooks: memory.listHooks().map((hook) => ({
                        ...hook,
                        pendingApproval: pending ? memory.hookPendingApproval(hook.id) : false,
                    })),
                    settings: typeof memory.hookSettings === 'function' ? memory.hookSettings() : undefined,
                },
            });
            return;
        }
        if (method === 'POST' && path === '/hooks') {
            const body = await readJsonBody(req);
            const action = typeof body?.action === 'string' ? body.action : 'save';
            const by = typeof body?.by === 'string' && body.by !== '' ? body.by : 'user';
            if (action === 'approve') {
                if (typeof memory.approveHook !== 'function')
                    throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供记忆钩子审批接口');
                const id = typeof body.id === 'string' ? body.id : '';
                if (id === '')
                    throw new ApiError(400, 'HOOK_ID_REQUIRED', 'id 不能为空');
                const approved = memory.approveHook(id);
                try { memory.recordPanelAction?.('panel:hook-approve', { id, approved }); } catch (error) { notePanelError('panel', error); }
                writeJson(res, { ok: true, value: { approved } });
                return;
            }
            if (action === 'revoke-approval') {
                if (typeof memory.revokeHookApproval !== 'function')
                    throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供撤销批准接口（请升级 @pu-han/recallnest）');
                const id = typeof body.id === 'string' ? body.id : '';
                if (id === '')
                    throw new ApiError(400, 'HOOK_ID_REQUIRED', 'id 不能为空');
                const revoked = memory.revokeHookApproval(id);
                try { memory.recordPanelAction?.('panel:hook-revoke', { id, revoked }); } catch (error) { notePanelError('panel', error); }
                writeJson(res, { ok: true, value: { revoked } });
                return;
            }
            if (action === 'delete') {
                if (typeof memory.deleteHook !== 'function')
                    throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供记忆钩子接口');
                const id = typeof body.id === 'string' ? body.id : '';
                if (id === '')
                    throw new ApiError(400, 'HOOK_ID_REQUIRED', 'id 不能为空');
                const removed = memory.deleteHook(id) ? 1 : 0;
                try { memory.recordPanelAction?.('panel:hook-delete', { id, removed }); } catch (error) { notePanelError('panel', error); }
                writeJson(res, { ok: true, value: { removed } });
                return;
            }
            if (action === 'run') {
                if (typeof memory.runHookTrial !== 'function')
                    throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供记忆钩子试跑接口（请升级 @pu-han/recallnest）');
                const id = typeof body.id === 'string' ? body.id : '';
                const content = typeof body.content === 'string' ? body.content : '';
                if (content.trim() === '')
                    throw new ApiError(400, 'HOOK_CONTENT_REQUIRED', 'content 不能为空（试跑要一段样例正文）');
                const hook = typeof memory.getHook === 'function' ? memory.getHook(id) : undefined;
                if (hook === undefined)
                    throw new ApiError(404, 'HOOK_NOT_FOUND', '没有找到这个钩子');
                const outcomes = memory.runHookTrial(id, {
                    memory: {
                        scope: hook.scopes[0] ?? 'global',
                        kind: hook.kinds[0] ?? 'rule',
                        content,
                        tags: [],
                        importance: 0.8,
                    },
                    tool: 'panel',
                });
                writeJson(res, { ok: true, value: { outcomes } });
                return;
            }
            if (action === 'settings') {
                if (typeof memory.updateHookSettings !== 'function')
                    throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供记忆钩子设置接口');
                writeJson(res, { ok: true, value: memory.updateHookSettings(body.settings ?? {}) });
                return;
            }
            if (typeof memory.saveHook !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供记忆钩子接口');
            const code = typeof body.code === 'string' ? body.code : '';
            if (code.trim() === '')
                throw new ApiError(400, 'HOOK_CODE_REQUIRED', 'code 不能为空');
            const phase = body.phase === 'after-save' || body.phase === 'before-inject' || body.phase === 'before-save'
                ? body.phase
                : 'before-save';
            let saved;
            try {
                saved = memory.saveHook({
                    ...(typeof body.id === 'string' && body.id !== '' ? { id: body.id } : {}),
                    ...(typeof body.name === 'string' && body.name.trim() !== '' ? { name: body.name } : {}),
                    phase,
                    code,
                    ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
                    ...(Array.isArray(body.scopes) ? { scopes: body.scopes.map(String) } : {}),
                    ...(Array.isArray(body.kinds) ? { kinds: body.kinds.map(String) } : {}),
                    ...(typeof body.description === 'string' ? { description: body.description } : {}),
                    ...(typeof body.ruleId === 'string' && body.ruleId !== '' ? { ruleId: body.ruleId } : {}),
                    createdBy: by,
                });
            }
            catch (error) {
                throw new ApiError(400, 'HOOK_INVALID', error instanceof Error ? error.message : String(error));
            }
            if (typeof memory.approveHook === 'function')
                memory.approveHook(saved.id);
            console.log(`[dsh-memory-panel] 记忆钩子已保存 ${saved.id} (${saved.phase})`);
            writeJson(res, { ok: true, value: { hook: { ...saved, pendingApproval: false } } });
            return;
        }
        if (method === 'POST' && path === '/create') {
            const auditCreate = (record) => { try { memory.recordPanelAction?.('panel:create', { scope: record?.scope, id: record?.id }); } catch (error) { notePanelError('panel', error); } };
            if (typeof memory.createRecord !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供新建接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const record = await memory.createRecord({
                ...(typeof body.scope === 'string' ? { scope: body.scope } : {}),
                ...(typeof body.kind === 'string' ? { kind: body.kind } : {}),
                ...(typeof body.content === 'string' ? { content: body.content } : {}),
                ...(Array.isArray(body.tags) ? { tags: body.tags.map(String) } : {}),
                ...(typeof body.importance === 'number' ? { importance: body.importance } : {}),
                ...(typeof body.ttlMs === 'number' ? { ttlMs: body.ttlMs } : {}),
                ...(typeof body.expiresAt === 'number' ? { expiresAt: body.expiresAt } : {}),
                ...(Array.isArray(body.triggers) ? { triggers: body.triggers.map(String) } : {}),
            });
            auditCreate(record);
            console.log(`[dsh-memory-panel] 新建 ${record.kind} @ ${record.scope}: ${record.id}`);
            writeJson(res, { ok: true, value: { record } });
            return;
        }
        if (method === 'GET' && path === '/export') {
            if (typeof memory.exportAll !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供导出接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: memory.exportAll() });
            return;
        }
        if (method === 'POST' && path === '/import') {
            if (typeof memory.importRecords !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供导入接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const result = await memory.importRecords(body);
            try { memory.recordPanelAction?.('panel:import', { imported: result.imported, skipped: result.skipped, rejected: result.rejected }); } catch (error) { notePanelError('panel', error); }
            console.log(`[dsh-memory-panel] 导入完成: 新增 ${result.imported} / 跳过 ${result.skipped} / 失败 ${result.rejected}`);
            writeJson(res, { ok: true, value: result });
            return;
        }
        if (method === 'GET' && path === '/embed/status') {
            if (typeof memory.embedServerStatus !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供向量服务管理接口');
            writeJson(res, { ok: true, value: await memory.embedServerStatus() });
            return;
        }
        if (method === 'POST' && path === '/embed/start') {
            if (typeof memory.startEmbedServerManually !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供向量服务管理接口');
            const state = await memory.startEmbedServerManually();
            console.log(`[dsh-memory-panel] 手动启动向量服务 -> ${state}`);
            writeJson(res, { ok: true, value: { state, ...(await memory.embedServerStatus()) } });
            return;
        }
        if (method === 'POST' && path === '/embed/stop') {
            if (typeof memory.stopEmbedServerManually !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供向量服务管理接口');
            const out = memory.stopEmbedServerManually();
            console.log(`[dsh-memory-panel] 手动停止向量服务 -> ${out.reason}`);
            writeJson(res, { ok: true, value: { ...out, ...(await memory.embedServerStatus()) } });
            return;
        }
        if (method === 'GET' && path === '/embed/model') {
            if (typeof memory.modelsReport !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供模型清单接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: await memory.modelsReport(false) });
            return;
        }
        if (method === 'POST' && path === '/embed/model/refresh') {
            if (typeof memory.modelsReport !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供模型清单接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: await memory.modelsReport(true) });
            return;
        }
        if (method === 'POST' && path === '/embed/install') {
            if (typeof memory.installVectorBackend !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供自动安装接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const override = {};
            if (typeof body.preset === 'string' && body.preset !== '')
                override.preset = body.preset;
            if (typeof body.variant === 'string' && body.variant !== '')
                override.variant = body.variant;
            if (typeof body.flavor === 'string' && body.flavor !== '')
                override.flavor = body.flavor;
            if (body.custom !== undefined && typeof body.custom === 'object' && body.custom !== null) {
                const url = String(body.custom.url ?? '');
                const dims = Number(body.custom.dims);
                if (url === '' || !Number.isFinite(dims) || dims <= 0)
                    throw new ApiError(400, 'CUSTOM_MODEL_INVALID', '自定义模型需要 url 与 dims');
                const customFile = body.custom.file ? String(body.custom.file).trim() : '';
                if (customFile !== '' && (!/^[\w.-]+\.gguf$/i.test(customFile) || customFile.includes('/') || customFile.includes('\\') || customFile === '.' || customFile === '..')) {
                    throw new ApiError(400, 'CUSTOM_MODEL_FILE_INVALID', 'custom.file 必须是纯文件名（字母/数字/._-）且以 .gguf 结尾');
                }
                override.custom = {
                    url,
                    dims,
                    ...(customFile !== '' ? { file: customFile } : {}),
                    ...(body.custom.pooling ? { pooling: String(body.custom.pooling) } : {}),
                };
            }
            memory.installVectorBackend(override);
            console.log(`[dsh-memory-panel] 开始下载向量服务 ${JSON.stringify(override)}`);
            writeJson(res, { ok: true, value: { ...(await memory.embedServerStatus()) } });
            return;
        }
        if (method === 'POST' && path === '/embed/install/cancel') {
            if (typeof memory.cancelVectorInstall !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供自动安装接口（请升级 @pu-han/recallnest）');
            memory.cancelVectorInstall();
            console.log('[dsh-memory-panel] 取消下载本地向量服务');
            writeJson(res, { ok: true, value: { ...(await memory.embedServerStatus()) } });
            return;
        }
        if (method === 'POST' && path === '/embed/uninstall') {
            if (typeof memory.uninstallVectorBackend !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供卸载接口（请升级 @pu-han/recallnest）');
            const out = memory.uninstallVectorBackend();
            console.log(`[dsh-memory-panel] 卸载向量服务 -> ${out.reason}，释放 ${(out.freedBytes / 1048576).toFixed(1)} MB`);
            writeJson(res, { ok: true, value: { ...out, ...(await memory.embedServerStatus()) } });
            return;
        }
        if (method === 'POST' && path === '/embed/reindex') {
            if (typeof memory.reindexAll !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供向量重建接口（请升级 @pu-han/recallnest）');
            const result = memory.reindexAll() ?? {};
            const total = typeof result.total === 'number' ? result.total : 0;
            console.log(`[dsh-memory-panel] 开始重建全部向量:${total} 条`);
            writeJson(res, { ok: true, value: { scheduled: true, records: total } });
            return;
        }
        if (method === 'POST' && path === '/data/wipe') {
            if (typeof memory.wipeAllRecords !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供数据清理接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            if (String(body.confirm ?? '') !== 'delete')
                throw new ApiError(400, 'CONFIRM_REQUIRED', '需要 confirm: "delete" 才执行删除');
            const out = memory.wipeAllRecords();
            try { memory.recordPanelAction?.('panel:wipe', { removed: out.removed, scopes: out.scopes.length }); } catch (error) { notePanelError('panel', error); }
            console.log(`[dsh-memory-panel] 清空记忆数据 -> ${out.removed} 条 / ${out.scopes.length} 个作用域`);
            writeJson(res, { ok: true, value: { ...out, ...(await memory.embedServerStatus()) } });
            return;
        }
        if (method === 'GET' && path === '/health') {
            if (typeof memory.healthReport !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供健康度接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: memory.healthReport() });
            return;
        }
        if (method === 'GET' && path === '/update-check') {
            writeJson(res, { ok: true, value: await checkForUpdate() });
            return;
        }
        if (method === 'GET' && path === '/candidates') {
            const records = typeof memory.candidateRecords === 'function' ? memory.candidateRecords() : [];
            writeJson(res, { ok: true, value: { candidates: records.map((rec) => ({ id: rec.id, scope: rec.scope, kind: rec.kind, content: rec.content, createdAt: rec.createdAt, updatedAt: rec.updatedAt })) } });
            return;
        }
        if (method === 'POST' && path === '/candidates/resolve') {
            const body = await readJsonBody(req);
            const id = String(body?.id ?? '');
            const action = body?.action === 'approve' ? 'approve' : body?.action === 'reject' ? 'reject' : '';
            if (id === '' || action === '')
                throw new ApiError(400, 'CANDIDATE_INVALID', '需要 id 与 action=approve|reject');
            if (action === 'approve') {
                const approved = typeof memory.approveCandidate === 'function' ? memory.approveCandidate(id) : undefined;
                if (approved === undefined)
                    throw new ApiError(404, 'CANDIDATE_NOT_FOUND', '候选记忆不存在或已处理');
                try { memory.recordPanelAction?.('panel:candidate-approve', { id: approved.id, scope: approved.scope }); } catch (error) { notePanelError('panel', error); }
            }
            else {
                const rejected = typeof memory.rejectCandidate === 'function' ? memory.rejectCandidate(id) : { removed: 0 };
                if (rejected.removed === 0)
                    throw new ApiError(404, 'CANDIDATE_NOT_FOUND', '候选记忆不存在或已处理');
                try { memory.recordPanelAction?.('panel:candidate-reject', { id }); } catch (error) { notePanelError('panel', error); }
            }
            writeJson(res, { ok: true, value: { ok: true } });
            return;
        }
        if (method === 'GET' && path === '/conflicts') {
            if (typeof memory.listConflicts !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供冲突接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: { conflicts: memory.listConflicts() } });
            return;
        }
        if (method === 'POST' && path === '/conflicts/resolve') {
            if (typeof memory.resolveConflictRecord !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供冲突解决接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const id = String(body.id ?? '');
            if (id === '')
                throw new ApiError(400, 'RECORD_NOT_FOUND', '缺少 id');
            const result = memory.resolveConflictRecord(id);
            store.scheduleFlush();
            writeJson(res, { ok: true, value: result });
            return;
        }
        if (method === 'POST' && path === '/quarantine/release') {
            if (typeof memory.releaseQuarantine !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供隔离接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const id = String(body.id ?? '');
            if (id === '')
                throw new ApiError(400, 'RECORD_NOT_FOUND', '缺少 id');
            const result = memory.releaseQuarantine(id);
            store.scheduleFlush();
            writeJson(res, { ok: true, value: result });
            return;
        }
        if (method === 'GET' && path === '/backups') {
            if (typeof memory.listBackups !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供备份接口（请升级 @pu-han/recallnest）');
            writeJson(res, { ok: true, value: { backups: memory.listBackups() } });
            return;
        }
        if (method === 'GET' && path === '/attachments') {
            if (typeof memory.readAttachment !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供附件接口（请升级 @pu-han/recallnest）');
            const sha = String(url.searchParams.get('sha') ?? '');
            const found = memory.readAttachment(sha);
            if (found === undefined)
                throw new ApiError(404, 'ATTACHMENT_NOT_FOUND', '附件不存在');
            res.writeHead(200, {
                'content-type': found.mime || 'application/octet-stream',
                'content-length': found.bytes.length,
                'cache-control': 'private, max-age=3600',
                'content-disposition': `inline; filename="${encodeURIComponent(found.name || 'attachment')}"`,
            });
            res.end(Buffer.from(found.bytes));
            return;
        }
        if (method === 'GET' && path === '/backups/download') {
            if (typeof memory.readBackup !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供备份导出接口（请升级 @pu-han/recallnest）');
            const name = String(url.searchParams.get('name') ?? '');
            if (name === '')
                throw new ApiError(400, 'BACKUP_NAME_INVALID', '缺少备份文件名');
            let backup;
            try {
                backup = memory.readBackup(name);
            }
            catch (error) {
                if (error?.code === 'BACKUP_NOT_FOUND')
                    throw new ApiError(404, 'BACKUP_NOT_FOUND', error.message);
                throw error;
            }
            try {
                res.writeHead(200, {
                    'content-type': backup.name.endsWith('.gz') ? 'application/gzip' : 'application/x-ndjson; charset=utf-8',
                    'content-length': String(backup.bytes),
                    'content-disposition': `attachment; filename="${backup.name}"`,
                    'cache-control': 'no-store',
                });
                res.end(backup.data);
            }
            catch (error) { notePanelError('panel', error); }
            return;
        }
        if (method === 'POST' && path === '/backups') {
            if (typeof memory.createBackup !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供备份接口（请升级 @pu-han/recallnest）');
            const result = memory.createBackup();
            try { memory.recordPanelAction?.('panel:backup', { name: result.name, records: result.records }); } catch (error) { notePanelError('panel', error); }
            console.log(`[dsh-memory-panel] 创建本地备份 ${result.name}（${result.records} 条 / ${(result.bytes / 1024).toFixed(1)} KB）`);
            writeJson(res, { ok: true, value: result });
            return;
        }
        if (method === 'POST' && path === '/backups/delete') {
            if (typeof memory.deleteBackup !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供删除备份接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const name = String(body.name ?? '');
            if (name === '')
                throw new ApiError(400, 'BACKUP_NAME_INVALID', '缺少备份文件名');
            const result = memory.deleteBackup(name);
            if (!result.deleted)
                throw new ApiError(404, 'BACKUP_NOT_FOUND', `备份不存在：${name}`);
            try { memory.recordPanelAction?.('panel:backup-delete', { name: result.name }); } catch (error) { notePanelError('panel', error); }
            writeJson(res, { ok: true, value: result });
            return;
        }
        if (method === 'POST' && path === '/backups/restore') {
            if (typeof memory.restoreBackup !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供备份接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const name = String(body.name ?? '');
            if (name === '') {
                const backups = typeof memory.listBackups === 'function' ? memory.listBackups() : [];
                if (backups.length === 0)
                    throw new ApiError(404, 'BACKUP_NOT_FOUND', '还没有任何本地备份');
                const restored = { ...memory.restoreBackup(backups[0].name), restoredFrom: backups[0].name };
                try { memory.recordPanelAction?.('panel:restore', { from: restored.restoredFrom }); } catch (error) { notePanelError('panel', error); }
                writeJson(res, { ok: true, value: restored });
                return;
            }
            const restored = { ...memory.restoreBackup(name), restoredFrom: name };
            try { memory.recordPanelAction?.('panel:restore', { from: name }); } catch (error) { notePanelError('panel', error); }
            writeJson(res, { ok: true, value: restored });
            return;
        }
        if (method === 'GET' && path === '/analysis/overview') {
            writeJson(res, { ok: true, value: await analysisMethod(memory, 'analysisOverview').call(memory) });
            return;
        }
        if (method === 'GET' && path === '/analysis/tasks/latest') {
            const latest = await analysisMethod(memory, 'analysisLatestTask').call(memory);
            writeJson(res, { ok: true, value: latest ?? null });
            return;
        }
        if (method === 'POST' && path === '/analysis/run') {
            const run = analysisMethod(memory, 'analysisRun');
            const body = await readJsonBody(req);
            const mode = requireText(body?.mode, 'mode');
            if (mode !== 'incremental' && mode !== 'full') {
                throw analysisInputError('mode', "mode 必须是 'incremental' 或 'full'");
            }
            const input = { mode };
            const scopes = optionalTextArray(body?.scopes, 'scopes');
            if (scopes !== undefined)
                input.scopes = scopes;
            const entityTypes = optionalTextArray(body?.entityTypes, 'entityTypes');
            if (entityTypes !== undefined)
                input.entityTypes = entityTypes;
            const since = analysisTime(body?.since, 'since');
            if (since !== undefined)
                input.since = since;
            const until = analysisTime(body?.until, 'until');
            if (until !== undefined)
                input.until = until;
            writeJson(res, { ok: true, value: await run.call(memory, input) });
            return;
        }
        if (method === 'POST' && path === '/analysis/pause') {
            writeJson(res, { ok: true, value: await analysisMethod(memory, 'analysisPause').call(memory) });
            return;
        }
        if (method === 'GET' && path === '/analysis/relations') {
            const relations = analysisMethod(memory, 'analysisRelations');
            const input = {};
            const status = analysisStatus(url);
            if (status !== undefined)
                input.status = status;
            const limit = analysisLimit(url);
            if (limit !== undefined)
                input.limit = limit;
            writeJson(res, { ok: true, value: { relations: await relations.call(memory, input) } });
            return;
        }
        if (method === 'POST' && path === '/analysis/relations/action') {
            const actionFn = analysisMethod(memory, 'analysisRelationAction');
            const body = await readJsonBody(req);
            const id = requireText(body?.id, 'id');
            const action = requireText(body?.action, 'action');
            const allowed = ['confirm', 'reject', 'ignore', 'reopen'];
            if (!allowed.includes(action)) {
                throw analysisInputError('action', `action 必须是 ${allowed.join(' / ')} 之一`);
            }
            const input = { id, action };
            const relationshipType = optionalText(body?.relationshipType);
            if (relationshipType !== undefined)
                input.relationshipType = relationshipType;
            const note = optionalText(body?.note);
            if (note !== undefined)
                input.note = note;
            writeJson(res, { ok: true, value: await actionFn.call(memory, input) });
            return;
        }
        if (method === 'POST' && path === '/analysis/relations/create') {
            const create = analysisMethod(memory, 'analysisCreateRelation');
            const body = await readJsonBody(req);
            const input = {
                sourceEntityId: requireText(body?.sourceEntityId, 'sourceEntityId'),
                targetEntityId: requireText(body?.targetEntityId, 'targetEntityId'),
                relationshipType: requireText(body?.relationshipType, 'relationshipType'),
            };
            const evidenceText = optionalText(body?.evidenceText);
            if (evidenceText !== undefined)
                input.evidenceText = evidenceText;
            const sourceMemoryIds = optionalTextArray(body?.sourceMemoryIds, 'sourceMemoryIds');
            if (sourceMemoryIds !== undefined)
                input.sourceMemoryIds = sourceMemoryIds;
            writeJson(res, { ok: true, value: await create.call(memory, input) });
            return;
        }
        if (method === 'GET' && path === '/analysis/conflicts') {
            const conflicts = analysisMethod(memory, 'analysisConflicts');
            const input = {};
            const status = analysisStatus(url);
            if (status !== undefined)
                input.status = status;
            const limit = analysisLimit(url);
            if (limit !== undefined)
                input.limit = limit;
            writeJson(res, { ok: true, value: { conflicts: await conflicts.call(memory, input) } });
            return;
        }
        if (method === 'POST' && path === '/analysis/conflicts/action') {
            const actionFn = analysisMethod(memory, 'analysisConflictAction');
            const body = await readJsonBody(req);
            const id = requireText(body?.id, 'id');
            const action = requireText(body?.action, 'action');
            const allowed = ['confirmed', 'resolved', 'ignored'];
            if (!allowed.includes(action)) {
                throw analysisInputError('action', `action 必须是 ${allowed.join(' / ')} 之一`);
            }
            const input = copyDefined({ id, action }, body, 'resolution');
            writeJson(res, { ok: true, value: await actionFn.call(memory, input) });
            return;
        }
        if (method === 'GET' && path === '/analysis/clusters') {
            writeJson(res, { ok: true, value: { clusters: await analysisMethod(memory, 'analysisClusters').call(memory) } });
            return;
        }
        if (method === 'GET' && path === '/analysis/evolution') {
            const evolution = analysisMethod(memory, 'analysisEvolution');
            const input = {};
            const entity = optionalText(url.searchParams.get('entity'));
            if (entity !== undefined)
                input.entity = entity;
            const limit = analysisLimit(url);
            if (limit !== undefined)
                input.limit = limit;
            writeJson(res, { ok: true, value: { tracks: await evolution.call(memory, input) } });
            return;
        }
        if (method === 'GET' && path === '/analysis/paths') {
            const paths = analysisMethod(memory, 'analysisPaths');
            const input = {
                from: requireText(url.searchParams.get('from'), 'from'),
                to: requireText(url.searchParams.get('to'), 'to'),
            };
            const rawHops = (url.searchParams.get('maxHops') ?? '').trim();
            if (rawHops !== '') {
                if (!/^\d+$/.test(rawHops) || Number(rawHops) < 1) {
                    throw analysisInputError('maxHops', 'maxHops 必须是 ≥1 的整数');
                }
                input.maxHops = Number(rawHops);
            }
            writeJson(res, { ok: true, value: await paths.call(memory, input) });
            return;
        }
        if (method === 'GET' && path === '/analysis/graph') {
            writeJson(res, { ok: true, value: await analysisMethod(memory, 'analysisGraph').call(memory) });
            return;
        }
        if (method === 'GET' && path === '/analysis/history') {
            const history = analysisMethod(memory, 'analysisHistory');
            const input = {};
            const limit = analysisLimit(url);
            if (limit !== undefined)
                input.limit = limit;
            writeJson(res, { ok: true, value: { tasks: await history.call(memory, input) } });
            return;
        }
        if (method === 'GET' && path === '/records') {
            const rawScope = url.searchParams.get('scope');
            const query = (url.searchParams.get('q') ?? '').trim().toLowerCase();
            const idQuery = (url.searchParams.get('id') ?? '').trim();
            const includeArchived = url.searchParams.get('archived') === '1';
            const stores = selectedStores(store, resolveScopeSelection(memory, rawScope));
            const catalog = new Map();
            try {
                if (typeof memory.scopeCatalog === 'function') {
                    for (const entry of memory.scopeCatalog(undefined) ?? []) {
                        if (entry && typeof entry.scope === 'string')
                            catalog.set(entry.scope, entry);
                    }
                }
            }
            catch (error) { notePanelError('panel', error); }
            const hiddenScopes = new Set();
            const explicitScope = typeof rawScope === 'string' && rawScope.trim() !== '';
            if (catalog.size > 0 && !explicitScope) {
                for (const [key, entry] of catalog) {
                    if (!includeArchived && entry.archived === true)
                        hiddenScopes.add(key);
                }
            }
            let records = [];
            for (const s of stores) {
                if (hiddenScopes.has(s.scope))
                    continue;
                records.push(...collectScope(s));
            }
            if (query) {
                records = records.filter((r) => r.content.toLowerCase().includes(query)
                    || r.kind.toLowerCase().includes(query)
                    || r.tags.some((t) => t.toLowerCase().includes(query)));
            }
            if (idQuery) {
                records = records.filter((r) => r.id === idQuery || r.id.startsWith(idQuery));
            }
            writeJson(res, { ok: true, value: { records } });
            return;
        }
        if (method === 'GET' && path === '/search') {
            const text = (url.searchParams.get('q') ?? '').trim();
            if (text === '')
                throw new ApiError(400, 'QUERY_EMPTY', '搜索内容不能为空');
            let topK = 20;
            const rawTopK = (url.searchParams.get('topK') ?? '').trim();
            if (rawTopK !== '') {
                if (!/^\d+$/.test(rawTopK))
                    throw new ApiError(400, 'QUERY_INVALID', 'topK 必须是 1..50 的整数');
                topK = Number(rawTopK);
                if (topK < 1 || topK > 50)
                    throw new ApiError(400, 'QUERY_INVALID', 'topK 必须在 1..50 之间');
            }
            const scopes = selectedStores(store, resolveScopeSelection(memory, url.searchParams.get('scope')));
            const keys = scopes.map((s) => s.scope);
            if (keys.length === 0) {
                writeJson(res, { ok: true, value: { hits: [], mode: 'lexical', reason: 'no-records', embedded: 0, total: 0 } });
                return;
            }
            const totalRecords = scopes.reduce((n, s) => n + s.records.size, 0);
            const wireHit = (hit) => {
                const scopeStore = store.peek(hit.record.scope);
                let supersededBy = null;
                if (scopeStore !== undefined) {
                    for (const other of scopeStore.records.values()) {
                        if (other.supersedes === hit.record.id) {
                            supersededBy = other.id;
                            break;
                        }
                    }
                }
                const record = wireRecord(hit.record, scopeStore ?? { embedPending: new Map(), vectors: new Map() }, supersededBy);
                return {
                    ...(typeof hit.score === 'number' ? { ...record, score: hit.score } : record),
                    ...(hit.trace !== undefined ? { trace: hit.trace } : {}),
                    ...(hit.fastPath === true ? { fastPath: true } : {}),
                    ...(hit.activation !== undefined ? { activation: hit.activation } : {}),
                };
            };
            let result;
            if (typeof memory.searchForPanel === 'function') {
                result = await memory.searchForPanel({ text, scopes: keys, topK });
            }
            else if (typeof memory.search === 'function') {
                let embedded = 0;
                for (const s of scopes)
                    embedded += s.vectors.size;
                const hits = await memory.search({ text, scopes: keys, topK });
                result = {
                    hits,
                    mode: embedded > 0 ? 'vector' : 'lexical',
                    ...(embedded > 0 ? {} : { reason: 'no-vectors' }),
                    embedded,
                    total: totalRecords,
                };
            }
            else {
                const lowercase = text.toLowerCase();
                const hits = [];
                for (const s of scopes) {
                    for (const r of collectScope(s)) {
                        if (r.content.toLowerCase().includes(lowercase)
                            || r.kind.toLowerCase().includes(lowercase)
                            || r.tags.some((t) => t.toLowerCase().includes(lowercase)))
                            hits.push({ record: r });
                    }
                }
                result = { hits: hits.slice(0, topK), mode: 'lexical', reason: 'provider-lexical', embedded: 0, total: totalRecords };
            }
            writeJson(res, {
                ok: true,
                value: {
                    hits: result.hits.slice(0, topK).map(wireHit),
                    mode: result.mode,
                    ...(result.reason !== undefined ? { reason: result.reason } : {}),
                    embedded: result.embedded ?? 0,
                    total: result.total ?? totalRecords,
                    ...(result.diagnostics !== undefined ? { diagnostics: result.diagnostics } : {}),
                },
            });
            return;
        }
        if (method === 'POST' && path === '/update') {
            const body = await readJsonBody(req);
            const id = String(body.id ?? '');
            if (typeof memory.reviseRecord === 'function') {
                const input = { id };
                if (body.content !== undefined)
                    input.content = String(body.content);
                if (body.kind !== undefined)
                    input.kind = String(body.kind);
                if (body.importance !== undefined)
                    input.importance = Number(body.importance);
                if (body.tags !== undefined)
                    input.tags = Array.isArray(body.tags) ? body.tags.map(String) : [];
                if (body.triggers !== undefined)
                    input.triggers = Array.isArray(body.triggers) ? body.triggers.map(String) : [];
                if (body.expiredAt === null)
                    input.expiresAt = null;
                else if (typeof body.expiresAt === 'number')
                    input.expiresAt = body.expiresAt;
                else if (typeof body.ttlMs === 'number' && body.ttlMs > 0)
                    input.ttlMs = body.ttlMs;
                const { record, superseded } = await memory.reviseRecord(input);
                const scopeStore = store.peek(record.scope) ?? { embedPending: new Map(), vectors: new Map() };
                let supersededBy = null;
                for (const other of scopeStore.records.values()) {
                    if (other.supersedes === record.id) {
                        supersededBy = other.id;
                        break;
                    }
                }
                try { memory.recordPanelAction?.('panel:update', { scope: record.scope, id: record.id, superseded }); } catch (error) { notePanelError('panel', error); }
                console.log(`[dsh-memory-panel] 修正记忆 ${superseded} -> ${record.id}`);
                writeJson(res, { ok: true, value: { record: wireRecord(record, scopeStore, supersededBy), superseded } });
                return;
            }
            let target = null;
            for (const s of store.allScopes()) {
                const rec = s.records.get(id);
                if (rec) {
                    target = { s, rec };
                    break;
                }
            }
            if (!target)
                throw new ApiError(404, 'RECORD_NOT_FOUND', `no record ${id}`);
            const { s, rec } = target;
            let reindex = false;
            if (body.content !== undefined) {
                const content = String(body.content);
                if (!content.trim())
                    throw new ApiError(400, 'CONTENT_EMPTY', 'content 不能为空');
                if (content !== rec.content) {
                    rec.content = content;
                    s.vectors.delete(id);
                    s.vectorsDirty = true;
                    s.embedPending.add(id);
                    reindex = true;
                }
            }
            if (body.kind !== undefined)
                rec.kind = String(body.kind);
            if (body.importance !== undefined)
                rec.importance = Math.min(1, Math.max(0, Number(body.importance) || 0));
            if (body.tags !== undefined)
                rec.tags = Array.isArray(body.tags) ? body.tags.map(String) : [];
            if (body.triggers !== undefined)
                rec.triggers = Array.isArray(body.triggers) ? body.triggers.map(String) : [];
            if (body.supersededBy !== undefined)
                rec.supersedes = body.supersededBy === null ? undefined : String(body.supersededBy);
            if (body.expiredAt === null)
                delete rec.expiredAt;
            else if (typeof body.expiresAt === 'number')
                rec.expiredAt = body.expiresAt;
            else if (typeof body.ttlMs === 'number' && body.ttlMs > 0)
                rec.expiredAt = Date.now() + body.ttlMs;
            rec.updatedAt = Date.now();
            s.insert(rec);
            store.scheduleFlush();
            if (reindex && typeof memory.reindexRecord === 'function') {
                void memory.reindexRecord(rec.scope, id).catch(() => { });
            }
            try { memory.recordPanelAction?.('panel:update', { scope: rec.scope, id: rec.id }); } catch (error) { notePanelError('panel', error); }
            writeJson(res, { ok: true, value: { record: wireRecord(rec, s) } });
            return;
        }
        if (method === 'POST' && path === '/delete') {
            const body = await readJsonBody(req);
            const id = String(body.id ?? '');
            if (id === '')
                throw new ApiError(400, 'RECORD_NOT_FOUND', '缺少 id');
            const out = await memory.forget({ id });
            try { memory.recordPanelAction?.('panel:delete', { id }); } catch (error) { notePanelError('panel', error); }
            if (!out || out.removed === 0)
                throw new ApiError(404, 'RECORD_NOT_FOUND', `no record ${id}`);
            store.scheduleFlush();
            writeJson(res, { ok: true, value: { removed: out.removed, restorable: true, restoreDays: 30 } });
            return;
        }
        if (method === 'POST' && path === '/restore') {
            if (typeof memory.restoreRecord !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供恢复接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const id = String(body.id ?? '');
            if (id === '')
                throw new ApiError(400, 'RECORD_NOT_FOUND', '缺少 id');
            const result = memory.restoreRecord(id, { force: body.force === true });
            if (!result.restored)
                throw new ApiError(409, 'RESTORE_FAILED', `无法恢复：${result.reason ?? 'unknown'}`);
            store.scheduleFlush();
            writeJson(res, { ok: true, value: result });
            return;
        }
        if (method === 'POST' && path === '/restore-validity') {
            if (typeof memory.restoreValidity !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供失效恢复接口（请升级 @pu-han/recallnest）');
            const body = await readJsonBody(req);
            const id = String(body.id ?? '');
            if (id === '')
                throw new ApiError(400, 'RECORD_NOT_FOUND', '缺少 id');
            const result = memory.restoreValidity(id);
            if (!result.restored)
                throw new ApiError(409, 'RESTORE_FAILED', `无法恢复：${result.reason ?? 'unknown'}`);
            store.scheduleFlush();
            try { memory.recordPanelAction?.('panel:restore-validity', { id }); } catch (error) { notePanelError('panel', error); }
            writeJson(res, { ok: true, value: result });
            return;
        }
        if (method === 'POST' && path === '/consolidate') {
            if (typeof memory.consolidateNow !== 'function')
                throw new ApiError(501, 'NOT_SUPPORTED', 'provider 未提供巩固接口（请升级 @pu-han/recallnest）');
            const out = memory.consolidateNow();
            store.scheduleFlush();
            writeJson(res, { ok: true, value: out });
            return;
        }
        throw new ApiError(404, 'not_found', `unknown endpoint ${method} ${path}`);
    }
    catch (error) {
        ctx?.logger?.warn?.(error instanceof Error ? error : new Error(String(error)));
        writeError(res, error);
    }
}
export const name = 'dsh-memory-panel';
export { handle as handleRequest };
export function apply(ctx, config = {}) {
    const routePath = String(config.route || '/memory/api').replace(/\/$/, '');
    try {
        ctx.inject(['webServer'], (svcCtx) => {
            try {
                const webServer = svcCtx.get('webServer');
                if (!webServer || typeof webServer.register !== 'function') {
                    console.log('[dsh-memory-panel] webServer 不可用,面板 API 不注册(记忆工具不受影响)');
                    return;
                }
                webServer.register({
                    kind: 'prefix',
                    path: routePath,
                    handler: (req, res) => Promise.resolve(handle(ctx, routePath, req, res))
                        .catch((error) => writeError(res, error)),
                });
                console.log(`[dsh-memory-panel] 路由已注册 ${routePath}`);
            }
            catch (error) {
                console.log('[dsh-memory-panel] 路由注册失败(可能已存在,复用):', error?.message);
            }
        });
    }
    catch (error) {
        console.error('[dsh-memory-panel] apply 意外失败(已吞掉,不影响启动):', error?.message);
    }
}


//# sourceURL=source/memory-panel/lib/index.js