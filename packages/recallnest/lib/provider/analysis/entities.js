import { URL } from 'node:url';
import { normalizeEntityIdentifier } from '../entity-normalize.js';
                                                                                                                             
                         
                     
                  
                       
                  
                   
 
                                 
                             
                         
                       
 
export const MAX_ENTITIES_PER_MEMORY = 24;
export const DEFAULT_MAX_CONTENT_CHARS = 8000;
const TYPE_WEIGHTS                                       = {
    tag: 1,
    url: 0.95,
    ip: 0.9,
    path: 0.85,
    version: 0.8,
    tool: 0.8,
    port: 0.75,
    date: 0.7,
    arch: 0.7,
    os: 0.7,
    identifier: 0.5,
};
const MAX_VALUE_CHARS = 200;
const MAX_LABEL_CHARS = 48;
const MAX_TOKEN_CHARS = 64;
export const TOOL_VOCAB                          
           
          
   = [
    ['npm', 'npm'],
    ['pnpm', 'pnpm'],
    ['yarn', 'yarn'],
    ['bun', 'bun'],
    ['deno', 'deno'],
    ['node.js', 'node'],
    ['nodejs', 'node'],
    ['node', 'node'],
    ['python3', 'python'],
    ['python', 'python'],
    ['pip3', 'pip'],
    ['pip', 'pip'],
    ['git', 'git'],
    ['github', 'github'],
    ['gh', 'github-cli'],
    ['llama-server', 'llama.cpp'],
    ['llama.cpp', 'llama.cpp'],
    ['llama', 'llama.cpp'],
    ['deepseek-harness', 'dsh'],
    ['dsh-memory', 'dsh-memory'],
    ['dsh', 'dsh'],
    ['bge-m3', 'bge-m3'],
    ['typescript', 'typescript'],
    ['javascript', 'javascript'],
    ['rust', 'rust'],
    ['cargo', 'cargo'],
    ['golang', 'go'],
    ['java', 'java'],
    ['kotlin', 'kotlin'],
    ['swift', 'swift'],
    ['docker', 'docker'],
    ['podman', 'podman'],
    ['kubernetes', 'kubernetes'],
    ['k8s', 'kubernetes'],
    ['sqlite', 'sqlite'],
    ['postgresql', 'postgresql'],
    ['postgres', 'postgresql'],
    ['mysql', 'mysql'],
    ['redis', 'redis'],
    ['mongodb', 'mongodb'],
    ['curl', 'curl'],
    ['wget', 'wget'],
    ['bash', 'bash'],
    ['zsh', 'zsh'],
    ['neovim', 'neovim'],
    ['nvim', 'neovim'],
    ['vim', 'vim'],
    ['ripgrep', 'ripgrep'],
    ['ffmpeg', 'ffmpeg'],
    ['jq', 'jq'],
    ['sed', 'sed'],
    ['awk', 'awk'],
    ['gcc', 'gcc'],
    ['clang', 'clang'],
    ['cmake', 'cmake'],
    ['gradle', 'gradle'],
    ['maven', 'maven'],
    ['vite', 'vite'],
    ['webpack', 'webpack'],
    ['esbuild', 'esbuild'],
    ['fastify', 'fastify'],
    ['vitest', 'vitest'],
];
export const OS_VOCAB                          
           
          
   = [
    ['android', 'android'],
    ['termux', 'termux'],
    ['linux', 'linux'],
    ['windows', 'windows'],
    ['win32', 'windows'],
    ['win10', 'windows'],
    ['win11', 'windows'],
    ['macos', 'macos'],
    ['macosx', 'macos'],
    ['osx', 'macos'],
    ['darwin', 'macos'],
    ['mac', 'macos'],
    ['ios', 'ios'],
    ['freebsd', 'freebsd'],
    ['openbsd', 'openbsd'],
    ['netbsd', 'netbsd'],
    ['ubuntu', 'ubuntu'],
    ['debian', 'debian'],
    ['fedora', 'fedora'],
    ['alpine', 'alpine'],
    ['centos', 'centos'],
];
export const ARCH_VOCAB                          
           
          
   = [
    ['aarch64', 'arm64'],
    ['arm64', 'arm64'],
    ['x86_64', 'x86_64'],
    ['amd64', 'x86_64'],
    ['x64', 'x86_64'],
    ['armv7l', 'armv7'],
    ['armv7', 'armv7'],
    ['armhf', 'armv7'],
    ['i686', 'x86'],
    ['i386', 'x86'],
    ['x86', 'x86'],
    ['riscv64', 'riscv64'],
    ['ppc64le', 'ppc64le'],
    ['s390x', 's390x'],
    ['mips64', 'mips64'],
];
const OS_LABELS                                   = {
    android: 'Android',
    termux: 'Termux',
    linux: 'Linux',
    windows: 'Windows',
    macos: 'macOS',
    ios: 'iOS',
    freebsd: 'FreeBSD',
    openbsd: 'OpenBSD',
    netbsd: 'NetBSD',
    ubuntu: 'Ubuntu',
    debian: 'Debian',
    fedora: 'Fedora',
    alpine: 'Alpine',
    centos: 'CentOS',
};
const TOOL_LABELS                                   = {
    node: 'Node.js',
    go: 'Go',
    dsh: 'DSH',
    'bge-m3': 'BGE-M3',
    typescript: 'TypeScript',
    javascript: 'JavaScript',
    kubernetes: 'Kubernetes',
    postgresql: 'PostgreSQL',
    github: 'GitHub',
    'github-cli': 'gh',
    neovim: 'Neovim',
    ripgrep: 'ripgrep',
    vitest: 'Vitest',
};
const ARCH_LABELS                                   = {
    x86_64: 'x86_64',
    arm64: 'arm64',
    armv7: 'armv7',
    x86: 'x86',
    riscv64: 'riscv64',
    ppc64le: 'ppc64le',
    s390x: 's390x',
    mips64: 'mips64',
};
const UPPER_STOPWORDS                      = new Set([
    'THE', 'AND', 'FOR', 'NOT', 'ALL', 'NEW', 'ARE', 'BUT', 'YOU', 'CAN', 'OUT',
    'THIS', 'THAT', 'WITH', 'FROM', 'HAVE', 'WILL', 'HOW', 'WHY', 'WHAT', 'WHEN',
    'OK', 'ID', 'OS', 'UI', 'MS', 'CS', 'PM', 'AM',
]);
function cmpStr(a        , b        )         {
    return a < b ? -1 : a > b ? 1 : 0;
}
function clip(value        , max        )         {
    return value.length <= max ? value : `${value.slice(0, max - 1)}…`;
}
function escapeRe(text        )         {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
const TRAILING_PUNCT = /[.,;:!?)\]}>"'`，。；：！？、】）》」』…]+$/;
function trimTail(raw        )         {
    return raw.replace(TRAILING_PUNCT, '');
}
function buildVocabRegex(entries                          
           
          
  )         {
    const aliases = entries.map(([alias]) => alias).sort((a, b) => b.length - a.length);
    return new RegExp(`(?<![A-Za-z0-9_])(?:${aliases.map(escapeRe).join('|')})(?![A-Za-z0-9_])`, 'gi');
}
function vocabMap(entries                          
           
          
  )                              {
    const map = new Map                ();
    for (const [alias, canonical] of entries)
        map.set(alias.toLowerCase(), canonical);
    return map;
}
const TOOL_MAP = vocabMap(TOOL_VOCAB);
const OS_MAP = vocabMap(OS_VOCAB);
const ARCH_MAP = vocabMap(ARCH_VOCAB);
const TOOL_RE = buildVocabRegex(TOOL_VOCAB);
const OS_RE = buildVocabRegex(OS_VOCAB);
const ARCH_RE = buildVocabRegex(ARCH_VOCAB);
                
                  
                
 
const URL_RE = /https?:\/\/[^\s<>"'`，。；：！？、（）【】《》「」『』…]+/gi;
const IPV4_RE = /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/g;
const POSIX_PATH_RE = /(?<![\w:.\/~-])\/(?:[A-Za-z0-9_.@+-]+\/*)+/g;
const HOME_PATH_RE = /(?<![\w:.\/~-])~\/[A-Za-z0-9_.@+/-]*/g;
const WINDOWS_PATH_RE = /(?<![\w])[A-Za-z]:[\\/][^\s"'`<>|]*/g;
const BACKSLASH_PATH_RE = /(?<![\w])(?:[A-Za-z]:)?(?:\\[A-Za-z0-9_.@+-]+){2,}\\?/g;
const DATE_RE = /(?<![\d])(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?![\d])/g;
const CN_DATE_RE = /(20\d{2})年(\d{1,2})月(\d{1,2})日/g;
const VERSION_RE = /(?<![\w.])v?\d+\.\d+(?:\.\d+)*(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?(?![\w.])/gi;
const PORT_RANGE_RE = /(?:端口号?|ports?)(?:\s*(?:范围|区间))?\s*(?:[:：=]|为|是)?\s*(\d{1,5})\s*(?:[-~～至到])\s*(\d{1,5})/gi;
const PORT_CONTEXT_RE = /(?:端口号?|ports?)\s*(?:[:：=]|为|是)?\s*(\d{1,5})(?!\d)/gi;
const PORT_SUFFIX_RE = /(\d{1,5})\s*(?:号?\s*端口|ports?)(?![\d])/gi;
const PORT_HOSTISH_RE = /(?<![\w.-])(?:localhost|[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+):(\d{2,5})(?!\d)/g;
const PORT_COLON_RE = /(?<![\w]):(\d{2,5})(?!\d)/g;
const IDENT_CAMEL_RE = /(?<![A-Za-z0-9_])[a-z][a-z0-9]*(?:[A-Z][A-Za-z0-9]*)+(?![A-Za-z0-9_])/g;
const IDENT_SNAKE_RE = /(?<![A-Za-z0-9_])[a-z][a-z0-9]*(?:_[a-z0-9]+)+(?![A-Za-z0-9_])/g;
const IDENT_UPPER_RE = /(?<![A-Za-z0-9_])[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*(?![A-Za-z0-9_])/g;
function normalizeUrl(raw        )         {
    try {
        const url = new URL(raw);
        url.hash = '';
        if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) {
            url.port = '';
        }
        let out = url.toString();
        if (out.length > 1 && out.endsWith('/'))
            out = out.slice(0, -1);
        return out;
    }
    catch {
        return raw.toLowerCase();
    }
}
function urlHost(raw        )                     {
    try {
        return new URL(raw).hostname;
    }
    catch {
        return undefined;
    }
}
function normalizePath(raw        )         {
    let path = raw.trim();
    if (/^[A-Za-z]:[\\/]/.test(path)) {
        path = path.replace(/\//g, '\\').replace(/\\{2,}/g, '\\');
        if (!/^[A-Za-z]:\\$/.test(path))
            path = path.replace(/\\+$/, '');
        return path.toLowerCase();
    }
    if (path.startsWith('\\')) {
        path = path.replace(/\\+/g, '/').replace(/\/{2,}/g, '/');
        if (path.length > 1)
            path = path.replace(/\/+$/, '');
        return path;
    }
    path = path.replace(/\/{2,}/g, '/');
    if (path.length > 1)
        path = path.replace(/\/+$/, '');
    return path;
}
function acceptPosixPath(raw        )          {
    const segments = raw.split('/').filter((segment) => segment !== '');
    if (segments.length === 0)
        return false;
    if (raw.length < 4)
        return false;
    if (segments.length === 1 && segments[0] .length < 3)
        return false;
    return true;
}
function normalizeDate(year        , month        , day        )                     {
    const y = Number.parseInt(year, 10);
    const m = Number.parseInt(month, 10);
    const d = Number.parseInt(day, 10);
    if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d))
        return undefined;
    if (m < 1 || m > 12 || d < 1 || d > 31)
        return undefined;
    const pad = (value        )         => String(value).padStart(2, '0');
    return `${y}-${pad(m)}-${pad(d)}`;
}
function normalizePort(raw        )                     {
    const value = Number.parseInt(raw, 10);
    if (!Number.isFinite(value) || value < 1 || value > 65535)
        return undefined;
    return value;
}
function normalizeVersion(raw        )         {
    return raw.toLowerCase().replace(/^v(?=\d)/, '');
}
function normalizeTag(raw        )         {
    return raw.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLowerCase();
}
function normalizeIdentifier(raw        )         {
    return normalizeEntityIdentifier(raw);
}
export function entityNodeId(type            , normalized        )         {
    return `${type}:${normalized}`;
}
export function extractEntities(content        , options                 = {})           {
    const found = new Map                ();
    const spans         = [];
    const add = (type            , value        , normalized        , label        , span       )       => {
        const trimmedValue = value.trim();
        if (trimmedValue === '' || normalized === '')
            return;
        if (span !== undefined) {
            for (const seen of spans) {
                if (span.start < seen.end && seen.start < span.end)
                    return;
            }
        }
        const key = entityNodeId(type, normalized);
        if (!found.has(key)) {
            found.set(key, {
                type,
                value: clip(trimmedValue, MAX_VALUE_CHARS),
                normalized,
                label: clip(label.trim() === '' ? normalized : label.trim(), MAX_LABEL_CHARS),
                weight: TYPE_WEIGHTS[type],
            });
        }
        if (span !== undefined)
            spans.push(span);
    };
    const maxLength = Math.max(0, Math.min(100000, Math.floor(options.maxLength ?? DEFAULT_MAX_CONTENT_CHARS)));
    const text = typeof content === 'string' ? content.slice(0, maxLength) : '';
    if (text !== '') {
        for (const match of text.matchAll(URL_RE)) {
            const start = match.index ?? 0;
            const raw = trimTail(match[0]);
            if (raw.length < 8)
                continue;
            add('url', raw, normalizeUrl(raw), urlHost(raw) ?? clip(raw, MAX_LABEL_CHARS), { start, end: start + raw.length });
        }
        for (const match of text.matchAll(IPV4_RE)) {
            const start = match.index ?? 0;
            const raw = match[0];
            const octets = raw.split('.').map((part) => Number.parseInt(part, 10));
            if (octets.length !== 4 || octets.some((octet) => !Number.isFinite(octet) || octet < 0 || octet > 255))
                continue;
            const before = text.slice(Math.max(0, start - 8), start).toLowerCase();
            if (raw.startsWith('0.') || /(?:^|[^\w])v$/.test(before) || before.endsWith('版本') || before.endsWith('version') || before.endsWith('升级'))
                continue;
            const normalized = octets.join('.');
            add('ip', raw, normalized, normalized, { start, end: start + raw.length });
        }
        for (const match of text.matchAll(POSIX_PATH_RE)) {
            const start = match.index ?? 0;
            const raw = trimTail(match[0]).replace(/\/+$/, '');
            if (!acceptPosixPath(raw))
                continue;
            add('path', raw, normalizePath(raw), raw, { start, end: start + raw.length });
        }
        for (const match of text.matchAll(HOME_PATH_RE)) {
            const start = match.index ?? 0;
            const raw = trimTail(match[0]).replace(/\/+$/, '');
            if (raw.length < 3)
                continue;
            add('path', raw, normalizePath(raw), raw, { start, end: start + raw.length });
        }
        for (const match of text.matchAll(WINDOWS_PATH_RE)) {
            const start = match.index ?? 0;
            const raw = trimTail(match[0]);
            const body = raw.slice(2);
            if (body.replace(/^[\\/]+/, '').length === 0)
                continue;
            add('path', raw, normalizePath(raw), raw, { start, end: start + raw.length });
        }
        for (const match of text.matchAll(BACKSLASH_PATH_RE)) {
            const start = match.index ?? 0;
            const raw = trimTail(match[0]);
            const body = raw.replace(/^[A-Za-z]:/, '');
            const segments = body.split(/\\+/).filter((segment) => segment !== '');
            if (segments.length < 2 || segments.some((segment) => segment.length < 2))
                continue;
            add('path', raw, normalizePath(raw), raw, { start, end: start + raw.length });
        }
        for (const match of text.matchAll(DATE_RE)) {
            const normalized = normalizeDate(match[1] , match[2] , match[3] );
            if (normalized === undefined)
                continue;
            const start = match.index ?? 0;
            add('date', match[0], normalized, normalized, { start, end: start + match[0].length });
        }
        for (const match of text.matchAll(CN_DATE_RE)) {
            const normalized = normalizeDate(match[1] , match[2] , match[3] );
            if (normalized === undefined)
                continue;
            const start = match.index ?? 0;
            add('date', match[0], normalized, normalized, { start, end: start + match[0].length });
        }
        for (const match of text.matchAll(VERSION_RE)) {
            const raw = match[0];
            if (raw.length > MAX_TOKEN_CHARS)
                continue;
            const start = match.index ?? 0;
            const normalized = normalizeVersion(raw);
            add('version', raw, normalized, normalized, { start, end: start + raw.length });
        }
        for (const match of text.matchAll(PORT_RANGE_RE)) {
            const start = match.index ?? 0;
            const end = start + match[0].length;
            spans.push({ start, end });
            for (const raw of [match[1] , match[2] ]) {
                const value = normalizePort(raw);
                if (value === undefined)
                    continue;
                add('port', String(value), String(value), String(value));
            }
        }
        for (const match of text.matchAll(PORT_CONTEXT_RE)) {
            const value = normalizePort(match[1] );
            if (value === undefined)
                continue;
            const start = match.index ?? 0;
            add('port', String(value), String(value), String(value), { start, end: start + match[0].length });
        }
        for (const match of text.matchAll(PORT_SUFFIX_RE)) {
            const value = normalizePort(match[1] );
            if (value === undefined)
                continue;
            const start = match.index ?? 0;
            add('port', String(value), String(value), String(value), { start, end: start + match[0].length });
        }
        for (const match of text.matchAll(PORT_HOSTISH_RE)) {
            const value = normalizePort(match[1] );
            if (value === undefined)
                continue;
            const start = (match.index ?? 0) + match[0].lastIndexOf(':');
            add('port', String(value), String(value), String(value), { start, end: (match.index ?? 0) + match[0].length });
        }
        for (const match of text.matchAll(PORT_COLON_RE)) {
            const value = normalizePort(match[1] );
            if (value === undefined)
                continue;
            const start = (match.index ?? 0) + match[0].indexOf(':');
            add('port', String(value), String(value), String(value), { start, end: start + match[0].length });
        }
        for (const match of text.matchAll(ARCH_RE)) {
            const canonical = ARCH_MAP.get(match[0].toLowerCase());
            if (canonical === undefined)
                continue;
            const start = match.index ?? 0;
            add('arch', match[0], canonical, ARCH_LABELS[canonical] ?? canonical, { start, end: start + match[0].length });
        }
        for (const match of text.matchAll(OS_RE)) {
            const canonical = OS_MAP.get(match[0].toLowerCase());
            if (canonical === undefined)
                continue;
            const start = match.index ?? 0;
            add('os', match[0], canonical, OS_LABELS[canonical] ?? canonical, { start, end: start + match[0].length });
        }
        for (const match of text.matchAll(TOOL_RE)) {
            const canonical = TOOL_MAP.get(match[0].toLowerCase());
            if (canonical === undefined)
                continue;
            const start = match.index ?? 0;
            add('tool', match[0], canonical, TOOL_LABELS[canonical] ?? canonical, { start, end: start + match[0].length });
        }
        for (const match of text.matchAll(IDENT_CAMEL_RE)) {
            const raw = match[0];
            if (raw.length < 4 || raw.length > MAX_TOKEN_CHARS)
                continue;
            const start = match.index ?? 0;
            add('identifier', raw, normalizeIdentifier(raw), raw, { start, end: start + raw.length });
        }
        for (const match of text.matchAll(IDENT_SNAKE_RE)) {
            const raw = match[0];
            if (raw.length < 4 || raw.length > MAX_TOKEN_CHARS)
                continue;
            const start = match.index ?? 0;
            add('identifier', raw, normalizeIdentifier(raw), raw, { start, end: start + raw.length });
        }
        for (const match of text.matchAll(IDENT_UPPER_RE)) {
            const raw = match[0];
            if (raw.length > MAX_TOKEN_CHARS)
                continue;
            const hasUnderscore = raw.includes('_');
            if (!hasUnderscore && raw.length < 3)
                continue;
            if (UPPER_STOPWORDS.has(raw))
                continue;
            const start = match.index ?? 0;
            add('identifier', raw, normalizeIdentifier(raw), raw, { start, end: start + raw.length });
        }
    }
    if (Array.isArray(options.tags)) {
        for (const tag of options.tags) {
            if (typeof tag !== 'string')
                continue;
            const value = tag.trim();
            if (value === '')
                continue;
            add('tag', value, normalizeTag(value), value);
        }
    }
    const maxEntities = Math.max(1, Math.min(100, Math.floor(options.maxEntities ?? MAX_ENTITIES_PER_MEMORY)));
    return [...found.values()]
        .sort((a, b) => b.weight - a.weight || cmpStr(a.type, b.type) || cmpStr(a.normalized, b.normalized))
        .slice(0, maxEntities);
}


//# sourceURL=source/memory-local/src/analysis/entities.ts