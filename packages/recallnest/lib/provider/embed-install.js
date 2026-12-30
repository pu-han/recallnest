import { noteError } from './errors.js';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, createReadStream, createWriteStream, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
                                                   
import { basename, delimiter, dirname, join, resolve, sep } from 'node:path';
import { gunzipSync, inflateRawSync } from 'node:zlib';
                                                   
import { assetPlatform, detectPlatform, glibcLoaderFor, isLinuxLike, readElfInterpFromFile } from './platform.js';
export const MODEL_FILE_NAME = 'bge-m3-Q4_K_M.gguf';
export const RUNTIME_DIR_NAME = 'llamacpp';
export const MODELS_DIR_NAME = 'models';
export const LOG_FILE_NAME = 'llama-server.log';
const RELEASES_API = 'https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=20';
const USER_AGENT = 'dsh-memory-local-installer';
const TOKEN_ENV_VARS = ['GITHUB_TOKEN', 'GH_TOKEN']         ;
const RELEASES_CACHE_FILE = '.releases-cache.json';
const RELEASES_CACHE_TTL_MS = 15 * 60000;
export const MODEL_SOURCES                    = [
    'https://hf-mirror.com/gpustack/bge-m3-GGUF/resolve/main/bge-m3-Q4_K_M.gguf',
    'https://modelscope.cn/models/gpustack/bge-m3-GGUF/resolve/master/bge-m3-Q4_K_M.gguf',
    'https://huggingface.co/gpustack/bge-m3-GGUF/resolve/main/bge-m3-Q4_K_M.gguf',
];
export const MODEL_SIZE_BYTES = 437778496;
const MODEL_DISK_FACTOR = 1.25;
const RUNTIME_RESERVE_BYTES                                = {
    cpu: 256 * 1024 * 1024,
    metal: 256 * 1024 * 1024,
    vulkan: 384 * 1024 * 1024,
    cuda: 1536 * 1024 * 1024,
};
const EXTRA_DISK_RESERVE_BYTES = 200 * 1024 * 1024;
                               
                 
                
                
                
                  
                    
                     
 
                               
                 
                   
                       
                    
 
                                                                                                                                              
                                  
                        
                    
                          
                              
                         
                               
 
                                   
                 
                             
                                              
                         
                         
                           
                            
                               
                  
                                               
                                                              
                                
                              
                           
                   
                                                                              
 
function systemHasLibrary(name        )          {
    const directories = new Set        ();
    for (const entry of (process.env.LD_LIBRARY_PATH ?? '').split(delimiter)) {
        if (entry !== '')
            directories.add(entry);
    }
    for (const entry of ['/usr/lib/x86_64-linux-gnu', '/usr/lib/aarch64-linux-gnu', '/usr/lib64', '/lib64', '/usr/lib', '/lib'])
        directories.add(entry);
    for (const directory of directories) {
        if (existsSync(join(directory, name)))
            return true;
    }
    for (const command of ['ldconfig', '/sbin/ldconfig', '/usr/sbin/ldconfig']) {
        try {
            const result = spawnSync(command, ['-p'], { encoding: 'utf8', timeout: 3000 });
            if (result.status === 0 && typeof result.stdout === 'string' && result.stdout.includes(name))
                return true;
        }
        catch {
            continue;
        }
    }
    return false;
}
export function runtimeMissingSystemLibs(platform                 , arch        , deps   
                                   
                                           
  = {})           {
    if (platform !== 'linux' || (deps.hostPlatform ?? process.platform) !== 'linux')
        return [];
    if (arch !== 'x64' && arch !== 'arm64')
        return [];
    const has = deps.hasLibrary ?? systemHasLibrary;
    return ['libssl.so.3', 'libcrypto.so.3'].filter((name) => !has(name));
}
                    
                 
                   
                           
                             
                   
 
                    
                 
                 
                 
                  
                     
                 
 
export function installPaths(root        , modelFile         = MODEL_FILE_NAME)               {
    const safeModelFile = typeof modelFile === 'string' ? modelFile.trim() : '';
    if (safeModelFile === '' || safeModelFile !== modelFile || /[\\/]/.test(safeModelFile) || safeModelFile === '.' || safeModelFile === '..') {
        throw new Error(`invalid model file name: ${String(modelFile)}`);
    }
    modelFile = safeModelFile;
    const dir = join(root, RUNTIME_DIR_NAME);
    const exeName = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
    return {
        root,
        dir,
        exe: join(dir, exeName),
        cwd: dir,
        model: join(root, MODELS_DIR_NAME, modelFile),
        logFile: join(root, LOG_FILE_NAME),
    };
}
                                         
                              
                           
 
export function detectInstalled(root        , modelFile         = MODEL_FILE_NAME, options                         = {})                      {
    try {
        const paths = installPaths(root, modelFile);
        if (!isFile(paths.model))
            return null;
        const systemCandidate = options.systemExe ?? null;
        const systemExe = systemCandidate !== null && isFile(systemCandidate) ? systemCandidate : null;
        const asSystem = ()               => ({ ...paths, exe: systemExe          , cwd: dirname(systemExe          ), system: true });
        if (options.preferSystem === true && systemExe !== null)
            return asSystem();
        if (isFile(paths.exe))
            return paths;
        if (systemExe !== null)
            return asSystem();
        return null;
    }
    catch {
        return null;
    }
}
export function runtimeAssetPattern(platform                 , arch        , flavor                = 'cpu')         {
    const key = `${assetPlatform(platform)}-${arch}`;
    const cpu = ()         => {
        switch (key) {
            case 'win32-x64': return /^llama-.*-bin-win-cpu-x64\.zip$/;
            case 'win32-arm64': return /^llama-.*-bin-win-cpu-arm64\.zip$/;
            case 'linux-x64': return /^llama-.*-bin-ubuntu-x64\.(?:zip|tar\.gz)$/;
            case 'linux-arm64': return /^llama-.*-bin-ubuntu-arm64\.(?:zip|tar\.gz)$/;
            case 'darwin-arm64': return /^llama-.*-bin-macos-arm64\.(?:zip|tar\.gz)$/;
            case 'darwin-x64': return /^llama-.*-bin-macos-x64\.(?:zip|tar\.gz)$/;
            default:
                throw new Error(`资产匹配失败：${key}（暂不支持该平台；已支持 win32-x64 / win32-arm64 / linux-x64 / linux-arm64 / darwin-arm64 / darwin-x64）`);
        }
    };
    if (flavor === 'cpu' || flavor === 'metal')
        return cpu();
    if (flavor === 'vulkan') {
        switch (key) {
            case 'win32-x64': return /^llama-.*-bin-win-vulkan-x64\.zip$/;
            case 'win32-arm64': return /^llama-.*-bin-win-vulkan-arm64\.zip$/;
            case 'linux-x64': return /^llama-.*-bin-ubuntu-vulkan-x64\.tar\.gz$/;
            case 'linux-arm64': return /^llama-.*-bin-ubuntu-vulkan-arm64\.tar\.gz$/;
            default: return cpu();
        }
    }
    switch (key) {
        case 'win32-x64': return /^llama-.*-bin-win-cuda-12\.4-x64\.zip$/;
        case 'win32-arm64': return /^llama-.*-bin-win-cuda-13\.4-arm64\.zip$/;
        case 'linux-x64': return /^llama-.*-bin-ubuntu-cuda-12\.8-x64\.tar\.gz$/;
        case 'linux-arm64': return /^llama-.*-bin-ubuntu-cuda-13\.4-arm64\.tar\.gz$/;
        default: return cpu();
    }
}
export function supportsManagedRuntime(platform                 , arch        )          {
    try {
        runtimeAssetPattern(platform, arch);
        return true;
    }
    catch {
        return false;
    }
}
export function runtimeCompanionPattern(platform                 , arch        , flavor               )                {
    if (flavor !== 'cuda')
        return null;
    switch (`${assetPlatform(platform)}-${arch}`) {
        case 'win32-x64': return /^cudart-.*bin-win-cuda-12\.4-x64\.zip$/;
        case 'win32-arm64': return /^cudart-.*bin-win-cuda-13\.4-arm64\.zip$/;
        case 'linux-x64': return /^cudart-.*bin-ubuntu-cuda-12\.8-x64\.tar\.gz$/;
        case 'linux-arm64': return /^cudart-.*bin-ubuntu-cuda-13\.4-arm64\.tar\.gz$/;
        default: return null;
    }
}
                               
                 
                
                   
 
