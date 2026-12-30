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
test('面板 /update-check：GitHub 失败时回退 npm registry', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-panel-update-npm-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true } });
    svc.setProjectScope('project:/w');
    const original = globalThis.fetch;
    const urls = [];
    globalThis.fetch = (async (input: any) => {
        const url = String(input?.url ?? input);
        urls.push(url);
        if (url.includes('api.github.com'))
            return new Response('down', { status: 503 });
        assert.match(url, /registry\.npmjs\.org\/%40pu-han%2Frecallnest\/latest/);
        return new Response(JSON.stringify({ version: '1.2.3' }), { status: 200 });
    }) as typeof fetch;
    try {
        const res = fakeRes();
        await handleRequest({ get: (name: string) => (name === 'memory' ? svc : undefined), logger: { warn() { } } }, ROUTE, { url: `${ROUTE}/update-check`, method: 'GET', headers: LOOPBACK }, res);
        assert.equal(res.out.status, 200);
        const value = res.out.body.value;
        assert.equal(value.source, 'npm');
        assert.equal(value.latest, '1.2.3');
        assert.equal(value.updateAvailable, true);
        assert.equal(value.error, '');
        assert.equal(urls.length, 2, 'GitHub 失败后查一次 npm');
    }
    finally {
        globalThis.fetch = original;
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
