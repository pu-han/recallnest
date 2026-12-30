                                               
import { tokenize } from '../scoring.js';
                                                                                                                           
export const HARD_REPLAY_STYLES                         = ['window', 'chars', 'common2', 'cross', 'synonym', 'question', 'asof'];
export const NEGATIVE_REPLAY_QUERIES                    = [
    '火星殖民地的税率是多少',
    '量子香蕉星际贸易规则',
    '秦始皇的微信密码是什么',
    '如何用微波炉给手机充电',
    '蓝鲸的银行卡余额有多少',
    '南极企鹅的股票账户收益',
];
                               
               
                  
                  
                        
                      
                  
                       
 
                                   
               
                  
                 
                    
                    
                     
                     
                        
                       
                            
                      
 
                                
                    
                      
                      
                       
                
                     
 
                                       
                    
                 
                              
 
                                                     
                              
                                    
 
                                    
                   
                 
                                    
 
const QUERY_CHARS = 60;
const STOP_TOKENS = new Set(['的', '是', '了', '在', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这']);
const SYNONYM_GROUPS                                 = [
    ['安装', '部署'],
    ['升级', '更新'],
    ['配置', '设置'],
    ['报错', '错误'],
    ['记忆', '回忆'],
    ['服务器', '主机'],
    ['端口', 'port'],
    ['版本', 'version'],
    ['备份', '存档'],
    ['恢复', '还原'],
    ['删除', '移除'],
    ['测试', '验证'],
    ['模型', 'model'],
    ['浏览器', 'browser'],
    ['内核', 'kernel'],
    ['容器', 'container'],
    ['手机', '设备'],
    ['文件', '文档'],
    ['数据库', 'DB'],
    ['缓存', 'cache'],
    ['日志', 'log'],
    ['路径', '目录'],
    ['命令', '指令'],
    ['插件', 'plugin'],
    ['权限', '授权'],
    ['密码', '口令'],
    ['代理', 'proxy'],
    ['节点', 'node'],
    ['网络', 'net'],
    ['接口', 'API'],
    ['默认', '缺省'],
    ['用户', '使用者'],
    ['临时', '暂时'],
];
const QUESTION_BY_KIND                                   = {
    procedure: '怎么做',
    rule: '有什么要求',
    fact: '是什么',
    decision: '怎么定的',
    preference: '偏好是什么',
    state: '现在什么状态',
    todo: '还要做什么',
    note: '是什么情况',
    profile: '是什么',
};
function eligibleRecords(records                         , now        )                 {
    return records
        .filter((record) => typeof record.content === 'string' && record.content.trim() !== '')
        .filter((record) => {
            const extra = record                    
                                      
                                   
                                    
             ;
            if (extra.tombstonedAt !== undefined)
                return false;
            if (extra.expiredAt !== undefined && extra.expiredAt <= now)
                return false;
            if (extra.validUntil !== undefined && extra.validUntil <= now)
                return false;
            return true;
        })
        .sort((a, b) => a.id.localeCompare(b.id));
}
function pickRecords(eligible                         , limit        )                 {
    if (eligible.length === 0)
        return [];
    const count = Math.min(Math.max(limit, 1), eligible.length);
    const step = eligible.length / count;
    const picked                 = [];
    for (let index = 0; index < count; index += 1)
        picked.push(eligible[Math.floor(index * step)] );
    return picked;
}
export function buildReplaySamples(records                         , limit = 40, now = Date.now())                 {
    const picked = pickRecords(eligibleRecords(records, now), limit);
    return picked.map((record) => ({
        id: record.id,
        scope: record.scope,
        query: record.content.replace(/\s+/g, ' ').trim().slice(0, QUERY_CHARS),
        style: 'easy'         ,
    }));
}
export function synonymize(content        )         {
    let out = content;
    let changed = 0;
    for (const group of SYNONYM_GROUPS) {
        for (let index = 0; index < group.length; index += 1) {
            const term = group[index] ;
            if (!out.includes(term))
                continue;
            const replacement = group[(index + 1) % group.length] ;
            if (replacement === term || out.includes(replacement))
                continue;
            out = out.split(term).join(replacement);
            changed += 1;
            if (changed >= 4)
                return out;
            break;
        }
    }
    return out;
}
function questionForRecord(record              , content        )         {
    const tags = (Array.isArray(record.tags) ? record.tags : [])
        .map((tag) => String(tag).trim())
        .filter((tag) => tag !== '');
    const topic = tags.length > 0 ? tags.slice(0, 3).join(' ') : synonymize(content).slice(0, 20);
    const word = QUESTION_BY_KIND[String(record.kind ?? '')] ?? '是什么';
    return `${topic} ${word}？`;
}
function queryForStyle(record              , style             , df                     , content        )         {
    if (style === 'easy' || style === 'cross')
        return content.slice(0, QUERY_CHARS);
    if (style === 'window')
        return [...content].slice(14, 44).join('').trim();
    if (style === 'chars')
        return [...content.slice(0, 80)].filter((char) => /[\u3400-\u4dbf\u4e00-\u9fff]/.test(char)).join('');
    if (style === 'synonym') {
        const replaced = synonymize(content);
        return replaced === content ? '' : replaced.slice(0, QUERY_CHARS);
    }
    if (style === 'question')
        return questionForRecord(record, content);
    const tokens = [...new Set(tokenize(content))]
        .filter((token) => token.length >= 2 && !STOP_TOKENS.has(token) && !/^\d+$/.test(token))
        .sort((a, b) => (df.get(b) ?? 0) - (df.get(a) ?? 0) || a.localeCompare(b));
    return tokens.slice(0, 2).join(' ');
}
export function buildHardReplaySamples(records                         , options                    = {})                 {
    const now = options.now ?? Date.now();
    const limit = options.limit ?? 20;
    const styles = options.styles ?? ['easy', ...HARD_REPLAY_STYLES];
    const eligible = eligibleRecords(records, now);
    const df = new Map                ();
    for (const record of eligible) {
        for (const token of new Set(tokenize(String(record.content ?? ''))))
            df.set(token, (df.get(token) ?? 0) + 1);
    }
    const allScopes = [...new Set(eligible.map((record) => record.scope))];
    const samples                 = [];
    for (const record of pickRecords(eligible, limit)) {
        const content = String(record.content ?? '').replace(/\s+/g, ' ').trim();
        for (const style of styles) {
            if (style === 'asof' || style === 'negative')
                continue;
            const query = queryForStyle(record, style, df, content);
            if (query.length < 2)
                continue;
            samples.push({
                id: record.id,
                scope: record.scope,
                query,
                style,
                ...(style === 'cross' ? { scopes: allScopes } : {}),
            });
        }
    }
    if (styles.includes('negative')) {
        const scopes = [...new Set(records.map((record) => record.scope))];
        if (scopes.length > 0) {
            for (const query of NEGATIVE_REPLAY_QUERIES) {
                samples.push({
                    id: '',
                    scope: scopes[0] ,
                    query,
                    style: 'negative',
                    negative: true,
                    scopes,
                });
            }
        }
    }
    if (styles.includes('asof')) {
        const expired = records
            .filter((record) => typeof record.content === 'string' && record.content.trim() !== '')
            .filter((record) => {
                const extra = record                    
                                          
                                        
                 ;
                return extra.tombstonedAt === undefined
                    && typeof extra.validUntil === 'number'
                    && Number.isFinite(extra.validUntil)
                    && extra.validUntil <= now;
            })
            .sort((a, b) => a.id.localeCompare(b.id));
        for (const record of pickRecords(expired, limit)) {
            const extra = record                    
                                   
             ;
            const query = String(record.content ?? '').replace(/\s+/g, ' ').trim().slice(0, QUERY_CHARS);
            if (query.length < 2)
                continue;
            samples.push({
                id: record.id,
                scope: record.scope,
                query,
                style: 'asof',
                asOf: extra.validUntil - 1,
            });
        }
    }
    return samples;
}
export function metricsOf(cases                             )                {
    const usable = cases.filter((item) => item.negative !== true);
    const sampled = usable.length;
    let hit1 = 0;
    let hit5 = 0;
    let hit10 = 0;
    let mrr = 0;
    let ndcg = 0;
    for (const item of usable) {
        if (item.hitAt1)
            hit1 += 1;
        if (item.hitAt5)
            hit5 += 1;
        if (item.hitAt10)
            hit10 += 1;
        if (item.rank >= 0) {
            mrr += 1 / (item.rank + 1);
            if (item.rank < 10)
                ndcg += 1 / Math.log2(item.rank + 2);
        }
    }
    return {
        sampled,
        recallAt1: sampled === 0 ? 0 : hit1 / sampled,
        recallAt5: sampled === 0 ? 0 : hit5 / sampled,
        recallAt10: sampled === 0 ? 0 : hit10 / sampled,
        mrr: sampled === 0 ? 0 : mrr / sampled,
        ndcgAt10: sampled === 0 ? 0 : ndcg / sampled,
    };
}
export function negativeSummaryOf(cases                             )                       {
    const negatives = cases.filter((item) => item.negative === true);
    const hits = negatives.filter((item) => item.falsePositive === true).length;
    return {
        sampled: negatives.length,
        hits,
        falsePositiveRate: negatives.length === 0 ? 0 : hits / negatives.length,
    };
}
export function summarizeByStyle(cases                             )                                {
    const groups = new Map                            ();
    for (const item of cases) {
        if (item.negative === true)
            continue;
        const key = item.style ?? 'easy';
        const list = groups.get(key);
        if (list === undefined)
            groups.set(key, [item]);
        else
            list.push(item);
    }
    const out                                = {};
    for (const [style, list] of groups)
        out[style] = metricsOf(list);
    return out;
}
                                
                  
                           
                                                                
 
export async function evaluateReplay(search                                                                           
               
                   
   , samples                         , options                         = {})                        {
    const opts = typeof options === 'number' ? { topK: options } : options;
    const topK = opts.topK ?? 10;
    const negativeFloor = opts.negativeFloor ?? 0.35;
    const equivalent = opts.equivalent ?? ((expectedId        , gotId        ) => expectedId === gotId);
    const cases                     = [];
    for (const sample of samples) {
        const hits = await search(sample.query, sample.scopes !== undefined && sample.scopes.length > 0 ? sample.scopes : [sample.scope], sample);
        const top = hits.slice(0, topK);
        const topIds = top.map((hit) => hit.id);
        if (sample.negative === true) {
            const scores = top.map((hit) => hit.score).filter((score)                  => typeof score === 'number' && Number.isFinite(score));
            const topScore = scores.length > 0 ? Math.max(...scores) : undefined;
            const falsePositive = topScore !== undefined ? topScore >= negativeFloor : top.length > 0;
            cases.push({
                id: sample.id,
                scope: sample.scope,
                rank: -1,
                hitAt1: false,
                hitAt5: false,
                hitAt10: false,
                topIds,
                negative: true,
                falsePositive,
                ...(topScore !== undefined ? { topScore } : {}),
                ...(sample.style !== undefined ? { style: sample.style } : {}),
            });
            continue;
        }
        const rank = topIds.findIndex((id) => equivalent(sample.id, id));
        cases.push({
            id: sample.id,
            scope: sample.scope,
            rank,
            hitAt1: rank === 0,
            hitAt5: rank >= 0 && rank < 5,
            hitAt10: rank >= 0 && rank < 10,
            topIds,
            ...(sample.style !== undefined ? { style: sample.style } : {}),
        });
    }
    const negative = negativeSummaryOf(cases);
    return { ...metricsOf(cases), cases, ...(negative.sampled > 0 ? { negative } : {}) };
}


//# sourceURL=source/memory-local/src/eval/real-replay.ts