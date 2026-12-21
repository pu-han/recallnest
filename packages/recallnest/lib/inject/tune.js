                                
                
                
                      
                        
 
export const TUNE_SPEC                                          = {
    'recall.topK': { min: 1, max: 20, integer: true, reasonHint: '每次召回注入的条数' },
    'recall.tokenBudget': { min: 50, max: 4000, integer: true, reasonHint: '召回块 token 预算' },
    'digest.topK': { min: 1, max: 30, integer: true, reasonHint: '会话摘要最多条数' },
    'digest.tokenBudget': { min: 50, max: 4000, integer: true, reasonHint: '摘要正文 token 预算' },
    'digest.hintBudget': { min: 30, max: 1000, integer: true, reasonHint: '摘要标签索引预算' },
    'digest.hintMaxItems': { min: 1, max: 30, integer: true, reasonHint: '摘要标签索引条数' },
    'impression.chars': { min: 40, max: 800, integer: true, reasonHint: '每条印象字数' },
    'procedures.maxItems': { min: 1, max: 30, integer: true, reasonHint: '流程类记忆注入条数' },
    'procedures.tokenBudget': { min: 50, max: 4000, integer: true, reasonHint: '流程类记忆 token 预算' },
    'rules.maxItems': { min: 1, max: 40, integer: true, reasonHint: '规则注入条数' },
    'rules.tokenBudget': { min: 50, max: 4000, integer: true, reasonHint: '规则注入 token 预算' },
    'autoRecall.maxQueryChars': { min: 40, max: 500, integer: true, reasonHint: '自动召回查询截断长度' },
    'state.ttlMs': { min: 60000, max: 365 * 86400000, integer: true, reasonHint: 'state 类记忆默认有效期(毫秒)' },
    'extract.maxItems': { min: 1, max: 10, integer: true, reasonHint: '每轮最多抽取候选数' },
    'extract.minChars': { min: 100, max: 5000, integer: true, reasonHint: '触发抽取的最小对话字数' },
    'extract.maxPerDay': { min: 1, max: 200, integer: true, reasonHint: '每日抽取调用上限' },
    'graph.weight': { min: 0.2, max: 1.5, reasonHint: '图通道融合权重(可两位小数)' },
};
export const TUNE_SYSTEM_PROMPT = [
    '你是记忆系统的自动调参器。根据当前设置、健康报告、审计统计与候选积压，提出少量参数调整。',
    '目标：提高相关记忆的命中与质量、减少注入噪音、控制 token 成本与抽取调用。',
    '只允许调整下面列出的设置路径与范围；数值必须是数字；不要修改未列出的路径。',
    '只输出一个 JSON 对象，不要输出解释或其它文字：',
    '{"changes":[{"path":"recall.topK","value":7,"reason":"为什么这么调"}],"summary":"一句话总结"}',
    '没有充分依据时输出 {"changes":[],"summary":"...","no_change":true}；每次最多给出指定数量的调整。',
].join('\n');
                             
                 
                 
               
                   
 
                             
                
                                                   
                          
                    
                     
 
export function buildTunePrompt(input   
                       
                           )         {
    const fields = Object.entries(TUNE_SPEC).map(([path, spec]) => `- ${path}: ${spec.min}..${spec.max}${spec.integer ? '（整数）' : ''} — ${spec.reasonHint ?? ''}`).join('\n');
    return [
        `允许调整的路径与范围：\n${fields}`,
        `本次最多调整 ${input.maxChanges} 项。`,
        `当前状态（JSON）：\n${JSON.stringify(input, null, 2)}`,
    ].join('\n\n');
}
function readNumber(settings                         , path        )                     {
    const [section, key] = path.split('.');
    const parent = settings[section];
    if (parent === null || typeof parent !== 'object')
        return undefined;
    const value = (parent                           )[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
export function clampTuneValue(path        , value        )                     {
    const spec = TUNE_SPEC[path];
    if (spec === undefined || !Number.isFinite(value))
        return undefined;
    const clamped = Math.min(spec.max, Math.max(spec.min, value));
    if (spec.integer === true)
        return Math.round(clamped);
    return Math.round(clamped * 100) / 100;
}
export function buildTunePatch(settings                         , raw        , maxChanges        )             {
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
        return { ok: false, patch: {}, changes: [], summary: '', rejected: 0 };
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed))
        return { ok: false, patch: {}, changes: [], summary: '', rejected: 0 };
    const obj = parsed                           ;
    const summary = typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 400) : '';
    const limit = Math.max(1, Math.min(10, Math.floor(Number.isFinite(maxChanges) ? maxChanges : 5)));
    const patch                                          = {};
    const changes               = [];
    const seen = new Set        ();
    let rejected = 0;
    const list = Array.isArray(obj.changes) ? obj.changes : [];
    for (const item of list) {
        if (item === null || typeof item !== 'object')
            continue;
        const entry = item                           ;
        const path = typeof entry.path === 'string' ? entry.path.trim() : '';
        if (!(path in TUNE_SPEC) || seen.has(path)) {
            rejected += 1;
            continue;
        }
        if (typeof entry.value !== 'number' || !Number.isFinite(entry.value)) {
            rejected += 1;
            continue;
        }
        const to = clampTuneValue(path, entry.value);
        const from = readNumber(settings, path);
        if (to === undefined || from === undefined || to === from) {
            rejected += 1;
            continue;
        }
        if (changes.length >= limit) {
            rejected += 1;
            continue;
        }
        seen.add(path);
        const [section, key] = path.split('.');
        if (section === undefined || key === undefined)
            continue;
        const currentSection = patch[section] ?? {};
        currentSection[key] = to;
        patch[section] = currentSection;
        const reason = typeof entry.reason === 'string' ? entry.reason.trim().slice(0, 200) : '';
        changes.push({ path, from, to, reason });
    }
    return { ok: true, patch, changes, summary, rejected };
}
export function inverseTunePatch(changes                       )                                          {
    const patch                                          = {};
    for (const change of changes) {
        const to = clampTuneValue(change.path, change.from);
        if (to === undefined)
            continue;
        const [section, key] = change.path.split('.');
        if (section === undefined || key === undefined)
            continue;
        const current = patch[section] ?? {};
        current[key] = to;
        patch[section] = current;
    }
    return patch;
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
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 60000);
        timer.unref?.();
        let raw = '';
        try {
            for await (const chunk of deps.stream({
                provider,
                model,
                system: TUNE_SYSTEM_PROMPT,
                messages: [{ role: 'user', content: [{ type: 'text', text: buildTunePrompt({ ...deps.input, maxChanges: deps.cfg.maxChanges }) }] }],
                maxTokens: 1000,
                signal: controller.signal,
            })) {
                if (chunk?.type === 'text-delta' && typeof chunk.text === 'string')
                    raw += chunk.text;
                else if (chunk?.type === 'finish' && chunk.reason?.kind === 'error') {
                    return { status: 'failed', reasonCode: 'tune_failed', provider, model };
                }
            }
        }
        finally {
            clearTimeout(timer);
        }
        const result = buildTunePatch(deps.settings, raw, deps.cfg.maxChanges);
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