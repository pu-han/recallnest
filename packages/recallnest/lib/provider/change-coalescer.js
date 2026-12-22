                                                               

export class ChangeCoalescer {
                     reasons = new Set        ();
            timer                                       = null;
                     flush             ;
                     delayMs        ;
    constructor(flush             , delayMs = 25) {
        this.flush = flush;
        this.delayMs = delayMs;
    }
    mark(reason        )       {
        if (reason === '')
            return;
        this.reasons.add(reason);
        if (this.timer !== null)
            return;
        this.timer = setTimeout(() => {
            this.timer = null;
            this.flushNow();
        }, this.delayMs);
        this.timer.unref?.();
    }
    flushNow()       {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        if (this.reasons.size === 0)
            return;
        const reasons = [...this.reasons];
        this.reasons.clear();
        this.flush(reasons);
    }
    cancel()       {
        this.reasons.clear();
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }
    pending()           {
        return [...this.reasons];
    }
    get scheduled()          {
        return this.timer !== null;
    }
}


//# sourceURL=source/memory-local/src/change-coalescer.ts