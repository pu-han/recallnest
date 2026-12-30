import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { acquireInstanceLock, readInstanceLock, releaseInstanceLock } from '../src/instance-lock.ts';
import type { InstanceLockInfo } from '../src/instance-lock.ts';

/** 肯定不存在的 pid（Linux pid 上限远低于此）。 */
const DEAD_PID = 999999999;
const HOUR = 60 * 60 * 1000;

const dirs: string[] = [];
function freshDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-mem-instance-lock-'));
    dirs.push(dir);
    return dir;
}
function lockPath(dir: string): string {
    return join(dir, 'instance.lock.json');
}
function writeLock(dir: string, info: unknown): void {
    writeFileSync(lockPath(dir), JSON.stringify(info), 'utf8');
}
after(() => {
    for (const dir of dirs.splice(0))
        rmSync(dir, { recursive: true, force: true });
});

describe('instance-lock 同数据目录多实例检测', { concurrency: true }, () => {
    test('空目录：获取锁写出 pid/at/host/version，read 能原样读回', () => {
        const dir = freshDir();
        const now = 1_700_000_000_000;
        const result = acquireInstanceLock(dir, { now, host: 'lock-test-host', version: '3.5.0' });
        assert.equal(result.acquired, true);
        assert.equal(result.stale, false);
        assert.equal(result.holder, undefined);
        assert.equal(result.path, lockPath(dir));
        assert.equal(existsSync(result.path), true);

        const onDisk = JSON.parse(readFileSync(result.path, 'utf8')) as InstanceLockInfo;
        assert.equal(onDisk.pid, process.pid);
        assert.equal(onDisk.at, now);
        assert.equal(onDisk.host, 'lock-test-host');
        assert.equal(onDisk.version, '3.5.0');
        assert.deepEqual(readInstanceLock(dir), onDisk);
        assert.deepEqual(readdirSync(dir), ['instance.lock.json'], '获取锁后目录里只应有锁文件');
    });

    test('storeDir 不存在时自动建目录（递归）', () => {
        const dir = join(freshDir(), 'nested', 'memory');
        const result = acquireInstanceLock(dir, { now: 1_700_000_000_000, host: 'h', version: '3.5.0' });
        assert.equal(result.acquired, true);
        assert.equal(result.path, lockPath(dir));
        const info = readInstanceLock(dir);
        assert.equal(info.pid, process.pid);
        assert.equal(info.host, 'h');
    });

    test('host 缺省取 os.hostname()，version 缺省不写入', () => {
        const dir = freshDir();
        const now = 1_700_000_000_000;
        acquireInstanceLock(dir, { now });
        const info = readInstanceLock(dir);
        assert.equal(info.pid, process.pid);
        assert.equal(info.at, now);
        assert.equal(info.host, hostname());
        assert.equal(info.version, undefined);
    });

    test('活 pid 且未过期：第二次获取被拒绝并返回 holder，文件不被改写', () => {
        const dir = freshDir();
        const now = 1_700_000_000_000;
        const first = acquireInstanceLock(dir, { now, host: 'first-host', version: '1.0.0' });
        assert.equal(first.acquired, true);
        const before = readFileSync(lockPath(dir), 'utf8');

        const second = acquireInstanceLock(dir, { now: now + 5000, host: 'second-host', version: '2.0.0' });
        assert.equal(second.acquired, false);
        assert.equal(second.stale, false);
        assert.equal(second.path, lockPath(dir));
        assert.equal(second.holder.pid, process.pid);
        assert.equal(second.holder.at, now);
        assert.equal(second.holder.host, 'first-host');
        assert.equal(second.holder.version, '1.0.0');
        assert.equal(readFileSync(lockPath(dir), 'utf8'), before, '持锁有效时不得改写锁文件');
    });

    test('死 pid：锁未过期也算 stale，原子 takeover 写入新 pid', () => {
        const dir = freshDir();
        const now = 1_700_000_000_000;
        writeLock(dir, { pid: DEAD_PID, at: now, host: 'dead-host', version: '0.9.0' });
        let deadPidAbsent = false;
        try {
            process.kill(DEAD_PID, 0);
        }
        catch (error) {
            deadPidAbsent = (error as NodeJS.ErrnoException).code === 'ESRCH';
        }
        assert.equal(deadPidAbsent, true, `前提：${DEAD_PID} 应不存在`);

        const result = acquireInstanceLock(dir, { now: now + 1, host: 'new-host', version: '3.5.0' });
        assert.equal(result.acquired, true);
        assert.equal(result.stale, true);
        assert.equal(result.path, lockPath(dir));
        assert.equal(result.holder.pid, DEAD_PID);
        assert.equal(result.holder.at, now);
        assert.equal(result.holder.host, 'dead-host');

        const info = readInstanceLock(dir);
        assert.equal(info.pid, process.pid);
        assert.equal(info.at, now + 1);
        assert.equal(info.host, 'new-host');
        assert.equal(info.version, '3.5.0');
        assert.deepEqual(readdirSync(dir), ['instance.lock.json'], 'takeover 后不应留下临时文件');
    });

    test('staleMs 边界：age < staleMs 算持有，age >= staleMs 算 stale', () => {
        const now = 1_700_000_000_000;
        {
            const dir = freshDir();
            acquireInstanceLock(dir, { now, host: 'h', staleMs: 1000 });
            const result = acquireInstanceLock(dir, { now: now + 999, host: 'h2', staleMs: 1000 });
            assert.equal(result.acquired, false);
            assert.equal(result.stale, false);
        }
        {
            const dir = freshDir();
            acquireInstanceLock(dir, { now, host: 'h', staleMs: 1000 });
            const result = acquireInstanceLock(dir, { now: now + 1000, host: 'h2', staleMs: 1000 });
            assert.equal(result.acquired, true);
            assert.equal(result.stale, true);
            assert.equal(result.holder.pid, process.pid);
            assert.equal(result.holder.at, now);
            assert.equal(result.holder.host, 'h');
            assert.equal(readInstanceLock(dir).host, 'h2');
        }
    });

    test('默认 staleMs 为 12 小时', () => {
        const now = 1_700_000_000_000;
        {
            const dir = freshDir();
            acquireInstanceLock(dir, { now, host: 'h' });
            const stillHeld = acquireInstanceLock(dir, { now: now + 12 * HOUR - 1, host: 'h2' });
            assert.equal(stillHeld.acquired, false);
            assert.equal(stillHeld.stale, false);
        }
        {
            const dir = freshDir();
            acquireInstanceLock(dir, { now, host: 'h' });
            const expired = acquireInstanceLock(dir, { now: now + 12 * HOUR, host: 'h2' });
            assert.equal(expired.acquired, true);
            assert.equal(expired.stale, true);
            assert.equal(expired.holder.at, now);
            assert.equal(readInstanceLock(dir).host, 'h2');
        }
    });

    test('损坏或非法内容一律当 stale 接管，不抛异常、不残留临时文件', () => {
        const now = 1_700_000_000_000;
        const cases: Array<[string, string]> = [
            ['空文件', ''],
            ['截断的 JSON', '{"pid": 123'],
            ['JSON 数组', '[]'],
            ['JSON null', 'null'],
            ['pid 是字符串', JSON.stringify({ pid: '123', at: now, host: 'h' })],
            ['at 不是数字', JSON.stringify({ pid: process.pid, at: 'later', host: 'h' })],
            ['pid 不是正整数', JSON.stringify({ pid: 0, at: now, host: 'h' })],
            ['pid 是小数', JSON.stringify({ pid: 1.5, at: now, host: 'h' })],
        ];
        for (const [name, text] of cases) {
            const dir = freshDir();
            writeFileSync(lockPath(dir), text, 'utf8');
            const result = acquireInstanceLock(dir, { now, host: 'after-corrupt', version: '3.5.0' });
            assert.equal(result.acquired, true, `${name}：应接管损坏的锁`);
            assert.equal(result.stale, true, `${name}：应标记 stale`);
            assert.equal(result.holder, undefined, `${name}：没有可用的 holder`);
            const info = readInstanceLock(dir);
            assert.equal(info.pid, process.pid, `${name}：接管后应写入当前 pid`);
            assert.equal(info.at, now, `${name}：接管后应写入当前 at`);
            assert.equal(info.host, 'after-corrupt', `${name}：接管后应写入当前 host`);
            assert.equal(info.version, '3.5.0', `${name}：接管后应写入当前 version`);
            assert.deepEqual(readdirSync(dir), ['instance.lock.json'], `${name}：不应残留临时文件`);
        }
    });

    test('readInstanceLock：无文件/损坏文件都返回 undefined，不抛异常', () => {
        const dir = freshDir();
        assert.equal(readInstanceLock(dir), undefined);
        assert.equal(readInstanceLock(join(dir, 'not-created')), undefined);
        writeFileSync(lockPath(dir), '{broken', 'utf8');
        assert.equal(readInstanceLock(dir), undefined);
    });

    test('opts.pid 会写进锁文件', () => {
        const dir = freshDir();
        const result = acquireInstanceLock(dir, { pid: 424242, now: 1_700_000_000_000, host: 'h', version: '3.5.0' });
        assert.equal(result.acquired, true);
        assert.equal(readInstanceLock(dir).pid, 424242);
    });

    test('release 仅在 pid 匹配时删除锁文件', () => {
        // 默认 pid = 当前进程，匹配则删除
        {
            const dir = freshDir();
            acquireInstanceLock(dir, { now: 1_700_000_000_000, host: 'h' });
            releaseInstanceLock(dir);
            assert.equal(existsSync(lockPath(dir)), false);
            assert.equal(readInstanceLock(dir), undefined);
        }
        // 显式传入不匹配的 pid：不动锁文件
        {
            const dir = freshDir();
            acquireInstanceLock(dir, { now: 1_700_000_000_000, host: 'h' });
            releaseInstanceLock(dir, DEAD_PID);
            assert.equal(existsSync(lockPath(dir)), true);
            assert.equal(readInstanceLock(dir).pid, process.pid);
        }
        // 锁属于别的 pid：默认 release 不删；显式传入锁内 pid 才删
        {
            const dir = freshDir();
            writeLock(dir, { pid: DEAD_PID, at: 1_700_000_000_000, host: 'other-host', version: '0.1.0' });
            releaseInstanceLock(dir);
            assert.equal(existsSync(lockPath(dir)), true, '当前 pid 与锁内 pid 不同，不得删除');
            releaseInstanceLock(dir, DEAD_PID);
            assert.equal(existsSync(lockPath(dir)), false, '显式传入匹配的 pid 才可删除');
        }
        // 损坏的锁无法确认 pid：不删、不抛
        {
            const dir = freshDir();
            writeFileSync(lockPath(dir), '{broken', 'utf8');
            assert.doesNotThrow(() => releaseInstanceLock(dir, 1234));
            assert.equal(existsSync(lockPath(dir)), true);
        }
        // 目录里没有锁：不抛
        {
            const dir = freshDir();
            assert.doesNotThrow(() => releaseInstanceLock(dir));
            assert.equal(existsSync(lockPath(dir)), false);
        }
    });
});

