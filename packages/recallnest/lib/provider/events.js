import { noteError } from './errors.js';
export const MEMORY_EVENT = {
    saved: 'memory/record-saved',
    recalled: 'memory/recalled',
    forgotten: 'memory/record-forgotten',
    consolidated: 'memory/consolidated',
}         ;
                                                                               
                                            
                  
               
                 
                   
                      
 
                                     
                  
               
                 
                  
                     
                         
 
                                        
                  
                 
                        
                    
                                
                    
                           
 
                                         
                  
                  
 
                                                                       
                                                                           
export class MemoryEventBus {
            sink                             ;
                     listeners = new Set                     ();
    constructor(sink                  ) {
        if (typeof sink === 'function')
            this.sink = sink;
    }
    subscribe(listener                     )             {
        if (typeof listener !== 'function')
            return () => { };
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    }
    setSink(sink                             )       {
        this.sink = typeof sink === 'function' ? sink : undefined;
    }
    saved(payload                    )       {
        this.emit(MEMORY_EVENT.saved, payload);
    }
    recalled(payload                       )       {
        this.emit(MEMORY_EVENT.recalled, payload);
    }
    forgotten(payload                        )       {
        this.emit(MEMORY_EVENT.forgotten, payload);
    }
    consolidated(payload                           )       {
        this.emit(MEMORY_EVENT.consolidated, payload);
    }
            emit(name                 , payload         )       {
        const event = payload !== null && typeof payload === 'object'
            ? Object.freeze({ ...(payload                           ) })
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


//# sourceURL=source/memory-local/src/events.ts