import { statSync } from 'node:fs';
export const DEFAULT_CONFIG_FRESHNESS_TTL_MS = 1000;
export function fileStamp(file        )         {
    try {
        const stat = statSync(file);
        return `${stat.mtimeMs}:${stat.size}`;
    }
    catch {
        return '';
    }
}


//# sourceURL=source/memory-local/src/freshness.ts