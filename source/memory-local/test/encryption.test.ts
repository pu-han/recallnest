import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalMemoryService } from '../src/index.ts';
function service(dir: string) {
    return new LocalMemoryService({ storeDir: dir, scopes: { global: true, project: true }, retrieval: { vector: { enabled: false } }, security: { encryptSecrets: true } } as never);
}
test('带 secret 标签的记录落盘加密，重启可解密', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-enc-'));
    const svc = service(dir);
    try {
        const secret = await svc.save({ scope: 'global', kind: 'fact', content: '机密：保险柜密码是 0421', tags: ['secret'] });
        await svc.save({ scope: 'global', kind: 'note', content: '公开：今天跑了测试' });
        svc.flushSync();
        const raw = readFileSync(join(dir, 'global.jsonl'), 'utf8');
        assert.ok(raw.includes('contentEnc'), '密文记录必须带 contentEnc');
        assert.equal(raw.includes('0421'), false, '明文不能出现在磁盘上');
        assert.ok(raw.includes('今天跑了测试'), '非机密记录保持明文');
        assert.ok(existsSync(join(dir, 'store.key')));
        const reopened = service(dir);
        const record = reopened.getByIds([secret.id])[0]!;
        assert.equal(record.content, '机密：保险柜密码是 0421');
        reopened.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('缺少密钥时密文记录降级为占位符而不是报错', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-enc-'));
    const svc = service(dir);
    try {
        const secret = await svc.save({ scope: 'global', kind: 'fact', content: '机密：恢复码 9876', tags: ['secret'] });
        svc.flushSync();
        rmSync(join(dir, 'store.key'));
        const reopened = service(dir);
        const record = reopened.getByIds([secret.id])[0]!;
        assert.equal(record.content, '[已加密，缺少密钥]');
        reopened.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('缺密钥时继续写入不会把密文覆盖成占位符', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-enc2-'));
    const first = service(dir);
    try {
        const secret = await first.save({ scope: 'global', kind: 'fact', content: '机密：恢复码 2468', tags: ['secret'] });
        first.flushSync();
        const { readFileSync, writeFileSync, rmSync: remove } = await import('node:fs');
        const keyFile = join(dir, 'store.key');
        const key = readFileSync(keyFile);
        remove(keyFile);
        const locked = service(dir);
        await locked.save({ scope: 'global', kind: 'note', content: '无密钥期间新增的一条普通记忆' });
        locked.flushSync();
        writeFileSync(keyFile, key, { mode: 0o600 });
        const reopened = service(dir);
        assert.equal(reopened.getByIds([secret.id])[0]!.content, '机密：恢复码 2468');
        reopened.flushSync();
    }
    finally {
        first.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('PII 自动加密（默认开启）：无 tags 的含 PII 记录自动加 pii 标签并加密落盘、重启可解密', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-pii-enc-'));
    const svc = service(dir);
    try {
        const record = await svc.save({ scope: 'global', kind: 'fact', content: '联系人 alice@example.com 手机 13812345678' });
        await svc.save({ scope: 'global', kind: 'note', content: '公开记录：今天跑了测试' });
        svc.flushSync();
        const raw = readFileSync(join(dir, 'global.jsonl'), 'utf8');
        assert.ok(raw.includes('contentEnc'));
        assert.equal(raw.includes('alice@example.com'), false, 'PII 明文不能出现在磁盘');
        assert.equal(raw.includes('13812345678'), false, '手机号不能出现在磁盘');
        assert.ok(raw.includes('今天跑了测试'), '无 PII 记录保持明文');
        assert.ok(record.tags?.includes('pii'), '自动打上 pii 标签');
        const reopened = service(dir);
        const loaded = reopened.getByIds([record.id])[0]!;
        assert.equal(loaded.content, '联系人 alice@example.com 手机 13812345678');
        reopened.flushSync();
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('encryptPii:false 时保留旧行为：无 secret/pii 标签的 PII 记录明文落盘', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-pii-plain-'));
    const svc = new LocalMemoryService({
        storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } },
        security: { encryptSecrets: true, encryptPii: false },
    } as never);
    try {
        const record = await svc.save({ scope: 'global', kind: 'fact', content: '联系人 bob@example.com' });
        svc.flushSync();
        const raw = readFileSync(join(dir, 'global.jsonl'), 'utf8');
        assert.ok(raw.includes('bob@example.com'), '显式关闭后保持明文');
        assert.equal(record.tags?.includes('pii'), false);
    }
    finally {
        svc.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('存量 PII 迁移：dry-run 不改动，正式迁移补 pii 标签并加密落盘、重启可解密', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-pii-migrate-'));
    const legacy = new LocalMemoryService({
        storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } },
        security: { encryptSecrets: true, encryptPii: false },
    } as never);
    try {
        const record = await legacy.save({ scope: 'global', kind: 'fact', content: '联系人 dave@example.com' });
        legacy.flushSync();
        const before = readFileSync(join(dir, 'global.jsonl'), 'utf8');
        assert.ok(before.includes('dave@example.com'), '迁移前是明文');
        const migrated = new LocalMemoryService({
            storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } },
            security: { encryptSecrets: true, encryptPii: true },
        } as never);
        const dry = migrated.migratePiiEncryption({ dryRun: true });
        assert.ok(dry.scanned >= 1 && dry.matched >= 1 && dry.wouldTag === 1 && dry.tagged === 0);
        migrated.flushSync();
        const result = migrated.migratePiiEncryption();
        assert.equal(result.tagged, 1);
        assert.deepEqual(result.ids, [record.id]);
        migrated.flushSync();
        const after = readFileSync(join(dir, 'global.jsonl'), 'utf8');
        assert.equal(after.includes('dave@example.com'), false, '迁移后明文消失');
        assert.ok(after.includes('contentEnc'));
        const reopened = new LocalMemoryService({
            storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } },
            security: { encryptSecrets: true, encryptPii: true },
        } as never);
        const loaded = reopened.getByIds([record.id])[0]!;
        assert.equal(loaded.content, '联系人 dave@example.com');
        assert.ok(loaded.tags?.includes('pii'));
        const again = reopened.migratePiiEncryption();
        assert.equal(again.wouldTag, 0, '已迁移记录不再重复补标签');
        reopened.flushSync();
    }
    finally {
        legacy.flushSync();
        rmSync(dir, { recursive: true, force: true });
    }
});
test('security.encryptAll：默认关闭，开启后无标签的普通记录也加密落盘并可解密', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-enc-all-'));
    const plain = new LocalMemoryService({
        storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } },
        security: { encryptSecrets: true, encryptAll: false },
    } as never);
    try {
        await plain.save({ scope: 'global', kind: 'note', content: '默认明文记录' });
        plain.flushSync();
        assert.ok(readFileSync(join(dir, 'global.jsonl'), 'utf8').includes('默认明文记录'), '默认关闭时保持明文');
    }
    finally { plain.flushSync(); rmSync(dir, { recursive: true, force: true }); }
    const dir2 = mkdtempSync(join(tmpdir(), 'dsh-memory-enc-all2-'));
    const svc = new LocalMemoryService({
        storeDir: dir2, scopes: { global: true }, retrieval: { vector: { enabled: false } },
        security: { encryptSecrets: true, encryptAll: true },
    } as never);
    try {
        const record = await svc.save({ scope: 'global', kind: 'note', content: '全量加密的普通记录' });
        svc.flushSync();
        const raw = readFileSync(join(dir2, 'global.jsonl'), 'utf8');
        assert.ok(raw.includes('contentEnc'));
        assert.equal(raw.includes('全量加密的普通记录'), false);
        const reopened = new LocalMemoryService({
            storeDir: dir2, scopes: { global: true }, retrieval: { vector: { enabled: false } },
            security: { encryptSecrets: true, encryptAll: true },
        } as never);
        assert.equal(reopened.getByIds([record.id])[0]!.content, '全量加密的普通记录');
        reopened.flushSync();
    }
    finally { svc.flushSync(); rmSync(dir2, { recursive: true, force: true }); }
});
test('全量加密迁移：旧明文库在 encryptAll 下 dry-run 不改动、正式迁移后整库加密且可解密', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-memory-enc-migrate-'));
    const legacy = new LocalMemoryService({
        storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } },
        security: { encryptSecrets: true, encryptAll: false },
    } as never);
    try {
        const record = await legacy.save({ scope: 'global', kind: 'note', content: '历史明文内容' });
        legacy.flushSync();
        assert.ok(readFileSync(join(dir, 'global.jsonl'), 'utf8').includes('历史明文内容'));
        const svc = new LocalMemoryService({
            storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } },
            security: { encryptSecrets: true, encryptAll: true },
        } as never);
        const dry = svc.migrateEncryptionAll({ dryRun: true });
        assert.ok(dry.records >= 1 && dry.rewritten === 0);
        svc.flushSync();
        assert.ok(readFileSync(join(dir, 'global.jsonl'), 'utf8').includes('历史明文内容'), 'dry-run 不落盘');
        const result = svc.migrateEncryptionAll();
        assert.equal(result.rewritten, result.records);
        const raw = readFileSync(join(dir, 'global.jsonl'), 'utf8');
        assert.equal(raw.includes('历史明文内容'), false);
        assert.ok(raw.includes('contentEnc'));
        const reopened = new LocalMemoryService({
            storeDir: dir, scopes: { global: true }, retrieval: { vector: { enabled: false } },
            security: { encryptSecrets: true, encryptAll: true },
        } as never);
        assert.equal(reopened.getByIds([record.id])[0]!.content, '历史明文内容');
        reopened.flushSync();
    }
    finally { legacy.flushSync(); rmSync(dir, { recursive: true, force: true }); }
});
