import { closeSync, openSync, rmSync, statSync } from 'node:fs';
import { noteError } from './errors.js';
function sleepMs(ms        )       {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
export function withFileLock   (lockPath        , fn         , options                                           = {})    {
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
            const code = (error                         ).code;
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


//# sourceURL=source/memory-local/src/file-lock.ts