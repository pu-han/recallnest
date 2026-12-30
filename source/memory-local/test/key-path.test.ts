import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadOrCreateKey } from '../src/security.ts';
test('密钥路径可外置（DSH_MEMORY_KEY_FILE / keyFile），默认不再散落在数据目录', () => {
    const dir = mkdtempSync(join(tmpdir(), 'key-path-'));
    const external = join(dir, 'outside.key');
    try {
        const key = loadOrCreateKey(dir, external);
        assert.ok(key && key.length === 32);
        assert.equal(existsSync(external), true);
        assert.equal(existsSync(join(dir, 'store.key')), false);
        const same = loadOrCreateKey(dir, external);
        assert.deepEqual(same, key);
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
