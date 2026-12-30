/** 实体/标识符归一化的唯一来源；改规则时必须同时递增版本号。 */
export const ENTITY_NORMALIZATION_VERSION = 2;

const IDENTIFIER_SYNONYMS = new Map                ([
    ['aarch64', 'arm64'],
    ['arm64', 'arm64'],
    ['x86_64', 'x86_64'],
    ['amd64', 'x86_64'],
    ['x64', 'x86_64'],
    ['armv7', 'arm32'],
    ['armhf', 'arm32'],
    ['nodejs', 'node'],
]);

const IDENTIFIER_CACHE_LIMIT = 4096;
const IDENTIFIER_CACHE = new Map                ();

export function canonicalIdentifier(token        )         {
    const cached = IDENTIFIER_CACHE.get(token);
    if (cached !== undefined)
        return cached;
    const key = token.trim().toLowerCase().replace(/_/g, '');
    const result = IDENTIFIER_SYNONYMS.get(key) ?? key;
    if (IDENTIFIER_CACHE.size >= IDENTIFIER_CACHE_LIMIT)
        IDENTIFIER_CACHE.clear();
    IDENTIFIER_CACHE.set(token, result);
    return result;
}

export function normalizeEntityIdentifier(raw        )         {
    return canonicalIdentifier(raw);
}


//# sourceURL=source/memory-local/src/entity-normalize.ts