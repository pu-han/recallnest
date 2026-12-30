import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EmbedServerManager, readElfInterpFromFile, type EmbedServerDeps } from '../src/embed-server.ts';
interface FakeChild {
    pid: number;
    exitCode: number | null;
    once(event: string, cb: (...args: unknown[]) => void): void;
    emit(event: string, ...args: unknown[]): void;
}
interface SpawnRecord {
    exe: string;
    args: string[];
    cwd?: string;
    env?: NodeJS.ProcessEnv;
}
interface MakeDepsOptions {
    healthy: boolean;
    spawnPid?: number;
    portInUse?: boolean;
    platform?: NodeJS.Platform;
    prefix?: string;
    readElfInterp?: (exe: string) => string | null;
    fileExists?: (path: string) => boolean;
    readProcCmdline?: (pid: number) => string | null;
    portOwnerPid?: (host: string, port: number) => number | null;
    sleep?: (ms: number) => Promise<void>;
    probe?: () => Promise<boolean>;
}
function makeDeps(opts: MakeDepsOptions) {
    const calls = {
        spawn: [] as SpawnRecord[],
        killed: [] as number[],
        killedSignals: [] as Array<'SIGTERM' | 'SIGKILL' | undefined>,
        logs: [] as string[],
        slept: [] as number[],
        portChecks: [] as Array<{
            host: string;
            port: number;
        }>,
        portOwnerChecks: [] as Array<{
            host: string;
            port: number;
        }>,
    };
    const children: FakeChild[] = [];
    const deps: Partial<EmbedServerDeps> = {
        spawn: ((exe: string, args: string[], options: {
            cwd?: string;
            env?: NodeJS.ProcessEnv;
        }) => {
            calls.spawn.push({ exe, args, cwd: options?.cwd, env: options?.env });
            const handlers = new Map<string, Array<(...a: unknown[]) => void>>();
            const child: FakeChild = {
                pid: opts.spawnPid ?? 4242,
                exitCode: null,
                once(event, cb) {
                    const list = handlers.get(event) ?? [];
                    list.push(cb);
                    handlers.set(event, list);
                },
                emit(event, ...rest) {
                    for (const cb of handlers.get(event) ?? [])
                        cb(...rest);
                },
            };
            children.push(child);
            return child;
        }) as unknown as EmbedServerDeps['spawn'],
        probe: opts.probe ?? (async () => opts.healthy),
        kill: (pid: number, signal?: 'SIGTERM' | 'SIGKILL') => { calls.killed.push(pid); calls.killedSignals.push(signal); },
        log: (message: string) => { calls.logs.push(message); },
        sleep: opts.sleep ?? (async (ms: number) => { calls.slept.push(ms); }),
        portInUse: async (host: string, port: number) => {
            calls.portChecks.push({ host, port });
            return opts.portInUse === true;
        },
        readProcCmdline: opts.readProcCmdline ?? (() => 'llama-server --host 127.0.0.1'),
        portOwnerPid: (host: string, port: number) => {
            calls.portOwnerChecks.push({ host, port });
            return opts.portOwnerPid ? opts.portOwnerPid(host, port) : null;
        },
        readElfInterp: opts.readElfInterp ?? (() => null),
        fileExists: opts.fileExists ?? (() => false),
        platform: opts.platform ?? 'linux',
        prefix: opts.prefix ?? '/data/data/com.termux/files/usr',
    };
    return { deps, calls, children };
}
async function flush(): Promise<void> {
    await new Promise<void>((resolve) => setImmediate(resolve));
    await new Promise<void>((resolve) => setImmediate(resolve));
}
function writePidRecord(file: string, record: {
    pid: number;
    port: number | null;
    startedAt?: string;
}): void {
    writeFileSync(file, JSON.stringify({ pid: record.pid, port: record.port, startedAt: record.startedAt ?? '2026-11-22T00:00:00.000Z' }), 'utf8');
}
function readPidRecord(file: string): {
    pid: number;
    port: number | null;
    startedAt: string | null;
} {
    return JSON.parse(readFileSync(file, 'utf8')) as {
        pid: number;
        port: number | null;
        startedAt: string | null;
    };
}
const EXE = 'D:/stack/llamacpp/llama-server.exe';
const MODEL = 'D:/stack/models/bge-m3.gguf';
const TERMUX_PREFIX = '/data/data/com.termux/files/usr';
const TERMUX_LOADER = join(TERMUX_PREFIX, 'glibc', 'lib', 'ld-linux-aarch64.so.1');
const TERMUX_LIB = join(TERMUX_PREFIX, 'glibc', 'lib');
test('disabled by default: no spawn, no probe side effects', async () => {
    const { deps, calls } = makeDeps({ healthy: false });
    const mgr = new EmbedServerManager({ exe: EXE, model: MODEL }, deps);
    assert.equal(await mgr.ensureRunning(), 'disabled');
    assert.equal(calls.spawn.length, 0);
    assert.equal(mgr.isOwned, false);
});
test('spawns the server with the embedding flags, writes a PID file, and stops it on exit', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-server-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        const { deps, calls, children } = makeDeps({ healthy: false, spawnPid: 5150 });
        const mgr = new EmbedServerManager({
            enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile, threads: 4,
        }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(calls.spawn.length, 1);
        const [spawned] = calls.spawn;
        assert.equal(spawned!.exe, EXE);
        assert.equal(spawned!.cwd, dir);
        const args = spawned!.args;
        assert.deepEqual(args.slice(0, 2), ['-m', MODEL]);
        for (const flag of ['--embeddings', '--pooling', 'cls', '--host', '--port', '-t']) {
            assert.ok(args.includes(flag), `missing ${flag} in ${args.join(' ')}`);
        }
        assert.equal(args[args.indexOf('--pooling') + 1], 'cls');
        assert.equal(args[args.indexOf('-t') + 1], '4');
        assert.equal(args[args.indexOf('--port') + 1], '8078');
        assert.equal(args[args.indexOf('-b') + 1], '2048');
        assert.equal(args[args.indexOf('-ub') + 1], '2048');
        const pidFile = `${logFile}.pid`;
        assert.ok(existsSync(pidFile), 'pid file written');
        const recorded = readPidRecord(pidFile);
        assert.equal(recorded.pid, 5150);
        assert.equal(recorded.port, 8078, '端口落盘:非 Linux 靠它校验归属');
        assert.ok(recorded.startedAt, '启动时刻落盘');
        mgr.stop();
        assert.deepEqual(calls.killed, [5150], 'owned child is killed');
        assert.equal(existsSync(pidFile), false, 'pid file cleared on stop');
        assert.equal(children.length, 1);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('子进程秒退：主日志带出日志文件末尾的真实死因', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-crash-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        const { deps, calls, children } = makeDeps({ healthy: false });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        writeFileSync(logFile, 'llama-server: error while loading shared libraries: libllama-common.so.0: cannot open shared object file\n', 'utf8');
        children[0]!.exitCode = 1;
        children[0]!.emit('exit', 1, null);
        const text = calls.logs.join('\n');
        assert.match(text, /进程已退出\(code=1 signal=none/, '退出信息带退出码');
        assert.match(text, /启动失败详情/, '主日志解释了死因');
        assert.match(text, /libllama-common\.so\.0/, '死因来自子进程日志末尾');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('adopts a leftover instance recorded in the PID file and owns it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-adopt-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({ healthy: true });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'adopted-managed');
        assert.equal(mgr.isOwned, true);
        assert.equal(calls.spawn.length, 0, 'no duplicate server started');
        mgr.stop();
        assert.deepEqual(calls.killed, [process.pid], 'adopted instance is stopped with the app');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('leaves a genuinely external instance alone (no PID file)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-external-'));
    try {
        const { deps, calls } = makeDeps({ healthy: true });
        const mgr = new EmbedServerManager({
            enabled: true, exe: EXE, model: MODEL, logFile: join(dir, 'llama-server.log'),
        }, deps);
        assert.equal(await mgr.ensureRunning(), 'external');
        assert.equal(mgr.isOwned, false);
        mgr.stop();
        assert.deepEqual(calls.killed, [], 'external server must survive app exit');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('missing exe/model fails soft instead of throwing', async () => {
    const { deps } = makeDeps({ healthy: false });
    const mgr = new EmbedServerManager({ enabled: true }, deps);
    assert.equal(await mgr.ensureRunning(), 'failed');
});
test('a manual stop can be followed by a manual start (panel buttons)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-restart-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        const { deps, calls } = makeDeps({ healthy: false, spawnPid: 777 });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(mgr.stop(), true, 'stop reports that it killed the child');
        assert.equal(mgr.isOwned, false);
        assert.equal(mgr.stop(), false, 'a second stop is a no-op');
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(mgr.isOwned, true);
        assert.equal(calls.spawn.length, 2, 'restart spawns a new child');
        assert.equal(mgr.stop(), true);
        assert.deepEqual(calls.killed, [777, 777]);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('用户 extraArgs 里自己给了 --batch-size 时不重复传 -b/-ub', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-batch-'));
    try {
        const { deps, calls } = makeDeps({ healthy: false });
        const mgr = new EmbedServerManager({
            enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log'),
            extraArgs: ['--batch-size', '4096'],
        }, deps);
        await mgr.ensureRunning();
        const args = calls.spawn[0]!.args;
        assert.equal(args.filter((a) => a === '--batch-size' || a === '-b').length, 1, 'batch 参数只出现一次');
        assert.equal(args.includes('-ub'), true, 'ubatch 仍取默认');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('spawn error（ENOENT/EACCES）：ready 轮询立刻失败并报出真实原因，不空转超时', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-error-'));
    try {
        const { deps, calls, children } = makeDeps({ healthy: false });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        children[0]!.emit('error', new Error('spawn llama-server EACCES'));
        const started = Date.now();
        const ok = await mgr.waitUntilReady(60000);
        assert.equal(ok, false);
        assert.ok(Date.now() - started < 5000, '不应等到 60s 超时');
        assert.match(calls.logs.join('\n'), /启动失败：spawn llama-server EACCES/);
        assert.equal(mgr.lastError, 'spawn llama-server EACCES');
        assert.equal(mgr.unavailable, true);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('glibc auto：ELF 解释器在本机不存在时改用 Termux glibc loader 启动', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-glibc-'));
    try {
        const { deps, calls } = makeDeps({
            healthy: false,
            readElfInterp: () => '/lib/ld-linux-aarch64.so.1',
            fileExists: (path) => path === TERMUX_LOADER,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(calls.spawn.length, 1);
        const launched = calls.spawn[0]!;
        assert.equal(launched.exe, TERMUX_LOADER, '用 glibc loader 作为 spawn 目标');
        assert.deepEqual(launched.args.slice(0, 3), ['--library-path', TERMUX_LIB, EXE]);
        assert.deepEqual(launched.args.slice(3, 5), ['-m', MODEL], '原始参数原样跟在 exe 后面');
        assert.ok(launched.args.includes('--embeddings'));
        assert.equal(launched.args[launched.args.indexOf('-b') + 1], '2048');
        assert.equal(mgr.launch?.wrapped, true);
        assert.match(calls.logs.join('\n'), /glibc 包装/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('glibc auto：找不到 loader 时给出可读错误，而不是裸 ENOENT（且不 spawn）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-glibc-miss-'));
    try {
        const { deps, calls } = makeDeps({
            healthy: false,
            readElfInterp: () => '/lib/ld-linux-aarch64.so.1',
            fileExists: () => false,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'failed');
        assert.equal(calls.spawn.length, 0, 'loader 缺失时不 spawn（spawn 只会 ENOENT）');
        const text = calls.logs.join('\n');
        assert.match(text, /glibc loader 缺失/);
        assert.match(text, /\/lib\/ld-linux-aarch64\.so\.1/, '错误里带上真实解释器路径');
        assert.match(text, /glibc/, '错误里告诉用户装 glibc');
        assert.match(text, /glibcWrap/, '错误里给出关闭开关');
        assert.match(mgr.lastError ?? '', /glibc loader 缺失/);
        assert.equal(mgr.unavailable, true);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('glibc auto：解释器存在（普通 Linux）时直接启动，不包装', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-glibc-direct-'));
    try {
        const { deps, calls } = makeDeps({
            healthy: false,
            readElfInterp: () => '/lib/ld-linux-aarch64.so.1',
            fileExists: (path) => path === '/lib/ld-linux-aarch64.so.1',
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(calls.spawn[0]!.exe, EXE);
        assert.deepEqual(calls.spawn[0]!.args.slice(0, 2), ['-m', MODEL]);
        assert.equal(mgr.launch?.wrapped, false);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test("glibcWrap='off'：即使解释器缺失也直接启动（用户明确关掉包装）", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-glibc-off-'));
    try {
        const { deps, calls } = makeDeps({
            healthy: false,
            readElfInterp: () => '/lib/ld-linux-aarch64.so.1',
            fileExists: () => false,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log'), glibcWrap: 'off' }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(calls.spawn[0]!.exe, EXE);
        assert.equal(mgr.launch?.wrapped, false);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test("glibcWrap='on'：解释器存在也强制走 Termux glibc loader", async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-glibc-on-'));
    try {
        const { deps, calls } = makeDeps({
            healthy: false,
            readElfInterp: () => '/lib/ld-linux-aarch64.so.1',
            fileExists: (path) => path === '/lib/ld-linux-aarch64.so.1' || path === TERMUX_LOADER,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log'), glibcWrap: 'on' }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(calls.spawn[0]!.exe, TERMUX_LOADER);
        assert.equal(mgr.launch?.wrapped, true);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux：不做 glibc 包装（保持旧行为）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-glibc-win-'));
    try {
        const { deps, calls } = makeDeps({
            healthy: false,
            platform: 'win32',
            readElfInterp: () => '/lib/ld-linux-aarch64.so.1',
            fileExists: () => false,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(calls.spawn[0]!.exe, EXE);
        assert.equal(mgr.launch?.wrapped, false);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('ELF 解析：从 PT_INTERP 读出解释器；非 ELF / 文件不存在返回 null', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-elf-'));
    try {
        const interp = '/lib/ld-linux-aarch64.so.1';
        const interpBuf = Buffer.from(`${interp}\0`, 'utf8');
        const phoff = 64;
        const phentsize = 56;
        const interpOff = phoff + phentsize;
        const elf = Buffer.alloc(interpOff + interpBuf.length);
        elf[0] = 0x7f;
        elf[1] = 0x45;
        elf[2] = 0x4c;
        elf[3] = 0x46;
        elf[4] = 2;
        elf[5] = 1;
        elf[6] = 1;
        elf.writeUInt16LE(2, 16);
        elf.writeUInt16LE(0xb7, 18);
        elf.writeBigUInt64LE(0n, 24);
        elf.writeBigUInt64LE(BigInt(phoff), 32);
        elf.writeUInt16LE(64, 52);
        elf.writeUInt16LE(phentsize, 54);
        elf.writeUInt16LE(1, 56);
        elf.writeUInt32LE(3, phoff);
        elf.writeBigUInt64LE(BigInt(interpOff), phoff + 8);
        elf.writeBigUInt64LE(BigInt(interpBuf.length), phoff + 32);
        elf.writeBigUInt64LE(BigInt(interpBuf.length), phoff + 40);
        interpBuf.copy(elf, interpOff);
        const elfPath = join(dir, 'llama-server');
        writeFileSync(elfPath, elf);
        assert.equal(readElfInterpFromFile(elfPath), interp);
        const textPath = join(dir, 'not-elf.bin');
        writeFileSync(textPath, '#!/bin/sh\necho hi\n', 'utf8');
        assert.equal(readElfInterpFromFile(textPath), null);
        assert.equal(readElfInterpFromFile(join(dir, 'missing')), null);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('端口被占用：不 spawn，返回 failed 并给出 PORT_IN_USE 的可执行建议', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-port-'));
    try {
        const { deps, calls } = makeDeps({ healthy: false, portInUse: true });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'failed');
        assert.equal(calls.spawn.length, 0, '端口被占时不打子进程');
        assert.deepEqual(calls.portChecks, [{ host: '127.0.0.1', port: 8078 }], '探测的是配置的 host:port');
        const text = calls.logs.join('\n');
        assert.match(text, /PORT_IN_USE/);
        assert.match(text, /retrieval\.vector\.spawn\.port/, '日志给出改端口的建议');
        assert.match(mgr.lastError ?? '', /PORT_IN_USE/);
        assert.equal(mgr.unavailable, true);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('自愈：按 1s/5s/30s 退避最多重拉 3 次，耗尽后暴露 lastError/restarts', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-heal-'));
    try {
        const { deps, calls, children } = makeDeps({ healthy: false });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(children.length, 1);
        assert.equal(mgr.restarts, 0);
        children[0]!.emit('exit', 1, null);
        await flush();
        assert.equal(children.length, 2, '第 1 次自愈重拉');
        assert.equal(mgr.restarts, 1);
        children[1]!.emit('exit', 1, null);
        await flush();
        assert.equal(children.length, 3, '第 2 次自愈重拉');
        assert.equal(mgr.restarts, 2);
        children[2]!.emit('exit', 1, null);
        await flush();
        assert.equal(children.length, 4, '第 3 次自愈重拉');
        assert.equal(mgr.restarts, 3);
        assert.deepEqual(calls.slept, [1000, 5000, 30000], '退避序列 1s/5s/30s');
        children[3]!.emit('exit', 1, null);
        await flush();
        assert.equal(children.length, 4, '超过 3 次后不再重拉');
        assert.equal(mgr.restarts, 3);
        assert.equal(mgr.unavailable, true);
        assert.match(mgr.lastError ?? '', /连续异常退出.*已重试 3 次/);
        assert.match(calls.logs.join('\n'), /自愈失败/);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(children.length, 5);
        assert.equal(mgr.restarts, 0);
        assert.equal(mgr.lastError, null);
        assert.equal(mgr.unavailable, false);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('自愈重拉期间 ready 轮询不会提前返回「外部实例已就绪」', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-heal-ready-'));
    try {
        let healthy = false;
        const shortSleep = (ms: number): Promise<void> => new Promise<void>((resolve) => { setTimeout(resolve, Math.min(ms, 2)); });
        const { deps, children } = makeDeps({ healthy: false, probe: async () => healthy, sleep: shortSleep });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        children[0]!.emit('exit', 1, null);
        const ready = mgr.waitUntilReady(10000);
        for (let i = 0; i < 100 && children.length < 2; i += 1)
            await shortSleep(2);
        assert.equal(children.length, 2, '自愈已拉起新子进程');
        healthy = true;
        assert.equal(await ready, true, '重拉成功后轮询应等到健康');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('并发 start 只拉起一个子进程（启动闸门）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-gate-'));
    try {
        const { deps, calls, children } = makeDeps({ healthy: false });
        const gates: Array<() => void> = [];
        deps.portInUse = () => new Promise<boolean>((resolve) => { gates.push(() => resolve(false)); });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        const first = mgr.ensureRunning();
        await flush();
        assert.equal(gates.length, 1, '第一次 start 卡在端口预检');
        assert.equal(await mgr.ensureRunning(), 'failed', '第二次 start 被启动闸门挡下');
        gates[0]!();
        assert.equal(await first, 'spawned');
        assert.equal(children.length, 1, '只 spawn 了一个子进程');
        assert.match(calls.logs.join('\n'), /跳过重复启动/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('stop() 之后退出不再重拉（主动停止不触发自愈）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-heal-stop-'));
    try {
        const { deps, calls, children } = makeDeps({ healthy: false });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(mgr.stop(), true);
        children[0]!.emit('exit', 0, 'SIGTERM');
        await flush();
        assert.equal(children.length, 1, '主动 stop 不重拉');
        assert.equal(mgr.restarts, 0);
        assert.doesNotMatch(calls.logs.join('\n'), /自愈重拉/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('退避等待期间手动 stop()：取消在途重拉，不 spawn', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-heal-cancel-'));
    try {
        const pending: Array<() => void> = [];
        const { deps, calls, children } = makeDeps({
            healthy: false,
            sleep: (ms: number) => {
                calls.slept.push(ms);
                return new Promise<void>((resolve) => { pending.push(resolve); });
            },
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        children[0]!.emit('exit', 1, null);
        await flush();
        assert.equal(mgr.restarts, 1);
        assert.equal(pending.length, 1, '正在 1s 退避等待');
        mgr.stop();
        pending[0]!();
        await flush();
        assert.equal(children.length, 1, '取消后不再重拉');
        assert.match(calls.logs.join('\n'), /取消自愈重拉/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('adopt 前校验 /proc/<pid>/cmdline：PID 已被复用则不接管并清理陈旧 pid 文件', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-pid-reuse-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({ healthy: true, readProcCmdline: () => '/usr/bin/node --test' });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'external', '不接管、也不杀');
        assert.equal(mgr.isOwned, false);
        assert.equal(calls.spawn.length, 0);
        assert.equal(existsSync(`${logFile}.pid`), false, '陈旧 pid 文件被清理');
        assert.match(calls.logs.join('\n'), /PID 复用|不是本机的 llama-server/);
        assert.equal(mgr.stop(), false);
        assert.deepEqual(calls.killed, [], 'PID 复用时不发 kill');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('读不到 /proc/<pid>/cmdline 时保持旧行为（仍按存活接管）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-pid-unknown-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({ healthy: true, readProcCmdline: () => null });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'adopted-managed');
        assert.equal(mgr.isOwned, true);
        mgr.stop();
        assert.deepEqual(calls.killed, [process.pid]);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux 时不做 /proc 校验（保持旧行为）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-pid-win-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({ healthy: true, platform: 'win32', readProcCmdline: () => 'C:/other.exe' });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'adopted-managed');
        mgr.stop();
        assert.deepEqual(calls.killed, [process.pid]);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('stop 前校验 /proc/<pid>/cmdline：PID 被复用则不误杀', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-kill-guard-'));
    try {
        const { deps, calls } = makeDeps({
            healthy: false,
            spawnPid: 6000,
            readProcCmdline: () => '/usr/bin/unrelated-process',
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(mgr.stop(), false, '没有进程被信号');
        assert.deepEqual(calls.killed, [], '不误杀无关进程');
        assert.match(calls.logs.join('\n'), /PID 已复用|不含 llama-server/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('清理孤儿：pid 存活 + cmdline 是 llama-server + 健康检查不通 → SIGTERM 后重新启动', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-orphan-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({ healthy: false });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(calls.killed[0], process.pid, '孤儿被 kill');
        assert.equal(calls.killedSignals[0], 'SIGTERM', '先温柔终止');
        assert.ok(calls.killedSignals.includes('SIGKILL'), 'SIGTERM 无效升级 SIGKILL');
        assert.ok(calls.logs.some((m) => m.includes('清理孤儿')), '要有清理日志');
        assert.equal(calls.spawn.length, 1, '清理后照常启动新实例');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('cmdline 不是 llama-server：isAlive 身份校验直接判否，绝不误杀', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-notorphan-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({ healthy: false, readProcCmdline: () => '/bin/bash -c foo' });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        await mgr.ensureRunning();
        assert.deepEqual(calls.killed, [], '绝不误杀别的进程');
        assert.ok(!calls.logs.some((m) => m.includes('清理孤儿')), '不应尝试清理');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('SIGTERM 无效时升级 SIGKILL', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-orphan-kill-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({ healthy: false });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        await mgr.ensureRunning();
        assert.ok(calls.killedSignals.includes('SIGKILL'), '顽固进程要升级 SIGKILL');
        assert.ok(calls.logs.some((m) => m.includes('升级 SIGKILL')));
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux 旧格式 pid 文件（只有 pid）：退回当前配置端口查归属，查不到仍不杀', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-orphan-win-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({ healthy: false, platform: 'win32' });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        await mgr.ensureRunning();
        assert.deepEqual(calls.killed, [], '归属查不到 → 不杀');
        assert.deepEqual(calls.portOwnerChecks, [{ host: '127.0.0.1', port: 8078 }], '旧格式没有端口 → 退回当前配置端口');
        assert.match(calls.logs.join('\n'), /无法确认.*不清理/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux 旧格式 pid 文件（升级前留下的孤儿）：按配置端口确认归属后回收', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-orphan-legacy-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writeFileSync(`${logFile}.pid`, String(process.pid), 'utf8');
        const { deps, calls } = makeDeps({
            healthy: false,
            platform: 'darwin',
            portOwnerPid: () => process.pid,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.deepEqual(calls.portOwnerChecks[0], { host: '127.0.0.1', port: 8078 });
        assert.equal(calls.killed[0], process.pid);
        assert.ok(calls.killedSignals.includes('SIGKILL'), '旧记录也能走完 SIGTERM → SIGKILL');
        assert.equal(calls.spawn.length, 1, '回收后照常启动');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux 孤儿回收：存活 + 端口归属确认是它 → SIGTERM（必要时 SIGKILL）后重新启动', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-orphan-darwin-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writePidRecord(`${logFile}.pid`, { pid: process.pid, port: 8078 });
        const { deps, calls } = makeDeps({
            healthy: false,
            platform: 'darwin',
            portOwnerPid: () => process.pid,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.deepEqual(calls.portOwnerChecks[0], { host: '127.0.0.1', port: 8078 }, '按 pid 文件里记的端口查归属');
        assert.equal(calls.killed[0], process.pid, '确认归属后才杀');
        assert.equal(calls.killedSignals[0], 'SIGTERM', '先温柔终止');
        assert.ok(calls.killedSignals.includes('SIGKILL'), 'SIGTERM 无效时升级 SIGKILL');
        assert.ok(calls.logs.some((m) => m.includes('清理孤儿')), '要有清理日志');
        assert.equal(calls.spawn.length, 1, '清理后照常启动新实例');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux 归属无法确认（端口探测查不到）：不杀，只把原因记进 lastErrorText', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-orphan-unknown-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writePidRecord(`${logFile}.pid`, { pid: process.pid, port: 8078 });
        const { deps, calls } = makeDeps({
            healthy: false,
            portInUse: true,
            platform: 'win32',
            portOwnerPid: () => null,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'failed');
        assert.deepEqual(calls.killed, [], '归属不明 → 绝不杀,连 SIGTERM 都不发');
        assert.deepEqual(calls.portOwnerChecks, [{ host: '127.0.0.1', port: 8078 }], '按 pid 文件里的端口查了一次归属');
        assert.equal(calls.spawn.length, 0, '端口被占时不 spawn');
        assert.match(mgr.lastError ?? '', /PORT_IN_USE/);
        assert.match(mgr.lastError ?? '', /无法确认/, 'lastErrorText 里带上「不敢杀」的原因');
        assert.match(calls.logs.join('\n'), /不清理（归属无法确认的进程一律不杀）/);
        assert.ok(existsSync(`${logFile}.pid`), '归属不明时保留 pid 文件，下一轮再试');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux 端口归属属于别的 pid：不杀并清理陈旧 pid 文件', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-orphan-foreign-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writePidRecord(`${logFile}.pid`, { pid: process.pid, port: 8078 });
        const { deps, calls } = makeDeps({
            healthy: false,
            portInUse: true,
            platform: 'win32',
            portOwnerPid: () => 9999,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'failed');
        assert.deepEqual(calls.killed, [], '不是我们的进程，绝不杀');
        assert.match(calls.logs.join('\n'), /监听者是 pid=9999/);
        assert.equal(existsSync(`${logFile}.pid`), false, '归属明确不属于它 → 陈旧记录被清理');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux adopt 前按端口校验身份：PID 已被复用则不接管、不发 kill', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-pid-reuse-win-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writePidRecord(`${logFile}.pid`, { pid: process.pid, port: 8078 });
        const { deps, calls } = makeDeps({
            healthy: true,
            platform: 'win32',
            portOwnerPid: () => 9999,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, logFile }, deps);
        assert.equal(await mgr.ensureRunning(), 'external', '不接管、也不杀');
        assert.equal(mgr.isOwned, false);
        assert.equal(calls.spawn.length, 0);
        assert.equal(existsSync(`${logFile}.pid`), false, '陈旧 pid 文件被清理');
        assert.match(calls.logs.join('\n'), /身份校验不通过/);
        assert.equal(mgr.stop(), false);
        assert.deepEqual(calls.killed, [], 'PID 复用时不发 kill');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux 身份确认是本实例：stop 正常杀掉', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-stop-ours-win-'));
    try {
        const { deps, calls } = makeDeps({
            healthy: false,
            spawnPid: 6100,
            platform: 'win32',
            portOwnerPid: () => 6100,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        assert.equal(mgr.stop(), true);
        assert.deepEqual(calls.killed, [6100]);
        assert.deepEqual(calls.portOwnerChecks[0], { host: '127.0.0.1', port: 8078 }, '用 spawn 时记录的端口校验');
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux stop 前按端口校验：PID 被系统复用则不误杀', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-kill-guard-win-'));
    try {
        let owner = 6000;
        const { deps, calls } = makeDeps({
            healthy: false,
            spawnPid: 6000,
            platform: 'darwin',
            portOwnerPid: () => owner,
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile: join(dir, 'log') }, deps);
        assert.equal(await mgr.ensureRunning(), 'spawned');
        owner = 7777;
        assert.equal(mgr.stop(), false, '没有进程被信号');
        assert.deepEqual(calls.killed, [], '不误杀无关进程');
        assert.match(calls.logs.join('\n'), /PID 已复用/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('非 Linux 孤儿清理升级前复核身份：等待期间归属变了就不 SIGKILL', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-embed-orphan-escalate-'));
    const logFile = join(dir, 'llama-server.log');
    try {
        writePidRecord(`${logFile}.pid`, { pid: process.pid, port: 8078 });
        let probes = 0;
        const { deps, calls } = makeDeps({
            healthy: false,
            platform: 'darwin',
            portOwnerPid: () => {
                probes += 1;
                return probes === 1 ? process.pid : 9999;
            },
        });
        const mgr = new EmbedServerManager({ enabled: true, exe: EXE, model: MODEL, cwd: dir, logFile }, deps);
        await mgr.ensureRunning();
        assert.deepEqual(calls.killedSignals, ['SIGTERM'], '只发了 SIGTERM，没有升级 SIGKILL');
        assert.match(calls.logs.join('\n'), /不升级 SIGKILL/);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
