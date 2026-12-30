                                             
import { tokenize } from '../scoring.js';
                                                     
export const SHORT_QUERY_TOKENS = 8;
export const LONG_QUERY_TOKENS = 24;
                               
                 
                  
                  
                   
                         
                      
 
export function classifyQuery(tokens        , shortTokens         = SHORT_QUERY_TOKENS, longTokens         = LONG_QUERY_TOKENS)             {
    if (!(tokens > 0))
        return 'short';
    if (tokens <= shortTokens)
        return 'short';
    if (tokens >= longTokens)
        return 'long';
    return 'medium';
}
export function profileQuery(text        )               {
    const tokens = tokenize(text);
    const words = text.trim().length === 0 ? 0 : text.trim().split(/\s+/).length;
    return {
        text,
        chars: [...text].length,
        words,
        tokens: tokens.length,
        uniqueTokens: new Set(tokens).size,
        class: classifyQuery(tokens.length),
    };
}
export const DEFAULT_SHORT_RELAX = 0.05;
export const DEFAULT_LONG_TIGHTEN = 0.1;
export const MIN_ADAPTIVE_THRESHOLD = 0.02;
export const MAX_ADAPTIVE_THRESHOLD = 0.9;
                                           
                 
                   
                     
                 
                 
                         
                        
 
export function adaptiveThreshold(text        , opts                          )         {
    const { tokens } = profileQuery(text);
    const short = opts.shortTokens ?? SHORT_QUERY_TOKENS;
    const long = opts.longTokens ?? LONG_QUERY_TOKENS;
    const relax = Math.max(0, opts.relax ?? DEFAULT_SHORT_RELAX);
    const tighten = Math.max(0, opts.tighten ?? DEFAULT_LONG_TIGHTEN);
    const min = opts.min ?? MIN_ADAPTIVE_THRESHOLD;
    const max = opts.max ?? MAX_ADAPTIVE_THRESHOLD;
    let delta        ;
    if (tokens <= short) {
        delta = -relax;
    }
    else if (tokens >= long || long <= short) {
        delta = tighten;
    }
    else {
        const ratio = (tokens - short) / (long - short);
        delta = -relax + ratio * (relax + tighten);
    }
    return Math.min(max, Math.max(min, opts.base + delta));
}
export function scopeThresholdBase(scope        , opts   
                             
                              
  = {})         {
    return kindOfScope(scope) === 'global'
        ? (opts.globalThreshold ?? 0.12)
        : (opts.projectThreshold ?? 0.1);
}
                                                
                             
                              
                   
                     
                 
                 
                         
                        
 
export function adaptiveScopeThreshold(text        , scope        , opts                                = {})         {
    const adaptive                           = { base: scopeThresholdBase(scope, opts) };
    if (opts.relax !== undefined)
        adaptive.relax = opts.relax;
    if (opts.tighten !== undefined)
        adaptive.tighten = opts.tighten;
    if (opts.min !== undefined)
        adaptive.min = opts.min;
    if (opts.max !== undefined)
        adaptive.max = opts.max;
    if (opts.shortTokens !== undefined)
        adaptive.shortTokens = opts.shortTokens;
    if (opts.longTokens !== undefined)
        adaptive.longTokens = opts.longTokens;
    return adaptiveThreshold(text, adaptive);
}
function kindOfScope(scope        )            {
    if (scope === 'global')
        return 'global';
    if (scope.startsWith('project:'))
        return 'project';
    if (scope.startsWith('session:'))
        return 'session';
    return 'custom';
}
export const DEFAULT_GLOBAL_THRESHOLD = 0.12;
export const DEFAULT_PROJECT_THRESHOLD = 0.1;
                                          
                             
                              
                          
                                                
                                                 
 
                                   
                                  
                                     
                                      
                                 
                                  
                                                
 
export function createScopeCalibration(opts                          = {})                   {
    const globalThreshold = opts.globalThreshold ?? DEFAULT_GLOBAL_THRESHOLD;
    const projectThreshold = opts.projectThreshold ?? DEFAULT_PROJECT_THRESHOLD;
    const reference            = opts.reference ?? 'project';
    const thresholdOf = (kind           )         => (kind === 'global' ? globalThreshold : projectThreshold);
    const referenceThreshold = thresholdOf(reference);
    const derived                            = {
        global: thresholdOf('global') > 0 ? referenceThreshold / thresholdOf('global') : 1,
        project: thresholdOf('project') > 0 ? referenceThreshold / thresholdOf('project') : 1,
        session: thresholdOf('session') > 0 ? referenceThreshold / thresholdOf('session') : 1,
        custom: thresholdOf('custom') > 0 ? referenceThreshold / thresholdOf('custom') : 1,
    };
    const offsets                                     = opts.offsets ?? {};
    return {
        reference,
        globalThreshold,
        projectThreshold,
        scale: (scope) => opts.scales?.[kindOfScope(scope)] ?? derived[kindOfScope(scope)] ?? 1,
        offset: (scope) => offsets[kindOfScope(scope)] ?? 0,
        apply: (score, scope) => score * (opts.scales?.[kindOfScope(scope)] ?? derived[kindOfScope(scope)] ?? 1)
            + (offsets[kindOfScope(scope)] ?? 0),
    };
}
export const DEFAULT_SCOPE_CALIBRATION                   = createScopeCalibration();
export function calibrateScore(score        , scope        , cal                   = DEFAULT_SCOPE_CALIBRATION)         {
    return cal.apply(score, scope);
}
export function calibrateHits            
                  
  (hits              , scopeOf                    , cal                   = DEFAULT_SCOPE_CALIBRATION)      {
    return hits.map((hit) => ({ ...hit, score: cal.apply(hit.score, scopeOf(hit)) }));
}


//# sourceURL=source/memory-local/src/retrieval/adapt.ts