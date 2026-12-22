import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../../memory-local/src/index.ts';
import { runExtraction } from '../src/extract.ts';
import { runTune } from '../src/tune.ts';

test('确定性假模型端到端：抽取写入候选，调参产出并应用注册表变更', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-llm-fake-e2e-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false, autoBootstrap: 'off' }, dualProcess: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    svc.setLlmCapabilityProvider(() => ({
        available: true,
        provider: 'fake',
        model: 'fake-model',
        source: 'current',
    }));
    try {
        const audits: Array<{ outcome: string; reasonCode: string }> = [];
        const extraction = await runExtraction({
            cfg: { enabled: true, scope: 'global', maxItems: 3, minChars: 10, maxPerDay: 20 },
            transcript: [{ role: 'user', text: '记住：发布前必须跑全量测试，负责人是林澈。' }],
            defaultSelection: () => ({ provider: 'fake', model: 'fake-model' }),
            stream: () => (async function* () {
                yield {
                    type: 'text-delta',
                    text: '[{"content":"发布前必须跑全量测试","kind":"rule","tags":["发布"],"importance":0.8,"confidence":0.9}]',
                };
                yield { type: 'finish' };
            })(),
            save: (input) => svc.save(input),
            audit: (entry) => audits.push(entry),
        });
        assert.equal(extraction.status, 'saved');
        assert.equal(extraction.savedIds.length, 1);
        assert.equal(svc.candidateRecords().length, 1);
        assert.equal(audits.at(-1)?.reasonCode, 'candidates_saved');
        const values = svc.tunableValues();
        const tune = await runTune({
            cfg: { maxChanges: 5 },
            values,
            input: { current: values, health: { score: 80 }, maxChanges: 5 },
            availability: { llm: true, vector: false },
            defaultSelection: () => ({ provider: 'fake', model: 'fake-model' }),
            stream: () => (async function* () {
                yield {
                    type: 'text-delta',
                    text: '{"changes":[{"path":"recall.topK","value":9,"reason":"更多召回"},{"path":"recall.enabled","value":false,"reason":"降噪"},{"path":"replay.enabled","value":true,"reason":"开启回放"}],"summary":"fake"}',
                };
                yield { type: 'finish' };
            })(),
        });
        assert.equal(tune.status, 'proposed');
        assert.deepEqual(tune.result?.changes.map((change) => change.path), ['recall.topK', 'recall.enabled', 'replay.enabled']);
        for (const change of tune.result!.changes) {
            const applied = svc.setTunableValue(change.path, change.to);
            assert.equal(applied.ok, true);
        }
        assert.equal(svc.injectSettings().recall.topK, 9);
        assert.equal(svc.injectSettings().recall.enabled, false);
        assert.equal(svc.injectSettings().replay.enabled, true);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
