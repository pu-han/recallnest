import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
test('settings.json 外部修改后无需重启即可生效', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-settings-reload-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        assert.equal(svc.injectSettings().extract.enabled, true);
        writeFileSync(join(dir, 'settings.json'), JSON.stringify({ extract: { enabled: false, maxItems: 2, model: 'p/m' } }), 'utf8');
        const next = svc.injectSettings();
        assert.equal(next.extract.enabled, false);
        assert.equal(next.extract.maxItems, 2);
        assert.equal('model' in next.extract, false, '模型固定跟随宿主当前模型，旧配置字段被忽略');
        assert.equal(next.extract.minChars, 300, '未改字段保留默认值');
        assert.equal(svc.injectSettings().recall.enabled, true);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('保存注入设置不覆盖 hooks；外部编辑 hooks 也热加载', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-settings-hooks-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        svc.updateHookSettings({ requireApproval: false });
        svc.updateInjectSettings({ recall: { topK: 7 } });
        const raw = JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')) as {
            hooks?: { requireApproval?: boolean };
            recall?: { topK?: number };
        };
        assert.equal(raw.hooks?.requireApproval, false, '保存注入设置不覆盖 hooks 小节');
        assert.equal(raw.recall?.topK, 7);
        assert.equal(svc.hookSettings().requireApproval, false);
        writeFileSync(join(dir, 'settings.json'), JSON.stringify({ ...raw, hooks: { ...(raw.hooks ?? {}), requireApproval: true } }), 'utf8');
        assert.equal(svc.hookSettings().requireApproval, true, '外部编辑 hooks 后首次读取热加载');
        assert.equal(svc.injectSettings().recall.topK, 7, '外部编辑后注入设置仍在');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('删除 settings.json 里的小节会回到配置默认值', () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-settings-revert-'));
    const svc = new LocalMemoryService({
        storeDir: dir,
        scopes: { global: true },
        retrieval: { vector: { enabled: false } },
        cognitive: { arbiter: { enabled: false } },
    });
    try {
        svc.updateInjectSettings({ extract: { enabled: false }, recall: { topK: 9 } });
        svc.updateHookSettings({ requireApproval: false });
        assert.equal(svc.injectSettings().extract.enabled, false);
        assert.equal(svc.hookSettings().requireApproval, false);
        writeFileSync(join(dir, 'settings.json'), '{}\n', 'utf8');
        const next = svc.injectSettings();
        assert.equal(next.extract.enabled, true, '删除 extract 小节后恢复默认开启');
        assert.equal(next.recall.topK, 5, '删除 recall 小节后恢复默认 topK');
        assert.equal(svc.hookSettings().requireApproval, true, '删除 hooks 小节后恢复默认');
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
