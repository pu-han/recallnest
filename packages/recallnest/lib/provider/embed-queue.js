                                       
                       
                      
                     
                       
 

                  
                 
                      
                                                   
 

/**
 * 文档嵌入的写侧微批。
 *
 * 语义约束：`save()` 会 await 自己的嵌入（保证 save → search 立刻可命中），
 * 因此队列只在「已有批次在途 / 同一 tick 并发写入」时攒批，不延迟单条写入。
 */
export class DocEmbedQueue {
                     run                                                                                    ;
                     batchSize        ;
                     maxBatch        ;
                     delayMs        ;
                     timeoutMs        ;
            waiters           = [];
            timer                                       = null;
            flushing                       = null;

    constructor(run                                                                                    , options                       = {}) {
        this.run = run;
        this.batchSize = Math.max(1, options.batchSize ?? 8);
        this.maxBatch = Math.max(this.batchSize, options.maxBatch ?? 32);
        this.delayMs = Math.max(0, options.delayMs ?? 10);
        this.timeoutMs = Math.max(1000, options.timeoutMs ?? 20000);
    }

    get size()         {
        return this.waiters.length;
    }

    add(text        , timeoutMs = this.timeoutMs)                               {
        return new Promise((resolve) => {
            this.waiters.push({ text, timeoutMs, resolve });
            if (this.flushing === null || this.waiters.length >= this.batchSize)
                void this.flush();
            else
                this.schedule();
        });
    }

            schedule()       {
        if (this.timer !== null)
            return;
        this.timer = setTimeout(() => {
            this.timer = null;
            void this.flush();
        }, this.delayMs);
        if (typeof this.timer.unref === 'function')
            this.timer.unref();
    }

    async flush()                {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        if (this.flushing !== null) {
            await this.flushing;
            if (this.waiters.length === 0)
                return;
        }
        const batch = this.waiters.splice(0, this.maxBatch);
        if (batch.length === 0)
            return;
        const unique = [...new Set(batch.map((waiter) => waiter.text))];
        const timeoutMs = Math.max(...batch.map((waiter) => waiter.timeoutMs), this.timeoutMs);
        this.flushing = (async () => {
            let vectors                                    = null;
            try {
                vectors = await this.run(unique, timeoutMs);
            }
            catch {
                vectors = null;
            }
            const byText = new Map                             ();
            for (let i = 0; i < unique.length; i += 1)
                byText.set(unique[i] , vectors?.[i] ?? null);
            for (const waiter of batch)
                waiter.resolve(byText.get(waiter.text) ?? null);
        })();
        try {
            await this.flushing;
        }
        finally {
            this.flushing = null;
        }
        if (this.waiters.length > 0)
            void this.flush();
    }

    /** 关闭时解除所有等待，避免悬挂。 */
    clear()       {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        for (const waiter of this.waiters.splice(0, this.waiters.length))
            waiter.resolve(null);
    }
}


//# sourceURL=source/memory-local/src/embed-queue.ts