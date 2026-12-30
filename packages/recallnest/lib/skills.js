import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const SKILLS_ROOT = fileURLToPath(new URL('../skills/', import.meta.url));
const BUNDLED_SKILL_RANK = 600;
const PROVIDER = 'recallnest';
                          
                 
                        
                 
                                
                               
      
                     
                   
                 
                   
                          
                     
      
                    
                 
 
function frontmatterField(text        , key        )                     {
    if (!text.startsWith('---'))
        return undefined;
    const end = text.indexOf('\n---', 3);
    if (end < 0)
        return undefined;
    const block = text.slice(3, end);
    for (const line of block.split(/\r?\n/)) {
        const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
        if (match === null || match[1] !== key)
            continue;
        let value = match[2] .trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        return value.trim() === '' ? undefined : value;
    }
    return undefined;
}
function skillBody(text        )         {
    if (!text.startsWith('---'))
        return text.trim();
    const end = text.indexOf('\n---', 3);
    if (end < 0)
        return text.trim();
    const after = text.indexOf('\n', end + 1);
    return (after < 0 ? '' : text.slice(after + 1)).trim();
}
function candidateFor(name        )                 {
    const directory = join(SKILLS_ROOT, name);
    const path = join(directory, 'SKILL.md');
    const text = readFileSync(path, 'utf8');
    const description = frontmatterField(text, 'description');
    if (description === undefined) {
        throw new Error(`随包技能 "${name}" 的 SKILL.md 缺少 description:${path}`);
    }
    return {
        name,
        description,
        invocation: { modelInvocable: true, userInvocable: true },
        provider: PROVIDER,
        source: 'bundled',
        rank: BUNDLED_SKILL_RANK,
        resourceBase: { kind: 'directory', path: directory },
        locator: path,
        path,
    };
}
function skillNames()           {
    try {
        if (!existsSync(SKILLS_ROOT))
            return [];
        return readdirSync(SKILLS_ROOT, { withFileTypes: true })
            .filter((entry) => entry.isDirectory() && existsSync(join(SKILLS_ROOT, entry.name, 'SKILL.md')))
            .map((entry) => entry.name)
            .sort();
    }
    catch {
        return [];
    }
}
export function mountBundledSkills(ctx   
              
                                                               
      
                                    
                                                             
              
                                         
      
 )       {
    let skills   
                                                               
                 ;
    try {
        skills = (ctx.skills ?? ctx.get?.('skills'))                             ;
    }
    catch {
        skills = undefined;
    }
    if (skills === undefined || typeof skills.registerProvider !== 'function') {
        ctx.logger?.warn?.('recallnest: skills 服务尚未就绪，随包技能未注册（记忆功能不受影响）');
        return;
    }
    const names = skillNames();
    if (names.length === 0) {
        ctx.logger?.warn?.(`recallnest: 没找到随包技能目录 ${SKILLS_ROOT}`);
        return;
    }
    const build = (    
                     
                                              
                                                          
    ) => {
        const candidates = names.map(candidateFor);
        const byName = new Map(candidates.map((candidate) => [candidate.name, candidate]));
        return {
            name: PROVIDER,
            list: () => Promise.resolve(candidates),
            get: (winner                ) => {
                const known = byName.get(winner?.name);
                if (known === undefined)
                    throw new Error(`随包技能 "${String(winner?.name)}" 不存在`);
                const { rank: _rank, locator: _locator, ...summary } = known;
                return Promise.resolve({ ...summary, content: skillBody(readFileSync(known.path, 'utf8')) });
            },
        };
    };
    try {
        if (typeof ctx.effect === 'function')
            ctx.effect(() => skills .registerProvider (build), 'recallnest: bundled skills');
        else
            skills.registerProvider(build);
    }
    catch (error) {
        ctx.logger?.warn?.(`recallnest: 随包技能未能注册:${error instanceof Error ? error.message : String(error)}`);
    }
}


//# sourceURL=source/memory-plugin/src/skills.ts