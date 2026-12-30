import { posix, win32 } from 'node:path';
import { isCustomScopeKey } from './store.js';
                              
                                                                    
                                  
                     
                  
                                                                    
                     
 
                                     
             
                        
              
                          
                    
                       
  
export const MAX_SCOPE_NAME_CHARS = 64;
export const MAX_PREFIXED_SCOPE_CHARS = 512;
export const RESERVED_SCOPE_NAMES = new Set(['global', 'project', 'session', 'all']);
function hasControlChar(value        )          {
    for (const char of value) {
        const code = char.codePointAt(0) ;
        if (code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f))
            return true;
    }
    return false;
}
const CUSTOM_NAME_ALLOWED = /^[\p{L}\p{N} _.-]+$/u;
function codePointLength(value        )         {
    return [...value].length;
}
function normalizeCustomName(raw        )   
             
                 
                     
     
              
                    
  {
    const collapsed = raw.replace(/\s+/gu, ' ').trim();
    if (collapsed.length === 0)
        return { ok: false, message: 'scope name is empty after normalization' };
    if (hasControlChar(collapsed))
        return { ok: false, message: 'scope name must not contain control characters' };
    const name = collapsed.toLowerCase();
    if (codePointLength(name) > MAX_SCOPE_NAME_CHARS) {
        return { ok: false, message: `scope name exceeds ${MAX_SCOPE_NAME_CHARS} characters` };
    }
    if (name === '..' || name === '.')
        return { ok: false, message: "scope name must not be '.' or '..'" };
    if (/^[. ]+$/u.test(name))
        return { ok: false, message: 'scope name must contain more than dots and spaces' };
    if (name.includes('..'))
        return { ok: false, message: "scope name must not contain '..'" };
    if (name.includes(':')) {
        return { ok: false, message: "scope name must not contain ':'; pass the bare scope name (e.g. 'dsh-plugin-dev')" };
    }
    if (name.includes('/') || name.includes('\\')) {
        return { ok: false, message: 'scope name must not contain path separators' };
    }
    if (RESERVED_SCOPE_NAMES.has(name)) {
        return { ok: false, message: `scope name "${name}" is reserved` };
    }
    if (!CUSTOM_NAME_ALLOWED.test(name)) {
        return { ok: false, message: 'scope name may only contain letters, digits, spaces, "-", "_" and "."' };
    }
    return { ok: true, name };
}
function normalizePrefixed(key        , label                       )   
             
                
                     
     
              
                    
  {
    const value = key.slice(`${label}:`.length).trim();
    if (value.length === 0)
        return { ok: false, message: `${label}: scope requires a non-empty value` };
    if (hasControlChar(value))
        return { ok: false, message: `${label}: scope value must not contain control characters` };
    if (codePointLength(key) > MAX_PREFIXED_SCOPE_CHARS) {
        return { ok: false, message: `${label}: scope exceeds ${MAX_PREFIXED_SCOPE_CHARS} characters` };
    }
    return { ok: true, key: `${label}:${value}` };
}
export function normalizeScopeName(raw        )   
             
                 
                     
     
              
                    
  {
    return normalizeCustomName(raw);
}
export function normalizeScopeInput(raw                           )                       {
    const value = typeof raw === 'string' ? raw.normalize('NFC').trim() : '';
    if (value.length === 0)
        return { ok: true, kind: 'current-session' };
    if (value === '*')
        return { ok: true, kind: 'all' };
    const lower = value.toLowerCase();
    if (lower === 'global')
        return { ok: true, kind: 'global', scope: 'global' };
    if (lower === 'project')
        return { ok: true, kind: 'current-project' };
    if (lower === 'session')
        return { ok: true, kind: 'current-session' };
    if (lower === 'all')
        return { ok: true, kind: 'all' };
    if (lower.startsWith('project:')) {
        const prefixed = normalizePrefixed(value, 'project');
        return prefixed.ok
            ? { ok: true, kind: 'project', scope: prefixed.key }
            : { ok: false, code: 'SCOPE_INVALID', message: prefixed.message };
    }
    if (lower.startsWith('session:')) {
        const prefixed = normalizePrefixed(value, 'session');
        return prefixed.ok
            ? { ok: true, kind: 'session', scope: prefixed.key }
            : { ok: false, code: 'SCOPE_INVALID', message: prefixed.message };
    }
    if (lower.startsWith('custom:')) {
        const bare = value.slice('custom:'.length).trim();
        if (bare.length === 0) {
            return { ok: false, code: 'SCOPE_INVALID', message: "custom: must be followed by a scope name (e.g. 'dsh-plugin-dev')" };
        }
        if (RESERVED_SCOPE_NAMES.has(bare.toLowerCase())) {
            return { ok: false, code: 'SCOPE_INVALID', message: `custom: cannot wrap the reserved name "${bare.toLowerCase()}"; use the bare scope name instead` };
        }
        const custom = normalizeCustomName(bare);
        return custom.ok
            ? { ok: true, kind: 'custom', scope: custom.name }
            : { ok: false, code: 'SCOPE_INVALID', message: custom.message };
    }
    const custom = normalizeCustomName(value);
    return custom.ok
        ? { ok: true, kind: 'custom', scope: custom.name }
        : { ok: false, code: 'SCOPE_INVALID', message: custom.message };
}
export function normalizeScopeKey(value        )         {
    const trimmed = value.trim();
    if (!trimmed.toLowerCase().startsWith('custom:'))
        return trimmed;
    const bare = trimmed.slice('custom:'.length).trim();
    return bare === '' ? trimmed : bare;
}
export function isWellFormedScopeKey(value        )          {
    if (value === 'global')
        return true;
    if (value.startsWith('project:')) {
        const path = value.slice('project:'.length).trim();
        return path !== '' && !hasControlChar(value) && codePointLength(value) <= MAX_PREFIXED_SCOPE_CHARS;
    }
    if (value.startsWith('session:')) {
        const id = value.slice('session:'.length).trim();
        return id !== '' && !hasControlChar(value) && codePointLength(value) <= MAX_PREFIXED_SCOPE_CHARS;
    }
    return normalizeCustomName(value).ok;
}
export function scopeKind(scope          )            {
    if (scope === 'global')
        return 'global';
    if (scope.startsWith('project:'))
        return 'project';
    if (scope.startsWith('session:'))
        return 'session';
    return 'custom';
}
export function isCustomScope(scope          )          {
    return isCustomScopeKey(scope);
}
export function scopeTier(scope          )         {
    switch (scopeKind(scope)) {
        case 'session': return 0;
        case 'project': return 1;
        case 'custom': return 2;
        default: return 3;
    }
}
export const SESSION_SHORT_ID_CHARS = 16;
export function sessionShortId(sessionId        )         {
    return String(sessionId ?? '').slice(0, SESSION_SHORT_ID_CHARS);
}
export function scopeTypePrefix(scope          )         {
    if (scope === 'global')
        return 'global:';
    if (scope.startsWith('project:'))
        return 'project:';
    if (scope.startsWith('session:'))
        return 'session:';
    return 'custom:';
}
export function scopeDefaultName(scope          )         {
    if (scope === 'global')
        return '全局';
    if (scope.startsWith('project:'))
        return scope.slice('project:'.length);
    if (scope.startsWith('session:'))
        return sessionShortId(scope.slice('session:'.length));
    return normalizeScopeKey(String(scope)) || String(scope);
}
export function scopeDisplayName(scope          , humanName         )         {
    const name = typeof humanName === 'string' && humanName.length > 0 ? humanName : scopeDefaultName(scope);
    return `${scopeTypePrefix(scope)}${name}`;
}
export function defaultScopeDescription(scope          )         {
    if (scope === 'global')
        return '全局作用域：跨项目共享的通用事实与偏好；适合放与具体仓库无关的长期记忆。';
    if (scope.startsWith('project:'))
        return '项目作用域：绑定当前工作区路径的共享记忆；同一路径下的所有会话可读写。';
    if (scope.startsWith('session:'))
        return '会话作用域：仅本会话可见的过程记忆；换会话后经目录发现、不默认读取。';
    return '自定义作用域：按名字聚合的跨会话记忆；创建时建议用 memory_save 的 scopeDescription 写明用途。';
}
export const SCOPE_NOT_WRITABLE = 'SCOPE_NOT_WRITABLE';
const WINDOWS_ABSOLUTE = /^(?:[A-Za-z]:[\\/]|\\\\)/u;
const DRIVE_PATH = /^[A-Za-z]:[\\/]/u;
const POSIX_ABSOLUTE = /^\//u;
export function isAbsoluteWorkspacePath(value        )          {
    const trimmed = value.trim();
    return WINDOWS_ABSOLUTE.test(trimmed) || POSIX_ABSOLUTE.test(trimmed);
}
export function canonicalWorkspacePath(value        )         {
    const trimmed = value.trim();
    if (WINDOWS_ABSOLUTE.test(trimmed)) {
        const resolved = win32.resolve(trimmed);
        const driveFixed = DRIVE_PATH.test(resolved)
            ? resolved.replace(/^([a-z]):/u, (_, drive        ) => `${drive.toUpperCase()}:`)
            : resolved;
        return stripTrailingSeparators(driveFixed, win32);
    }
    if (POSIX_ABSOLUTE.test(trimmed))
        return stripTrailingSeparators(posix.resolve(trimmed), posix);
    return trimmed.replace(/[\\/]+$/u, '') || trimmed;
}
function stripTrailingSeparators(path        , impl                             )         {
    if (path === impl.parse(path).root)
        return path;
    const stripped = path.replace(/[\\/]+$/u, '');
    return stripped === '' ? path : stripped;
}
export function projectScopeIdentity(path        )         {
    const canonical = canonicalWorkspacePath(path);
    return WINDOWS_ABSOLUTE.test(canonical) ? canonical.toLowerCase() : canonical;
}
                     
               
                     
                  
                         
                          
                             
                                    
          
      
 
