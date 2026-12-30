                                
                 
                  
                   
 
                    
                 
               
 
const RULES             = [
    { kind: 'private-key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
    { kind: 'api-key-sk', re: /\bsk-[A-Za-z0-9_-]{16,}\b/g },
    { kind: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
    { kind: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/g },
    { kind: 'slack-token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g },
    { kind: 'bearer-token', re: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/g },
    { kind: 'jwt', re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
    { kind: 'hf-token', re: /\bhf_[A-Za-z0-9]{20,}\b/g },
    { kind: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
    { kind: 'stripe-key', re: /\b(?:sk|rk)_(?:live|test)_[0-9A-Za-z]{16,}\b/g },
    { kind: 'npm-token', re: /\bnpm_[A-Za-z0-9]{36}\b/g },
    { kind: 'basic-auth-url', re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:[^\s/@]+@[^\s/]+/gi },
    { kind: 'telegram-bot-token', re: /\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/g },
    {
        kind: 'key-assignment',
        re: /\b(api[_-]?key|secret|token|password|passwd|pwd)\b\s*[:=]\s*['"]?[^\s'"]{8,}/gi,
    },
    { kind: 'cjk-credential', re: /(?:密码|密钥|秘钥|令牌|口令|凭据)\s*(?:是|为|[:：=])\s*[^\s，。；,;]{6,}/g },
];
export function scanSecrets(text        )                  {
    const found                  = [];
    for (const { kind, re } of RULES) {
        re.lastIndex = 0;
        let m                        ;
        while ((m = re.exec(text)) !== null) {
            found.push({ kind, index: m.index, length: m[0].length });
            if (m.index === re.lastIndex)
                re.lastIndex++;
        }
    }
    return found;
}
export function redactSecrets(text        )         {
    let out = text;
    for (const { kind, re } of RULES) {
        re.lastIndex = 0;
        out = out.replace(re, `[REDACTED:${kind}]`);
    }
    return out;
}


//# sourceURL=source/memory-local/src/secrets.ts