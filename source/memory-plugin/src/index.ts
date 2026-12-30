import type { Context } from '@deepseek-ai/cordis';
import { apply as providerApply } from '../memory-local/src/apply.ts';
import type { MemoryLocalConfig } from '../memory-local/src/index.ts';
import { apply as toolsApply, type ToolMemoryConfig } from '../tool-memory/src/apply.ts';
import { apply as injectApply, type MemoryInjectConfig } from '../memory-inject/src/apply.ts';
import { apply as panelApply } from '../memory-panel/lib/index.js';
import { mountBundledSkills } from './skills.ts';
export const name = 'recallnest';
export interface MemoryPluginConfig extends MemoryLocalConfig {
    tools?: ToolMemoryConfig;
    inject?: MemoryInjectConfig;
    panel?: {
        route?: string;
    };
}
function part(label: string, fn: () => void): void {
    try {
        fn();
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[recallnest] ${label} 未能加载(已忽略,其余部分照常): ${message}`);
    }
}
export function apply(ctx: Context, config: MemoryPluginConfig = {}): void {
    part('provider', () => providerApply(ctx, config));
    part('inject', () => injectApply(ctx, config.inject ?? {}));
    part('panel', () => panelApply(ctx, config.panel ?? {}));
    ctx.inject(['skills'], (c: Context) => {
        part('skills', () => mountBundledSkills(c as unknown as Parameters<typeof mountBundledSkills>[0]));
    });
    ctx.inject(['tools', 'memory'], (c: Context) => {
        part('tools', () => toolsApply(c, config.tools ?? {}));
    });
}
