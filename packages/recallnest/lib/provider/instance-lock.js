import { randomUUID } from 'node:crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { noteError } from './errors.js';

                                   
                
               
                 
                     
 

                                     
                      
                              
                    
                 
 

/** 锁文件名固定放在数据目录下。 */
const LOCK_FILE_NAME = 'instance.lock.json';
/** 默认 12 小时未更新即视为陈旧。 */
const DEFAULT_STALE_MS = 12 * 60 * 60 * 1000;
/** 刚出现的损坏文件可能是别的实例正在独占创建后写入，短暂重读，避免把半截内容当 stale。 */
const PARTIAL_WRITE_WINDOW_MS = 50;
const PARTIAL_WRITE_RETRIES = 10;
const PARTIAL_WRITE_WAIT_MS = 2;
const MAX_ACQUIRE_ATTEMPTS = 20;
const OPS = 'source/memory-local/src/instance-lock.ts';

                   
                          
                                          
                                              

function lockPathFor(storeDir        )         {
    return join(storeDir, LOCK_FILE_NAME);
}

function sleepBriefly(ms        )       {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function parseLockInfo(value         )                               {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
        return undefined;
    const raw = value                           ;
    const { pid, at } = raw;
    if (typeof pid !== 'number' || !Number.isInteger(pid) || pid <= 0)
        return undefined;
    if (typeof at !== 'number' || !Number.isFinite(at))
        return undefined;
    const info                   = {
        pid,
        at,
        host: typeof raw.host === 'string' ? raw.host : '',
    };
    if (typeof raw.version === 'string')
        info.version = raw.version;
    return info;
}

function inspectLockFile(path        )               {
    let text        ;
    try {
        text = readFileSync(path, 'utf8');
    }
    catch (error) {
        if ((error                         ).code === 'ENOENT')
            return { state: 'missing' };
        // 读不了（权限等）也按损坏处理：交给 acquire 走 stale 接管，read 返回 undefined。
        return { state: 'corrupt', reason: error instanceof Error ? error.message : String(error) };
    }
    try {
        const info = parseLockInfo(JSON.parse(text.replace(/^\uFEFF/, '')));
        if (info === undefined)
            return { state: 'corrupt', reason: '字段不合法' };
        return { state: 'ok', info };
    }
    catch (error) {
        return { state: 'corrupt', reason: error instanceof Error ? error.message : String(error) };
    }
}

/** process.kill(pid, 0)：EPERM 说明进程存在但无权发信号，仍算存活。 */
function pidLooksAlive(pid        )          {
    if (!Number.isInteger(pid) || pid <= 0)
        return false;
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (error) {
        return (error                         ).code === 'EPERM';
    }
}

function serializeLock(info                  )         {
    return `${JSON.stringify(info, null, 2)}\n`;
}

function syncFile(fd        )       {
    try {
        fsyncSync(fd);
    }
    catch (error) {
        noteError(`${OPS}:fsync`, error);
    }
}

/** 先写临时文件再 rename，读方永远看不到半截 JSON。 */
function writeLockAtomically(path        , info                  )       {
    const tmp = `${path}.${info.pid}.${randomUUID().slice(0, 8)}.tmp`;
    try {
        const fd = openSync(tmp, 'w', 0o600);
        try {
            writeFileSync(fd, serializeLock(info), 'utf8');
            syncFile(fd);
        }
        finally {
            closeSync(fd);
        }
        renameSync(tmp, path);
    }
    catch (error) {
        try {
            rmSync(tmp, { force: true });
        }
        catch (cleanupError) {
            noteError(`${OPS}:cleanup`, cleanupError);
        }
        throw error;
    }
}

/** 锁文件不存在时用 O_EXCL 独占创建，保证同时起跑的两个实例只有一个拿到锁。 */
function createLockExclusively(path        , info                  )          {
    let fd        ;
    try {
        fd = openSync(path, 'wx', 0o600);
    }
    catch (error) {
        if ((error                         ).code === 'EEXIST')
            return false;
        noteError(`${OPS}:create`, error);
        throw error;
    }
    try {
        writeFileSync(fd, serializeLock(info), 'utf8');
        syncFile(fd);
    }
    catch (error) {
        closeSync(fd);
        try {
            rmSync(path, { force: true });
        }
        catch (cleanupError) {
            noteError(`${OPS}:cleanup`, cleanupError);
        }
        throw error;
    }
    closeSync(fd);
    return true;
}

function recentlyTouched(path        )          {
    try {
        const age = Date.now() - statSync(path).mtimeMs;
        return age >= 0 && age < PARTIAL_WRITE_WINDOW_MS;
    }
    catch {
        return false;
    }
}

function warnCorrupt(path        , reason        )       {
    console.warn(`[dsh-memory-local] 实例锁文件损坏，视为 stale 并接管：${path}（${reason}）`);
}

export function acquireInstanceLock(storeDir        , opts                                                                                    = {})                     {
    const path = lockPathFor(storeDir);
    const now = opts.now ?? Date.now();
    const staleMs = opts.staleMs ?? DEFAULT_STALE_MS;
    const info                   = {
        pid: opts.pid ?? process.pid,
        at: now,
        host: opts.host ?? hostname(),
    };
    if (opts.version !== undefined)
        info.version = opts.version;
    mkdirSync(storeDir, { recursive: true });

    for (let attempt = 0; attempt < MAX_ACQUIRE_ATTEMPTS; attempt += 1) {
        const snapshot = inspectLockFile(path);
        if (snapshot.state === 'missing') {
            if (createLockExclusively(path, info))
                return { acquired: true, stale: false, path };
            continue;
        }
        if (snapshot.state === 'corrupt') {
            if (attempt < PARTIAL_WRITE_RETRIES && recentlyTouched(path)) {
                sleepBriefly(PARTIAL_WRITE_WAIT_MS);
                continue;
            }
            warnCorrupt(path, snapshot.reason);
            writeLockAtomically(path, info);
            return { acquired: true, stale: true, path };
        }
        const holder = snapshot.info;
        const age = now - holder.at;
        if (pidLooksAlive(holder.pid) && age < staleMs)
            return { acquired: false, holder, stale: false, path };
        writeLockAtomically(path, info);
        return { acquired: true, holder, stale: true, path };
    }

    // 极端竞争下的兜底：再判定一次，避免拿着半截状态返回。
    const last = inspectLockFile(path);
    if (last.state === 'ok') {
        const age = now - last.info.at;
        if (pidLooksAlive(last.info.pid) && age < staleMs)
            return { acquired: false, holder: last.info, stale: false, path };
        writeLockAtomically(path, info);
        return { acquired: true, holder: last.info, stale: true, path };
    }
    if (last.state === 'missing') {
        if (createLockExclusively(path, info))
            return { acquired: true, stale: false, path };
    }
    if (last.state === 'corrupt')
        warnCorrupt(path, last.reason);
    writeLockAtomically(path, info);
    return { acquired: true, stale: true, path };
}

export function readInstanceLock(storeDir        )                               {
    const snapshot = inspectLockFile(lockPathFor(storeDir));
    return snapshot.state === 'ok' ? snapshot.info : undefined;
}

export function releaseInstanceLock(storeDir        , pid         )       {
    const path = lockPathFor(storeDir);
    const targetPid = pid ?? process.pid;
    const snapshot = inspectLockFile(path);
    if (snapshot.state !== 'ok' || snapshot.info.pid !== targetPid)
        return;
    try {
        rmSync(path, { force: true });
    }
    catch (error) {
        noteError(`${OPS}:release`, error);
    }
}


//# sourceURL=source/memory-local/src/instance-lock.ts