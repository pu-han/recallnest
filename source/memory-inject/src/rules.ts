import type { MemoryRecord } from 'dsh-memory';
import { escapeTemplateBraces } from './braces.ts';
import { estimateTokens, type RulesSettings } from '../../memory-local/src/kernel.ts';
import { supersededIds } from './digest.ts';
export const RULES_HEADER = '以下是必须遵守的硬性规则（来自 kind=rule 的记忆，只注入摘要；每条开头的短 ID 可用于取全文，' +
    '需要原文或细节时用 memory_get 按 ID 获取。除非用户明确要求破例，否则按它做）：';
export const RULES_DELTA_HEADER = '以下是新增或变更的硬性规则（来自 kind=rule 的记忆，只注入摘要；' +
    '需要原文或细节时用 memory_get 按 ID 获取；从现在起按它做）：';
const MANDATORY_TAGS = new Set(['mandatory', 'pinned', '必含', '强制']);
export function isMandatoryRule(record: MemoryRecord): boolean {
    return (record.tags ?? []).some((tag) => {
        const value = String(tag).trim().toLowerCase();
        return MANDATORY_TAGS.has(value) || value.startsWith('mandatory:') || value.startsWith('pinned:');
    });
}
export function ruleLine(record: MemoryRecord): string {
    return `- \`${record.id.slice(0, 8)}\` ${record.content.replace(/\s+/g, ' ').slice(0, 240)}`;
}
export function orderRules(records: readonly MemoryRecord[]): MemoryRecord[] {
    return [...records].sort((a, b) => Number(isMandatoryRule(b)) - Number(isMandatoryRule(a)) ||
        b.importance - a.importance ||
        b.updatedAt - a.updatedAt ||
        a.content.localeCompare(b.content));
}
export interface RulesStats {
    candidates: number;
    active: number;
    injected: number;
    omittedTopK: number;
    omittedBudget: number;
    omittedSuperseded: number;
    mandatory: number;
    mandatoryInjected: number;
    mandatoryOmitted: number;
    truncated: boolean;
    injectedIds: string[];
    injectedEntries: Array<{
        id: string;
        updatedAt: number;
    }>;
    omitted: Array<{
        id: string;
        reason: 'top_k' | 'budget' | 'superseded';
    }>;
    omittedIds: string[];
}
export interface RulesRender {
    [key: string]: any;
    errorCode?: string;
    text: string;
    tokens: number;
    count: number;
    stats: RulesStats;
}
function renderLines(records: readonly MemoryRecord[], header: string, cfg: RulesSettings, budget: number): RulesRender {
    const retired = supersededIds(records);
    const active: MemoryRecord[] = [];
    let omittedSuperseded = 0;
    const omitted: Array<{
        id: string;
        reason: 'top_k' | 'budget' | 'superseded';
    }> = [];
    for (const record of records) {
        if (retired.has(record.id)) {
            omittedSuperseded += 1;
            omitted.push({ id: record.id, reason: 'superseded' });
            continue;
        }
        active.push(record);
    }
    let tokens = estimateTokens(header) + 4;
    const lines: string[] = [];
    const injectedIds: string[] = [];
    const injectedEntries: Array<{
        id: string;
        updatedAt: number;
    }> = [];
    let omittedTopK = 0;
    let omittedBudget = 0;
    let budgetExhausted = false;
    let mandatoryInjected = 0;
    let mandatoryOmitted = 0;
    const mandatoryTotal = active.filter(isMandatoryRule).length;
    for (const [index, record] of orderRules(active).entries()) {
        const mandatory = isMandatoryRule(record);
        if (index >= cfg.maxItems) {
            omittedTopK += 1;
            omitted.push({ id: record.id, reason: 'top_k' });
            if (mandatory)
                mandatoryOmitted += 1;
            continue;
        }
        if (budgetExhausted) {
            omittedBudget += 1;
            omitted.push({ id: record.id, reason: 'budget' });
            if (mandatory)
                mandatoryOmitted += 1;
            continue;
        }
        const line = ruleLine(record);
        const cost = estimateTokens(line) + 1;
        if (tokens + cost > budget) {
            budgetExhausted = true;
            omittedBudget += 1;
            omitted.push({ id: record.id, reason: 'budget' });
            if (mandatory)
                mandatoryOmitted += 1;
            continue;
        }
        lines.push(line);
        injectedIds.push(record.id);
        injectedEntries.push({ id: record.id, updatedAt: record.updatedAt });
        tokens += cost;
        if (mandatory)
            mandatoryInjected += 1;
    }
    const statsBase = {
        candidates: records.length,
        active: active.length,
        injected: lines.length,
        omittedTopK,
        omittedBudget,
        omittedSuperseded,
        mandatory: mandatoryTotal,
        mandatoryInjected,
        mandatoryOmitted,
        truncated: omitted.length > 0,
        injectedIds,
        injectedEntries,
        omitted,
        omittedIds: omitted.map((entry) => entry.id),
    };
    if (lines.length === 0 && active.length === 0) {
        return { text: '', tokens: 0, count: 0, stats: statsBase };
    }
    const notes: string[] = [];
    const noBody = lines.length === 0 && mandatoryOmitted === 0;
    const omittedCount = omittedTopK + omittedBudget;
    if (!noBody && omittedCount > 0) {
        const parts: string[] = [];
        if (omittedTopK > 0)
            parts.push(`条数上限 ${omittedTopK}`);
        if (omittedBudget > 0)
            parts.push(`预算 ${omittedBudget}`);
        notes.push(`（另有 ${omittedCount} 条规则未展示：${parts.join(' / ')}；需要时用 memory_search 查 kind=rule）`);
    }
    if (!noBody && mandatoryOmitted > 0) {
        notes.push(`（警告：${mandatoryOmitted} 条 mandatory / pinned 规则未展示，当前规则不完整）`);
    }
    const text = [lines.length > 0 ? `${header}\n${lines.join('\n')}` : '', ...notes].filter(Boolean).join('\n');
    const extraTokens = notes.reduce((sum, note) => sum + estimateTokens(note) + 1, 0);
    return {
        text: escapeTemplateBraces(text),
        tokens: tokens + extraTokens,
        count: lines.length,
        stats: {
            ...statsBase,
            truncated: omittedCount > 0,
        },
    };
}
export function renderRules(records: readonly MemoryRecord[], cfg: RulesSettings): RulesRender {
    return renderLines(records, RULES_HEADER, cfg, cfg.tokenBudget);
}
export function renderRulesBlock(records: readonly MemoryRecord[], cfg: RulesSettings): string | null {
    const text = renderRules(records, cfg).text;
    return text === '' ? null : text;
}
export function renderRulesDelta(records: readonly MemoryRecord[], cfg: RulesSettings): RulesRender {
    return renderLines(records, RULES_DELTA_HEADER, cfg, Math.max(cfg.tokenBudget, 600));
}
export function renderRulesDeltaBlock(records: readonly MemoryRecord[], cfg: RulesSettings): string | null {
    const text = renderRulesDelta(records, cfg).text;
    return text === '' ? null : text;
}
export interface HistoryMessageView {
    role: string;
    content: ReadonlyArray<{
        type: string;
        text?: string;
    }>;
    source?: {
        kind?: string;
    };
}
export function messageText(message: HistoryMessageView): string {
    return (message.content ?? [])
        .filter((block) => block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text as string)
        .join('\n');
}
export function extractSection(text: string, header: string): string | undefined {
    const at = text.indexOf(header);
    if (at < 0)
        return undefined;
    const rest = text.slice(at + header.length);
    const end = rest.indexOf('\n\n');
    return end < 0 ? rest : rest.slice(0, end);
}
export function sectionLines(section: string | undefined): string[] {
    if (!section)
        return [];
    return section
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('- '));
}
export function latestSystemText(history: readonly HistoryMessageView[]): string | undefined {
    for (let i = history.length - 1; i >= 0; i--) {
        const message = history[i];
        if (message?.role !== 'system')
            continue;
        const text = messageText(message);
        if (text.length > 0)
            return text;
    }
    return undefined;
}
export function seenRuleLines(history: readonly HistoryMessageView[]): Set<string> {
    const seen = new Set<string>();
    const systemText = latestSystemText(history);
    if (systemText !== undefined) {
        for (const line of sectionLines(extractSection(systemText, RULES_HEADER)))
            seen.add(line);
    }
    for (const message of history) {
        if (message.role !== 'user' || message.source?.kind !== 'memory')
            continue;
        for (const line of sectionLines(extractSection(messageText(message), RULES_DELTA_HEADER)))
            seen.add(line);
    }
    return seen;
}