export function pickRuntimeAsset(assets                    , platform                 , arch        , flavor                = 'cpu')                      {
    return matchAsset(assets, runtimeAssetPattern(platform, arch, flavor));
}
export function pickRuntimeCompanion(assets                    , platform                 , arch        , flavor               )                      {
    const pattern = runtimeCompanionPattern(platform, arch, flavor);
    return pattern === null ? null : matchAsset(assets, pattern);
}
function matchAsset(assets                    , pattern        )                      {
    for (const asset of assets) {
        if (typeof asset !== 'object' || asset === null)
            continue;
        const name = (asset     
                           
         ).name;
        const url = (asset     
                                           
         ).browser_download_url;
        const apiUrl = (asset     
                          
         ).url;
        if (typeof name !== 'string' || typeof url !== 'string')
            continue;
        if (pattern.test(name))
            return { name, url, apiUrl: typeof apiUrl === 'string' ? apiUrl : '' };
    }
    return null;
}
function findAssetInReleases(releases                    , pattern        )                      {
    for (const release of releases) {
        if (typeof release !== 'object' || release === null)
            continue;
        const assets = (release     
                             
         ).assets;
        if (!Array.isArray(assets))
            continue;
        const hit = matchAsset(assets, pattern);
        if (hit !== null)
            return hit;
    }
    return null;
}
                          
                
                   
                  
 
