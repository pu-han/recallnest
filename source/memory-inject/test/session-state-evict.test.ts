import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSessionStateStore } from '../src/session-state-store.ts';
test('被 evict 的条目会在落盘后从快照中消失（重启不复活）', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-state-'));
    try {
        const first = createSessionStateStore({ root: dir, sessionId: 's1', debounceMs: 0 });
        first.append([
            { id: 'a', status: 'content_injected', version: 1, at: 1 },
            { id: 'b', status: 'content_injected', version: 1, at: 2 },
        ]);
        first.flush();
        first.evict(['a']);
        first.flush();
        first.dispose();
        const reopened = createSessionStateStore({ root: dir, sessionId: 's1', debounceMs: 0 });
        const snapshot = reopened.load();
        const ids = (snapshot?.entries ?? []).map((entry) => entry.id).sort();
        assert.deepEqual(ids, ['b'], 'evict 必须落盘，重启后不能复活');
        reopened.dispose();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
