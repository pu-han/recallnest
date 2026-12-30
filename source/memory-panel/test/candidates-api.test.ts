import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handleRequest } from '../lib/index.js';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
const ROUTE = '/memory/api';
const LOOPBACK = { host: '127.0.0.1:19387' };
function ctxWith(service: LocalMemoryService) {
    return { get: (name: string) => (name === 'memory' ? service : undefined), logger: { warn() { } } };
}
function fakeRes() {
    const out: { status: number | null; body: any } = { status: null, body: null };
    return {
        out,
        writeHead(status: number) { out.status = status; },
        end(text: string) { try {
            out.body = JSON.parse(text);
        }
        catch {
            out.body = text;
        } },
    };
}
function get(url: string) {
    return { url, method: 'GET', headers: LOOPBACK };
}
function post(url: string, body: unknown) {
    return {
        url,
        method: 'POST',
        headers: LOOPBACK,
        async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify(body)); },
    };
}
test('面板 /candidates：列出候选并批准/拒绝', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-panel-candidates-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true } });
    try {
        const first = await svc.save({ scope: 'global', kind: 'fact', content: '面板候选一', candidate: true });
        const listed = fakeRes();
        await handleRequest(ctxWith(svc), ROUTE, get(`${ROUTE}/candidates`), listed as any);
        assert.equal(listed.out.status, 200);
        assert.equal(listed.out.body.value.candidates.length, 1);
        assert.equal(listed.out.body.value.candidates[0].id, first.id);
        const approved = fakeRes();
        await handleRequest(ctxWith(svc), ROUTE, post(`${ROUTE}/candidates/resolve`, { id: first.id, action: 'approve' }), approved as any);
        assert.equal(approved.out.status, 200);
        assert.equal((await svc.list({ scope: 'global' })).some((r) => r.id === first.id), true);
        assert.ok(svc.panelAudit(20).some((entry) => entry.action === 'panel:candidate-approve'), '面板审计记录批准动作');
        const second = await svc.save({ scope: 'global', kind: 'fact', content: '面板候选二', candidate: true });
        const rejected = fakeRes();
        await handleRequest(ctxWith(svc), ROUTE, post(`${ROUTE}/candidates/resolve`, { id: second.id, action: 'reject' }), rejected as any);
        assert.equal(rejected.out.status, 200);
        assert.equal((await svc.list({ scope: 'global' })).some((r) => r.id === second.id), false);
        assert.ok(svc.panelAudit(20).some((entry) => entry.action === 'panel:candidate-reject'), '面板审计记录拒绝动作');
        const again = fakeRes();
        await handleRequest(ctxWith(svc), ROUTE, get(`${ROUTE}/candidates`), again as any);
        assert.equal(again.out.body.value.candidates.length, 0);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
