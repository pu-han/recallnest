import { readLlmText } from './llm-output.js';
import { TUNE_REGISTRY, getTunableSpec, validateTunableValue,                   } from '../provider/kernel.js';
                             
                 
                       
                     
                   
                             
 
                             
                
                          
                    
                     
 
                                   
                 
                    
 
export function tuneDue(lastAt        , intervalHours        , now        )          {
    if (!Number.isFinite(lastAt) || lastAt <= 0)
        return true;
    return now - lastAt >= Math.max(1, intervalHours) * 3600000;
}
export const TUNE_SYSTEM_PROMPT = [
    '你是记忆系统的自动调参器。根据当前设置、健康报告、审计统计与候选积压，提出少量参数调整。',
    '目标：提高相关记忆的命中与质量、减少注入噪音、控制 token 成本与抽取调用。',
    '只允许调整下面列出的设置路径与范围；数值必须是数字，布尔必须是 true/false，枚举必须是列出的值；不要修改未列出的路径。',
    '只输出一个 JSON 对象，不要输出解释或其它文字：',
    '{"changes":[{"path":"recall.topK","value":7,"reason":"为什么这么调"},{"path":"replay.enabled","value":true,"reason":"为什么开"}],"summary":"一句话总结"}',
    '没有充分依据时输出 {"changes":[],"summary":"...","no_change":true}；每次最多给出指定数量的调整。',
].join('\n');
export function buildTunePrompt(input   
                       
                                         
                                    
                           )         {
    const fields = TUNE_REGISTRY
        .filter((spec) => spec.aiTunable)
        .map((spec) => {
            const requirement = spec.requires !== undefined
                ? `（需要 ${spec.requires === 'llm' ? 'LLM' : '向量'} 可用）`
                : '';
            if (spec.kind === 'number')
                return `- ${spec.path}: ${spec.min}..${spec.max}${spec.integer ? '（整数）' : ''} — ${spec.label}${requirement}`;
            if (spec.kind === 'boolean')
                return `- ${spec.path}: true|false — ${spec.label}${requirement}`;
            if (spec.kind === 'string')
                return `- ${spec.path}: 非空字符串（最长 ${spec.maxLength ?? 200} 字符） — ${spec.label}${requirement}`;
            if (spec.kind === 'stringArray')
                return `- ${spec.path}: 字符串数组（最多 ${spec.maxItems ?? 60} 项，每项 ≤60 字符） — ${spec.label}${requirement}`;
            return `- ${spec.path}: ${(spec.values ?? []).join('|')} — ${spec.label}${requirement}`;
        }).join('\n');
    return [
        `允许调整的路径与范围：\n${fields}`,
        `本次最多调整 ${input.maxChanges} 项。`,
        `当前状态（JSON）：\n${JSON.stringify(input, null, 2)}`,
    ].join('\n\n');
}
function parseObject(raw        )                                      {
    const text = String(raw ?? '').trim();
    let body = text;
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
    if (fence !== null && fence[1] !== undefined) {
        body = fence[1];
    }
    else {
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start >= 0 && end > start)
            body = text.slice(start, end + 1);
    }
    let parsed         ;
    try {
        parsed = JSON.parse(body);
    }
    catch {
        return undefined;
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))
        return undefined;
    return parsed                           ;
}
export function buildTunePatch(
    values                              ,
    raw        ,
    maxChanges        ,
    availability                   ,
)             {
    const obj = parseObject(raw);
    if (obj === undefined)
        return { ok: false, changes: [], summary: '', rejected: 0 };
    const summary = typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 400) : '';
    const limit = Math.max(1, Math.min(10, Math.floor(Number.isFinite(maxChanges) ? maxChanges : 5)));
    const changes               = [];
    const seen = new Set        ();
    let rejected = 0;
    const list = Array.isArray(obj.changes) ? obj.changes : [];
    for (const item of list) {
        if (item === null || typeof item !== 'object')
            continue;
        const entry = item                           ;
        const path = typeof entry.path === 'string' ? entry.path.trim() : '';
        const spec = getTunableSpec(path);
        if (spec === undefined || !spec.aiTunable || seen.has(path)) {
            rejected += 1;
            continue;
        }
        if ((spec.requires === 'llm' && availability?.llm === false)
            || (spec.requires === 'vector' && availability?.vector === false)) {
            rejected += 1;
            continue;
        }
        const to = validateTunableValue(spec, entry.value);
        const from = values[path];
        if (to === undefined || from === undefined || equalTunableValues(from, to)) {
            rejected += 1;
            continue;
        }
        if (changes.length >= limit) {
            rejected += 1;
            continue;
        }
        seen.add(path);
        const reason = typeof entry.reason === 'string' ? entry.reason.trim().slice(0, 200) : '';
        changes.push({ path, from, to, reason, scope: spec.scope });
    }
    return { ok: true, changes, summary, rejected };
}