test('存活判定：EPERM 视为存活，不误抢锁', () => {
    const dir = freshDir();
    const now = 1_700_000_000_000;
    writeLock(dir, { pid: 424242, at: now, host: 'perm-host', version: '1.0.0' });
    const originalKill = process.kill;
    process.kill = (() => {
        const error = new Error('operation not permitted') as NodeJS.ErrnoException;
        error.code = 'EPERM';
        throw error;
    }) as typeof process.kill;
    try {
        const result = acquireInstanceLock(dir, { now: now + 1000, host: 'new-host' });
        assert.equal(result.acquired, false);
        assert.equal(result.stale, false);
        assert.equal(result.holder.pid, 424242);
        assert.equal(result.holder.host, 'perm-host');
        assert.equal(readInstanceLock(dir).host, 'perm-host');
    }
    finally {
        process.kill = originalKill;
    }
});

test('损坏的锁文件会 console.warn 并接管', () => {
    const dir = freshDir();
    writeFileSync(lockPath(dir), '{not json', 'utf8');
    const originalWarn = console.warn;
    const warnings: string[] = [];
    console.warn = (...args: unknown[]) => {
        warnings.push(args.map(String).join(' '));
    };
    try {
        const result = acquireInstanceLock(dir, { now: 1_700_000_000_000, host: 'h', version: '3.5.0' });
        assert.equal(result.acquired, true);
        assert.equal(result.stale, true);
    }
    finally {
        console.warn = originalWarn;
    }
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /instance\.lock\.json/);
    assert.match(warnings[0], /stale/);
    assert.equal(readInstanceLock(dir).host, 'h');
});
