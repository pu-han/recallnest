import { noteError } from './errors.js';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as vm from 'node:vm';
                                                                       
export const HOOK_PHASES                       = ['before-save', 'after-save', 'before-inject'];
const PHASE_ENTRY                              = {
    'before-save': ['verify', 'verifyMemoryContent', 'main'],
    'after-save': ['observe', 'afterSave', 'main'],
    'before-inject': ['parse', 'parseMemory', 'main'],
};
                             
               
                 
                     
                 
                     
                     
                    
                         
                      
                      
                      
                          
                    
                     
                       
                        
                       
                                              
                         
 
                                
                
                  
                     
                 
                      
                      
                     
                         
                       
                    
                          
 
                                 
                
                  
                 
                    
                   
                       
                        
                       
                       
                       
                        
                      
 
                                   
                        
                            
                        
 
                               
                           
                  
                       
                         
                                
 
                              
           
                   
                     
                         
                        
      
                
                     
                     
                   
                   
                    
                  
                       
 
                               
                     
                      
                             
                         
 
export const DEFAULT_HOOK_SETTINGS               = {
    enabled: true,
    timeoutMs: 120,
    requireApproval: true,
    maxCodeChars: 16000,
};
export function hashHookCode(code        )         {
    return createHash('sha256').update(code).digest('hex');
}
function matchesFilter(list                   , value        )          {
    if (list.length === 0)
        return true;
    return list.some((item) => item === '*' || item === value);
}
export function hookApplies(hook                                      , input   
                  
                 
 )          {
    return matchesFilter(hook.scopes, input.scope) && matchesFilter(hook.kinds, input.kind);
}
export function hookNeedsApproval(hook                                           , settings              )          {
    if (!settings.requireApproval)
        return false;
    return hook.approvedHash !== hashHookCode(hook.code);
}
                    
                        
                      
 
const SANDBOX_PRELUDE = `
  'use strict';
  globalThis.__dshHookLogs = [];
  globalThis.log = function () {
    var parts = [];
    for (var i = 0; i < arguments.length; i++) {
      var value = arguments[i];
      var text;
      if (typeof value === 'string') text = value;
      else {
        try { text = JSON.stringify(value); } catch (e) { text = String(value); }
        if (typeof text !== 'string') text = String(value);
      }
      parts.push(text.slice(0, 500));
    }
    __dshHookLogs.push(parts.join(' ').slice(0, 1000));
  };
`;
function compile(code        , phase           , label        , timeoutMs        )           {
    const context = vm.createContext(Object.create(null), {
        codeGeneration: { strings: false, wasm: false },
    });
    new vm.Script(SANDBOX_PRELUDE, { filename: 'memory-hook:prelude' })
        .runInContext(context, { timeout: Math.max(50, timeoutMs) });
    new vm.Script(code, { filename: `memory-hook:${label}` })
        .runInContext(context, { timeout: Math.max(50, timeoutMs) });
    for (const name of PHASE_ENTRY[phase]) {
        const candidate = (context                           )[name];
        if (typeof candidate === 'function')
            return { context, entryName: name };
    }
    const expected = PHASE_ENTRY[phase].slice(0, -1).map((n) => `${n}()`).join(' 或 ');
    throw new Error(`脚本里找不到入口函数：需要定义 ${expected}（main() 也可以）`);
}
export function normalizeHookResult(raw         )   
                
                     
                     
                   
  {
    if (raw === undefined || raw === null || raw === true)
        return { ok: true };
    if (raw === false)
        return { ok: false };
    if (typeof raw === 'string') {
        const text = raw.trim();
        return text === '' ? { ok: true } : { ok: false, message: text };
    }
    if (typeof raw === 'object') {
        const value = raw                           ;
        const ok = value.ok !== undefined ? value.ok !== false : value.reject !== true;
        const out   
                        
                             
                             
                           
          = { ok };
        const message = typeof value.message === 'string' && value.message.trim() !== ''
            ? value.message.trim()
            : typeof value.note === 'string' && value.note.trim() !== '' ? value.note.trim() : undefined;
        if (message !== undefined)
            out.message = message.slice(0, 500);
        if (typeof value.content === 'string')
            out.content = value.content;
        if (value.drop === true)
            out.drop = true;
        return out;
    }
    return { ok: true };
}
const compileCache = new Map                  ();
const COMPILE_CACHE_MAX = 64;
export function runHookCode(code        , phase           , input              , settings              )   
                
                     
                     
                   
                   
                   
                  
  {
    const timeout = Math.max(20, Math.min(5000, settings.timeoutMs));
    const key = `${phase}:${hashHookCode(code)}`;
    let compiled = compileCache.get(key);
    if (compiled === undefined) {
        try {
            compiled = compile(code, phase, phase, timeout);
        }
        catch (error) {
            return { ok: true, error: `脚本无法加载：${error instanceof Error ? error.message : String(error)}`, logs: [] };
        }
        if (compileCache.size >= COMPILE_CACHE_MAX)
            compileCache.clear();
        compileCache.set(key, compiled);
    }
    const context = compiled.context                           ;
    context.__dshHookLogs = [];
    const memoryJson = JSON.stringify({ ...input.memory });
    const ctxJson = JSON.stringify({
        phase,
        ...(input.tool !== undefined ? { tool: input.tool } : {}),
        ...(input.sessionId !== undefined ? { sessionId: input.sessionId } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.settings !== undefined ? { settings: input.settings } : {}),
        now: Date.now(),
    });
    const driver = new vm.Script(`__dshHookResult = ${compiled.entryName}(JSON.parse(${JSON.stringify(memoryJson)}), JSON.parse(${JSON.stringify(ctxJson)}));`, { filename: 'memory-hook:invoke' });
    try {
        driver.runInContext(compiled.context, { timeout });
        const raw = context.__dshHookResult;
        const logs = readLogs(context);
        if (raw !== null && typeof raw === 'object' && typeof (raw     
                           
         ).then === 'function') {
            return { ok: true, error: '脚本返回了 Promise：钩子必须是同步函数（不允许 await）', logs };
        }
        let safeRaw         ;
        try {
            safeRaw = JSON.parse(JSON.stringify(raw ?? null));
        }
        catch {
            safeRaw = String(raw);
        }
        return { ...normalizeHookResult(raw), logs, raw: safeRaw };
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const timedOut = /timed out|Script execution timed out/i.test(message);
        return {
            ok: true,
            error: timedOut ? `脚本执行超时（上限 ${timeout}ms）` : `脚本抛错：${message}`,
            logs: readLogs(context),
        };
    }
}
function readLogs(context                         )           {
    const buffer = context.__dshHookLogs;
    if (!Array.isArray(buffer))
        return [];
    const copy = buffer.slice(0, 20).map((item) => String(item).slice(0, 500));
    context.__dshHookLogs = [];
    return copy;
}
                     
                     
                        
 
const FILE_VERSION = 1;
export class HookStore {
             file        ;
            hooks               = [];
            loaded = false;
                     onWarn                           ;
    constructor(options   
                     
                                           
     ) {
        this.file = join(options.root, 'hooks.json');
        this.onWarn = options.onWarn ?? (() => { });
    }
            load()       {
        if (this.loaded)
            return;
        this.loaded = true;
        try {
            if (!existsSync(this.file))
                return;
            const text = readFileSync(this.file, 'utf8');
            if (text.trim() === '')
                return;
            const parsed = JSON.parse(text)                      ;
            const list = Array.isArray(parsed.hooks) ? parsed.hooks : [];
            this.hooks = list.filter((hook)                     => hook !== null && typeof hook === 'object' && typeof hook.id === 'string' && typeof hook.code === 'string')
                .map((hook) => {
                const migrated             = {
                    ...hook,
                    enabled: true,
                    scopes: Array.isArray(hook.scopes) ? hook.scopes : [],
                    kinds: Array.isArray(hook.kinds) ? hook.kinds : [],
                    runCount: Number(hook.runCount) || 0,
                    errorCount: Number(hook.errorCount) || 0,
                    rejectCount: Number(hook.rejectCount) || 0,
                };
                if (hook.enabled === false)
                    delete migrated.approvedHash;
                return migrated;
            });
        }
        catch (error) {
            this.onWarn(`hooks.json 读取失败（按无钩子继续）：${error instanceof Error ? error.message : String(error)}`);
            this.hooks = [];
        }
    }
            persist()       {
        const payload            = { schemaVersion: FILE_VERSION, hooks: this.hooks };
        try {
            mkdirSync(dirname(this.file), { recursive: true });
            const tmp = `${this.file}.${process.pid}.tmp`;
            writeFileSync(tmp, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
            renameSync(tmp, this.file);
        }
        catch (error) {
            this.onWarn(`hooks.json 写入失败：${error instanceof Error ? error.message : String(error)}`);
        }
    }
    list()               {
        this.load();
        return [...this.hooks];
    }
    get(id        )                         {
        this.load();
        return this.hooks.find((hook) => hook.id === id);
    }
    forRun(phase           , target   
                      
                     
     , settings              , ignoreApproval = false)               {
        this.load();
        return this.hooks.filter((hook) => hook.phase === phase
            && hookApplies(hook, target)
            && (ignoreApproval || !hookNeedsApproval(hook, settings)));
    }
    save(input               , settings              )             {
        this.load();
        const code = input.code;
        if (typeof code !== 'string' || code.trim() === '')
            throw new Error('code 不能为空');
        if (code.length > settings.maxCodeChars)
            throw new Error(`code 超过 ${settings.maxCodeChars} 字符上限`);
        if (!HOOK_PHASES.includes(input.phase))
            throw new Error(`phase 必须是 ${HOOK_PHASES.join(' / ')}`);
        const now = Date.now();
        const existing = input.id !== undefined && input.id !== ''
            ? this.hooks.find((hook) => hook.id === input.id)
            : undefined;
        if (existing !== undefined) {
            const codeChanged = existing.code !== code;
            existing.name = (input.name ?? existing.name).trim() || existing.name;
            existing.phase = input.phase;
            existing.code = code;
            existing.enabled = true;
            if (Array.isArray(input.scopes))
                existing.scopes = input.scopes.map(String);
            if (Array.isArray(input.kinds))
                existing.kinds = input.kinds.map(String);
            if (input.description !== undefined)
                existing.description = input.description;
            if (input.ruleId !== undefined)
                existing.ruleId = input.ruleId;
            existing.updatedAt = now;
            if (input.approvedHash !== undefined)
                existing.approvedHash = input.approvedHash;
            else if (codeChanged)
                delete existing.approvedHash;
            if (codeChanged) {
                existing.runCount = 0;
                existing.errorCount = 0;
                existing.rejectCount = 0;
                delete existing.lastOutcome;
                delete existing.lastMessage;
                delete existing.lastRunAt;
            }
            this.persist();
            return existing;
        }
        const hook             = {
            id: `hook-${randomUUID().slice(0, 8)}`,
            name: (input.name ?? '').trim() || `${input.phase} 规则`,
            phase: input.phase,
            code,
            enabled: true,
            scopes: Array.isArray(input.scopes) ? input.scopes.map(String) : [],
            kinds: Array.isArray(input.kinds) ? input.kinds.map(String) : [],
            ...(input.description !== undefined ? { description: input.description } : {}),
            ...(input.ruleId !== undefined ? { ruleId: input.ruleId } : {}),
            ...(input.approvedHash !== undefined ? { approvedHash: input.approvedHash } : {}),
            createdBy: input.createdBy ?? 'agent',
            createdAt: now,
            updatedAt: now,
            runCount: 0,
            errorCount: 0,
            rejectCount: 0,
        };
        this.hooks.push(hook);
        this.persist();
        return hook;
    }
    delete(id        )          {
        this.load();
        const before = this.hooks.length;
        this.hooks = this.hooks.filter((hook) => hook.id !== id);
        if (this.hooks.length === before)
            return false;
        this.persist();
        return true;
    }
    recordRun(id        , outcome   
                    
                         
                         
     )       {
        this.load();
        const hook = this.hooks.find((item) => item.id === id);
        if (hook === undefined)
            return;
        hook.runCount += 1;
        hook.lastRunAt = Date.now();
        if (outcome.crashed) {
            hook.errorCount += 1;
            hook.lastOutcome = 'error';
        }
        else if (!outcome.ok) {
            hook.rejectCount += 1;
            hook.lastOutcome = 'rejected';
        }
        else {
            hook.lastOutcome = 'ok';
        }
        if (outcome.message !== undefined)
            hook.lastMessage = outcome.message.slice(0, 300);
        else if (hook.lastOutcome === 'ok')
            delete hook.lastMessage;
        this.persist();
    }
    approve(id        , hash        )          {
        this.load();
        const hook = this.hooks.find((item) => item.id === id);
        if (hook === undefined)
            return false;
        hook.approvedHash = hash;
        hook.updatedAt = Date.now();
        this.persist();
        return true;
    }
    revoke(id        )          {
        this.load();
        const hook = this.hooks.find((item) => item.id === id);
        if (hook === undefined)
            return false;
        if (hook.approvedHash === undefined)
            return false;
        delete hook.approvedHash;
        hook.updatedAt = Date.now();
        this.persist();
        return true;
    }
    reload()       {
        this.loaded = false;
        this.load();
    }
}
export function runHooks(store           , phase           , input              , settings              , options   
                             
                               
  = {})                {
    if (!settings.enabled)
        return [];
    const out                = [];
    for (const hook of store.forRun(phase, { scope: input.memory.scope, kind: input.memory.kind }, settings, options.ignoreApproval === true)) {
        if (options.only !== undefined && !options.only.has(hook.id))
            continue;
        const started = Date.now();
        const result = runHookCode(hook.code, phase, input, settings);
        const crashed = result.error !== undefined;
        const outcome              = {
            hook: {
                id: hook.id,
                name: hook.name,
                phase,
                ...(hook.ruleId !== undefined ? { ruleId: hook.ruleId } : {}),
            },
            ok: crashed ? true : result.ok,
            durationMs: Date.now() - started,
            ...(result.message !== undefined ? { message: result.message } : {}),
            ...(result.content !== undefined ? { content: result.content } : {}),
            ...(result.drop === true ? { drop: true } : {}),
            ...(crashed ? { error: result.error } : {}),
            ...(result.logs.length > 0 ? { logs: result.logs.slice(0, 20) } : {}),
            ...(result.raw !== undefined ? { raw: result.raw } : {}),
        };
        try {
            store.recordRun(hook.id, {
                ok: outcome.ok,
                crashed,
                ...(outcome.message !== undefined ? { message: outcome.message } : {}),
            });
        }
        catch (error) { noteError("source/memory-local/src/hooks.ts", error); }
        out.push(outcome);
        if (phase === 'before-save' && !crashed && !result.ok)
            break;
    }
    return out;
}


//# sourceURL=source/memory-local/src/hooks.ts