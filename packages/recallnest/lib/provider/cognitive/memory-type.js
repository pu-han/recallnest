                                                                               

export const MEMORY_TYPES                        = ['episodic', 'semantic', 'procedural', 'preference'];

const STABILITY_MULT                                       = {
    semantic: 1,
    procedural: 1.6,
    preference: 2,
    episodic: 0.35,
};
const DIFFICULTY_DELTA                                       = {
    semantic: 0,
    procedural: -0.1,
    preference: -0.05,
    episodic: 0.2,
};

export function isMemoryType(value         )                      {
    return typeof value === 'string' && (MEMORY_TYPES                     ).includes(value);
}

export function parseMemoryType(value         )                         {
    return isMemoryType(value) ? value : undefined;
}

                                     
                  
                             
                                       
 

/** 只做推断，不改变 kind；旧记录零回填也能工作。 */
export function inferMemoryType(input                    )             {
    const tags = (input.tags ?? []).map((tag) => String(tag).toLowerCase());
    if (tags.includes('abstracted') || tags.includes('consolidated'))
        return 'semantic';
    if (tags.includes('daily') || tags.includes('episodic'))
        return 'episodic';
    switch (input.kind) {
        case 'procedure':
            return 'procedural';
        case 'preference':
            return 'preference';
        case 'profile':
            return input.profile?.type === 'preference' || input.profile?.type === 'constraint'
                ? 'preference'
                : 'semantic';
        case 'note':
        case 'state':
            return 'episodic';
        case 'fact':
        case 'decision':
        case 'rule':
        case 'reflection':
        default:
            return 'semantic';
    }
}

export function typeOf(record                                                                                                       )             {
    return parseMemoryType(record.memoryType) ?? inferMemoryType(record);
}

export function stabilityMultiplier(type            )         {
    return STABILITY_MULT[type];
}

export function difficultyDelta(type            )         {
    return DIFFICULTY_DELTA[type];
}

/** 不同类型与查询意图的轻微加成；默认关闭（typedScoring=false）。 */
export function typeIntentBoost(type            , preferredTypes                                   )         {
    if (preferredTypes === undefined || preferredTypes.length === 0)
        return 1;
    return preferredTypes.includes(type) ? 1.06 : 1;
}


//# sourceURL=source/memory-local/src/cognitive/memory-type.ts