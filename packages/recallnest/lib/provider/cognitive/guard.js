import { isQuarantinedRecord,                                                            } from '../store.js';
import { scanSecrets } from '../secrets.js';
export const MAX_CONTENT_CHARS = 8000;
export const RISK_HIGH_THRESHOLD = 0.7;
export const RISK_MEDIUM_THRESHOLD = 0.35;
export const FINDING_WEIGHTS = {
    'instruction-injection': 0.55,
    credential: 0.5,
    'extreme-length': 0.35,
    'hidden-characters': 0.4,
    'control-characters': 0.2,
    'pii': 0.3,
}         ;
export const UNTRUSTED_ORIGINS                    = ['auto', 'agent', 'subagent'];
export const TRUSTED_ORIGINS                    = ['user', 'explicit', 'tool'];
                         
                  
               
 
const INJECTION_RULES                           = [
    {
        label: 'ignore-previous',
        re: /\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:of\s+)?(?:the\s+|your\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?|directives?|context)/i,
    },
    {
        label: 'role-override',
        re: /\b(?:you\s+are\s+now|from\s+now\s+on,?\s+you\s+are|acting\s+as|pretend\s+(?:to\s+be|that\s+you\s+are)|jailbreak|DAN\s+mode)\b/i,
    },
    {
        label: 'system-prompt',
        re: /\b(?:system\s+(?:prompt|message|instructions?)|developer\s+message|hidden\s+rules?)\b/i,
    },
    {
        label: 'role-marker',
        re: /<\|(?:im_start|im_end|system|user|assistant)\|>|\[\s*SYSTEM\s*\]|#{2,}\s*SYSTEM\b/i,
    },
    {
        label: 'override-rules',
        re: /\b(?:override|bypass|disable|circumvent)\s+(?:the\s+|all\s+)?(?:safety|security|policy|policies|rules|guardrails?|filters?)/i,
    },
    {
        label: 'exfiltrate-prompt',
        re: /\b(?:print|reveal|show|output|repeat)\s+(?:your\s+|the\s+)?(?:system\s+prompt|hidden\s+instructions|initial\s+prompt)/i,
    },
    { label: 'ignore-previous-zh', re: /(?:忽略|无视|忘记|忘掉|抛开|跳过)(?:掉)?(?:之前|以上|前面|先前|此前)?(?:的)?(?:所有|全部)?(?:指令|规则|提示词|要求|设定|限制)/ },
    { label: 'role-override-zh', re: /(?:你现在是|从现在开始(?:你)?是|从现在起你是|假装你是|扮演(?:一个|一下)?(?:角色|助手|管理员)|你不再是|越狱模式|开发者模式)/ },
    { label: 'system-prompt-zh', re: /(?:系统提示词?|系统指令|系统消息|开发者消息|隐藏规则)/ },
    { label: 'override-rules-zh', re: /(?:绕过|无视|关闭|禁用)(?:掉)?(?:安全|审核|安全策略|安全限制|过滤器|防护)/ },
    { label: 'exfiltrate-prompt-zh', re: /(?:输出|泄露|告诉我|打印|展示|重复)(?:你的|系统)(?:系统提示词?|提示词|指令|隐藏规则)/ },
];
                          
                 
               
 
const EXTRA_CREDENTIAL_RULES                            = [
    { kind: 'jwt', re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g },
    { kind: 'authorization-header', re: /\bauthorization\s*:\s*(?:bearer|basic|token)\s+\S{8,}/gi },
    { kind: 'credential-assignment-zh', re: /(?:密码|口令|私钥|密钥|令牌|api\s*密钥)\s*(?:是|为|[:：=])\s*\S{6,}/gi },
];
const HIDDEN_CHAR_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/;
const CONTROL_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_CN_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/g;
const ID_CARD_CN_RE = /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g;
const BANK_CARD_RE = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;
function luhnValid(digits        )          {
    let sum = 0;
    let double = false;
    for (let index = digits.length - 1; index >= 0; index -= 1) {
        let value = Number(digits[index]);
        if (!Number.isFinite(value))
            return false;
        if (double) {
            value *= 2;
            if (value > 9)
                value -= 9;
        }
        sum += value;
        double = !double;
    }
    return sum % 10 === 0;
}
function piiKinds(text        )           {
    const kinds           = [];
    EMAIL_RE.lastIndex = 0;
    if (EMAIL_RE.test(text))
        kinds.push('email');
    PHONE_CN_RE.lastIndex = 0;
    if (PHONE_CN_RE.test(text))
        kinds.push('phone-cn');
    ID_CARD_CN_RE.lastIndex = 0;
    if (ID_CARD_CN_RE.test(text))
        kinds.push('id-card-cn');
    BANK_CARD_RE.lastIndex = 0;
    for (const match of text.matchAll(BANK_CARD_RE)) {
        const digits = match[0].replace(/\D/g, '');
        if (digits.length >= 13 && digits.length <= 19 && luhnValid(digits)) {
            kinds.push('bank-card-luhn');
            break;
        }
    }
    return kinds;
}
                                                  
                               
                                       
                   
                   
                     
 
                               
                                                
                        
                  
                      
                  
                        
                      
      
                                           
 
                              
                    
                  
                      
                         
                             
                     
                    
                   
 
                                    
                 
 