export function runtimeDownloadSources(asset              )                   {
    const sources                   = [
        { url: asset.url, accept: '*/*', label: '发行包直链' },
    ];
    const withAccept                 = { url: asset.apiUrl, accept: 'application/octet-stream', label: 'GitHub API 资产端点' };
    if (asset.apiUrl !== '' && asset.apiUrl !== asset.url)
        sources.push(withAccept);
    return sources.filter((source) => source.url !== '');
}
export function extractArchive(archive        , destDir        , options                 = {})         {
    return extractArchiveReport(archive, destDir, options).written;
}
                                 
                                                 
                                                  
 
                                   
                      
                       
                   
                   
                   
                       
 
                                
                    
                            
 
function emptyLinkStats()                   {
    return { symlinked: 0, hardlinked: 0, copied: 0, failed: 0, rounds: 0, failures: [] };
}
export function extractArchiveReport(archive        , destDir        , options                 = {})                {
    if (archive.length >= 4 && archive[0] === 0x50 && archive[1] === 0x4b) {
        return { written: extractZip(archive, destDir), links: emptyLinkStats() };
    }
    if (archive.length >= 2 && archive[0] === 0x1f && archive[1] === 0x8b)
        return extractTarGz(archive, destDir, options);
    throw new Error('不支持的压缩格式：既不是 zip（PK）也不是 gzip（1f 8b）');
}
function findEocd(buf        )         {
    const floor = Math.max(0, buf.length - 65557);
    for (let i = buf.length - 22; i >= floor; i--) {
        if (buf.readUInt32LE(i) === 0x06054b50)
            return i;
    }
    throw new Error('不是有效的 ZIP 文件：找不到中央目录结尾记录');
}
function readZipEntries(buf        )             {
    const eocd = findEocd(buf);
    const count = buf.readUInt16LE(eocd + 10);
    const cdOffset = buf.readUInt32LE(eocd + 16);
    if (count === 0xffff || cdOffset === 0xffffffff) {
        throw new Error('暂不支持 ZIP64 归档');
    }
    const entries             = [];
    let p = cdOffset;
    for (let i = 0; i < count; i++) {
        if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) {
            throw new Error('ZIP 中央目录已损坏（条目签名不匹配或越界）');
        }
        const nameLen = buf.readUInt16LE(p + 28);
        const extraLen = buf.readUInt16LE(p + 30);
        const commentLen = buf.readUInt16LE(p + 32);
        entries.push({
            method: buf.readUInt16LE(p + 10),
            compressedSize: buf.readUInt32LE(p + 20),
            uncompressedSize: buf.readUInt32LE(p + 24),
            offset: buf.readUInt32LE(p + 42),
            name: buf.toString('utf8', p + 46, p + 46 + nameLen),
        });
        p += 46 + nameLen + extraLen + commentLen;
    }
    if (entries.length === 0)
        throw new Error('ZIP 里没有任何条目');
    return entries;
}
const MAX_ZIP_ENTRY_BYTES = 1500 * 1024 * 1024;
const MAX_ZIP_TOTAL_BYTES = 2500 * 1024 * 1024;
function readZipEntryData(buf        , entry          )         {
    const p = entry.offset;
    if (p + 30 > buf.length || buf.readUInt32LE(p) !== 0x04034b50) {
        throw new Error(`ZIP 条目本地头损坏：${entry.name}`);
    }
    const nameLen = buf.readUInt16LE(p + 26);
    const extraLen = buf.readUInt16LE(p + 28);
    const start = p + 30 + nameLen + extraLen;
    const end = start + entry.compressedSize;
    if (end > buf.length)
        throw new Error(`ZIP 条目数据越界：${entry.name}`);
    const raw = buf.subarray(start, end);
    if (entry.method === 0)
        return Buffer.from(raw);
    if (entry.method === 8) {
        const limit = Math.min(entry.uncompressedSize, MAX_ZIP_ENTRY_BYTES) + 1;
        try {
            return inflateRawSync(raw, { maxOutputLength: Math.max(1, limit) });
        }
        catch (error) {
            throw new Error(`解压条目失败：${entry.name}（${describeError(error)}）`);
        }
    }
    throw new Error(`不支持的 ZIP 压缩方式：${entry.method}（仅支持 stored=0 / deflate=8）`);
}
function extractZip(buf        , destDir        )         {
    const entries = readZipEntries(buf);
    for (const entry of entries)
        assertSafeName(entry.name);
    const prefix = commonPrefix(entries.map((entry) => entry.name));
    let written = 0;
    let totalBytes = 0;
    for (const entry of entries) {
        const rel = stripPrefix(entry.name, prefix);
        if (rel === '')
            continue;
        const target = safeTarget(destDir, rel);
        if (rel.endsWith('/'))
            continue;
        const data = readZipEntryData(buf, entry);
        totalBytes += data.length;
        if (totalBytes > MAX_ZIP_TOTAL_BYTES) {
            throw new Error(`解压总量超过上限 ${MAX_ZIP_TOTAL_BYTES} 字节，拒绝继续（疑似解压炸弹或损坏的归档）`);
        }
        if (data.length !== entry.uncompressedSize) {
            throw new Error(`解压校验失败：${entry.name} 声明 ${entry.uncompressedSize} 字节，实际 ${data.length} 字节`);
        }
        writeFile(target, data);
        written++;
    }
    if (written === 0)
        throw new Error('压缩包里没有任何文件');
    return written;
}
                          
                 
                   
                 
                     
 
                     
                    
                         
                     
                   
                        
     
                     
                         
                   
                        
  
function extractTarGz(buf        , destDir        , options                 = {})                {
    let tar        ;
    try {
        tar = gunzipSync(buf);
    }
    catch (error) {
        throw new Error(`gzip 解压失败：${describeError(error)}`);
    }
    const entries = readTarEntries(tar);
    for (const entry of entries)
        assertSafeName(entry.name);
    const prefix = commonPrefix(entries.map((entry) => entry.name));
    let written = 0;
    const links                   = [];
    for (const entry of entries) {
        const rel = stripPrefix(entry.name, prefix);
        if (rel === '')
            continue;
        const target = safeTarget(destDir, rel);
        if (entry.type === '5' || rel.endsWith('/'))
            continue;
        if (entry.type === '2' || entry.type === '1') {
            links.push({ name: rel, target, type: entry.type, linkName: entry.linkName });
            continue;
        }
        if (entry.type !== '0' && entry.type !== '\0')
            continue;
        writeFile(target, entry.data, entry.mode);
        written++;
    }
    const linkStats = createTarLinks(links, destDir, prefix, options);
    written += linkStats.symlinked + linkStats.hardlinked + linkStats.copied;
    if (written === 0)
        throw new Error('压缩包里没有任何文件');
    return { written, links: linkStats };
}
function createTarLinks(links                           , destDir        , prefix        , options                )                   {
    const stats = emptyLinkStats();
    const root = resolve(destDir);
    const symlink = options.symlink ?? symlinkSync;
    const hardlink = options.hardlink ?? linkSync;
    const reject = (reason        )       => {
        stats.failed++;
        stats.failures.push(reason);
    };
    let pending                 = [];
    for (const link of links) {
        const rel = stripPrefix(link.linkName, prefix);
        if (link.type === '2') {
            if (rel === '' || rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) {
                reject(`${link.name} -> ${link.linkName}：链接目标为空或为绝对路径`);
                continue;
            }
            const source = resolve(dirname(link.target), rel.replace(/\\/g, '/'));
            if (source !== root && !source.startsWith(root + sep)) {
                reject(`${link.name} -> ${link.linkName}：链接目标是安装目录之外的路径`);
                continue;
            }
            pending.push({ kind: 'symlink', link, relative: rel, source });
            continue;
        }
        let source                = null;
        let sourceError          = null;
        try {
            source = safeTarget(destDir, rel);
        }
        catch (error) {
            sourceError = error;
        }
        if (source === null) {
            reject(`${link.name} -> ${link.linkName}：硬链接目标非法（${describeError(sourceError)}）`);
            continue;
        }
        pending.push({ kind: 'hardlink', link, source });
    }
    while (pending.length > 0) {
        stats.rounds++;
        const keep                 = [];
        for (const item of pending) {
            try {
                mkdirSync(dirname(item.link.target), { recursive: true });
                rmSync(item.link.target, { force: true });
                if (item.kind === 'symlink') {
                    try {
                        symlink(item.relative, item.link.target);
                        stats.symlinked++;
                        continue;
                    }
                    catch {
                        copyFileSync(item.source, item.link.target);
                        stats.copied++;
                        continue;
                    }
                }
                try {
                    hardlink(item.source, item.link.target);
                    stats.hardlinked++;
                }
                catch {
                    copyFileSync(item.source, item.link.target);
                    stats.copied++;
                }
            }
            catch (error) {
                item.lastError = error;
                keep.push(item);
            }
        }
        if (keep.length === pending.length) {
            for (const item of keep) {
                reject(`${item.link.name} -> ${item.link.linkName}：${describeError(item.lastError)}`);
            }
            break;
        }
        pending = keep;
    }
    return stats;
}
                                   
                 
                   
                   
 
                                   
                
                    
                               
 
const SONAME_LINK = /\.(?:so(?:\.\d+)*|dylib)$/i;
export function verifyRuntimeLinks(dir        )                   {
    const issues                     = [];
    const links           = [];
    const walk = (current        , depth        )       => {
        if (depth > 3)
            return;
        for (const entry of listEntries(current)) {
            const full = join(current, entry.name);
            if (entry.isSymbolicLink()) {
                if (SONAME_LINK.test(entry.name))
                    links.push(full);
                continue;
            }
            if (entry.isDirectory())
                walk(full, depth + 1);
        }
    };
    walk(dir, 0);
    for (const link of links) {
        try {
            statSync(link);
        }
        catch (error) {
            let target = '';
            try {
                target = readlinkSync(link);
            }
            catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
            issues.push({ name: basename(link), target, reason: describeError(error) });
        }
    }
    return { ok: issues.length === 0, checked: links.length, issues };
}
function readTarEntries(tar        )             {
    const entries             = [];
    let offset = 0;
    let longName                = null;
    while (offset + 512 <= tar.length) {
        const header = tar.subarray(offset, offset + 512);
        if (isZeroBlock(header))
            break;
        const size = readOctal(header, 124, 12);
        const mode = readOctal(header, 100, 8);
        const type = String.fromCharCode(header[156] ?? 0);
        const dataStart = offset + 512;
        const dataEnd = dataStart + size;
        if (dataEnd > tar.length)
            throw new Error('tar 归档已损坏（条目数据越界）');
        const namePrefix = readText(header, 345, 155);
        let name = readText(header, 0, 100);
        if (namePrefix !== '')
            name = `${namePrefix}/${name}`;
        if (longName !== null) {
            name = longName;
            longName = null;
        }
        const next = dataStart + pad512(size);
        if (type === 'L') {
            longName = tar.toString('utf8', dataStart, dataEnd).replace(/\0+$/, '');
            offset = next;
            continue;
        }
        if (type === 'x' || type === 'g') {
            offset = next;
            continue;
        }
        entries.push({
            name,
            size,
            type,
            mode,
            linkName: readText(header, 157, 100),
            data: tar.subarray(dataStart, dataEnd),
        });
        offset = next;
    }
    if (entries.length === 0)
        throw new Error('tar 归档里没有任何条目');
    return entries;
}
function isZeroBlock(block        )          {
    for (const byte of block) {
        if (byte !== 0)
            return false;
    }
    return true;
}
function readOctal(buf        , offset        , length        )         {
    const first = buf[offset];
    if (first !== undefined && (first & 0x80) !== 0) {
        let value = first & 0x7f;
        for (let i = 1; i < length; i++)
            value = value * 256 + (buf[offset + i] ?? 0);
        return value;
    }
    const text = buf.toString('latin1', offset, offset + length).replace(/\0/g, ' ').trim();
    const value = Number.parseInt(text, 8);
    return Number.isFinite(value) ? value : 0;
}
function readText(buf        , offset        , length        )         {
    return buf.toString('utf8', offset, offset + length).replace(/\0.*$/, '').trim();
}
function pad512(size        )         {
    return Math.ceil(size / 512) * 512;
}
function commonPrefix(names                   )         {
    const first = names[0];
    if (first === undefined)
        return '';
    const cut = first.indexOf('/');
    if (cut <= 0)
        return '';
    const head = first.slice(0, cut + 1);
    for (const name of names) {
        if (!name.startsWith(head))
            return '';
    }
    return head;
}
function stripPrefix(name        , prefix        )         {
    return prefix !== '' && name.startsWith(prefix) ? name.slice(prefix.length) : name;
}
function assertSafeName(rel        )       {
    const clean = rel.replace(/\\/g, '/');
    if (clean.startsWith('/') || /^[A-Za-z]:/.test(clean)) {
        throw new Error(`压缩包条目使用了绝对路径：${rel}`);
    }
    for (const part of clean.split('/')) {
        if (part === '..')
            throw new Error(`压缩包条目试图跳出安装目录：${rel}`);
    }
}
function safeTarget(destDir        , rel        )         {
    assertSafeName(rel);
    const root = resolve(destDir);
    const target = resolve(root, rel.replace(/\\/g, '/'));
    if (target !== root && !target.startsWith(root + sep)) {
        throw new Error(`压缩包条目试图跳出安装目录：${rel}`);
    }
    return target;
}
function writeFile(target        , data        , mode         )       {
    try {
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, data);
        if (mode !== undefined && process.platform !== 'win32')
            chmodSync(target, mode & 0o777);
    }
    catch (error) {
        throw diskError(`写入 ${target}`, error);
    }
}
function ensureDir(dir        , what        )       {
    try {
        mkdirSync(dir, { recursive: true });
    }
    catch (error) {
        throw diskError(what, error);
    }
}
function isFile(path        )          {
    try {
        return statSync(path).isFile();
    }
    catch {
        return false;
    }
}
function listEntries(dir        )           {
    try {
        return readdirSync(dir, { withFileTypes: true });
    }
    catch {
        return [];
    }
}
function fileSize(path        )         {
    try {
        return statSync(path).size;
    }
    catch {
        return 0;
    }
}
function parseContentLength(header               )                {
    if (header === null)
        return null;
    const value = Number.parseInt(header, 10);
    return Number.isFinite(value) && value >= 0 ? value : null;
}
function isAbortError(error         )          {
    if (typeof error !== 'object' || error === null)
        return false;
    return (error     
                       
     ).name === 'AbortError';
}
function describeError(error         )         {
    if (error instanceof Error)
        return error.message;
    return String(error);
}
function diskError(what        , error         )        {
    const code = (error     
                       
            )?.code;
    const detail = describeError(error);
    if (typeof code === 'string' && ['EACCES', 'EPERM', 'EROFS', 'ENOSPC', 'EBUSY', 'EMFILE', 'ENFILE'].includes(code)) {
        return new Error(`磁盘写入失败（${what}）：${detail}`);
    }
    return error instanceof Error ? error : new Error(`${what}：${detail}`);
}
function formatBytes(bytes        )         {
    if (bytes < 1024)
        return `${bytes} B`;
    const mb = bytes / (1024 * 1024);
    if (mb < 1024)
        return `${mb.toFixed(1)} MB`;
    return `${(mb / 1024).toFixed(2)} GB`;
}
function formatGb(bytes        )         {
    return `${(Math.max(0, bytes) / (1024 * 1024 * 1024)).toFixed(2)}GB`;
}
function modelDiskNeedBytes(paths              , model              )         {
    if (isFile(paths.model))
        return 0;
    const bytes = model.bytes !== undefined && model.bytes > 0 ? model.bytes : MODEL_SIZE_BYTES;
    return Math.ceil(bytes * MODEL_DISK_FACTOR);
}
function runtimeDiskNeedBytes(paths              , flavor               )         {
    return isFile(paths.exe) ? 0 : (RUNTIME_RESERVE_BYTES[flavor] ?? RUNTIME_RESERVE_BYTES.cpu);
}
export function diskNeedBytes(paths              , model              , flavor               )         {
    return modelDiskNeedBytes(paths, model) + runtimeDiskNeedBytes(paths, flavor) + EXTRA_DISK_RESERVE_BYTES;
}
export function freeDiskBytes(dir        )                {
    try {
        const stat = statfsSync(dir);
        const bytes = Number(stat.bavail) * Number(stat.bsize);
        return Number.isFinite(bytes) && bytes > 0 ? bytes : null;
    }
    catch {
        return null;
    }
}
function urlHost(url        )         {
    try {
        return new URL(url).host;
    }
    catch {
        return url;
    }
}
function rateLimitMessage(res          , authenticated         )         {
    const reset = Number.parseInt(res.headers.get('x-ratelimit-reset') ?? '', 10);
    const when = Number.isFinite(reset) && reset > 0 ? `，额度将在 ${formatEpoch(reset)} 恢复` : '';
    if (authenticated) {
        return `GitHub API 限流（已用 token，额度 5000 次/小时）${when}；请等待恢复后重试`;
    }
    const retryAfter = Number.parseInt(res.headers.get('retry-after') ?? '', 10);
    const after = Number.isFinite(retryAfter) && retryAfter > 0 ? `，建议 ${retryAfter} 秒后再试` : '';
    return `GitHub API 限流（未认证请求按出口 IP 每小时 60 次，很可能已被同网络的其他程序用完）${when}${after}；`
        + '解决办法：设置环境变量 GITHUB_TOKEN（或 GH_TOKEN）为任意 GitHub token 后重试，额度升到 5000 次/小时';
}
function formatEpoch(seconds        )         {
    const date = new Date(seconds * 1000);
    if (Number.isNaN(date.getTime()))
        return '稍后';
    const pad = (n        )         => String(n).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
function waitDrain(stream             )                {
    return new Promise((resolve, reject) => {
        const onDrain = ()       => { cleanup(); resolve(); };
        const onError = (error       )       => { cleanup(); reject(error); };
        const cleanup = ()       => {
            stream.off('drain', onDrain);
            stream.off('error', onError);
        };
        stream.once('drain', onDrain);
        stream.once('error', onError);
    });
}
function closeStream(stream             )                {
    return new Promise((resolve, reject) => {
        stream.once('error', reject);
        stream.end(() => resolve());
    });
}
                               
                  
                
                         
 
export function parseContentRange(header               )                      {
    if (header === null)
        return null;
    const match = /^\s*bytes\s+(\d+)-(\d+)\/(\d+|\*)\s*$/i.exec(header);
    if (match === null)
        return null;
    const start = Number.parseInt(match[1] ?? '', 10);
    const end = Number.parseInt(match[2] ?? '', 10);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start)
        return null;
    const total = match[3] === '*' ? null : Number.parseInt(match[3] ?? '', 10);
    if (total !== null && (!Number.isFinite(total) || total < end + 1))
        return null;
    return { start, end, total };
}
                           
                
                  
                        
                                
 
function partMetaFile(part        )         {
    return `${part}.meta`;
}
function readPartMeta(part        )                         {
    try {
        const raw          = JSON.parse(readFileSync(partMetaFile(part), 'utf8'));
        if (typeof raw !== 'object' || raw === null)
            return null;
        const state = raw                            ;
        if (typeof state.url !== 'string' || state.url === '')
            return null;
        if (typeof state.bytes !== 'number' || !Number.isFinite(state.bytes) || state.bytes < 0)
            return null;
        return {
            url: state.url,
            bytes: state.bytes,
            etag: typeof state.etag === 'string' && state.etag !== '' ? state.etag : null,
            lastModified: typeof state.lastModified === 'string' && state.lastModified !== '' ? state.lastModified : null,
        };
    }
    catch {
        return null;
    }
}
function writePartMeta(part        , state                 )       {
    try {
        mkdirSync(dirname(part), { recursive: true });
        writeFileSync(partMetaFile(part), JSON.stringify(state));
    }
    catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
}
function clearPart(part        )       {
    try {
        rmSync(part, { force: true });
    }
    catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
    try {
        rmSync(partMetaFile(part), { force: true });
    }
    catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
}
function resumeHeaders(offset        , state                        )                         {
    const headers                         = { range: `bytes=${offset}-` };
    const validator = state?.etag ?? state?.lastModified ?? null;
    if (validator !== null)
        headers['if-range'] = validator;
    return headers;
}
export async function existingArchiveUsable(path        , expectedSha256         )                   {
    if (fileSize(path) <= 0)
        return false;
    if (expectedSha256 === undefined || expectedSha256 === '')
        return true;
    try {
        return (await sha256File(path)) === expectedSha256;
    }
    catch {
        return false;
    }
}
function sha256File(path        )                  {
    return new Promise((resolve, reject) => {
        const hash = createHash('sha256');
        const stream = createReadStream(path);
        stream.on('data', (chunk) => hash.update(chunk));
        stream.on('error', (error) => reject(diskError(`读取 ${path}`, error)));
        stream.on('end', () => resolve(hash.digest('hex')));
    });
}
export function normalizeSha256(value        )         {
    return value.trim().toLowerCase().replace(/^sha256:/, '').trim();
}
function expectSha256(hash                    )   
                    
  {
    return hash === undefined || hash.trim() === '' ? {} : { sha256: hash };
}
function assetSha256(configured     , name        , main         )                     {
    if (configured === undefined)
        return undefined;
    if (typeof configured === 'string')
        return main ? configured : undefined;
    const hash = configured[name];
    return typeof hash === 'string' && hash.trim() !== '' ? hash : undefined;
}
export const DEFAULT_PROBE_TIMEOUT_MS = 4000;
                                     
                
                           
                            
                    
                 
 
                                                                                                           
                               
                 
                   
                
 
