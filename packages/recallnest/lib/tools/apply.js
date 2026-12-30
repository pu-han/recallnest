import { noteError, scopeDisplayName, sessionShortId,               } from '../provider/kernel.js';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { memoryTools,                                                                                        } from './index.js';
import { renderBlockResult, renderEventsResult, renderExportResult, renderGetResult, renderHooksResult, renderImportResult, renderListResult, renderRestoreResult, renderScopesResult, renderSearchResult, renderStatusResult } from './render.js';
export const name = 'dsh-tool-memory';
export const inject = ['tools', 'memory'];
                                   
                                                    
                          
                           
 
                               
                                                    
                   
                          
                     
                                                           
                   
                          
              
                                                           
                   
                          
              
 
function sessionIdOf(exec         )                     {
    const session = (exec     
                 
                       
                             
              
          
                 )?.agent?.session;
    const id = session?.id;
    return typeof id === 'string' && id !== '' ? id : undefined;
}
export function apply(ctx     , config                   = {}) {
    const memory = ctx.memory                     ;
    const contextDedup = (exec         )                               => {
        if (config.contextDedup === false)
            return undefined;
        const sessionId = sessionIdOf(exec);
        if (sessionId === undefined)
            return undefined;
        try {
            const service = ctx.get('memoryContextDedup')                                   ;
            if (service === undefined || typeof service.seen !== 'function')
                return undefined;
            return {
                seen: (records) => service.seen(sessionId, records),
                markSummary: (records) => service.markSummary(sessionId, records),
                markContent: (records) => service.markContent(sessionId, records),
            };
        }
        catch {
            return undefined;
        }
    };
    const opts                     = {
        getService: () => memory,
        defaultScope: config.defaultScope ?? 'session',
        projectScope: config.projectScope,
        contextDedup,
    };
    const tools = memoryTools(opts);
    const labelFor = (scope          , agent         )         => {
        if (!scope.startsWith('session:'))
            return scopeDisplayName(scope);
        const id = scope.slice('session:'.length);
        const short = sessionShortId(id);
        try {
            const session = (agent     
                           
                                
                  
                         )?.session;
            if (session?.id === id) {
                const titles = ctx.get?.('sessionTitle');
                const snapshot = titles?.get?.(session);
                const title = snapshot?.title;
                if (typeof title === 'string' && title.length > 0)
                    return scopeDisplayName(scope, `${title}(${short})`);
            }
        }
        catch (error) { noteError("source/tool-memory/src/apply.ts", error); }
        return scopeDisplayName(scope);
    };
    const renderScope = (scope          , agent         )         => labelFor(scope, agent);
    const scopeSummary = (value   
                            
                          
                            
           
     , agent         )         => {
        const stats = value.scopeStats ?? [];
        if (stats.length === 0)
            return '';
        const lines = stats.slice(0, 20).map((s) => `${renderScope(s.scope, agent)}(${s.records})`);
        const rest = stats.length - lines.length;
        return `作用域：${lines.join('、')}${rest > 0 ? `，…另有 ${rest} 个` : ''}`;
    };
    const register =       (spec                , render                                              )       => {
        ctx.tools.register(defineTool({
            name: spec.name,
            description: spec.description,
            parameters: spec.parameters         ,
            output: {
                schema: { type: 'json' },
                render: (_args         , value   , exec          ) => [{ type: 'text', text: render(value, _args     , exec) }],
            },
            execute: (args   , exec       ) => spec.execute(args, exec),
        }));
    };
    register(tools.memory_save, (value, _args, _exec) => {
        const head = value.deduped
            ? `已更新既有记忆（内容相同，去重）：${value.id} @ ${value.scope}`
            : `已保存记忆 ${value.id} @ ${value.scope}`;
        const correctionLine = value.supersedes === undefined
            ? ''
            : `\n已用本条修正旧记忆 ${value.supersedes.id}${value.supersedes.scope !== undefined ? `（旧记录在 ${value.supersedes.scope}）` : ''}`;
        const tail = correctionLine;
        const hook = value.hook;
        if (hook === undefined)
            return `${head}${tail}`;
        const approvalText                         = {
            approved: '已获批准，会按设定时机运行',
            rejected: '用户拒绝批准，**不会运行**（改脚本或让用户批准后才生效）',
            timeout: '等待批准超时，**不会运行**',
            unavailable: '当前环境无法审批，**不会运行**',
            unsupported: '当前 provider 不支持钩子，脚本未登记',
            'not-needed': '无需批准',
        };
        const state = hook.approval.startsWith('save-failed')
            ? `登记失败：${hook.approval.slice('save-failed: '.length)}`
            : approvalText[hook.approval] ?? hook.approval;
        return `${head}${tail}\n随附规则代码 ${hook.id !== '' ? `${hook.id} ` : ''}（${hook.phase}）：${state}`;
    });
    register(tools.memory_search, (value, _args, exec) => {
        const agent = (exec     
                            
                     )?.agent;
        return renderSearchResult(value, (scope) => renderScope(scope, agent));
    });
    register(tools.memory_status, (value) => renderStatusResult(value));
    register(tools.memory_forget, (value) => (value.removed === 0 ? '没有匹配的记忆。' : `已删除 ${value.removed} 条记忆。`));
    register(tools.memory_list, (value, _args, exec) => {
        const agent = (exec     
                            
                     )?.agent;
        const body = renderListResult(value, (scope) => renderScope(scope, agent));
        const summary = scopeSummary(value, agent);
        return [body, summary].filter((part) => part !== '').join('\n');
    });
    register(tools.memory_scopes, (value, _args, exec) => {
        const agent = (exec     
                            
                     )?.agent;
        return renderScopesResult(value, (scope) => renderScope(scope, agent));
    });
    register(tools.memory_get, (value, _args, exec) => {
        const agent = (exec     
                            
                     )?.agent;
        return renderGetResult(value, (scope) => renderScope(scope, agent));
    });
    register(tools.memory_block, (value, _args, exec) => {
        const agent = (exec     
                            
                     )?.agent;
        return renderBlockResult(value, (scope) => renderScope(scope, agent));
    });
    register(tools.memory_insight, (value) => {
        const data = value     
                      
                                 
              
                             
                               
                                  
                                
               
                                   
                                  
                           
                                 
               
                          
                                
                            
                             
                                
                   
                                   
                                  
                             
                                   
                               
              
                  
                                   
                                  
                             
                                   
                               
              
         ;
        if (typeof data.evaluated === 'boolean') {
            if (!data.evaluated) {
                const hint = typeof data.hint === 'string' && data.hint !== '' ? `\n${data.hint}` : '';
                return `重排对照：未评估（${data.reason ?? '不可用'}）${hint}`;
            }
            const pct = (value         )         => `${Math.round((typeof value === 'number' ? value : 0) * 100)}%`;
            const num = (value         )         => (typeof value === 'number' ? value.toFixed(3) : '0.000');
            const off = data.off ?? {};
            const on = data.on ?? {};
            const delta = typeof data.deltaScore === 'number' ? data.deltaScore : 0;
            return [
                `重排对照（硬样本 ${data.sampled ?? 0} 条）：`,
                `- 关：Recall@5 ${pct(off.recallAt5)} · nDCG@10 ${num(off.ndcgAt10)} · MRR ${num(off.mrr)} · ${off.latencyMs ?? 0}ms`,
                `- 开：Recall@5 ${pct(on.recallAt5)} · nDCG@10 ${num(on.ndcgAt10)} · MRR ${num(on.mrr)} · ${on.latencyMs ?? 0}ms`,
                `- 差值：score ${delta >= 0 ? '+' : ''}${delta.toFixed(3)}`,
            ].join('\n');
        }
        if (Array.isArray(data.items)) {
            if (data.items.length === 0) {
                const hint = typeof data.hint === 'string' && data.hint !== '' ? `\n${data.hint}` : '';
                return `自发联想：没有找到相关记忆（库为空或种子为空）${hint}`;
            }
            return ['自发联想（由当前目标 / 画像触发）：', ...data.items.map((item) => `- ${item.content ?? ''}`)].join('\n');
        }
        const active = (data.signals ?? []).filter((signal) => signal.severity !== 'ok');
        const head = `自省：${data.totals?.records ?? 0} 条记忆，${active.length} 项需要关注`;
        const lines = active.map((signal) => `- ${signal.label ?? ''}：${signal.detail ?? ''}`);
        if (data.reflectionId !== undefined)
            lines.push(`已写反思候选 ${data.reflectionId}`);
        else if (Array.isArray(data.suggestions) && data.suggestions.length > 0)
            lines.push(`建议：${data.suggestions.join(' ')}`);
        return [head, ...lines].join('\n');
    });
    register(tools.memory_maintain, (value) => {
        const data = value     
                            
                             
                             
                              
                                
                                  
                                  
                                        
                      
                               
              
         ;
        const parts           = [];
        if (data.purged)
            parts.push(`清理过期 ${data.purged}`);
        if (data.evicted)
            parts.push(`容量淘汰 ${data.evicted}`);
        if (data.tombstones)
            parts.push(`清除墓碑 ${data.tombstones}`);
        if (data.dormant)
            parts.push(`转休眠 ${data.dormant}`);
        if (data.archived)
            parts.push(`归档低价值 ${data.archived}`);
        if (data.consolidated)
            parts.push(`巩固 ${data.consolidated}`);
        if (data.prunedScopes)
            parts.push(`回收空作用域 ${data.prunedScopes}`);
        if (data.attachmentsRemoved)
            parts.push(`清理附件 ${data.attachmentsRemoved}`);
        const head = parts.length > 0 ? `维护完成：${parts.join('，')}` : '维护完成：没有需要清理的内容';
        return data.health?.score !== undefined ? `${head}；健康分 ${data.health.score}/100` : head;
    });
    register(tools.memory_repair, (value) => {
        const data = value     
                          
                              
                            
                      
                             
                                 
                               
              
                            
                              
                               
                               
                                    
                                    
               
         ;
        const files = data.scopes ?? [];
        const bad = data.totalBad ?? 0;
        if (data.mode === 'fix') {
            const rewritten = files.filter((scope) => scope.rewritten === true);
            const detail = rewritten.length === 0 ? '没有需要修复的文件' : rewritten.map((scope) => `${scope.file ?? '?'}（隔离 ${scope.backupFile ?? ''}）`).join('、');
            const ledgerText = data.ledger?.ok === false ? `；ledger 校验失败：${data.ledger.error ?? ''}` : `；ledger ${data.ledger?.entries ?? 0} 条通过`;
            return `修复完成：${detail}${ledgerText}`;
        }
        const ledgerText = data.ledger?.ok === false ? `；ledger 校验失败：${data.ledger.error ?? ''}` : `；ledger ${data.ledger?.entries ?? 0} 条通过`;
        if (bad === 0)
            return `巡检通过：${files.length} 个文件无坏行${ledgerText}`;
        const detail = files.filter((scope) => (scope.lines !== undefined && scope.valid !== undefined)).map((scope) => `${scope.file ?? '?'} 坏行 ${(scope.lines ?? 0) - (scope.valid ?? 0)}`).join('、');
        return `巡检发现问题：共 ${bad} 行无法解析（${detail}）${ledgerText}`;
    });
    register(tools.memory_link, (value) => {
        const data = value                                                                                     ;
        return `${data.created === false ? '已存在关联' : '已建立关联'} ${data.relation ?? 'related'}：${data.from ?? ''} → ${data.to ?? ''}（${data.id ?? ''}）`;
    });
    register(tools.memory_timeline, (value) => {
        const data = value                                                                                                                                      ;
        const events = data.events ?? [];
        if (events.length === 0)
            return '时间线：这段时间没有记忆变更。';
        const lines = events.slice(0, 30).map((event) => {
            const at = typeof event.at === 'number' ? new Date(event.at).toISOString().replace('T', ' ').slice(0, 16) : '?';
            return `- ${at} [${event.action ?? '?'}] ${(event.id ?? '').slice(0, 8)} ${event.summary ?? ''}`;
        });
        const rest = events.length > lines.length ? `…另有 ${events.length - lines.length} 条` : '';
        return [`时间线（${data.count ?? events.length} 条）：`, ...lines, ...(rest !== '' ? [rest] : [])].join('\n');
    });
    register(tools.memory_pin, (value) => {
        const data = value                                     ;
        return `${data.pinned === false ? '已取消钉住' : '已钉住'} ${data.id ?? ''}`;
    });
    register(tools.memory_events, (value) => renderEventsResult(value));
    register(tools.memory_restore, (value) => renderRestoreResult(value));
    register(tools.memory_export, (value) => renderExportResult(value));
    register(tools.memory_import, (value) => renderImportResult(value));
    register(tools.memory_diff, (value) => {
        const data = value                                                                                                                                                                                                                  ;
        const versions = data.versions ?? [];
        if (versions.length === 0)
            return '版本链：没有找到版本。';
        const lines = versions.map((version) => {
            const at = typeof version.at === 'number' ? new Date(version.at).toISOString().replace('T', ' ').slice(0, 16) : '?';
            return `- ${at} ${(version.id ?? '').slice(0, 8)} ${version.kind ?? ''} ${(version.content ?? '').slice(0, 60)}`;
        });
        const changes = (data.diffs ?? []).map((diff) => `${(diff.from ?? '').slice(0, 8)} → ${(diff.to ?? '').slice(0, 8)}：${(diff.changed ?? []).join('/') || '无字段变化'}`);
        return [`版本链（${versions.length} 版）：`, ...lines, ...(changes.length > 0 ? ['字段变化：', ...changes] : [])].join('\n');
    });
    register(tools.memory_core, (value) => {
        const data = value     
                                     
                                 
                                 
               
                          
                     
                                 
              
                                  
                                 
         ;
        if (Array.isArray(data.versions))
            return `核心块 ${data.slot ?? ''} 共 ${data.versions.length} 个历史版本。`;
        if (typeof data.restoredFrom === 'number')
            return `核心块 ${data.slot ?? ''} 已恢复到 v${data.restoredFrom}。`;
        if (data.state !== undefined)
            return `核心块 ${data.slot ?? ''} 已更新为 v${data.state.version ?? '?'}。`;
        const lines           = [];
        for (const [slot, block] of Object.entries(data.blocks ?? {})) {
            const text = block?.content?.trim() ?? '';
            if (text !== '')
                lines.push(`${slot} (v${block?.version ?? 1}): ${text}`);
        }
        return lines.length > 0 ? lines.join('\n') : '核心记忆块为空。';
    });
    register(tools.memory_hooks, (value, _args, exec) => {
        const agent = (exec     
                            
                     )?.agent;
        return renderHooksResult(value, (scope) => renderScope(scope, agent));
    });
}


//# sourceURL=source/tool-memory/src/apply.ts