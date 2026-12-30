import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EmbedClient } from '../src/embed.ts';

test('retries HTTP 503 Loading model until the local embed server is ready', async () => {
    let calls = 0;
    const fetchImpl = (async () => {
        calls += 1;
        if (calls <= 2) {
            return new Response(JSON.stringify({ error: { message: 'Loading model', type: 'unavailable_error', code: 503 } }), {
                status: 503,
                headers: { 'content-type': 'application/json' },
            });
        }
        return new Response(JSON.stringify({ data: [{ embedding: [0.25, 0.25, 0.25, 0.25] }] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        });
    }) as typeof fetch;
    const client = new EmbedClient({ endpoint: 'http://127.0.0.1:8078/v1/embeddings', model: 'bge-m3', dims: 4, timeoutMs: 5_000, fetch: fetchImpl, log: () => undefined });
    const vectors = await client.embed(['hello']);
    assert.equal(calls, 3);
    assert.equal(vectors?.length, 1);
    assert.equal(vectors?.[0]?.length, 4);
    assert.equal(client.isHealthy, true);
});
