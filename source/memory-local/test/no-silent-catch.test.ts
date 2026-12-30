import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
const SOURCE_ROOT = resolve(import.meta.dirname, '../..');
const EMPTY_CATCH = /catch\s*(?:\([^)]*\))?\s*\{\s*\}/g;
function filesUnder(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir)) {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) {
            if (entry === 'vendor' || entry === 'node_modules') continue;
            out.push(...filesUnder(path));
        }
        else if (path.endsWith('.ts') || path.endsWith('.js')) out.push(path);
    }
    return out;
}
test('源码里没有静默 catch（空 catch 块）', () => {
    const offenders: string[] = [];
    for (const file of filesUnder(SOURCE_ROOT)) {
        const text = readFileSync(file, 'utf8');
        for (const match of text.matchAll(EMPTY_CATCH)) offenders.push(`${file}:${match.index}`);
    }
    assert.deepEqual(offenders, [], `发现空 catch：${offenders.slice(0, 5).join(', ')}`);
});