function asString(value         )                     {
    return typeof value === 'string' && value.length > 0 ? value : undefined;
}
                                
                       
                      
 
export function resolveCurrentScopes(agent         , opts   
                          
  = {})                {
    let header   
                     
                      
                         
                                
                 ;
    let sessionId                    ;
    try {
        const session = (agent                         )?.session;
        header = session?.header;
        sessionId = asString(header?.id) ?? asString(session?.id);
        if (sessionId !== undefined && header?.origin === 'subagent') {
            sessionId = asString(header.parentSession) ?? sessionId;
        }
    }
    catch {
        sessionId = undefined;
    }
    const cwd = asString(header?.cwd);
    const projectPath = cwd ?? stripProjectPrefix(opts.projectScope) ?? process.cwd();
    const project = `project:${canonicalWorkspacePath(projectPath)}`;
    return sessionId !== undefined ? { session: `session:${sessionId}`, project } : { project };
}
function stripProjectPrefix(value         )                     {
    const s = asString(value);
    if (s === undefined)
        return undefined;
    return (s.startsWith('project:') ? s.slice('project:'.length) : s) || undefined;
}
                            
                       
                      
 
                                      
                           
                                                    
                       
                             
 
                                  
             
                     
               
                  
                     
     
              
                 
                    
  