function versionProbeCommands(exe        )                        {
    const direct                      = { file: exe, args: ['--version'], via: '直接执行' };
    if (!isLinuxLike(process.platform))
        return [direct];
    try {
        const interp = readElfInterpFromFile(exe);
        if (interp === null || existsSync(interp))
            return [direct];
        const info = detectPlatform();
        const loader = glibcLoaderFor(info, interp);
        if (loader === null)
            return [direct];
        const args = info.glibcLibDir === null
            ? [exe, '--version']
            : ['--library-path', info.glibcLibDir, exe, '--version'];
        return [{ file: loader, args, via: 'Termux glibc loader 包装' }, direct];
    }
    catch {
        return [direct];
    }
}
function runVersionProbe(command                     , timeoutMs        )                              {
    return new Promise((resolve) => {
        let settled = false;
        let stdout = '';
        let stderr = '';
        let timer                                       = null;
        const finish = (result                    )       => {
            if (settled)
                return;
            settled = true;
            if (timer !== null)
                clearTimeout(timer);
            resolve(result);
        };
        let child                          ;
        try {
            child = spawn(command.file, command.args, {
                windowsHide: true,
                stdio: ['ignore', 'pipe', 'pipe'],
                cwd: dirname(command.file),
            });
        }
        catch (error) {
            finish({ ok: false, status: null, stderr: `无法执行 ${command.file}：${describeError(error)}`, via: command.via });
            return;
        }
        child.stdout?.on('data', (chunk                 ) => { stdout += String(chunk); });
        child.stderr?.on('data', (chunk                 ) => { stderr += String(chunk); });
        timer = setTimeout(() => {
            try {
                child.kill('SIGKILL');
            }
            catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
            finish({
                ok: false,
                status: null,
                stderr: `无法执行 ${command.file}：超过 ${timeoutMs}ms 未返回，已强制结束`,
                via: command.via,
            });
        }, timeoutMs);
        timer.unref?.();
        child.on('error', (error       ) => {
            finish({ ok: false, status: null, stderr: `无法执行 ${command.file}：${describeError(error)}`, via: command.via });
        });
        child.on('close', (code               ) => {
            const status = typeof code === 'number' ? code : null;
            if (status === 0) {
                finish({ ok: true, status: 0, version: versionLine(stdout, stderr), via: command.via });
                return;
            }
            finish({ ok: false, status, stderr: `${stdout}\n${stderr}`.trim(), via: command.via });
        });
    });
}
function versionLine(stdout        , stderr        )                {
    const lines = `${stdout}\n${stderr}`
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line !== '');
    const hit = lines.find((line) => /version/i.test(line)) ?? lines[0];
    if (hit === undefined)
        return null;
    return hit.length > 160 ? `${hit.slice(0, 160)}…` : hit;
}
function stderrTail(text                    , maxLines = 8, maxChars = 800)         {
    if (text === undefined)
        return '';
    const lines = text
        .split(/\r?\n/)
        .map((line) => line.trimEnd())
        .filter((line) => line.trim() !== '');
    const tail = lines.slice(-maxLines).join('\n');
    return tail.length > maxChars ? `…${tail.slice(-maxChars)}` : tail;
}
export async function probeVersionDefault(exe        , timeoutMs         = DEFAULT_PROBE_TIMEOUT_MS)                              {
    const commands = versionProbeCommands(exe);
    let last                     = { ok: false, status: null, stderr: `没有可用的探测方式：${exe}` };
    for (const command of commands) {
        const result = await runVersionProbe(command, timeoutMs);
        if (result.ok)
            return result;
        last = result;
    }
    return last;
}
export class VectorInstaller {
                     opts                  ;
            state                  = {
        phase: 'idle',
        message: '',
        receivedBytes: 0,
        totalBytes: null,
        error: null,
        paths: null,
    };
            running = false;
            cancelled = false;
            generation = 0;
            controller                         = null;
            sink   
                    
                     
                            
