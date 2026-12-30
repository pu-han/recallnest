import { noteError } from './errors.js';
function noteFsError(error         , context        )       {
    if ((error                                     )?.code === 'ENOENT')
        return;
    noteError(context, error);
}

import { closeSync, existsSync, openSync, readFileSync, readSync, statfsSync, statSync } from 'node:fs';
import { arch as osArch, availableParallelism, cpus, platform as osPlatform, tmpdir, totalmem } from 'node:os';
import { basename, dirname, join } from 'node:path';
export const DEFAULT_TERMUX_PREFIX = '/data/data/com.termux/files/usr';
export const GLIBC_LOADER_NAMES = [
    'ld-linux-aarch64.so.1',
    'ld-linux-x86-64.so.2',
    'ld-linux.so.2',
]         ;
                               
                              
                 
                    
                          
                               
                               
                     
                       
                                  
                   
 
                                     
                            
                               
                  
                            
                              
                                       
                                        
 
export function detectPlatform(deps                     = {})               {
    const env = deps.env ?? process.env;
    const exists = deps.exists ?? existsSync;
    const readFile = deps.readFile ?? ((path        ) => readFileSync(path, 'utf8'));
    const platform = deps.platform ?? osPlatform();
    const prefixRaw = (env.PREFIX ?? '').trim();
    const termux = env.TERMUX_VERSION !== undefined
        || prefixRaw.includes('com.termux')
        || (env.ANDROID_ROOT !== undefined && env.ANDROID_ROOT !== '')
        || (env.PREFIX !== undefined && prefixRaw.endsWith('/usr') && exists(join(prefixRaw, 'glibc', 'lib')));
    const prefix = termux
        ? (prefixRaw !== '' ? prefixRaw : DEFAULT_TERMUX_PREFIX)
        : null;
    let glibcLoader                = null;
    let glibcLibDir                = null;
    if (prefix !== null) {
        const libDir = join(prefix, 'glibc', 'lib');
        for (const name of GLIBC_LOADER_NAMES) {
            const candidate = join(libDir, name);
            if (exists(candidate)) {
                glibcLoader = candidate;
                glibcLibDir = libDir;
                break;
            }
        }
    }
    const cpu = deps.cpuCount
        ? deps.cpuCount()
        : (cpus().length || (typeof availableParallelism === 'function' ? availableParallelism() : 0) || 4);
    const totalMb = deps.totalMemMb ? deps.totalMemMb() : Math.round(totalmem() / 1048576);
    return {
        platform,
        arch: deps.arch ?? osArch(),
        termux,
        prefix,
        glibcLoader,
        glibcLibDir,
        cpuCount: Number.isFinite(cpu) && cpu > 0 ? Math.floor(cpu) : 4,
        totalMemMb: Number.isFinite(totalMb) && totalMb > 0 ? Math.floor(totalMb) : 0,
        availableMemMb: readAvailableMemMb(readFile, totalMb),
        tmpDir: (env.TMPDIR !== undefined && env.TMPDIR !== '') ? env.TMPDIR : tmpdir(),
    };
}
function readAvailableMemMb(readFile                          , totalMb        )                {
    let best                = null;
    try {
        const info = readFile('/proc/meminfo');
        const match = /^MemAvailable:\s+(\d+)\s+kB/mu.exec(info);
        if (match !== null) {
            const kb = Number.parseInt(match[1] , 10);
            if (Number.isFinite(kb) && kb > 0)
                best = Math.round(kb / 1024);
        }
    }
    catch (error) {
        noteFsError(error, "source/memory-local/src/platform.ts");
    }
    try {
        const raw = readFile('/sys/fs/cgroup/memory.max').trim();
        if (raw !== '' && raw !== 'max') {
            const bytes = Number.parseInt(raw, 10);
            if (Number.isFinite(bytes) && bytes > 0) {
                const mb = Math.round(bytes / 1048576);
                best = best === null ? mb : Math.min(best, mb);
            }
        }
    }
    catch (error) { noteFsError(error, "source/memory-local/src/platform.ts"); }
    if (best !== null && totalMb > 0)
        best = Math.min(best, totalMb);
    return best;
}
export function readElfInterpFromFile(exePath        )                {
    let fd                = null;
    try {
        fd = openSync(exePath, 'r');
        const header = Buffer.alloc(64);
        const headerLen = readSync(fd, header, 0, 64, 0);
        if (headerLen < 52)
            return null;
        if (header[0] !== 0x7f || header[1] !== 0x45 || header[2] !== 0x4c || header[3] !== 0x46)
            return null;
        const is64 = header[4] === 2;
        if (is64 && headerLen < 64)
            return null;
        const phoff = is64 ? Number(header.readBigUInt64LE(32)) : header.readUInt32LE(28);
        const phentsize = is64 ? header.readUInt16LE(54) : header.readUInt16LE(42);
        const phnum = is64 ? header.readUInt16LE(56) : header.readUInt16LE(44);
        if (phoff <= 0 || phentsize < (is64 ? 56 : 32) || phnum === 0 || phnum > 4096)
            return null;
        const ph = Buffer.alloc(phentsize);
        for (let i = 0; i < phnum; i += 1) {
            if (readSync(fd, ph, 0, phentsize, phoff + i * phentsize) < phentsize)
                continue;
            if (ph.readUInt32LE(0) !== 3)
                continue;
            const offset = is64 ? Number(ph.readBigUInt64LE(8)) : ph.readUInt32LE(4);
            const size = is64 ? Number(ph.readBigUInt64LE(32)) : ph.readUInt32LE(16);
            if (size <= 0 || size > 4096)
                return null;
            const interp = Buffer.alloc(size);
            if (readSync(fd, interp, 0, size, offset) <= 0)
                return null;
            const text = interp.toString('utf8').replace(/\0+$/u, '').trim();
            return text === '' ? null : text;
        }
        return null;
    }
    catch {
        return null;
    }
    finally {
        if (fd !== null) {
            try {
                closeSync(fd);
            }
            catch (error) { noteFsError(error, "source/memory-local/src/platform.ts"); }
        }
    }
}
export function freeDiskBytes(dir        )                {
    let probe = dir;
    for (let i = 0; i < 12 && probe !== '' && !existsSync(probe); i += 1)
        probe = dirname(probe);
    if (probe === '' || !existsSync(probe))
        return null;
    try {
        const fs = statfsSync(probe);
        const bytes = Number(fs.bavail) * Number(fs.bsize);
        return Number.isFinite(bytes) && bytes > 0 ? bytes : null;
    }
    catch {
        return null;
    }
}
export function canExecute(dir        )                 {
    try {
        const st = statSync(dir);
        if (!st.isDirectory())
            return null;
        return (st.mode & 0o200) !== 0;
    }
    catch {
        return null;
    }
}
export function describePlatform(info               = detectPlatform(), options   
                                                  
                           
                                   
  = {})         {
    const parts           = [`${info.platform} ${info.arch}`];
    if (options.distro !== undefined && options.distro !== null && options.distro !== '')
        parts.push(options.distro);
    if (info.termux)
        parts.push('Termux');
    if (info.cpuCount > 0)
        parts.push(`${info.cpuCount} 核`);
    if (info.totalMemMb > 0) {
        const total = (info.totalMemMb / 1024).toFixed(1);
        const avail = info.availableMemMb === null ? '?' : (info.availableMemMb / 1024).toFixed(1);
        parts.push(`内存 ${avail}/${total}GB`);
    }
    if (options.runtimeSource === 'system') {
        parts.push('系统 llama-server ✓');
    }
    else {
        if (options.runtimeSource === 'managed')
            parts.push('托管 llama-server ✓');
        if (info.termux)
            parts.push(info.glibcLoader === null ? 'glibc loader ✗' : 'glibc loader ✓');
    }
    if (options.packageManager !== undefined && options.packageManager !== null && options.packageManager !== '') {
        parts.push(`包管理器 ${options.packageManager}`);
    }
    return parts.join(' · ');
}
export const ENV_SYSTEM_LLAMA_SERVER = 'DSH_MEMORY_LLAMA_SERVER';
export function isLinuxLike(platform        )          {
    return platform === 'linux' || platform === 'android';
}
export function assetPlatform(platform                 )                  {
    return platform === 'android' ? 'linux' : platform;
}
                                  
                            
                                       
                           
                     
                               
 