export function resolveScopeRef(input                      , refs           , opts                     )                     {
    if (!input.ok)
        return { ok: false, code: input.code, message: input.message };
    if (input.kind === 'all') {
        if (opts.mode === 'write') {
            return { ok: false, code: SCOPE_NOT_WRITABLE, message: "scope 'all' is read-only; name one scope to write to" };
        }
        if (opts.allowAll === false) {
            return { ok: false, code: SCOPE_NOT_WRITABLE, message: "scope 'all' is not allowed here; name one scope" };
        }
        return { ok: true, all: true };
    }
    if (input.kind === 'global')
        return { ok: true, scope: 'global' };
    if (input.kind === 'current-project')
        return { ok: true, scope: refs.project };
    if (input.kind === 'current-session') {
        if (opts.mode === 'write') {
            const current = opts.sessionEnabled === false ? undefined : refs.session;
            return { ok: true, scope: writeScopeForDefault(opts.defaultScope, { ...refs, session: current }) };
        }
        return { ok: true };
    }
    if (input.kind === 'session') {
        if (input.scope !== undefined)
            return { ok: true, scope: input.scope };
        const scope = opts.sessionEnabled === false ? undefined : refs.session;
        if (opts.mode === 'write') {
            return { ok: true, scope: writeScopeForDefault(opts.defaultScope, { ...refs, session: scope }) };
        }
        return { ok: true };
    }
    if (input.scope !== undefined)
        return { ok: true, scope: input.scope };
    return { ok: false, code: 'SCOPE_INVALID', message: 'scope could not be resolved' };
}
export function writeScopeForDefault(defaultScope                                              , refs           )           {
    if (defaultScope === 'global')
        return 'global';
    if (defaultScope === 'project')
        return refs.project;
    return refs.session ?? refs.project;
}


//# sourceURL=source/memory-local/src/scope.ts