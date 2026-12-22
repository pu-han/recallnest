import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
import { ChangeCoalescer } from '../src/change-coalescer.ts';

test('变更合并器：同 tick 内多原因去重、一次刷新、可取消', () => {
    const flushes: string[][] = [];
    const coalescer = new ChangeCoalescer((reasons) => { flushes.push([...reasons]); }, 60);
    coalescer.mark('save');
    coalescer.mark('save');
    coalescer.mark('settings');
    assert.equal(coalescer.scheduled, true);
    assert.deepEqual(coalescer.pending(), ['save', 'settings']);
    coalescer.flushNow();
    assert.deepEqual(flushes, [['save', 'settings']]);
    coalescer.flushNow();
    assert.equal(flushes.length, 1);
    coalescer.mark('cancel-me');
    coalescer.cancel();
    assert.equal(coalescer.scheduled, false);
    assert.deepEqual(coalescer.pending(), []);
    coalescer.flushNow();
    assert.equal(flushes.length, 1);
});

test('存储 flush 会触发能力变更检测，并可手动冲刷合并结果', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-change-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        const seen: Array<{ mode: string; cause?: string; revision: number }> = [];
        svc.subscribeCapabilities((snapshot) => { seen.push({ mode: snapshot.mode, ...(snapshot.cause !== undefined ? { cause: snapshot.cause } : {}), revision: snapshot.revision }); });
        await svc.save({ scope: 'global', kind: 'fact', content: 'agent change one' });
        await svc.save({ scope: 'global', kind: 'fact', content: 'agent change two' });
        const before = svc.capabilities().revision;
        svc.store.flush();
        const flushed = svc.flushCapabilityChanges();
        assert.ok(flushed.revision > before);
        assert.equal(flushed.cause, 'store:flush');
        assert.ok(seen.length >= 1);
        assert.equal(seen.at(-1)?.cause, 'store:flush');
        assert.equal(flushed.mode, 'minimal');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
