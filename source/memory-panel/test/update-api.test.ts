import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { handleRequest } from '../lib/index.js';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
const ROUTE = '/memory/api';
const LOOPBACK = { host: '127.0.0.1:19387' };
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
function ctxWith(service: LocalMemoryService) {
    return {
        get: (name: string) => (name === 'memory' ? service : undefined),
        logger: { warn() { } },
    };
}
test('面板 /update-check：读取 GitHub 最新 Release 并与当前版本比较', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-update-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
    svc.setProjectScope('project:/w');
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = (async (input: any) => {
        calls += 1;
        const url = String(input?.url ?? input);
        assert.match(url, /api\.github\.com\/repos\/pu-han\/recallnest\/releases\/latest/);
        return new Response(JSON.stringify({ tag_name: 'v99.0.0', html_url: 'https://github.com/pu-han/recallnest/releases/tag/v99.0.0', published_at: '2026-12-20T00:00:00Z' }), { status: 200 });
    }) as typeof fetch;
    try {
        const res = fakeRes();
        await handleRequest(ctxWith(svc), ROUTE, { url: `${ROUTE}/update-check`, method: 'GET', headers: LOOPBACK }, res);
        assert.equal(res.out.status, 200);
        assert.equal(res.out.body.ok, true);
        assert.equal(res.out.body.value.latest, '99.0.0');
        assert.equal(res.out.body.value.updateAvailable, true);
        assert.equal(res.out.body.value.error, '');
        assert.equal(calls, 1, '一次检查只发一次请求');
        const cached = fakeRes();
        await handleRequest(ctxWith(svc), ROUTE, { url: `${ROUTE}/update-check`, method: 'GET', headers: LOOPBACK }, cached);
        assert.equal(cached.out.body.value.latest, '99.0.0');
        assert.equal(calls, 1, '缓存期内不重复请求 GitHub');
    }
    finally {
        globalThis.fetch = original;
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
