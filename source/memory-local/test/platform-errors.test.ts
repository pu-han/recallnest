import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPlatform } from '../src/platform.ts';
import { errorStats, resetErrorStats } from '../src/errors.ts';
test('Android 上缺少 cgroup 文件不算错误', () => {
    resetErrorStats();
    const info = detectPlatform({
        platform: 'android',
        env: {},
        readFile: (path: string) => {
            if (path === '/sys/fs/cgroup/memory.max') {
                const error = new Error('ENOENT') as NodeJS.ErrnoException;
                error.code = 'ENOENT';
                throw error;
            }
            if (path === '/proc/meminfo')
                return 'MemTotal: 8388608 kB\nMemAvailable: 4194304 kB\n';
            const error = new Error('ENOENT') as NodeJS.ErrnoException;
            error.code = 'ENOENT';
            throw error;
        },
    } as never);
    assert.ok(info.totalMemMb > 0);
    assert.equal(errorStats().ops.some((entry) => entry.op.includes('platform.ts')), false, 'ENOENT 不应计入错误');
});
