export type FusionChannel = 'lexical' | 'vector' | 'graph';
export interface ChannelStats {
    hits: number;
    pulls: number;
}
export interface FusionWeights {
    lexical: number;
    vector: number;
    graph: number;
    samples: number;
}
export const DEFAULT_FUSION_WEIGHTS: FusionWeights = { lexical: 1, vector: 1, graph: 1, samples: 0 };
const CHANNELS: FusionChannel[] = ['lexical', 'vector', 'graph'];
export function emptyStats(): Record<FusionChannel, ChannelStats> {
    return { lexical: { hits: 0, pulls: 0 }, vector: { hits: 0, pulls: 0 }, graph: { hits: 0, pulls: 0 } };
}
export function updateStats(stats: Record<FusionChannel, ChannelStats>, ranks: ReadonlyMap<string, Partial<Record<FusionChannel, number>>>, usedIds: readonly string[]): Record<FusionChannel, ChannelStats> {
    const next = {
        lexical: { ...stats.lexical },
        vector: { ...stats.vector },
        graph: { ...stats.graph },
    };
    for (const id of usedIds) {
        const channelRanks = ranks.get(id);
        if (channelRanks === undefined)
            continue;
        for (const channel of CHANNELS) {
            const rank = channelRanks[channel];
            if (rank === undefined)
                continue;
            next[channel].pulls += 1;
            if (rank < 5)
                next[channel].hits += 1;
        }
    }
    return next;
}
export function weightsFromStats(stats: Record<FusionChannel, ChannelStats>): FusionWeights {
    const weightOf = (stat: ChannelStats): number => {
        if (stat.pulls <= 0)
            return 1;
        const posterior = (stat.hits + 1) / (stat.pulls + 2);
        return Math.round((0.5 + posterior) * 1000) / 1000;
    };
    const samples = CHANNELS.reduce((sum, channel) => sum + stats[channel].pulls, 0);
    return {
        lexical: weightOf(stats.lexical),
        vector: weightOf(stats.vector),
        graph: weightOf(stats.graph),
        samples,
    };
}
