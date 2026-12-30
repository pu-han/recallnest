                                                   
import { apply as providerApply } from './provider/apply.js';
                                                                      
import { apply as toolsApply,                       } from './tools/apply.js';
import { apply as injectApply,                         } from './inject/apply.js';
import { apply as panelApply } from './panel.js';
import { mountBundledSkills } from './skills.js';
export const name = 'recallnest';
                                                               
                             
                                
             
                       
      
 
function part(label        , fn            )       {
    try {
        fn();
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(`[recallnest] ${label} 未能加载(已忽略,其余部分照常): ${message}`);
    }
}
export function apply(ctx         , config                     = {})       {
    part('provider', () => providerApply(ctx, config));
    part('inject', () => injectApply(ctx, config.inject ?? {}));
    part('panel', () => panelApply(ctx, config.panel ?? {}));
    ctx.inject(['skills'], (c         ) => {
        part('skills', () => mountBundledSkills(c                                                       ));
    });
    ctx.inject(['tools', 'memory'], (c         ) => {
        part('tools', () => toolsApply(c, config.tools ?? {}));
    });
}


//# sourceURL=source/memory-plugin/src/index.ts