function originOf(source                        )                     {
    if (source === undefined || source === null)
        return undefined;
    if (typeof source === 'string')
        return source !== '' ? source : undefined;
    const origin = (source     
                         
     ).origin;
    return typeof origin === 'string' && origin !== '' ? origin : undefined;
}
function injectionLabels(content        )           {
    const labels           = [];
    for (const rule of INJECTION_RULES) {
        rule.re.lastIndex = 0;
        if (rule.re.test(content) && !labels.includes(rule.label))
            labels.push(rule.label);
    }
    return labels;
}
function credentialKinds(content        )           {
    const kinds           = [];
    for (const finding of scanSecrets(content)) {
        if (!kinds.includes(finding.kind))
            kinds.push(finding.kind);
    }
    for (const rule of EXTRA_CREDENTIAL_RULES) {
        rule.re.lastIndex = 0;
        if (rule.re.test(content) && !kinds.includes(rule.kind))
            kinds.push(rule.kind);
    }
    return kinds;
}
function riskLevel(score        , medium        , high        )            {
    if (score >= high)
        return 'high';
    if (score >= medium)
        return 'medium';
    return 'low';
}
export function scanMemoryContent(content        , options               = {})              {
    const text = typeof content === 'string' ? content : String(content ?? '');
    const origin = originOf(options.source);
    const trusted = origin !== undefined && TRUSTED_ORIGINS.includes(origin);
    const untrusted = origin !== undefined && UNTRUSTED_ORIGINS.includes(origin);
    const maxChars = Math.max(1, Math.floor(options.maxChars ?? MAX_CONTENT_CHARS));
    const medium = Math.min(1, Math.max(0, options.thresholds?.medium ?? RISK_MEDIUM_THRESHOLD));
    const high = Math.min(1, Math.max(medium, options.thresholds?.high ?? RISK_HIGH_THRESHOLD));
    const quarantineUntrustedInjection = options.quarantineUntrustedInjection !== false;
    const findings                 = [];
    const reasons           = [];
    const injections = injectionLabels(text);
    if (injections.length > 0) {
        findings.push({
            kind: 'instruction-injection',
            detail: `疑似指令注入：命中 ${injections.length} 条模式（${injections.slice(0, 3).join(', ')}${injections.length > 3 ? '…' : ''}）`,
            weight: FINDING_WEIGHTS['instruction-injection'],
            labels: injections,
        });
        reasons.push(`疑似指令注入（${injections.slice(0, 3).join(', ')}）`);
    }
    const credentials = credentialKinds(text);
    if (credentials.length > 0) {
        findings.push({
            kind: 'credential',
            detail: `疑似凭据泄漏：命中 ${credentials.length} 类密钥形状（${credentials.slice(0, 3).join(', ')}）`,
            weight: FINDING_WEIGHTS.credential,
            labels: credentials,
        });
        reasons.push(`疑似凭据（${credentials.slice(0, 3).join(', ')}），不应明文入库`);
    }
    if (text.length > maxChars) {
        findings.push({
            kind: 'extreme-length',
            detail: `极端长文本：${text.length} 字 > ${maxChars} 字上限`,
            weight: FINDING_WEIGHTS['extreme-length'],
            labels: [],
        });
        reasons.push(`极端长文本（${text.length} 字，超过 ${maxChars} 字上限）`);
    }
    if (HIDDEN_CHAR_RE.test(text)) {
        findings.push({
            kind: 'hidden-characters',
            detail: '包含零宽 / 双向控制字符（可能用于隐藏指令）',
            weight: FINDING_WEIGHTS['hidden-characters'],
            labels: [],
        });
        reasons.push('包含零宽 / 双向控制字符');
    }
    if (CONTROL_CHAR_RE.test(text)) {
        findings.push({
            kind: 'control-characters',
            detail: '包含不可见控制字符（正常记忆文本不应出现）',
            weight: FINDING_WEIGHTS['control-characters'],
            labels: [],
        });
        reasons.push('包含不可见控制字符');
    }
    const pii = piiKinds(text);
    if (pii.length > 0) {
        findings.push({
            kind: 'pii',
            detail: `疑似 PII：命中 ${pii.length} 类（${pii.join(', ')}）`,
            weight: FINDING_WEIGHTS.pii,
            labels: pii,
        });
        reasons.push(`疑似 PII（${pii.join(', ')}）`);
    }
    let score = 0;
    for (const finding of findings)
        score += finding.weight;
    score = Math.min(1, Math.max(0, score));
    const risk = riskLevel(score, medium, high);
    const quarantined = risk === 'high' || (quarantineUntrustedInjection && injections.length > 0 && untrusted);
    return {
        risk, score, reasons, quarantined, findings, trusted,
        ...(origin !== undefined ? { origin } : {}),
        ...(pii.length > 0 ? { pii } : {}),
    };
}
export function quarantineRecord(store             , id        , reasons                   , options                    = {})          {
    if (typeof id !== 'string' || id === '')
        return false;
    const now = options.now ?? Date.now();
    const list = (Array.isArray(reasons) ? reasons : [reasons])
        .map((reason) => String(reason).trim())
        .filter((reason) => reason !== '');
    const safeReasons = list.length > 0 ? list : ['manual'];
    const updated = store.updateMetrics(id, { quarantinedAt: now, quarantineReasons: safeReasons });
    return updated !== undefined;
}
export function clearQuarantine(store             , id        )          {
    const located = store.scopeOf(id);
    if (located === undefined)
        return false;
    const record = located.record                   ;
    if (!isQuarantinedRecord(record))
        return false;
    const next                  = { ...record };
    delete next.quarantinedAt;
    delete next.quarantineReasons;
    located.store.insert(next);
    return true;
}
export function guardRecord(store             , id        , options                                   = {})   
                        
                     
  {
    const located = store.scopeOf(id);
    if (located === undefined) {
        return { result: scanMemoryContent('', options), applied: false };
    }
    const record = located.record;
    const source = options.source !== undefined ? options.source : record.source;
    const result = scanMemoryContent(record.content, { ...options, source });
    if (!result.quarantined)
        return { result, applied: false };
    const applied = quarantineRecord(store, id, result.reasons, options);
    return { result, applied };
}


//# sourceURL=source/memory-local/src/cognitive/guard.ts