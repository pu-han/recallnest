import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
import { renderRecallBlock } from '../src/inject.ts';
import { defaultInjectSettings } from '../../memory-local/src/inject-settings.ts';
import { MemoryInjector, defaultInjectConfig } from '../src/inject.ts';
test('0.96.0：真实服务召回的联想记录，在注入正文里带「（联想）」标记', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-inject-marker-'));
    const svc = new LocalMemoryService({
        cognitive: { arbiter: { enabled: false } },
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false }, lexicalPrf: { enabled: false } },
    });
    try {
        for (let i = 0; i < 4; i++) {
            await svc.save({ scope: 'global', kind: 'note', content: `服务 kw${i} 部署在 /srv/app${i}，端口 90${i}1` });
            await svc.save({ scope: 'global', kind: 'note', content: `/srv/app${i} 的 nginx 配置位于 /etc/nginx/app${i}.conf` });
        }
        const hits = await svc.search({ text: 'kw0 部署', topK: 5 });
        const block = renderRecallBlock(hits, defaultInjectSettings.recall);
        assert.ok(block !== null);
        assert.ok(block!.text.includes('（联想）'), `注入正文应带联想标记：\n${block!.text}`);
        const firstLine = block!.text.split('\n').find((line) => line.startsWith('- '))!;
        assert.ok(!firstLine.includes('（联想）'));
        const injector = new MemoryInjector((query) => svc.search({ text: query, topK: 5 }), defaultInjectConfig);
        const detailed = await injector.maybeInjectDetailed({ messages: [{ role: 'user', content: [{ type: 'text', text: 'kw0 部署' }] }] } as never, { messages: [] } as never);
        assert.ok(detailed !== undefined);
        assert.ok((detailed!.graphExpandedIds ?? []).length > 0, 'RecallResult 必须带 graphExpandedIds');
        assert.ok((detailed!.graphExpandedIds ?? []).every((id) => hits.some((hit) => hit.record.id === id)));
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
