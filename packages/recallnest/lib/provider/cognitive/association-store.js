import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
const DAY = 86400000;
                                  
              
              
                   
                   
                 
 
                                     
                          
                 
                       
                      
                         
 
function pairKey(a        , b        )         {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
}
export class AssociationStore {
            edges = new Map                         ();
            adjacency = new Map                     ();
            dirty = false;
            saveTimer                                       = null;
                     filePath        ;
                     halfLifeDays        ;
                     eta        ;
                     minWeight        ;
                     maxEdges        ;
                     saveDelayMs        ;
    constructor(filePath        , options                     = {}) {
        this.filePath = filePath;
        this.halfLifeDays = options.halfLifeDays ?? 30;
        this.eta = options.eta ?? 0.35;
        this.minWeight = options.minWeight ?? 0.01;
        this.maxEdges = options.maxEdges ?? 5000;
        this.saveDelayMs = options.saveDelayMs ?? 2000;
        this.load();
    }
            decay(weight        , lastAt        , now        )         {
        if (!(weight > 0) || !(this.halfLifeDays > 0))
            return 0;
        const ageDays = Math.max(0, now - lastAt) / DAY;
        return weight * Math.pow(0.5, ageDays / this.halfLifeDays);
    }
            link(key        , a        , b        )       {
        let left = this.adjacency.get(a);
        if (left === undefined) {
            left = new Set        ();
            this.adjacency.set(a, left);
        }
        left.add(key);
        let right = this.adjacency.get(b);
        if (right === undefined) {
            right = new Set        ();
            this.adjacency.set(b, right);
        }
        right.add(key);
    }
            deleteEdge(key        )          {
        const edge = this.edges.get(key);
        if (edge === undefined)
            return false;
        this.edges.delete(key);
        for (const node of [edge.a, edge.b]) {
            const set = this.adjacency.get(node);
            if (set === undefined)
                continue;
            set.delete(key);
            if (set.size === 0)
                this.adjacency.delete(node);
        }
        return true;
    }
            load()       {
        if (!existsSync(this.filePath))
            return;
        try {
            const parsed = JSON.parse(readFileSync(this.filePath, 'utf8'))     
                                          
             ;
            if (!Array.isArray(parsed.edges))
                return;
            for (const edge of parsed.edges) {
                if (typeof edge?.a !== 'string' || typeof edge?.b !== 'string' || edge.a === edge.b)
                    continue;
                if (typeof edge.weight !== 'number' || !Number.isFinite(edge.weight) || edge.weight <= 0)
                    continue;
                const key = pairKey(edge.a, edge.b);
                this.edges.set(key, {
                    a: edge.a, b: edge.b, weight: Math.min(1, edge.weight),
                    lastAt: Number.isFinite(edge.lastAt) ? edge.lastAt : Date.now(),
                    hits: Number.isFinite(edge.hits) ? edge.hits : 1,
                });
                this.link(key, edge.a, edge.b);
            }
        }
        catch {
            this.edges.clear();
            this.adjacency.clear();
        }
    }
    strengthen(ids                   , reward = 1, now = Date.now())       {
        const unique = [...new Set(ids.filter((id) => typeof id === 'string' && id !== ''))].slice(0, 12);
        if (unique.length < 2 || !(reward > 0))
            return;
        const strength = Math.min(2, reward);
        for (let i = 0; i < unique.length; i += 1) {
            for (let j = i + 1; j < unique.length; j += 1) {
                const a = unique[i] ;
                const b = unique[j] ;
                const key = pairKey(a, b);
                const existing = this.edges.get(key);
                const current = existing === undefined ? 0 : this.decay(existing.weight, existing.lastAt, now);
                const next = current + this.eta * strength * (1 - current);
                this.edges.set(key, {
                    a: existing?.a ?? a, b: existing?.b ?? b,
                    weight: Math.min(1, Math.max(this.minWeight, next)),
                    lastAt: now,
                    hits: (existing?.hits ?? 0) + 1,
                });
                if (existing === undefined)
                    this.link(key, a, b);
            }
        }
        if (this.edges.size > this.maxEdges)
            this.prune(now);
        this.dirty = true;
        this.scheduleSave();
    }
    weaken(ids                   , factor = 0.5, now = Date.now())       {
        const targets = new Set(ids);
        for (const [key, edge] of this.edges) {
            if (!targets.has(edge.a) && !targets.has(edge.b))
                continue;
            const weight = this.decay(edge.weight, edge.lastAt, now) * factor;
            if (weight < this.minWeight)
                this.deleteEdge(key);
            else {
                edge.weight = weight;
                edge.lastAt = now;
            }
            this.dirty = true;
        }
        if (this.dirty)
            this.scheduleSave();
    }
    forget(ids                   )       {
        const targets = new Set(ids);
        for (const edge of [...this.edges.values()]) {
            if (targets.has(edge.a) || targets.has(edge.b)) {
                this.deleteEdge(pairKey(edge.a, edge.b));
                this.dirty = true;
            }
        }
        if (this.dirty)
            this.scheduleSave();
    }
    neighbors(id        , limit = 8, now = Date.now())         
                   
                       
       {
        const out         
                       
                           
           = [];
        const keys = this.adjacency.get(id);
        if (keys === undefined)
            return [];
        for (const key of keys) {
            const edge = this.edges.get(key);
            if (edge === undefined)
                continue;
            const weight = this.decay(edge.weight, edge.lastAt, now);
            if (weight < this.minWeight)
                continue;
            out.push({ id: edge.a === id ? edge.b : edge.a, weight });
        }
        out.sort((x, y) => y.weight - x.weight || x.id.localeCompare(y.id));
        return out.slice(0, Math.max(0, limit));
    }
    weightBetween(a        , b        , now = Date.now())         {
        if (a === b)
            return 0;
        const edge = this.edges.get(pairKey(a, b));
        return edge === undefined ? 0 : this.decay(edge.weight, edge.lastAt, now);
    }
    stats()   
                      
                          
      {
        let maxWeight = 0;
        for (const edge of this.edges.values())
            maxWeight = Math.max(maxWeight, edge.weight);
        return { edges: this.edges.size, maxWeight };
    }
            prune(now        )       {
        const live                                                                = [];
        for (const [key, edge] of this.edges) {
            const weight = this.decay(edge.weight, edge.lastAt, now);
            if (weight >= this.minWeight)
                live.push({ key, edge, weight });
            else
                this.deleteEdge(key);
        }
        if (live.length <= this.maxEdges)
            return;
        live.sort((x, y) => y.weight - x.weight);
        for (const entry of live.slice(this.maxEdges))
            this.deleteEdge(entry.key);
    }
            scheduleSave()       {
        if (this.saveTimer !== null)
            return;
        this.saveTimer = setTimeout(() => {
            this.saveTimer = null;
            this.flush();
        }, this.saveDelayMs);
        this.saveTimer.unref?.();
    }
    flush(now = Date.now())       {
        if (!this.dirty)
            return;
        if (this.saveTimer !== null) {
            clearTimeout(this.saveTimer);
            this.saveTimer = null;
        }
        this.prune(now);
        const edges = [...this.edges.values()].map((edge) => ({
            ...edge, weight: this.decay(edge.weight, edge.lastAt, now), lastAt: now,
        })).filter((edge) => edge.weight >= this.minWeight);
        try {
            mkdirSync(dirname(this.filePath), { recursive: true });
            const tmp = `${this.filePath}.${process.pid}.tmp`;
            writeFileSync(tmp, `${JSON.stringify({ version: 1, edges }, null, 2)}\n`, 'utf8');
            renameSync(tmp, this.filePath);
            this.dirty = false;
        }
        catch {
            /* 持久化失败不影响检索 */
        }
    }
}


//# sourceURL=source/memory-local/src/cognitive/association-store.ts