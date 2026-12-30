import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, appendFileSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryStore } from '../src/store.ts';
const dirs: string[] = [];
afterEach(() => {
    for (const d of dirs.splice(0))
        rmSync(d, { recursive: true, force: true });
});
function freshStore() {
    const dir = mkdtempSync(join(tmpdir(), 'dsh-vec-'));
    dirs.push(dir);
    return { dir, store: new MemoryStore(dir) };
}
const REC = { scope: 'project:t', kind: 'note', content: '向量持久化测试', tags: [], source: { origin: 'explicit' as const }, createdAt: 1, updatedAt: 1, lastAccessedAt: 1, accessCount: 0, importance: 0.5 };
test('vector sidecar roundtrip across reopen', () => {
    const { dir, store } = freshStore();
    const scope = 'project:t';
    const r1 = store.save({ ...REC, scope, content: '记录一' }, { importance: 0.5, source: { origin: 'explicit' } }).record;
    const r2 = store.save({ ...REC, scope, content: '记录二' }, { importance: 0.5, source: { origin: 'explicit' } }).record;
    const s = store.scope(scope);
    s.appendVector(r1.id, new Float32Array([1, 0, 0]));
    s.appendVector(r2.id, new Float32Array([0, 1, 0]));
    store.close();
    const reopened = new MemoryStore(dir);
    const s2 = reopened.scope(scope);
    assert.equal(s2.vectors.size, 2);
    assert.deepEqual([...s2.vectors.get(r1.id)!], [1, 0, 0]);
    assert.deepEqual([...s2.vectors.get(r2.id)!], [0, 1, 0]);
    assert.equal(s2.embedPending.size, 0, 'embedded records do not rejoin backfill');
    reopened.close();
});
test('stale sidecar entries are skipped; un-embedded records join backfill', () => {
    const { dir, store } = freshStore();
    const scope = 'project:t';
    const r = store.save({ ...REC, scope, content: '有向量的记录' }, { importance: 0.5, source: { origin: 'explicit' } }).record;
    store.scope(scope).appendVector(r.id, new Float32Array([0.5, 0.5]));
    store.close();
    const projectsDir = join(dir, 'projects');
    const name = readdirSync(projectsDir).find((f) => f.endsWith('.vec'));
    const vecFile = join(projectsDir, name!);
    appendFileSync(vecFile, 'deadbeef\t-not-base64-\n', 'utf8');
    const reopened = new MemoryStore(dir);
    const s2 = reopened.scope(scope);
    assert.equal(s2.vectors.size, 1, 'stale id skipped');
    assert.ok(s2.vectors.has(r.id));
    reopened.close();
});
test('remove rewrites sidecar without the deleted vector on flush', () => {
    const { store } = freshStore();
    const scope = 'project:t';
    const r1 = store.save({ ...REC, scope, content: '保留' }, { importance: 0.5, source: { origin: 'explicit' } }).record;
    const r2 = store.save({ ...REC, scope, content: '删除' }, { importance: 0.5, source: { origin: 'explicit' } }).record;
    const s = store.scope(scope);
    s.appendVector(r1.id, new Float32Array([1, 1]));
    s.appendVector(r2.id, new Float32Array([2, 2]));
    s.remove(r2.id);
    store.flush();
    const reopened = new MemoryStore(store.root);
    const s2 = reopened.scope(scope);
    assert.equal(s2.vectors.size, 1);
    assert.ok(s2.vectors.has(r1.id));
    reopened.close();
});
test('base64 codec keeps float32 bit-exact', () => {
    const { store } = freshStore();
    const scope = 'project:t';
    const r = store.save({ ...REC, scope, content: 'codec' }, { importance: 0.5, source: { origin: 'explicit' } }).record;
    const orig = new Float32Array([0.123456789, -3.14159, 1e-8, 1024.5]);
    store.scope(scope).appendVector(r.id, orig);
    store.close();
    const reopened = new MemoryStore(store.root);
    const back = reopened.scope(scope).vectors.get(r.id)!;
    assert.equal(back.length, 4);
    for (let i = 0; i < 4; i++)
        assert.equal(back[i], orig[i], `component ${i} bit-exact`);
    reopened.close();
});
test('int8 压缩：写盘更小，重开后方向近似不变', () => {
    const scope = 'project:t';
    const vector = new Float32Array(Array.from({ length: 1024 }, (_, i) => Math.sin(i * 0.37) + Math.cos(i * 0.11) * 0.5));
    const plainDir = mkdtempSync(join(tmpdir(), 'dsh-vec-plain-'));
    const compressedDir = mkdtempSync(join(tmpdir(), 'dsh-vec-int8-'));
    dirs.push(plainDir, compressedDir);
    const save = (store: MemoryStore, content: string): string => store.save({
        ...REC, scope, content,
    }, { importance: 0.5, source: { origin: 'explicit' } }).record.id;
    const plain = new MemoryStore(plainDir);
    const plainId = save(plain, '未压缩向量');
    plain.scope(scope).appendVector(plainId, vector);
    plain.close();
    const compressed = new MemoryStore(compressedDir, { vectorCompression: 'int8' });
    const compressedId = save(compressed, '压缩向量');
    compressed.scope(scope).appendVector(compressedId, vector);
    compressed.close();
    const vecFileOf = (dir: string): string => join(dir, 'projects', readdirSync(join(dir, 'projects')).find((name) => name.endsWith('.vec'))!);
    const plainFile = vecFileOf(plainDir);
    const compressedFile = vecFileOf(compressedDir);
    assert.ok(statSync(compressedFile).size < statSync(plainFile).size * 0.5, 'int8 侧车明显更小');
    assert.match(readFileSync(compressedFile, 'utf8'), /q1:/);
    const reopened = new MemoryStore(compressedDir);
    const back = reopened.scope(scope).vectors.get(compressedId)!;
    assert.equal(back.length, vector.length);
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vector.length; i++) {
        dot += vector[i]! * back[i]!;
        normA += vector[i]! * vector[i]!;
        normB += back[i]! * back[i]!;
    }
    assert.ok(dot / Math.sqrt(normA * normB) > 0.999, 'int8 近似余弦应接近 1');
    reopened.close();
});
test('int8 开启后，旧 float32 侧车在首次 flush 自动迁移', () => {
    const scope = 'project:t';
    const dir = mkdtempSync(join(tmpdir(), 'dsh-vec-migrate-'));
    dirs.push(dir);
    const writer = new MemoryStore(dir);
    const id = writer.save({ ...REC, scope, content: '旧向量' }, { importance: 0.5, source: { origin: 'explicit' } }).record.id;
    writer.scope(scope).appendVector(id, new Float32Array([0.5, -0.25, 0.125, 0.75]));
    writer.close();
    const vecFile = join(dir, 'projects', readdirSync(join(dir, 'projects')).find((name) => name.endsWith('.vec'))!);
    const before = readFileSync(vecFile, 'utf8');
    assert.doesNotMatch(before, /q1:/);
    const reader = new MemoryStore(dir, { vectorCompression: 'int8' });
    reader.scope(scope);
    reader.flush();
    const migrated = readFileSync(vecFile, 'utf8');
    assert.match(migrated, /q1:/, '首次 flush 应把旧 float32 侧车迁成 int8');
    reader.close();
});
