                          
               
                         
 
                         
               
                  
 
                                   
                       
                      
 
                           
                  
                 
                   
                 
                      
                     
 
                                                       
                           
                           
                          
                          
                                           
                                                                              
                                                      
                                                      
                                
                             
                  
                      
 
export function prepareAnnVector(vector              , dims        )               {
    if (!(vector instanceof Float32Array)) {
        throw new TypeError('ANN 向量必须是 Float32Array');
    }
    if (vector.length !== dims) {
        throw new Error(`ANN 向量维度不符：收到 ${vector.length}，期望 ${dims}`);
    }
    const copy = new Float32Array(vector);
    let sum = 0;
    for (let i = 0; i < copy.length; i++)
        sum += copy[i]  * copy[i] ;
    const norm = Math.sqrt(sum);
    if (norm > 0)
        for (let i = 0; i < copy.length; i++)
            copy[i] = copy[i]  / norm;
    return copy;
}


//# sourceURL=source/memory-local/src/ann/types.ts