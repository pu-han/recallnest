import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { noteError } from './errors.js';
const KEY_FILE = 'store.key';
const ALGO = 'aes-256-gcm';
export function keyFilePath(root        , override         )         {
    const configured = override !== undefined && override !== '' ? override : (process.env.DSH_MEMORY_KEY_FILE ?? '');
    return configured !== '' ? configured : join(root, KEY_FILE);
}
export function loadOrCreateKey(root        , keyFile         )                     {
    const file = keyFilePath(root, keyFile);
    try {
        if (existsSync(file)) {
            const raw = readFileSync(file);
            if (raw.length === 32)
                return raw;
            noteError('source/memory-local/src/security.ts:key-length', new Error(`store.key 长度异常（${raw.length}），已禁用加密而不是覆盖旧密钥`));
            return undefined;
        }
        mkdirSync(dirname(file), { recursive: true });
        const key = randomBytes(32);
        writeFileSync(file, key, { mode: 0o600 });
        try {
            chmodSync(file, 0o600);
        }
        catch (error) { noteError('source/memory-local/src/security.ts:chmod', error); }
        return key;
    }
    catch (error) {
        noteError('source/memory-local/src/security.ts:key', error);
        return undefined;
    }
}
export function encryptContent(key        , plaintext        )         {
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGO, key, iv);
    const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64')}.${tag.toString('base64')}.${body.toString('base64')}`;
}
export function decryptContent(key        , payload        )                     {
    try {
        const [ivPart, tagPart, bodyPart] = payload.split('.');
        if (!ivPart || !tagPart || !bodyPart)
            return undefined;
        const decipher = createDecipheriv(ALGO, key, Buffer.from(ivPart, 'base64'));
        decipher.setAuthTag(Buffer.from(tagPart, 'base64'));
        return Buffer.concat([decipher.update(Buffer.from(bodyPart, 'base64')), decipher.final()]).toString('utf8');
    }
    catch (error) {
        noteError('source/memory-local/src/security.ts:decrypt', error);
        return undefined;
    }
}


//# sourceURL=source/memory-local/src/security.ts