             = null;
            releasesCache                            = null;
    constructor(opts                  ) {
        this.opts = opts;
    }
    get progress()                  {
        return { ...this.state };
    }
    start()       {
        if (this.running)
            return;
        const installed = detectInstalled(this.opts.root, this.opts.model?.file ?? MODEL_FILE_NAME, { systemExe: this.opts.systemExe ?? null, preferSystem: this.opts.preferSystem === true });
        if (installed) {
            this.report(this.generation, {
                phase: 'done',
                message: '向量后端已就绪，无需下载',
                error: null,
                receivedBytes: 0,
                totalBytes: null,
                paths: installed,
            });
            return;
        }
        const gen = this.generation;
        this.running = true;
        this.cancelled = false;
        this.controller = new AbortController();
        void this.run(gen)
            .catch((error         ) => {
            if (gen !== this.generation || this.cancelled)
                return;
            this.fail(error);
        })
            .finally(() => {
            if (gen === this.generation) {
                this.running = false;
                this.controller = null;
            }
        });
    }
    cancel()       {
        if (!this.running && this.controller === null)
            return;
        this.generation++;
        this.cancelled = true;
        this.running = false;
        const controller = this.controller;
        this.controller = null;
        controller?.abort();
        this.dropSink();
        this.report(this.generation, {
            phase: 'idle',
            message: '已取消',
            error: null,
            receivedBytes: 0,
            totalBytes: null,
            paths: null,
        });
    }
            async run(gen        )                {
        const root = this.opts.root;
        const platform = this.opts.platform ?? process.platform;
        const arch = this.opts.arch ?? process.arch;
        const model               = this.opts.model ?? {
            file: MODEL_FILE_NAME,
            bytes: MODEL_SIZE_BYTES,
            ...(this.opts.modelSources ? { sources: this.opts.modelSources } : {}),
        };
        const flavor                = this.opts.flavor ?? 'cpu';
        this.releasesCache = null;
        const paths = installPaths(root, model.file);
        try {
            const systemExe = this.opts.systemExe ?? null;
            if (systemExe !== null) {
                await this.installWithSystemRuntime(gen, paths, model, systemExe);
                return;
            }
            const missingLibs = (this.opts.missingSystemLibs ?? runtimeMissingSystemLibs)(platform, arch);
            if (missingLibs.length > 0) {
                throw new Error(`运行库预检失败：当前 Linux 系统缺少 ${missingLibs.join('、')}（托管 llama.cpp 运行时需要）。` +
                    '还没有下载运行时和模型。Ubuntu/Debian 可安装 libssl3；Fedora 可安装 openssl3-libs（OpenSSL 3 兼容库）；' +
                    '也可以改用系统 llama-server 或关闭向量检索后重试');
            }
            this.setPhase(gen, 'preparing', `准备安装目录 ${root}`);
            ensureDir(root, '创建安装根目录');
            ensureDir(paths.dir, '创建运行时目录');
            ensureDir(dirname(paths.model), '创建模型目录');
            const need = diskNeedBytes(paths, model, flavor);
            const free = (this.opts.freeBytes ?? freeDiskBytes)(root);
            this.setPhase(gen, 'preparing', `磁盘预检：需要约 ${formatBytes(need)}，可用 ${free === null ? '未知（跳过预检）' : formatBytes(free)}`);
            if (free !== null && free < need) {
                throw new Error(`磁盘空间不足：安装需要约 ${formatBytes(need)}（模型按体积 ×1.25 预留 + 运行时解压 + 200MB 余量），` +
                    `安装目录 ${root} 所在磁盘只剩 ${formatBytes(free)}，请至少再释放约 ${formatGb(need - free)} 后重试`);
            }
            const asset = await this.resolveRuntimeAsset(gen, platform, arch, flavor);
            const archivePath = join(paths.dir, asset.name);
            const expectedRuntimeSha = expectSha256(assetSha256(this.opts.runtimeSha256, asset.name, true));
            const reuse = await existingArchiveUsable(archivePath, expectedRuntimeSha.sha256);
            if (reuse) {
                this.setPhase(gen, 'downloading-runtime', `已存在 ${asset.name}，跳过下载（校验通过）`, { receivedBytes: 0, totalBytes: null });
            }
            else {
                if (fileSize(archivePath) > 0) {
                    rmSync(archivePath, { force: true });
                    this.report(gen, { message: `已存在的 ${asset.name} 校验不通过，重新下载` });
                }
                this.setPhase(gen, 'downloading-runtime', `正在下载 llama.cpp 运行时 ${asset.name}`);
                const got = await this.downloadFrom(gen, runtimeDownloadSources(asset), archivePath, 'llama.cpp 运行时', 'downloading-runtime', '通道', expectedRuntimeSha);
                this.report(gen, { message: `运行时下载完成（${formatBytes(got.bytes)}，通道：${got.source.label}）` });
            }
            this.setPhase(gen, 'extracting', `正在解压 ${asset.name}`);
            let archive        ;
            try {
                archive = readFileSync(archivePath);
            }
            catch (error) {
                throw diskError(`读取 ${archivePath}`, error);
            }
            let written = 0;
            let failedLinks = 0;
            const linkFailures           = [];
            try {
                const report = extractArchiveReport(archive, paths.dir);
                written += report.written;
                failedLinks += report.links.failed;
                linkFailures.push(...report.links.failures);
            }
            catch (error) {
                try {
                    rmSync(archivePath, { force: true });
                }
                catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
                throw error;
            }
            const companion = await this.resolveRuntimeCompanion(gen, platform, arch, flavor);
            if (companion !== null) {
                const companionPath = join(paths.dir, companion.name);
                if (fileSize(companionPath) === 0) {
                    this.setPhase(gen, 'downloading-runtime', `正在下载 CUDA 运行库 ${companion.name}`);
                    const got = await this.downloadFrom(gen, runtimeDownloadSources(companion), companionPath, 'CUDA 运行库', 'downloading-runtime', '通道', expectSha256(assetSha256(this.opts.runtimeSha256, companion.name, false)));
                    this.report(gen, { message: `CUDA 运行库下载完成（${formatBytes(got.bytes)}，通道：${got.source.label}）` });
                }
                try {
                    const report = extractArchiveReport(readFileSync(companionPath), paths.dir);
                    written += report.written;
                    failedLinks += report.links.failed;
                    linkFailures.push(...report.links.failures);
                }
                catch (error) {
                    try {
                        rmSync(companionPath, { force: true });
                    }
                    catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
                    throw error;
                }
            }
            if (!existsSync(paths.exe)) {
                throw new Error(`解压完成但没找到 ${basename(paths.exe)}：${asset.name} 的目录结构可能变了`);
            }
            if (platform !== 'win32') {
                try {
                    chmodSync(paths.exe, 0o755);
                }
                catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
            }
            const linkCheck = verifyRuntimeLinks(paths.dir);
            if (failedLinks > 0 || !linkCheck.ok) {
                const problems           = [];
                if (failedLinks > 0) {
                    const shown = linkFailures.slice(0, 3).join('；');
                    problems.push(`${failedLinks} 个链接既没建成软链也复制失败（${shown}${linkFailures.length > 3 ? '；…' : ''}）`);
                }
                for (const issue of linkCheck.issues.slice(0, 5)) {
                    problems.push(`链接 ${issue.name} -> ${issue.target === '' ? '?' : issue.target} 无法解析（${issue.reason}）`);
                }
                if (linkCheck.issues.length > 5)
                    problems.push(`还有 ${linkCheck.issues.length - 5} 条链接无法解析`);
                throw new Error(`运行时校验失败：${problems.join('；')}。llama-server 启动会报 cannot open shared object file。` +
                    `若安装目录在不支持符号链接的文件系统（FAT/exFAT、部分 Android 共享存储）上，请把安装目录换到 ext4/f2fs 分区后重试`);
            }
            this.setPhase(gen, 'extracting', `已解压 ${written} 个文件（检查 ${linkCheck.checked} 条链接）`);
            await this.smokeTest(gen, paths);
            if (fileSize(paths.model) > 0) {
                this.setPhase(gen, 'downloading-model', '模型已存在，跳过下载', { receivedBytes: 0, totalBytes: null });
            }
            else {
                this.setPhase(gen, 'downloading-model', `正在下载 ${model.file}${model.bytes !== undefined ? `（约 ${formatBytes(model.bytes)}）` : ''}`);
                const got = await this.downloadModel(gen, paths.model, model);
                this.report(gen, { message: `模型下载完成（已下载 ${formatBytes(got.bytes)}，来源：${got.source.label}）` });
            }
            const installed = detectInstalled(root, model.file);
            if (installed === null)
                throw new Error('安装校验失败：llama-server 或模型文件缺失');
            this.report(gen, {
                phase: 'done',
                message: `安装完成：模型 ${formatBytes(fileSize(installed.model))}，运行时 ${basename(installed.exe)}`,
                error: null,
                receivedBytes: 0,
                totalBytes: null,
                paths: installed,
            });
        }
        catch (error) {
            if (this.cancelled || gen !== this.generation || isAbortError(error)) {
                if (this.sink?.gen === gen)
                    this.dropSink();
                this.setPhase(gen, 'idle', '已取消');
                return;
            }
            throw error;
        }
    }
            async resolveRuntimeAsset(gen        , platform                 , arch        , flavor               )                        {
        const pattern = runtimeAssetPattern(platform, arch, flavor);
        const label = `${platform}-${arch} ${flavor}`;
        this.report(gen, { message: `正在查询 llama.cpp 最新构建（${label}）` });
        const releases = await this.releases(gen);
        const wanted = flavor === 'metal' ? 'cpu' : flavor;
        const hit = findAssetInReleases(releases, pattern);
        if (hit !== null)
            return hit;
        if (wanted !== 'cpu') {
            const fallback = findAssetInReleases(releases, runtimeAssetPattern(platform, arch, 'cpu'));
            if (fallback !== null) {
                this.report(gen, {
                    message: `最近 20 个发行版里没有 ${wanted} 运行时（匹配 ${String(pattern)}），已改用 CPU 运行时；想在 GPU 上跑可以自己装好再把 spawn.exe 指过去`,
                });
                return fallback;
            }
        }
        throw new Error(`资产匹配失败：${label}（最近 20 个发行版里没有匹配 ${String(pattern)} 的包）`);
    }
            async resolveRuntimeCompanion(gen        , platform                 , arch        , flavor               )                               {
        const pattern = runtimeCompanionPattern(platform, arch, flavor);
        if (pattern === null)
            return null;
        const releases = await this.releases(gen);
        const hit = findAssetInReleases(releases, pattern);
        if (hit === null) {
            this.report(gen, { message: `没有找到 CUDA 运行库（匹配 ${String(pattern)}）：llama-server 可能起不来，可改用 Vulkan 或 CPU 运行时` });
        }
        return hit;
    }
            async downloadModel(gen        , dest        , model              )           
                      
                               
       {
        const urls                    = model.sources ?? this.opts.modelSources ?? MODEL_SOURCES;
        const sources = urls.map((url)                 => ({ url, accept: '*/*', label: urlHost(url) }));
        return this.downloadFrom(gen, sources, dest, model.file, 'downloading-model', '源', expectSha256(model.sha256));
    }
            async downloadFrom(gen        , sources                           , dest        , what        , phase              , noun        , expect   
                        
      = {})           
                      
                               
       {
        const failures           = [];
        for (const source of sources) {
            try {
                const bytes = await this.download(gen, source, dest, what, phase, expect);
                return { bytes, source };
            }
            catch (error) {
                if (this.cancelled || isAbortError(error))
                    throw error;
                const reason = describeError(error);
                const host = urlHost(source.url);
                const who = source.label.includes(host) ? source.label : `${source.label}（${host}）`;
                failures.push(`${who}：${reason}`);
                this.report(gen, {
                    message: `${who} 下载失败（${reason}），换下一个${noun}重试`,
                    receivedBytes: 0,
                    totalBytes: null,
                });
            }
        }
        if (failures.length === 0)
            throw new Error(`下载${what}失败：没有配置任何下载${noun}`);
        throw new Error(`下载${what}失败：所有${noun}都失败\n${failures.map((line) => ` - ${line}`).join('\n')}`);
    }
            async download(gen        , source                , dest        , what        , phase              , expect   
                        
      = {})                  {
        const url = source.url;
        const part = `${dest}.part`;
        const previous = readPartMeta(part);
        const sameSource = previous !== null && previous.url === url;
        if (!sameSource)
            clearPart(part);
        let startAt = sameSource ? fileSize(part) : 0;
        let res = await this.request(url, source.accept, startAt > 0 ? resumeHeaders(startAt, previous) : undefined);
        if (res.status === 416 && startAt > 0) {
            clearPart(part);
            startAt = 0;
            this.report(gen, { message: `${what}：续传被拒（HTTP 416），丢弃残片后从头下载`, receivedBytes: 0, totalBytes: null });
            res = await this.request(url, source.accept);
        }
        if (!res.ok) {
            throw new Error(`下载${what}失败：HTTP ${res.status}${res.statusText !== '' ? ` ${res.statusText}` : ''}（${url}）`);
        }
        let total               ;
        let append = false;
        if (res.status === 206) {
            const range = parseContentRange(res.headers.get('content-range'));
            if (range === null) {
                clearPart(part);
                throw new Error(`下载${what}失败：服务器返回 206 却没有可解析的 Content-Range（${urlHost(url)}），无法确认续传位置`);
            }
            if (range.start !== startAt) {
                clearPart(part);
                throw new Error(`下载${what}失败：续传起点不一致（本地已有 ${startAt} 字节，服务器从 ${range.start} 字节开始），` +
                    `已删除残片；请重试（会从 0 重新下载）`);
            }
            const length = parseContentLength(res.headers.get('content-length'));
            total = range.total ?? (length === null ? null : startAt + length);
            append = startAt > 0;
        }
        else {
            total = parseContentLength(res.headers.get('content-length'));
        }
        const contentEncoding = (res.headers.get('content-encoding') ?? '').trim().toLowerCase();
        if (contentEncoding !== '' && contentEncoding !== 'identity') {
            if (startAt > 0) {
                clearPart(part);
                throw new Error(`下载${what}失败：服务器对这份内容启用了 Content-Encoding（${contentEncoding}），` +
                    `无法按字节区间续传，已删除残片；请重试（会从 0 重新下载）`);
            }
            total = null;
        }
        const base = append ? startAt : 0;
        const body = res.body;
        if (body === null)
            throw new Error(`下载${what}失败：响应没有可读的数据流`);
        const reader = body.getReader();
        const stream = createWriteStream(part, { flags: append ? 'a' : 'w' });
        try {
            await new Promise      ((resolve, reject) => {
                const failed = (error       )       => { stream.off('open', opened); reject(error); };
                const opened = ()       => { stream.off('error', failed); resolve(); };
                stream.once('open', opened);
                stream.once('error', failed);
            });
            this.ensureActive(gen);
        }
        catch (error) {
            stream.destroy();
            clearPart(part);
            throw error;
        }
        this.sink = { gen, part, stream };
        writePartMeta(part, {
            url,
            bytes: base,
            etag: res.headers.get('etag'),
            lastModified: res.headers.get('last-modified'),
        });
        const failure   
                                
          = { error: null };
        stream.on('error', (error) => { failure.error = error; });
        let received = 0;
        try {
            for (;;) {
                const chunk = await reader.read();
                if (chunk.done)
                    break;
                const value = chunk.value;
                if (value === undefined || value.byteLength === 0)
                    continue;
                received += value.byteLength;
                if (!stream.write(value))
                    await waitDrain(stream);
                if (failure.error !== null)
                    throw failure.error;
                this.report(gen, { phase, receivedBytes: base + received, totalBytes: total, error: null });
            }
            await closeStream(stream);
            if (failure.error !== null)
                throw failure.error;
        }
        catch (error) {
            try {
                stream.destroy();
            }
            catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
            if (this.sink?.part === part)
                this.sink = null;
            if (failure.error !== null && !isAbortError(error))
                throw diskError(`写入 ${part}`, failure.error);
            throw error;
        }
        const landed = base + received;
        this.ensureActive(gen);
        if (total !== null && landed !== total) {
            clearPart(part);
            throw new Error(`下载${what}不完整：服务器声明 ${total} 字节，实际落地 ${landed} 字节` +
                `（来源 ${urlHost(url)}${append ? `，其中续传 ${formatBytes(startAt)}` : ''}），已删除残片`);
        }
        const expected = expect.sha256 === undefined ? '' : normalizeSha256(expect.sha256);
        if (expected !== '') {
            let actual        ;
            try {
                actual = await sha256File(part);
            }
            catch (error) {
                clearPart(part);
                throw error;
            }
            this.ensureActive(gen);
            if (actual !== expected) {
                clearPart(part);
                throw new Error(`下载${what}校验失败：sha256 不匹配（期望 ${expected}，实际 ${actual}）。` +
                    `文件可能在镜像上被替换/篡改，或续传拼错了内容，已删除残片（来源 ${urlHost(url)}）；请换一个源或稍后重试`);
            }
        }
        try {
            renameSync(part, dest);
        }
        catch (error) {
            if (this.sink?.part === part)
                this.sink = null;
            throw diskError(`重命名 ${dest}`, error);
        }
        try {
            rmSync(partMetaFile(part), { force: true });
        }
        catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
        if (this.sink?.part === part)
            this.sink = null;
        this.report(gen, { phase, receivedBytes: landed, totalBytes: total, error: null });
        return landed;
    }
            async installWithSystemRuntime(gen        , paths              , model              , systemExe        )                {
        ensureDir(paths.root, '创建安装根目录');
        ensureDir(dirname(paths.model), '创建模型目录');
        this.setPhase(gen, 'preparing', `使用系统 llama-server：${systemExe}（跳过运行时下载）`);
        if (model.bytes !== undefined) {
            const need = Math.round(model.bytes * MODEL_DISK_FACTOR) + EXTRA_DISK_RESERVE_BYTES;
            const free = (this.opts.freeBytes ?? freeDiskBytes)(paths.root);
            this.setPhase(gen, 'preparing', `磁盘预检：需要约 ${formatBytes(need)}，可用 ${free === null ? '未知（跳过预检）' : formatBytes(free)}`);
            if (free !== null && free < need) {
                throw new Error(`磁盘空间不足：模型约需 ${formatBytes(need)}，安装目录 ${paths.root} 所在磁盘只剩 ${formatBytes(free)}`);
            }
        }
        if (fileSize(paths.model) > 0) {
            this.setPhase(gen, 'downloading-model', '模型已存在，跳过下载', { receivedBytes: 0, totalBytes: null });
        }
        else {
            this.setPhase(gen, 'downloading-model', `正在下载 ${model.file}${model.bytes !== undefined ? `（约 ${formatBytes(model.bytes)}）` : ''}`);
            const got = await this.downloadModel(gen, paths.model, model);
            this.report(gen, { message: `模型下载完成（已下载 ${formatBytes(got.bytes)}，来源：${got.source.label}）` });
        }
        const systemPaths               = { ...paths, exe: systemExe, cwd: dirname(systemExe), system: true };
        await this.smokeTest(gen, systemPaths);
        const installed = detectInstalled(paths.root, model.file, { systemExe, preferSystem: true });
        if (installed === null)
            throw new Error('安装校验失败：模型文件缺失');
        this.report(gen, {
            phase: 'done',
            message: `安装完成：模型 ${formatBytes(fileSize(installed.model))}，运行时 系统 llama-server（${basename(systemExe)}）`,
            error: null,
            receivedBytes: 0,
            totalBytes: null,
            paths: installed,
        });
    }
            async smokeTest(gen        , paths              )                {
        const probe = this.opts.probeVersion ?? probeVersionDefault;
        this.setPhase(gen, 'verifying', `冒烟测试：${basename(paths.exe)} --version`);
        this.ensureActive(gen);
        let result                           ;
        try {
            result = await probe(paths.exe);
        }
        catch (error) {
            throw new Error(`安装后冒烟测试失败：探测 ${basename(paths.exe)} 时出错（${describeError(error)}）`);
        }
        this.ensureActive(gen);
        if (result === null) {
            this.report(gen, { message: '冒烟测试：已跳过（probeVersion 返回 null）' });
            return;
        }
        if (!result.ok) {
            const tail = stderrTail(result.stderr);
            const how = result.status === null || result.status === undefined ? '无法执行' : `退出码 ${result.status}`;
            const via = result.via === undefined ? '' : `（${result.via}）`;
            const stderrText = result.stderr ?? '';
            const missingLib = /([\w.+-]*\.so(?:\.\d+)*)\s*:\s*cannot open shared object file/.exec(stderrText)?.[1]
                ?? /error while loading shared libraries:\s*([\w.+-]*\.so(?:\.\d+)*)/.exec(stderrText)?.[1];
            const libraryHint = missingLib === undefined
                ? ''
                : missingLib === 'libssl.so.3'
                    ? `\n缺少系统库 ${missingLib}：Ubuntu/Debian 可安装 libssl3，Fedora 可安装 openssl3-libs 后重试。`
                    : `\n缺少系统库 ${missingLib}，请按当前发行版安装对应软件包后重试。`;
            if (paths.system !== true) {
                try {
                    rmSync(paths.exe, { force: true });
                }
                catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
            }
            throw new Error(`安装后冒烟测试失败：${basename(paths.exe)} --version ${how}${via}` +
                (tail === '' ? '' : `\nstderr 尾部：\n${tail}`) + libraryHint +
                `\n运行时可能缺少依赖库、与当前系统不兼容，或解压不完整。已移除 ${basename(paths.exe)}，` +
                `以免下次启动把坏安装当成「已就绪」；压缩包还在，重试会重新解压并再次冒烟`);
        }
        const version = result.version === null || result.version === undefined || result.version === ''
            ? ''
            : `：${result.version}`;
        this.report(gen, { message: `冒烟测试通过${version}` });
    }
            async request(url        , accept        , extraHeaders                         )                    {
        const impl = this.opts.fetchImpl ?? fetch;
        const signal = this.requestSignal();
        const headers                         = { accept, 'user-agent': USER_AGENT };
        if (urlHost(url) === 'api.github.com') {
            const token = this.token();
            if (token !== null)
                headers.authorization = `Bearer ${token}`;
        }
        try {
            return await impl(url, { headers: { ...headers, ...extraHeaders }, signal, redirect: 'follow' });
        }
        catch (error) {
            if (isAbortError(error))
                throw error;
            throw new Error(`网络请求失败（${urlHost(url)}）：${describeError(error)}`);
        }
    }
            token()                {
        if (this.opts.token !== undefined) {
            const explicit = this.opts.token.trim();
            return explicit === '' ? null : explicit;
        }
        for (const name of TOKEN_ENV_VARS) {
            const value = process.env[name]?.trim();
            if (value !== undefined && value !== '')
                return value;
        }
        return null;
    }
            async fetchJson(url        , what        )                   {
        const res = await this.request(url, 'application/vnd.github+json');
        const remaining = res.headers.get('x-ratelimit-remaining');
        const limited = res.status === 429 || (res.status === 403 && (remaining === '0' || res.headers.get('retry-after') !== null));
        if (limited)
            throw new Error(rateLimitMessage(res, this.token() !== null));
        if (!res.ok)
            throw new Error(`${what}失败：HTTP ${res.status}（${url}）`);
        try {
            return await res.json();
        }
        catch (error) {
            throw new Error(`${what}返回的不是合法 JSON：${describeError(error)}`);
        }
    }
            async releases(gen        )                              {
        if (this.releasesCache !== null)
            return this.releasesCache;
        const cachePath = join(installPaths(this.opts.root).dir, RELEASES_CACHE_FILE);
        try {
            const list = await this.fetchJson(RELEASES_API, '查询 llama.cpp 发行版');
            if (!Array.isArray(list))
                throw new Error('llama.cpp 发行版接口返回的数据格式异常');
            this.releasesCache = list;
            this.writeReleasesCache(cachePath, list);
            return list;
        }
        catch (error) {
            const cached = this.readReleasesCache(cachePath);
            if (cached === null)
                throw error;
            this.releasesCache = cached.releases;
            this.report(gen, {
                message: `查询 llama.cpp 发行版失败（${describeError(error)}），改用 ${Math.round((Date.now() - cached.at) / 60000)} 分钟前的缓存结果继续安装`,
            });
            return cached.releases;
        }
    }
            writeReleasesCache(path        , releases                    )       {
        try {
            ensureDir(dirname(path), '创建运行时目录');
            writeFileSync(path, JSON.stringify({ at: Date.now(), releases }));
        }
        catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
    }
            readReleasesCache(path        )   
                   
                                     
             {
        try {
            const raw = JSON.parse(readFileSync(path, 'utf8'))     
                             
                                   
             ;
            if (typeof raw.at !== 'number' || !Array.isArray(raw.releases))
                return null;
            if (raw.releases.length === 0)
                return null;
            if (!Number.isFinite(raw.at) || Date.now() - raw.at > RELEASES_CACHE_TTL_MS)
                return null;
            return { at: raw.at, releases: raw.releases };
        }
        catch {
            return null;
        }
    }
            requestSignal()              {
        const external = this.opts.signal;
        const controller = this.controller;
        if (controller === null)
            return external ?? new AbortController().signal;
        return external === undefined ? controller.signal : AbortSignal.any([controller.signal, external]);
    }
            dropSink()       {
        const sink = this.sink;
        this.sink = null;
        if (sink === null)
            return;
        try {
            sink.stream.destroy();
        }
        catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
        try {
            rmSync(sink.part, { force: true });
        }
        catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
        try {
            rmSync(partMetaFile(sink.part), { force: true });
        }
        catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
    }
            ensureActive(gen        )       {
        if (!this.cancelled && gen === this.generation)
            return;
        const error = new Error('已取消');
        error.name = 'AbortError';
        throw error;
    }
            fail(error         )       {
        this.dropSink();
        const message = describeError(error);
        this.report(this.generation, {
            phase: 'error',
            message,
            error: message,
            totalBytes: null,
            paths: detectInstalled(this.opts.root),
        });
    }
            report(gen        , patch                          )       {
        if (gen !== this.generation)
            return;
        this.state = { ...this.state, ...patch };
        const listener = this.opts.onProgress;
        if (listener === undefined)
            return;
        try {
            listener({ ...this.state });
        }
        catch (error) { noteError("source/memory-local/src/embed-install.ts", error); }
    }
            setPhase(gen        , phase              , message        , extra                           = {})       {
        this.report(gen, { phase, message, error: null, receivedBytes: 0, totalBytes: null, ...extra });
    }
}


//# sourceURL=source/memory-local/src/embed-install.ts