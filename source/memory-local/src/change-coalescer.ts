export type ChangeFlush = (reasons: readonly string[]) => void;

export class ChangeCoalescer {
    private readonly reasons = new Set<string>();
    private timer: ReturnType<typeof setTimeout> | null = null;
    private readonly flush: ChangeFlush;
    private readonly delayMs: number;
    constructor(flush: ChangeFlush, delayMs = 25) {
        this.flush = flush;
        this.delayMs = delayMs;
    }
    mark(reason: string): void {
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
    flushNow(): void {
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
    cancel(): void {
        this.reasons.clear();
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }
    pending(): string[] {
        return [...this.reasons];
    }
    get scheduled(): boolean {
        return this.timer !== null;
    }
}
