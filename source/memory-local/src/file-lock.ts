import { closeSync, openSync, rmSync, statSync } from 'node:fs';
import { noteError } from './errors.ts';
function sleepMs(ms: number): void {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
export function withFileLock<T>(lockPath: string, fn: () => T, options: { timeoutMs?: number; staleMs?: number } = {}): T {
    const timeoutMs = options.timeoutMs ?? 2000;
    const staleMs = options.staleMs ?? 5000;
    const started = Date.now();
    for (;;) {
        try {
            const fd = openSync(lockPath, 'wx');
            closeSync(fd);
            break;
        }
        catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            if (code !== 'EEXIST') {
                noteError('source/memory-local/src/file-lock.ts:acquire', error);
                throw error;
            }
            try {
                const age = Date.now() - statSync(lockPath).mtimeMs;
                if (age > staleMs)
                    rmSync(lockPath, { force: true });
            }
            catch (error) { noteError('source/memory-local/src/file-lock.ts:stale', error); }
            if (Date.now() - started > timeoutMs) {
                const error = new Error(`lock timeout: ${lockPath}`);
                noteError('source/memory-local/src/file-lock.ts:timeout', error);
                throw error;
            }
            sleepMs(5);
        }
    }
    try {
        return fn();
    }
    finally {
        rmSync(lockPath, { force: true });
    }
}
