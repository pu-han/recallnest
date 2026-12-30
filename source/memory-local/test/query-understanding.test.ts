import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeQuery, entityBoost, intentBoost } from '../src/retrieval/query-understanding.ts';
test('意图分类：步骤类 / 时间类 / 身份类 / 事实类', () => {
    assert.equal(analyzeQuery('怎么给 NX741J 刷 SukiSU').intent, 'procedural');
    assert.equal(analyzeQuery('上次改内核是什么时候').intent, 'temporal');
    assert.equal(analyzeQuery('这台机叫什么型号').intent, 'identity');
    assert.equal(analyzeQuery('kABI 限制导致模块必须同版本').intent, 'factual');
    assert.deepEqual(analyzeQuery('怎么安装').kindsPreferred, ['procedure', 'rule']);
});
test('实体识别：路径 / 版本号 / 文件 / IP / 型号 / kebab 名', () => {
    const analysis = analyzeQuery('看 ~/记忆系统项目/source 下 v1.12.3 的 dsh-memory，scripts/deploy.sh 和 127.0.0.1 还有 NX721J');
    for (const expected of ['v1.12.3', 'deploy.sh', '127.0.0.1', 'NX721J', 'dsh-memory'])
        assert.ok(analysis.entities.includes(expected), `缺少实体 ${expected}`);
});
test('实体与意图加权：命中越多样分越高，且封顶', () => {
    assert.equal(entityBoost('没有实体', []), 1);
    const boost = entityBoost('部署用 scripts/deploy.sh', ['scripts/deploy.sh']);
    assert.ok(boost > 1 && boost <= 1.5);
    assert.ok(intentBoost('procedure', ['procedure', 'rule']) > 1);
    assert.equal(intentBoost('fact', ['procedure']), 1);
});
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('查询里的路径实体优先命中含该路径的记录', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-qu-'));
    const svc = new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } } } as never);
    try {
        const target = await svc.save({ scope: 'global', kind: 'fact', content: '部署入口在 tools/deploy.sh，先跑冒烟再发' });
        await svc.save({ scope: 'global', kind: 'fact', content: '部署入口脚本已经迁移到别处，细节见档案库' });
        const hits = await svc.search({ text: 'tools/deploy.sh 这个入口在哪', scopes: ['global'] });
        assert.equal(hits[0]?.record.id, target.id);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
