export interface LlmRouteSelection {
    mode: 'current' | 'selected';
    provider: string;
    model: string;
}

export interface LlmResolvedRoute {
    provider: string;
    model: string;
    source: 'current' | 'selected';
}

export function resolveLlmRoute(
    selection: LlmRouteSelection,
    current: () => {
        provider: string;
        model: string;
    } | undefined,
): LlmResolvedRoute | undefined {
    if (selection.mode === 'selected' && selection.provider !== '' && selection.model !== '') {
        return {
            provider: selection.provider,
            model: selection.model,
            source: 'selected',
        };
    }
    const fallback = current();
    return fallback === undefined
        ? undefined
        : { provider: fallback.provider, model: fallback.model, source: 'current' };
}
