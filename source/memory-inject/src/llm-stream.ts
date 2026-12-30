import { redactSecrets } from '../../memory-local/src/kernel.ts';

export interface LlmCircuitMemory {
    llmCallAllowed?(provider: string, model: string): boolean;
    noteLlmOutcome?(provider: string, model: string, ok: boolean): void;
}

export interface LlmStreamHost {
    stream?: (options: { provider: string; model: string; [key: string]: unknown }) => AsyncIterable<unknown>;
}

export function createGuardedLlmStream(
    getMemory: () => LlmCircuitMemory | undefined,
    getHost: () => LlmStreamHost | undefined,
) {
    return (options: { provider: string; model: string; [key: string]: unknown }): AsyncIterable<any> => (async function* () {
        const memory = getMemory();
        if (memory?.llmCallAllowed !== undefined && !memory.llmCallAllowed(options.provider, options.model))
            throw new Error('llm_circuit_open');
        const host = getHost();
        if (typeof host?.stream !== 'function')
            throw new Error('llm_unavailable');
        const redact = (value: unknown): unknown => {
            if (typeof value === 'string')
                return redactSecrets(value);
            if (Array.isArray(value))
                return value.map(redact);
            if (value !== null && typeof value === 'object') {
                const proto = Object.getPrototypeOf(value);
                if (proto !== Object.prototype && proto !== null)
                    return value;
                const out: Record<string, unknown> = {};
                for (const [key, entry] of Object.entries(value as Record<string, unknown>))
                    out[key] = redact(entry);
                return out;
            }
            return value;
        };
        const safeOptions = redact(options) as typeof options;
        try {
            for await (const chunk of host.stream(safeOptions))
                yield chunk;
            memory?.noteLlmOutcome?.(options.provider, options.model, true);
        }
        catch (error) {
            memory?.noteLlmOutcome?.(options.provider, options.model, false);
            throw error;
        }
    })();
}
