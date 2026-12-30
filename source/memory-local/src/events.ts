import { noteError } from './errors.ts';
export const MEMORY_EVENT = {
    saved: 'memory/record-saved',
    recalled: 'memory/recalled',
    forgotten: 'memory/record-forgotten',
    consolidated: 'memory/consolidated',
} as const;
export type MemoryEventName = (typeof MEMORY_EVENT)[keyof typeof MEMORY_EVENT];
export interface MemoryConsolidatedPayload {
    scope: string;
    id: string;
    kind: string;
    merged: number;
    sources: string[];
}
export interface MemorySavedPayload {
    scope: string;
    id: string;
    kind: string;
    chars: number;
    deduped: boolean;
    crossScope?: boolean;
}
export interface MemoryRecalledPayload {
    query: string;
    hits: number;
    topScopes: string[];
    vector: boolean;
    mode?: 'vector' | 'lexical';
    merged?: number;
    graphExpanded?: number;
}
export interface MemoryForgottenPayload {
    scope: string;
    ids: string[];
}
export type MemoryEventSink = (name: string, payload: unknown) => void;
export type MemoryEventListener = (name: string, payload: unknown) => void;
export class MemoryEventBus {
    private sink: MemoryEventSink | undefined;
    private readonly listeners = new Set<MemoryEventListener>();
    constructor(sink?: MemoryEventSink) {
        if (typeof sink === 'function')
            this.sink = sink;
    }
    subscribe(listener: MemoryEventListener): () => void {
        if (typeof listener !== 'function')
            return () => { };
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }
    setSink(sink: MemoryEventSink | undefined): void {
        this.sink = typeof sink === 'function' ? sink : undefined;
    }
    saved(payload: MemorySavedPayload): void {
        this.emit(MEMORY_EVENT.saved, payload);
    }
    recalled(payload: MemoryRecalledPayload): void {
        this.emit(MEMORY_EVENT.recalled, payload);
    }
    forgotten(payload: MemoryForgottenPayload): void {
        this.emit(MEMORY_EVENT.forgotten, payload);
    }
    consolidated(payload: MemoryConsolidatedPayload): void {
        this.emit(MEMORY_EVENT.consolidated, payload);
    }
    private emit(name: MemoryEventName, payload: unknown): void {
        const event = payload !== null && typeof payload === 'object'
            ? Object.freeze({ ...(payload as Record<string, unknown>) })
            : payload;
        for (const listener of [...this.listeners]) {
            try {
                listener(name, event);
            }
            catch (error) { noteError("source/memory-local/src/events.ts", error); }
        }
        const sink = this.sink;
        if (sink === undefined)
            return;
        try {
            sink(name, event);
        }
        catch (error) { noteError("source/memory-local/src/events.ts", error); }
    }
}