export function equalTunableValues(a         , b         )          {
    if (Array.isArray(a) || Array.isArray(b)) {
        if (!Array.isArray(a) || !Array.isArray(b))
            return false;
        if (a.length !== b.length)
            return false;
        return a.every((item, index) => item === b[index]);
    }
    return a === b;
}
export function rollbackTuneChanges(
    memory   
                                                  
                                                         
                        
          
     ,
    changes                       ,
)   
                    
                    
  {
    const current = (memory.tunableValues?.() ?? {})                           ;
    let applied = 0;
    let skipped = 0;
    for (const change of changes) {
        if (!equalTunableValues(current[change.path], change.to)) {
            skipped += 1;
            continue;
        }
        try {
            const result = memory.setTunableValue?.(change.path, change.from);
            if (result !== undefined && result.ok === true)
                applied += 1;
            else
                skipped += 1;
        }
        catch {
            skipped += 1;
        }
    }
    return { applied, skipped };
}
                              
          
                           
      
                                         
                                   
                                    
                              
                          
                       
                  
                        
                         
                      
                       
                         
                         
                            
                             
                             
               
           
                          
                            
                         
                      
                      
                  
                          
          
       
 
                                 
                                                            
                       
                        
                      
                   
 
export async function runTune(deps             )                          {
    if (typeof deps.stream !== 'function')
        return { status: 'skipped', reasonCode: 'llm_unavailable' };
    const selection = deps.defaultSelection?.();
    if (typeof selection?.provider !== 'string' || typeof selection?.model !== 'string')
        return { status: 'skipped', reasonCode: 'no_model' };
    const provider = selection.provider;
    const model = selection.model;
    try {
        const llm = await readLlmText({
            stream: deps.stream,
            provider,
            model,
            system: TUNE_SYSTEM_PROMPT,
            messages: [{
                    role: 'user',
                    content: [{ type: 'text', text: buildTunePrompt({
                                ...deps.input,
                                values: deps.values,
                                maxChanges: deps.cfg.maxChanges,
                                ...(deps.availability !== undefined ? { availability: deps.availability } : {}),
                            }) }],
                }],
            maxTokens: 1200,
        });
        if (!llm.ok) {
            const reasonCode = llm.reasonCode === 'timeout' ? 'timeout'
                : llm.reasonCode === 'output_too_large' ? 'output_too_large' : 'tune_failed';
            return { status: 'failed', reasonCode, provider, model };
        }
        const result = buildTunePatch(deps.values, llm.text, deps.cfg.maxChanges, deps.availability);
        if (!result.ok)
            return { status: 'failed', reasonCode: 'bad_output', provider, model };
        if (result.changes.length === 0)
            return { status: 'no_change', reasonCode: 'no_change', result, provider, model };
        return { status: 'proposed', reasonCode: 'applied', result, provider, model };
    }
    catch {
        return { status: 'failed', reasonCode: 'tune_failed', provider, model };
    }
}


//# sourceURL=source/memory-inject/src/tune.ts