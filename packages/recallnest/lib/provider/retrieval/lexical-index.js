import { isGenericCjkToken, tokenize } from '../scoring.js';
                                                    

                                     
                
                     
                             
 

                  
               
                   
                                  
                 
                   
 

                                  
         
                                                                             
 

const K1 = 1.2;
const B = 0.75;
const TAGS_WEIGHT = 1.5;

export function contentHash(content        , tags                               )         {
    let h = 2166136261;
    const text = tags === undefined || tags.length === 0 ? content : `${content}\u0000${tags.join('\u0000')}`;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

/**
 * 每个 scope 一份的倒排 + BM25 索引。
 *
 * 目的：把「每次查询都对全表 tokenize」降成「写入时增量维护 + 查询时只扫 postings」。
 * - upsert / remove / reconcile 都是 O(记录自身的 token 数)
 * - search 只访问查询词命中的文档，结果用有界 top-k 堆
 */
export class LexicalIndex {
                     docs = new Map                ();
                     postings = new Map                     ();
                     df = new Map                ();
                     tagPostings = new Map                     ();
                     tagsById = new Map                     ();
            bm25View                   = null;
            totalLength = 0;

    get size()         {
        return this.docs.size;
    }

    get avgLength()         {
        return this.docs.size === 0 ? 0 : this.totalLength / this.docs.size;
    }

    clear()       {
        this.docs.clear();
        this.postings.clear();
        this.df.clear();
        this.tagPostings.clear();
        this.tagsById.clear();
        this.bm25View = null;
        this.totalLength = 0;
    }

    has(id        )          {
        return this.docs.has(id);
    }

    upsert(record                    )       {
        if (record.id === undefined || record.id === '')
            return;
        const id = record.id;
        const content = record.content ?? '';
        this.remove(id);
        const termFreq = new Map                ();
        let length = 0;
        for (const token of tokenize(content)) {
            termFreq.set(token, (termFreq.get(token) ?? 0) + 1);
            length += 1;
        }
        for (const tag of record.tags ?? []) {
            for (const token of tokenize(String(tag))) {
                termFreq.set(token, (termFreq.get(token) ?? 0) + TAGS_WEIGHT);
                length += TAGS_WEIGHT;
            }
        }
        const attachments = (record                          
                                  
         ).attachments;
        if (Array.isArray(attachments)) {
            for (const item of attachments) {
                if (item === null || typeof item !== 'object')
                    continue;
                const entry = item     
                                      
                                   
                 ;
                for (const field of [entry.caption, entry.name]) {
                    if (typeof field !== 'string' || field.trim() === '')
                        continue;
                    for (const token of tokenize(field)) {
                        termFreq.set(token, (termFreq.get(token) ?? 0) + TAGS_WEIGHT);
                        length += TAGS_WEIGHT;
                    }
                }
            }
        }
        if (length === 0)
            return;
        const tagList           = [];
        for (const tag of record.tags ?? []) {
            const key = String(tag).toLowerCase();
            if (key !== '' && !tagList.includes(key))
                tagList.push(key);
        }
        const doc         = {
            id,
            length,
            termFreq,
            hash: contentHash(content, record.tags),
            tags: tagList,
        };
        this.docs.set(record.id, doc);
        this.totalLength += length;
        for (const token of termFreq.keys()) {
            let ids = this.postings.get(token);
            if (ids === undefined) {
                ids = new Set();
                this.postings.set(token, ids);
            }
            ids.add(id);
            this.df.set(token, (this.df.get(token) ?? 0) + 1);
        }
        this.bm25View = null;
    }

    remove(id        )       {
        const doc = this.docs.get(id);
        if (doc === undefined)
            return;
        this.docs.delete(id);
        const tags = this.tagsById.get(id);
        if (tags !== undefined) {
            for (const key of tags) {
                const ids = this.tagPostings.get(key);
                if (ids === undefined)
                    continue;
                ids.delete(id);
                if (ids.size === 0)
                    this.tagPostings.delete(key);
            }
            this.tagsById.delete(id);
        }
        this.totalLength -= doc.length;
        this.bm25View = null;
        for (const token of doc.termFreq.keys()) {
            const ids = this.postings.get(token);
            if (ids === undefined)
                continue;
            ids.delete(id);
            const df = (this.df.get(token) ?? 0) - 1;
            if (df <= 0)
                this.df.delete(token);
            else
                this.df.set(token, df);
            if (ids.size === 0)
                this.postings.delete(token);
        }
    }

    /** 加载/落盘后对账：内容没变的文档不重建，只处理新增/变更/删除。 */
    reconcile(records                              )       {
        const seen = new Set        ();
        for (const record of records) {
            if (record.id === undefined || record.id === '')
                continue;
            seen.add(record.id);
            const existing = this.docs.get(record.id);
            const hash = contentHash(record.content ?? '', record.tags);
            if (existing !== undefined && existing.hash === hash)
                continue;
            this.upsert(record);
        }
        for (const id of [...this.docs.keys()]) {
            if (!seen.has(id))
                this.remove(id);
        }
    }

    /** 标签邻居：取与给定标签集合有交集的记录，用于图扩展的候选邻域。 */
    byTags(tags                     , limit        )           {
        const seen = new Set        ();
        for (const tag of tags) {
            const ids = this.tagPostings.get(tag);
            if (ids === undefined)
                continue;
            for (const id of ids) {
                seen.add(id);
                if (seen.size >= limit)
                    return [...seen];
            }
        }
        return [...seen];
    }

    /** 与旧 lexicalScore 口径一致：命中词的 idf 和 / 查询词 idf 总和，0~1。 */
    lexicalRatio(id        , queryTokens                   )         {
        const doc = this.docs.get(id);
        if (doc === undefined)
            return 0;
        const n = this.docs.size;
        let hit = 0;
        let total = 0;
        for (const token of new Set(queryTokens)) {
            const df = this.postings.get(token)?.size ?? 0;
            const idf = Math.log(1 + n / (1 + df));
            total += idf;
            if (doc.termFreq.has(token))
                hit += idf;
        }
        return total > 0 ? hit / total : 0;
    }

    snapshot()                  {
        const docs                          = [];
        for (const doc of this.docs.values())
            docs.push([doc.id, doc.hash, doc.length, [...doc.tags], [...doc.termFreq.entries()]]);
        return { v: 1, docs };
    }

    restore(snapshot         )          {
        if (snapshot === null || typeof snapshot !== 'object'
            || (snapshot                   ).v !== 1 || !Array.isArray((snapshot                   ).docs))
            return false;
        this.clear();
        for (const entry of (snapshot                   ).docs) {
            if (!Array.isArray(entry) || entry.length < 5)
                continue;
            const [id, hash, length, tags, terms] = entry                                                               ;
            if (typeof id !== 'string' || id === '' || typeof length !== 'number' || !Array.isArray(terms))
                continue;
            const termFreq = new Map                ();
            let total = 0;
            for (const [token, tf] of terms) {
                if (typeof token !== 'string' || !(typeof tf === 'number' && tf > 0))
                    continue;
                termFreq.set(token, tf);
                total += tf;
            }
            if (termFreq.size === 0)
                continue;
            const doc         = { id, hash, length, termFreq, tags: Array.isArray(tags) ? tags : [] };
            this.docs.set(id, doc);
            this.totalLength += length > 0 ? length : total;
            for (const token of termFreq.keys()) {
                let ids = this.postings.get(token);
                if (ids === undefined) {
                    ids = new Set();
                    this.postings.set(token, ids);
                }
                ids.add(id);
                this.df.set(token, (this.df.get(token) ?? 0) + 1);
                this.bm25View = null;
            }
            for (const key of doc.tags) {
                let ids = this.tagPostings.get(key);
                if (ids === undefined) {
                    ids = new Set();
                    this.tagPostings.set(key, ids);
                }
                ids.add(id);
            }
            if (doc.tags.length > 0)
                this.tagsById.set(id, new Set(doc.tags));
        }
        return true;
    }

    hasContentHit(id        , queryTokens                   )          {
        const doc = this.docs.get(id);
        if (doc === undefined)
            return false;
        for (const token of queryTokens) {
            if (token.length >= 2 && doc.termFreq.has(token) && !isGenericCjkToken(token))
                return true;
        }
        return false;
    }

            idf(token        )         {
        const n = this.docs.size;
        const df = this.postings.get(token)?.size ?? 0;
        return Math.log(1 + (n - df + 0.5) / (df + 0.5));
    }

            scoreDoc(doc        , queryTokens                   )         {
        const k1 = K1;
        const b = B;
        const avg = Math.max(this.avgLength, 1e-6);
        let score = 0;
        for (const token of queryTokens) {
            const tf = doc.termFreq.get(token);
            if (tf === undefined || tf <= 0)
                continue;
            const norm = 1 - b + b * (doc.length / avg);
            score += this.idf(token) * ((tf * (k1 + 1)) / (tf + k1 * norm));
        }
        return score;
    }

    /** 查询期只走 postings，返回有界 top-k。 */
    search(queryTokens                   , limit        )            {
        const unique = [...new Set(queryTokens)];
        if (unique.length === 0 || this.docs.size === 0)
            return [];
        // 只用「有区分度」的词生成候选：df 超过一半文档的词 idf≈0，
        // 让它们参与候选并集只会把全库拉进来。所有词都高频时才退回全量。
        const n = this.docs.size;
        const selective = unique.filter((token) => {
            const df = this.postings.get(token)?.size ?? 0;
            return df > 0 && df <= Math.max(1, n * 0.5);
        });
        let used = selective.length > 0 ? selective : unique;
        // 中型以上库：若存在强区分度词（df ≤ 5% 或 ≤8），只由它们生成候选并集；
        // 高频词仍参与 BM25 打分，但不把海量仅靠常见词命中的文档拉进来。
        if (n > 2000) {
            const strong = used.filter((token) => (this.postings.get(token)?.size ?? 0) <= Math.max(8, n * 0.05));
            if (strong.length > 0)
                used = strong;
        }
        const candidates = new Set        ();
        // 超大库（>20 万条）从 df 最小的词开始取候选，凑够 limit×50 就停：
        // 避免常见词把候选并集拉到几十万。小库保持原语义（全并集），不影响既有召回与测试。
        if (n > 200_000 && used.length > 1) {
            const target = Math.max(2000, limit * 50);
            const ordered = [...used].sort((a, b) => (this.postings.get(a)?.size ?? 0) - (this.postings.get(b)?.size ?? 0));
            for (const token of ordered) {
                if (candidates.size >= target)
                    break;
                for (const id of this.postings.get(token) ?? []) {
                    candidates.add(id);
                    if (candidates.size >= target)
                        break;
                }
            }
        }
        else {
            for (const token of used) {
                const ids = this.postings.get(token);
                if (ids === undefined)
                    continue;
                for (const id of ids)
                    candidates.add(id);
            }
        }
        if (candidates.size === 0)
            return [];
        const scored            = [];
        for (const id of candidates) {
            const doc = this.docs.get(id) ;
            const score = this.scoreDoc(doc, unique);
            if (score > 0)
                scored.push({ id, score });
        }
        scored.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
        return scored.slice(0, Math.max(1, limit));
    }

    /** 给既有 BM25 融合/PRF 流程用；df 增量维护，视图按需刷新，不重新分词。 */
    asBm25()            {
        if (this.bm25View === null) {
            this.bm25View = {
                k1: K1,
                b: B,
                contentWeight: 1,
                tagsWeight: TAGS_WEIGHT,
                n: this.docs.size,
                df: this.df,
                avgLength: this.avgLength,
                docs: this.docs                                ,
            };
        }
        this.bm25View.n = this.docs.size;
        this.bm25View.avgLength = this.avgLength;
        return this.bm25View;
    }
}


//# sourceURL=source/memory-local/src/retrieval/lexical-index.ts