import { noteError } from '../errors.js';
import { prepareAnnVector,                                                                                 } from './types.js';
                                      
                                                                               
                            
                                                             
                                    
                                                     
                            
                            
      
                              
                                       
 
                                    
                                                                               
 
                                      
                 
               
                            
                      
                         
 
const HNSWLIB_SPECIFIER = 'hnswlib-node';
                       
                     
                                     
 
const loaded              = { checked: false, module: null };
export async function loadHnswlib()                                    {
    if (loaded.checked)
        return loaded.module;
    loaded.checked = true;
    try {
        const mod = (await import(HNSWLIB_SPECIFIER))           ;
        const resolved = ((mod     
                              
                )?.default ?? mod)                                     ;
        loaded.module = typeof resolved?.HierarchicalNSW === 'function' ? (resolved                     ) : null;
    }
    catch {
        loaded.module = null;
    }
    return loaded.module;
}
export function resetHnswlibCache()       {
    loaded.checked = false;
    loaded.module = null;
}
export class HnswlibIndex                     {
             kind = 'hnswlib'         ;
             dims        ;
                     module                   ;
                     M        ;
                     efConstruction        ;
            efSearch        ;
            maxElements        ;
            instance                     ;
            idToLabel = new Map                ();
            labelToId                            = [];
            nextLabel = 0;
            lastBuildMs                    ;
            constructor(opts                     , module                   ) {
        this.module = module;
        this.dims = opts.dims;
        this.M = Math.max(4, Math.floor(opts.M ?? 24));
        this.efConstruction = Math.max(this.M, Math.floor(opts.efConstruction ?? 200));
        this.efSearch = Math.max(1, Math.floor(opts.efSearch ?? 128));
        this.maxElements = Math.max(16, Math.floor(opts.maxElements ?? 20000));
        this.instance = this.buildEmpty();
    }
    static async create(opts                     , moduleOverride                    )                               {
        const module = moduleOverride ?? (await loadHnswlib());
        if (!module)
            return null;
        try {
            return new HnswlibIndex(opts, module);
        }
        catch {
            return null;
        }
    }
            buildEmpty()                      {
        const instance = new this.module.HierarchicalNSW('cosine', this.dims);
        instance.initIndex(this.maxElements, this.M, this.efConstruction);
        instance.setEf(this.efSearch);
        return instance;
    }
    get size()         {
        return this.idToLabel.size;
    }
    build(items                    )       {
        const started = Date.now();
        this.idToLabel.clear();
        this.labelToId = [];
        this.nextLabel = 0;
        this.instance = this.buildEmpty();
        for (const item of items)
            this.insert(item.id, item.vector);
        this.lastBuildMs = Date.now() - started;
    }
    insert(id        , vector              )          {
        if (this.idToLabel.has(id))
            return false;
        const prepared = prepareAnnVector(vector, this.dims);
        const label = this.nextLabel;
        this.ensureCapacity(label + 1);
        this.instance.addPoint(prepared, label);
        this.idToLabel.set(id, label);
        this.labelToId[label] = id;
        this.nextLabel = Math.max(this.nextLabel, label + 1);
        return true;
    }
    update(id        , vector              )          {
        if (!this.idToLabel.has(id))
            return false;
        this.removeLabel(id);
        return this.insert(id, vector);
    }
    remove(id        )          {
        if (!this.idToLabel.has(id))
            return false;
        this.removeLabel(id);
        return true;
    }
            removeLabel(id        )       {
        const label = this.idToLabel.get(id);
        this.idToLabel.delete(id);
        if (label === undefined)
            return;
        try {
            this.instance.markDelete(label);
        }
        catch (error) { noteError("source/memory-local/src/ann/hnswlib.ts", error); }
        this.labelToId[label] = undefined;
    }
    has(id        )          {
        return this.idToLabel.has(id);
    }
    clear()       {
        this.idToLabel.clear();
        this.labelToId = [];
        this.nextLabel = 0;
        this.instance = this.buildEmpty();
        this.lastBuildMs = undefined;
    }
    search(query              , k        , opts                   )           {
        if (k <= 0 || this.idToLabel.size === 0)
            return [];
        const q = prepareAnnVector(query, this.dims);
        const wanted = Math.min(k + this.nextLabel - this.idToLabel.size, this.nextLabel);
        let outcome   
                                
                                
         ;
        try {
            outcome = this.instance.searchKnn(q, Math.max(k, wanted));
        }
        catch {
            return [];
        }
        const threshold = opts?.threshold;
        const hits           = [];
        for (let i = 0; i < outcome.neighbors.length; i++) {
            const id = this.labelToId[outcome.neighbors[i] ];
            if (id === undefined)
                continue;
            const score = 1 - (outcome.distances[i] ?? 1);
            if (threshold !== undefined && score < threshold)
                continue;
            hits.push({ id, score });
            if (hits.length >= k)
                break;
        }
        return hits;
    }
    stats()           {
        return {
            kind: this.kind,
            size: this.idToLabel.size,
            nodes: this.nextLabel,
            dims: this.dims,
            buildMs: this.lastBuildMs,
        };
    }
            ensureCapacity(needed        )       {
        if (needed <= this.maxElements)
            return;
        let next = Math.max(this.maxElements * 2, needed);
        if (next <= 0)
            next = 16;
        try {
            this.instance.resizeIndex(next);
            this.maxElements = next;
        }
        catch {
            this.maxElements = Math.max(this.maxElements, needed);
        }
    }
}


//# sourceURL=source/memory-local/src/ann/hnswlib.ts