export function findSystemLlamaServer(deps                  = {})                {
    const env = deps.env ?? process.env;
    const exists = deps.exists ?? existsSync;
    const platform = deps.platform ?? osPlatform();
    const home = (env.HOME ?? env.USERPROFILE ?? '').trim();
    const exeName = platform === 'win32' ? 'llama-server.exe' : 'llama-server';
    for (const raw of [env[ENV_SYSTEM_LLAMA_SERVER], env.LLAMA_SERVER]) {
        const value = (raw ?? '').trim();
        if (value !== '' && exists(value))
            return value;
    }
    const prefix = deps.prefix !== undefined ? deps.prefix : ((env.PREFIX ?? '').trim() || null);
    const candidates           = [];
    if (prefix !== null && prefix !== '')
        candidates.push(join(prefix, 'bin', exeName));
    candidates.push('/opt/homebrew/bin/' + exeName, '/usr/local/bin/' + exeName, '/opt/local/bin/' + exeName, '/usr/bin/' + exeName, '/snap/bin/' + exeName);
    if (home !== '') {
        candidates.push(join(home, '.local', 'bin', exeName), join(home, 'llama.cpp', 'build', 'bin', exeName), join(home, '.llama', 'bin', exeName), join(home, 'scoop', 'shims', exeName), join(home, 'AppData', 'Local', 'Microsoft', 'WinGet', 'Links', exeName));
    }
    if (platform === 'win32') {
        candidates.push(join('C:\\', 'Program Files', 'llama.cpp', exeName), join('C:\\', 'ProgramData', 'chocolatey', 'bin', exeName));
    }
    for (const candidate of candidates) {
        if (exists(candidate))
            return candidate;
    }
    const pathEnv = deps.pathEnv !== undefined ? deps.pathEnv : (env.PATH ?? '');
    const sep = platform === 'win32' ? ';' : ':';
    for (const rawDir of pathEnv.split(sep)) {
        const dir = rawDir.trim();
        if (dir === '')
            continue;
        const candidate = join(dir, exeName);
        if (exists(candidate))
            return candidate;
    }
    return null;
}
                                     
                                                                                            
                
                      
 
                                     
                              
                 
                    
                          
                          
                                              
                                     
 
                                                         
                       
                  
                                        
                  
 
function findInPath(env                   , platform                 , name        )                {
    const pathEnv = env.PATH ?? '';
    const sep = platform === 'win32' ? ';' : ':';
    for (const rawDir of pathEnv.split(sep)) {
        const dir = rawDir.trim();
        if (dir === '')
            continue;
        const candidate = join(dir, name);
        try {
            if (existsSync(candidate))
                return candidate;
        }
        catch (error) { noteFsError(error, "source/memory-local/src/platform.ts"); }
    }
    return null;
}
export function detectRuntimeEnvironment(deps                 = {})                     {
    const env = deps.env ?? process.env;
    const readFile = deps.readFile ?? ((path        ) => readFileSync(path, 'utf8'));
    const platform = deps.platform ?? osPlatform();
    const arch = deps.arch ?? osArch();
    const info = detectPlatform({ env, platform, arch, exists: deps.exists, readFile });
    const exists = deps.exists ?? existsSync;
    let distro                = null;
    if (platform === 'linux') {
        try {
            const text = readFile('/etc/os-release');
            const match = /^ID=(?:"([^"]+)"|'([^']+)'|([^\s]+))/mu.exec(text);
            const id = match === null ? '' : (match[1] ?? match[2] ?? match[3] ?? '').trim().toLowerCase();
            if (id !== '')
                distro = id;
        }
        catch (error) { noteFsError(error, "source/memory-local/src/platform.ts"); }
    }
    const home = (deps.home ?? env.HOME ?? env.USERPROFILE ?? '').trim();
    const candidates         
                                         
                        
                          
       = [];
    if (info.termux && info.prefix !== null) {
        candidates.push({ kind: 'pkg', paths: [join(info.prefix, 'bin', 'pkg')], install: ['install', '-y', 'llama-cpp'] });
    }
    if (platform === 'linux') {
        candidates.push({ kind: 'apt', paths: ['/usr/bin/apt-get', '/bin/apt-get', '/usr/local/bin/apt-get'], install: ['install', '-y', 'llama.cpp'] }, { kind: 'apk', paths: ['/sbin/apk', '/usr/sbin/apk', '/usr/bin/apk'], install: ['add', 'llama.cpp'] }, { kind: 'dnf', paths: ['/usr/bin/dnf', '/usr/bin/dnf5'], install: ['install', '-y', 'llama-cpp'] }, { kind: 'pacman', paths: ['/usr/bin/pacman'], install: ['-S', '--noconfirm', 'llama.cpp'] }, { kind: 'zypper', paths: ['/usr/bin/zypper'], install: ['install', '-y', 'llama.cpp'] });
    }
    if (platform === 'darwin') {
        candidates.push({ kind: 'brew', paths: ['/opt/homebrew/bin/brew', '/usr/local/bin/brew', join(home, 'homebrew', 'bin', 'brew')], install: ['install', 'llama.cpp'] });
    }
    if (platform === 'win32') {
        candidates.push({ kind: 'winget', paths: ['C:\\Users\\Public\\winget.exe', join(home, 'AppData', 'Local', 'Microsoft', 'WindowsApps', 'winget.exe')], install: ['install', 'llama.cpp'] }, { kind: 'choco', paths: ['C:\\ProgramData\\chocolatey\\bin\\choco.exe'], install: ['install', 'llama-cpp', '-y'] });
    }
    let packageManager                            = null;
    for (const candidate of candidates) {
        const bin = candidate.paths.find((path) => { try {
            return exists(path);
        }
        catch {
            return false;
        } })
            ?? findInPath(env, platform, candidate.kind === 'choco' ? 'choco' : candidate.kind);
        if (bin !== null && bin !== undefined) {
            packageManager = { kind: candidate.kind, bin, install: candidate.install };
            break;
        }
    }
    return {
        platform,
        arch,
        termux: info.termux,
        prefix: info.prefix,
        distro,
        packageManager,
        systemLlamaServer: findSystemLlamaServer({ env, prefix: info.prefix, platform, exists }),
    };
}
export function glibcLoaderFor(info              , interp        )                {
    if (info.glibcLibDir === null || info.glibcLoader === null)
        return null;
    const byName = join(info.glibcLibDir, basename(interp));
    if (existsSync(byName))
        return byName;
    return info.glibcLoader;
}


//# sourceURL=source/memory-local/src/platform.ts