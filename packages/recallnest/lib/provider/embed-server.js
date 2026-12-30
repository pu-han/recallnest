import { noteError } from './errors.js';
import { spawn as nodeSpawn, spawnSync,                                      } from 'node:child_process';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import { basename, dirname, join } from 'node:path';
                                               
import { DEFAULT_TERMUX_PREFIX as PLATFORM_TERMUX_PREFIX, isLinuxLike, readElfInterpFromFile } from './platform.js';
                                    
                      
                 
                   
                 
                     
                     
                     
                       
                        
                  
                  
                         
                          
                       
                                                
                              
 
                                                                                                  
                                  
                            
                                                                
                                                                
                                   
                                         
                                          
                                                      
                                                                                   
                                                    
                                                                 
                              
                   
 
const ORPHAN_GRACE_MS = 3000;
const PORT_OWNER_PROBE_TIMEOUT_MS = 1500;
                     
                
                        
                             
 
const DEFAULTS = {
    host: '127.0.0.1',
    port: 8078,
    threads: 6,
    batchSize: 2048,
    ubatchSize: 2048,
    startupTimeoutMs: 60000,
};
const DEFAULT_TERMUX_PREFIX = PLATFORM_TERMUX_PREFIX;
const RESTART_BACKOFF_MS = [1000, 5000, 30000];
const STABLE_RUN_MS = 60000;
const PORT_PROBE_TIMEOUT_MS = 400;
async function defaultProbe(url        , timeoutMs        )                   {
    try {
        const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
        return res.ok;
    }
    catch {
        return false;
    }
}
function defaultKill(pid        , signal                        )       {
    try {
        process.kill(pid, signal ?? 'SIGTERM');
    }
    catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
}
function defaultFileExists(path        )          {
    try {
        return existsSync(path);
    }
    catch {
        return false;
    }
}
function defaultReadProcCmdline(pid        )                {
    try {
        return readFileSync(`/proc/${pid}/cmdline`, 'utf8');
    }
    catch {
        return null;
    }
}
function runPortProbe(command        , args          , timeoutMs        )                {
    try {
        const result = spawnSync(command, args, { timeout: timeoutMs, windowsHide: true, encoding: 'utf8' });
        if (result.error || result.status !== 0)
            return null;
        return typeof result.stdout === 'string' ? result.stdout : null;
    }
    catch {
        return null;
    }
}
function firstPidFromLines(text        )                {
    for (const line of text.split('\n')) {
        const pid = Number.parseInt(line.trim(), 10);
        if (Number.isInteger(pid) && pid > 0)
            return pid;
    }
    return null;
}
function pidListeningOnPortFromNetstat(text        , port        )                {
    for (const line of text.split('\n')) {
        const cols = line.trim().split(/\s+/);
        if (cols.length < 5)
            continue;
        const [proto, local, , state, pidText] = cols;
        if (!/^tcp$/i.test(proto ?? ''))
            continue;
        if (!/^listen(ing)?$/i.test(state ?? ''))
            continue;
        if (!(local ?? '').endsWith(`:${port}`))
            continue;
        const pid = Number.parseInt(pidText ?? '', 10);
        if (Number.isInteger(pid) && pid > 0)
            return pid;
    }
    return null;
}
function defaultPortOwnerPid(_host        , port        )                {
    if (process.platform === 'win32') {
        const out = runPortProbe('netstat', ['-ano', '-p', 'tcp'], PORT_OWNER_PROBE_TIMEOUT_MS);
        return out === null ? null : pidListeningOnPortFromNetstat(out, port);
    }
    const out = runPortProbe('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], PORT_OWNER_PROBE_TIMEOUT_MS);
    return out === null ? null : firstPidFromLines(out);
}
export { readElfInterpFromFile };
function defaultPortInUse(host        , port        , timeoutMs        )                   {
    return new Promise((resolve) => {
        let settled = false;
        const socket = createConnection({ host, port });
        const finish = (inUse         )       => {
            if (settled)
                return;
            settled = true;
            try {
                socket.destroy();
            }
            catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
            resolve(inUse);
        };
        socket.setTimeout(timeoutMs, () => finish(false));
        socket.once('connect', () => finish(true));
        socket.once('error', () => finish(false));
    });
}
export const defaultEmbedServerDeps                  = {
    spawn: nodeSpawn,
    probe: defaultProbe,
    kill: defaultKill,
    log: (message) => console.log(`[dsh-memory-local] ${message}`),
    sleep: (ms) => new Promise((r) => {
        const timer = setTimeout(r, ms);
        if (typeof timer.unref === 'function')
            timer.unref();
    }),
    fileExists: defaultFileExists,
    readElfInterp: readElfInterpFromFile,
    portInUse: defaultPortInUse,
    readProcCmdline: defaultReadProcCmdline,
    portOwnerPid: defaultPortOwnerPid,
    platform: process.platform,
    prefix: process.env.PREFIX || DEFAULT_TERMUX_PREFIX,
};
                                           
                      
                 
                   
                     
 
export class EmbedServerManager {
            cfg                   ;
            deps                 ;
            child                      = null;
            pid                = null;
            owned = false;
            stopping = false;
            adoptedPid                = null;
            pidRecord                   = null;
            lastErrorText                = null;
            restartAttempts = 0;
            restartSeq = 0;
            restartLoopActive = false;
            starting = false;
            lastLaunchPlan                    = null;
    constructor(cfg                    = {}, deps                           = {}) {
        this.cfg = cfg;
        this.deps = { ...defaultEmbedServerDeps, ...deps };
    }
    get baseUrl()         {
        const host = this.cfg.host ?? DEFAULTS.host;
        const port = this.cfg.port ?? DEFAULTS.port;
        return `http://${host}:${port}`;
    }
    get pidFile()                {
        if (this.cfg.pidFile)
            return this.cfg.pidFile;
        if (this.cfg.logFile)
            return `${this.cfg.logFile}.pid`;
        if (this.cfg.cwd)
            return join(this.cfg.cwd, 'llama-server.pid');
        if (this.cfg.exe)
            return join(dirname(this.cfg.exe), 'llama-server.pid');
        return null;
    }
    get isOwned()          {
        return this.owned;
    }
    get lastError()                {
        return this.lastErrorText;
    }
    get restarts()         {
        return this.restartAttempts;
    }
    get unavailable()          {
        return this.lastErrorText !== null;
    }
    get launch()                    {
        return this.lastLaunchPlan === null ? null : { ...this.lastLaunchPlan, args: [...this.lastLaunchPlan.args] };
    }
    info()   
                         
                       
                           
                        
      {
        return {
            enabled: this.cfg.enabled === true,
            owned: this.owned,
            pid: this.pid ?? this.adoptedPid,
            baseUrl: this.baseUrl,
        };
    }
    async healthCheck(timeoutMs = 2000)                   {
        return this.deps.probe(`${this.baseUrl}/health`, timeoutMs);
    }
    async ensureRunning()                            {
        if (!this.cfg.enabled)
            return 'disabled';
        if (!this.cfg.exe || !this.cfg.model) {
            this.deps.log('embed server: spawn.enabled 但缺少 exe/model,跳过自启');
            return 'failed';
        }
        this.stopping = false;
        this.restartSeq += 1;
        this.restartAttempts = 0;
        this.lastErrorText = null;
        try {
            if (await this.deps.probe(`${this.baseUrl}/health`, 1500)) {
                const recorded = this.readPidRecord();
                if (recorded !== null && this.isAlive(recorded.pid, recorded)) {
                    this.adoptedPid = recorded.pid;
                    this.pid = recorded.pid;
                    this.pidRecord = recorded;
                    this.owned = true;
                    this.deps.log(`embed server: 复用上轮实例 pid=${recorded.pid}（${this.baseUrl}）,退出时一并关闭`);
                    return 'adopted-managed';
                }
                if (recorded !== null) {
                    this.deps.log(`embed server: pid 文件里的 ${recorded.pid} 身份校验不通过(PID 复用或已退出),不接管,清理陈旧 pid 文件`);
                    this.removePidFile();
                }
                this.deps.log(`embed server: 复用外部实例(${this.baseUrl}),不接管生命周期`);
                return 'external';
            }
            const orphanNote = await this.cleanupOrphan();
            const state = await this.spawnServer();
            if (state === 'failed' && orphanNote !== null) {
                this.lastErrorText = this.lastErrorText === null ? orphanNote : `${this.lastErrorText}；${orphanNote}`;
            }
            return state;
        }
        catch (error) {
            this.deps.log(`embed server: 启动失败(已忽略): ${(error         )?.message ?? String(error)}`);
            return 'failed';
        }
    }
            async cleanupOrphan()                         {
        const record = this.readPidRecord();
        if (record === null)
            return null;
        const pid = record.pid;
        if (!this.isProcessAlive(pid)) {
            this.removePidFile();
            return null;
        }
        if (this.owned && this.pid === pid)
            return null;
        if (isLinuxLike(this.deps.platform)) {
            const cmdline = this.readCmdlineSafe(pid);
            if (cmdline === null || !cmdline.includes('llama-server')) {
                this.deps.log(`embed server: pid=${pid} 存活但不是 llama-server（PID 复用），跳过清理`);
                this.removePidFile();
                return null;
            }
        }
        else {
            const owner = this.portOwnerOf(record);
            const probePort = record.port ?? (this.cfg.port ?? DEFAULTS.port);
            const portLabel = record.port === null
                ? `端口 ${probePort}(旧格式 pid 文件,按当前配置端口校验)`
                : `端口 ${probePort}`;
            if (owner !== pid) {
                const note = owner === null
                    ? `上一轮实例 pid=${pid} 仍存活,但无法确认它占用${portLabel},不清理（归属无法确认的进程一律不杀）`
                    : `上一轮实例 pid=${pid} 仍存活,但${portLabel}的监听者是 pid=${owner}（PID 已复用或已换实例）,不清理`;
                this.deps.log(`embed server: ${note}`);
                if (owner !== null)
                    this.removePidFile();
                return note;
            }
        }
        this.deps.log(`embed server: 清理孤儿 llama-server pid=${pid}（上轮被强杀后残留,健康检查不通）`);
        try {
            this.deps.kill(pid, 'SIGTERM');
        }
        catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
        for (let waited = 0; waited < ORPHAN_GRACE_MS / 200; waited += 1) {
            await this.deps.sleep(200);
            if (!this.isProcessAlive(pid))
                break;
        }
        if (this.isProcessAlive(pid)) {
            if (this.pidIdentity(pid, record) === 'ours') {
                this.deps.log(`embed server: pid=${pid} 未响应 SIGTERM，升级 SIGKILL`);
                try {
                    this.deps.kill(pid, 'SIGKILL');
                }
                catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
            }
            else {
                this.deps.log(`embed server: pid=${pid} 的身份已无法确认为本实例，不升级 SIGKILL`);
            }
        }
        this.removePidFile();
        return null;
    }
    async waitUntilReady(timeoutMs         )                   {
        if (this.lastErrorText !== null) {
            this.deps.log(`embed server: 启动失败：${this.lastErrorText}`);
            return false;
        }
        if (this.stopping)
            return false;
        const healInProgress = ()          => this.restartLoopActive || this.restartAttempts > 0;
        if (!this.owned && !this.child && !healInProgress())
            return true;
        const deadline = Date.now() + (timeoutMs ?? this.cfg.startupTimeoutMs ?? DEFAULTS.startupTimeoutMs);
        while (Date.now() < deadline) {
            if (await this.deps.probe(`${this.baseUrl}/health`, 1500))
                return true;
            if (this.lastErrorText !== null) {
                this.deps.log(`embed server: 启动失败：${this.lastErrorText}`);
                return false;
            }
            if (this.stopping)
                return false;
            const childGone = this.child === null || (this.child !== null && this.child.exitCode !== null);
            if (childGone && !healInProgress())
                return false;
            await this.deps.sleep(500);
        }
        return false;
    }
    stop()          {
        if (this.stopping)
            return false;
        this.restartSeq += 1;
        if (!this.owned)
            return false;
        this.stopping = true;
        this.lastErrorText = null;
        const pid = this.pid ?? this.adoptedPid;
        const record = this.pidRecord;
        let killed = false;
        if (pid !== null) {
            if (this.pidIdentity(pid, record) === 'foreign') {
                this.deps.log(`embed server: pid=${pid} 身份校验不通过（已不是本实例，PID 已复用）,不杀`);
            }
            else {
                this.deps.kill(pid);
                killed = true;
                this.deps.log(`embed server: 已停止 pid=${pid}`);
                const target = pid;
                const targetRecord = record;
                const escalation = setTimeout(() => {
                    try {
                        if (!this.isProcessAlive(target))
                            return;
                        if (this.pidIdentity(target, targetRecord) !== 'ours') {
                            this.deps.log(`embed server: pid=${target} 的身份无法确认为本实例，不升级 SIGKILL`);
                            return;
                        }
                        this.deps.log(`embed server: pid=${target} 未响应 SIGTERM，升级 SIGKILL`);
                        this.deps.kill(target, 'SIGKILL');
                    }
                    catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
                }, ORPHAN_GRACE_MS);
                escalation.unref?.();
            }
        }
        this.child = null;
        this.pid = null;
        this.adoptedPid = null;
        this.pidRecord = null;
        this.owned = false;
        this.removePidFile();
        return killed;
    }
            async spawnServer()                            {
        if (this.starting) {
            this.deps.log('embed server: 已有一次启动流程在进行,跳过重复启动');
            return 'failed';
        }
        this.starting = true;
        try {
            return await this.spawnServerInner();
        }
        finally {
            this.starting = false;
        }
    }
            async spawnServerInner()                            {
        this.lastErrorText = null;
        const host = this.cfg.host ?? DEFAULTS.host;
        const port = this.cfg.port ?? DEFAULTS.port;
        let portBusy = false;
        try {
            portBusy = await this.deps.portInUse(host, port, PORT_PROBE_TIMEOUT_MS);
        }
        catch {
            portBusy = false;
        }
        if (portBusy) {
            this.lastErrorText = `PORT_IN_USE：${host}:${port} 已被占用`;
            this.deps.log(`embed server: PORT_IN_USE —— ${host}:${port} 已被占用,不启动子进程;改 retrieval.vector.spawn.port 或先停掉占用端口的进程`);
            return 'failed';
        }
        const pooling              = this.cfg.pooling ?? 'cls';
        const gpuLayers = this.cfg.gpuLayers ?? 0;
        const extraArgs = this.cfg.extraArgs ?? [];
        const hasBatch = extraArgs.some((a) => a === '-b' || a === '--batch-size');
        const hasUbatch = extraArgs.some((a) => a === '-ub' || a === '--ubatch-size');
        const args = [
            '-m', this.cfg.model          ,
            '--embeddings',
            ...(pooling === 'auto' ? [] : ['--pooling', pooling]),
            '--host', host,
            '--port', String(port),
            '-t', String(this.cfg.threads ?? DEFAULTS.threads),
            ...(gpuLayers > 0 ? ['-ngl', String(gpuLayers)] : []),
            ...(hasBatch ? [] : ['-b', String(this.cfg.batchSize ?? DEFAULTS.batchSize)]),
            ...(hasUbatch ? [] : ['-ub', String(this.cfg.ubatchSize ?? DEFAULTS.ubatchSize)]),
            ...extraArgs,
        ];
        const launch = this.resolveLaunch(args);
        if ('error' in launch) {
            this.lastErrorText = launch.error;
            this.deps.log(`embed server: 启动失败：${launch.error}`);
            return 'failed';
        }
        this.lastLaunchPlan = launch;
        const logFile = this.cfg.logFile;
        if (logFile) {
            try {
                mkdirSync(dirname(logFile), { recursive: true });
            }
            catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
        }
        let out                    = 'ignore';
        if (logFile) {
            try {
                out = openSync(logFile, 'a');
            }
            catch {
                out = 'ignore';
            }
        }
        const stdio                                      = out === 'ignore' ? 'ignore' : ['ignore', out, out];
        const spawnOptions               = {
            cwd: this.cfg.cwd,
            windowsHide: true,
            detached: false,
            stdio,
            ...(launch.wrapped ? { env: this.wrappedEnv() } : {}),
        };
        const child = this.deps.spawn(launch.file, launch.args, spawnOptions);
        if (typeof out === 'number') {
            try {
                closeSync(out);
            }
            catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
        }
        this.child = child;
        this.owned = true;
        this.pid = child.pid ?? null;
        if (this.pid !== null) {
            const record            = { pid: this.pid, port, startedAt: new Date().toISOString() };
            this.pidRecord = record;
            this.writePidFile(record);
        }
        if (logFile) {
            appendLogLine(logFile, `\n=== ${new Date().toISOString()} llama-server 由 DSH 启动 pid=${child.pid ?? '?'}${launch.wrapped ? '（glibc 包装）' : ''} cmd=${launch.file} ${launch.args.join(' ')}`);
        }
        const startedAt = Date.now();
        child.once('exit', (code, signal) => {
            const aliveMs = Date.now() - startedAt;
            this.child = null;
            this.owned = false;
            this.pidRecord = null;
            this.removePidFile();
            if (this.stopping)
                return;
            this.deps.log(`embed server: 进程已退出(code=${code ?? 'null'} signal=${signal ?? 'none'}，存活 ${aliveMs}ms)`);
            if (aliveMs < 15000) {
                const tail = readLogTail(logFile, 12);
                if (tail !== '')
                    this.deps.log(`embed server: 启动失败详情（${logFile} 末尾）：\n${tail}`);
            }
            if (aliveMs > STABLE_RUN_MS)
                this.restartAttempts = 0;
            void this.scheduleRestart(`进程异常退出(code=${code ?? 'null'} signal=${signal ?? 'none'})`).catch(() => { });
        });
        child.once('error', (error) => {
            this.lastErrorText = error.message;
            this.deps.log(`embed server: 进程错误(已忽略): ${error.message}`);
            this.child = null;
            this.owned = false;
            this.pidRecord = null;
            this.removePidFile();
        });
        this.deps.log(`embed server: 已后台启动 pid=${child.pid ?? '?'}（${this.baseUrl}）`);
        return 'spawned';
    }
            async scheduleRestart(exitReason        )                {
        if (this.restartLoopActive)
            return;
        this.restartLoopActive = true;
        const seq = this.restartSeq;
        try {
            while (this.restartAttempts < RESTART_BACKOFF_MS.length) {
                if (this.stopping || seq !== this.restartSeq) {
                    this.deps.log('embed server: 已手动停止,取消自愈重拉');
                    return;
                }
                const delay = RESTART_BACKOFF_MS[this.restartAttempts]          ;
                this.restartAttempts += 1;
                this.deps.log(`embed server: ${exitReason}，${delay}ms 后自愈重拉（第 ${this.restartAttempts}/${RESTART_BACKOFF_MS.length} 次）`);
                await this.deps.sleep(delay);
                if (this.stopping || seq !== this.restartSeq) {
                    this.deps.log('embed server: 已手动停止,取消自愈重拉');
                    return;
                }
                if (this.child !== null) {
                    this.deps.log('embed server: 已有实例在运行,跳过自愈重拉');
                    return;
                }
                const state = await this.spawnServer();
                if (state === 'spawned')
                    return;
            }
            this.markUnavailable(`llama-server 连续异常退出（${exitReason}），已重试 ${RESTART_BACKOFF_MS.length} 次`);
        }
        catch (error) {
            this.markUnavailable(`自愈重拉异常：${error instanceof Error ? error.message : String(error)}`);
        }
        finally {
            this.restartLoopActive = false;
        }
    }
            markUnavailable(reason        )       {
        this.lastErrorText = reason;
        this.deps.log(`embed server: 自愈失败 —— ${reason};后端标记不可用(检索继续走词法降级)`);
    }
            glibcMode()                {
        const raw = this.cfg.glibcWrap;
        if (raw === false)
            return 'off';
        if (raw === true)
            return 'on';
        if (raw === 'off' || raw === 'on' || raw === 'auto')
            return raw;
        return 'auto';
    }
            glibcLibDir()         {
        return join(this.deps.prefix || DEFAULT_TERMUX_PREFIX, 'glibc', 'lib');
    }
            findGlibcLoader(interp        )                {
        const dir = this.glibcLibDir();
        for (const name of [basename(interp), 'ld-linux-aarch64.so.1', 'ld-linux-x86-64.so.2', 'ld-linux.so.2']) {
            const candidate = join(dir, name);
            if (this.deps.fileExists(candidate))
                return candidate;
        }
        return null;
    }
            resolveLaunch(args          )                
                      
      {
        const exe = this.cfg.exe          ;
        const mode = this.glibcMode();
        const direct             = { file: exe, args, wrapped: false };
        if (mode === 'off')
            return direct;
        if (!isLinuxLike(this.deps.platform)) {
            if (mode === 'on')
                this.deps.log(`embed server: glibcWrap='on' 只在 Linux 上生效,本机是 ${this.deps.platform},直接启动`);
            return direct;
        }
        const interp = this.deps.readElfInterp(exe);
        if (interp === null) {
            if (mode === 'on') {
                return { error: `glibcWrap='on' 但读不到 ${exe} 的 ELF PT_INTERP(不是 ELF 或读取失败)` };
            }
            return direct;
        }
        const interpPresent = this.deps.fileExists(interp);
        if (mode === 'auto' && interpPresent)
            return direct;
        const loader = this.findGlibcLoader(interp);
        if (loader === null) {
            const libDir = this.glibcLibDir();
            return {
                error: `glibc loader 缺失：${exe} 的 ELF 解释器 ${interp} 在本机不存在,且 ${libDir} 下找不到可用 loader;`
                    + `请安装 glibc(pkg install glibc),或把 spawn.glibcWrap 设为 'off' 并换成本机可直接执行的 exe`,
            };
        }
        this.deps.log(`embed server: glibc 包装 —— 解释器 ${interp}${interpPresent ? "（glibcWrap='on' 强制）" : ' 在本机不存在'},改用 ${loader} 启动`);
        return { file: loader, args: ['--library-path', dirname(loader), exe, ...args], wrapped: true };
    }
            wrappedEnv()                    {
        const env                    = { ...process.env };
        delete env.LD_PRELOAD;
        delete env.LD_LIBRARY_PATH;
        return env;
    }
            readPidRecord()                   {
        const file = this.pidFile;
        if (!file || !existsSync(file))
            return null;
        try {
            const text = readFileSync(file, 'utf8').trim();
            if (text === '')
                return null;
            if (text.startsWith('{')) {
                const raw = JSON.parse(text)     
                                  
                                   
                                        
                 ;
                const pid = Number(raw.pid);
                if (!Number.isInteger(pid) || pid <= 0)
                    return null;
                const port = Number(raw.port);
                return {
                    pid,
                    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : null,
                    startedAt: typeof raw.startedAt === 'string' && raw.startedAt !== '' ? raw.startedAt : null,
                };
            }
            const pid = Number.parseInt(text, 10);
            return Number.isFinite(pid) && pid > 0 ? { pid, port: null, startedAt: null } : null;
        }
        catch {
            return null;
        }
    }
            writePidFile(record           )       {
        const file = this.pidFile;
        if (!file)
            return;
        const payload = JSON.stringify({ pid: record.pid, port: record.port, startedAt: record.startedAt });
        try {
            writeFileSync(file, payload, 'utf8');
        }
        catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
    }
            removePidFile()       {
        const file = this.pidFile;
        if (!file || !existsSync(file))
            return;
        try {
            rmSync(file, { force: true });
        }
        catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
    }
            isProcessAlive(pid        )          {
        try {
            process.kill(pid, 0);
            return true;
        }
        catch {
            return false;
        }
    }
            readCmdlineSafe(pid        )                {
        try {
            return this.deps.readProcCmdline(pid);
        }
        catch {
            return null;
        }
    }
            portOwnerOf(record                  )                {
        if (record === null)
            return null;
        const probe = this.deps.portOwnerPid;
        if (probe === undefined)
            return null;
        const port = record.port ?? (this.cfg.port ?? DEFAULTS.port);
        try {
            const owner = probe(this.cfg.host ?? DEFAULTS.host, port);
            return typeof owner === 'number' && Number.isInteger(owner) && owner > 0 ? owner : null;
        }
        catch {
            return null;
        }
    }
            isAlive(pid        , record                   = null)          {
        if (!this.isProcessAlive(pid))
            return false;
        return this.pidIdentity(pid, record) !== 'foreign';
    }
            pidIdentity(pid        , record                   = null)                                 {
        if (isLinuxLike(this.deps.platform)) {
            const cmdline = this.readCmdlineSafe(pid);
            if (cmdline === null)
                return 'unknown';
            return cmdline.includes('llama-server') ? 'ours' : 'foreign';
        }
        const owner = this.portOwnerOf(record);
        if (owner === null)
            return 'unknown';
        return owner === pid ? 'ours' : 'foreign';
    }
}
export function appendLogLine(file        , line        )       {
    try {
        appendFileSync(file, `${line}\n`, 'utf8');
    }
    catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
}
function readLogTail(file                    , maxLines        )         {
    if (!file)
        return '';
    let fd                = null;
    try {
        fd = openSync(file, 'r');
        const size = statSync(file).size;
        const start = Math.max(0, size - 16 * 1024);
        const buf = Buffer.alloc(size - start);
        if (buf.length > 0)
            readSync(fd, buf, 0, buf.length, start);
        const lines = buf.toString('utf8')
            .split('\n')
            .map((line) => line.replace(/\s+$/, ''))
            .filter((line) => line !== '');
        return lines.slice(-maxLines).join('\n');
    }
    catch {
        return '';
    }
    finally {
        if (fd !== null) {
            try {
                closeSync(fd);
            }
            catch (error) { noteError("source/memory-local/src/embed-server.ts", error); }
        }
    }
}


//# sourceURL=source/memory-local/src/embed-server.ts