import { EMBEDDING_MODELS,                                        } from './models.js';
import { MIN_USEFUL_VRAM_MB,                                       } from './hardware.js';
export function estimateFootprintMb(bytes        , onGpu         )         {
    return Math.round((bytes / 1048576) * 1.15) + (onGpu ? 250 : 400);
}
export function usableRamMb(totalRamMb        )         {
    return Math.max(512, Math.round(totalRamMb * 0.6) - 512);
}
export function usableVramMb(vramMb        )         {
    return Math.round(vramMb * 0.85);
}
export function pickFlavor(hardware              )                {
    return hardware.flavors[0] ?? 'cpu';
}
function languageFit(model                , chineseUi         )         {
    if (chineseUi)
        return model.languages === 'zh' ? 3 : model.languages === 'multilingual' ? 2 : 0;
    return model.languages === 'en' ? 2 : 2;
}
function speedFit(model                , onGpu         )         {
    if (onGpu)
        return 2;
    return model.speed >= 5 ? 4 : model.speed === 4 ? 3 : model.speed === 3 ? 2 : model.speed === 2 ? -3 : -6;
}
function contextFit(model                )         {
    return model.contextTokens >= 8192 ? 1 : model.contextTokens >= 1024 ? 0 : -1;
}
                                  
                    
                      
                  
                  
                        
                   
                  
                           
 
                                 
                    
                      
                          
                     
                       
                         
                        
                          
                      
                    
       
                                  
 
                                      
                           
                   
                        
                            
 
function label(model                , variant              )         {
    return `${model.label} · ${variant.label}`;
}
export function diskText(freeDiskMb        )         {
    return freeDiskMb >= 1024 ? `${(freeDiskMb / 1024).toFixed(0)}GB` : `${freeDiskMb.toFixed(0)}MB`;
}
export function recommendModel(input                     )                 {
    const hw = input.hardware;
    const chineseUi = input.locale.toLowerCase().startsWith('zh');
    const flavor = pickFlavor(hw);
    const gpuCapable = flavor === 'cuda' || flavor === 'vulkan' || flavor === 'metal';
    const ramBasis = hw.availableRamMb != null && hw.availableRamMb > 0
        ? Math.min(hw.totalRamMb, hw.availableRamMb)
        : hw.totalRamMb;
    const ramBudget = usableRamMb(ramBasis);
    const vramBudget = hw.gpu?.vramMb != null ? usableVramMb(hw.gpu.vramMb) : 0;
    const candidates                    = [];
    for (const model of EMBEDDING_MODELS) {
        for (const variant of model.variants) {
            const onGpu = gpuCapable && vramBudget > 0 && estimateFootprintMb(variant.bytes, true) <= vramBudget;
            const footprintMb = estimateFootprintMb(variant.bytes, onGpu);
            const ramNeed = onGpu ? Math.min(footprintMb, Math.round(footprintMb * 0.5) + 200) : footprintMb;
            const score = model.quality * 2 + languageFit(model, chineseUi) + speedFit(model, onGpu) + contextFit(model);
            let blocked                = null;
            if (ramNeed > ramBudget) {
                blocked = `约需 ${(ramNeed / 1024).toFixed(1)}GB 可用内存,当前可用约 ${(ramBudget / 1024).toFixed(1)}GB`;
            }
            else if (hw.freeDiskMb !== null && hw.freeDiskMb < (variant.bytes / 1048576) * 1.2 + 800) {
                blocked = `磁盘剩余 ${(hw.freeDiskMb / 1024).toFixed(1)}GB 不够(模型约 ${(variant.bytes / 1048576 / 1024).toFixed(2)}GB)`;
            }
            candidates.push({
                modelId: model.id, variantId: variant.id, label: label(model, variant),
                bytes: variant.bytes, footprintMb, onGpu, score, blocked,
            });
        }
    }
    const viable = candidates.filter((c) => c.blocked === null);
    const ranked = (viable.length > 0
        ? viable.slice().sort((a, b) => b.score - a.score || a.bytes - b.bytes)
        : candidates.slice().sort((a, b) => a.bytes - b.bytes));
    const best = ranked[0] ;
    const bestModel = EMBEDDING_MODELS.find((m) => m.id === best.modelId) ;
    const reason           = [];
    const machine = [
        `${hw.cpuCount} 核`,
        hw.totalRamMb > 0 ? `${Math.round(hw.totalRamMb / 1024)}GB 内存` : null,
        hw.gpu !== null ? `显卡 ${hw.gpu.name}${hw.gpu.vramMb !== null ? `（${Math.round(hw.gpu.vramMb / 1024)}GB 显存）` : ''}` : '未检测到独立显卡',
        hw.freeDiskMb !== null ? `磁盘剩余 ${diskText(hw.freeDiskMb)}` : null,
    ].filter(Boolean).join(' · ');
    reason.push(`这台机器:${machine}`);
    reason.push(`推荐 ${best.label}:${bestModel.note}${best.onGpu ? ',可整块放进显存' : `,占用约 ${(best.footprintMb / 1024).toFixed(1)}GB 内存`}`);
    if (flavor === 'cuda')
        reason.push('运行时选 CUDA:检测到 NVIDIA 显卡与够新的驱动,llama.cpp 会把计算交给显卡');
    else if (flavor === 'vulkan')
        reason.push('运行时选 Vulkan:显卡可用且不需要 CUDA 环境,是最省事的加速方式');
    else if (flavor === 'metal')
        reason.push('运行时选 Metal:macOS 上 llama.cpp 默认走 Metal');
    else
        reason.push(`运行时选 CPU:没有检测到可用显卡,或显存不足 ${(MIN_USEFUL_VRAM_MB / 1024).toFixed(0)}GB`);
    if (chineseUi)
        reason.push('系统语言是中文:优先多语言/中文模型');
    const warnings           = [];
    if (input.recordCount > 0) {
        warnings.push(`换模型会让已存的 ${input.recordCount} 条记忆重新嵌入(向量作废重算),期间检索暂时退化为词法匹配`);
    }
    if (!viable.includes(best))
        warnings.push('没有找到完全适配这台机器的模型,已退到体积最小的那个');
    if (flavor === 'cpu' && bestModel.speed <= 2)
        warnings.push('这个模型在 CPU 上每次检索要几秒;有显卡的话建议改用 Vulkan/CUDA 运行时');
    if (hw.gpu !== null && hw.gpu.vendor === 'nvidia' && (hw.gpu.driver === null || Number.parseInt(hw.gpu.driver.split('.')[0] ?? '', 10) < 550)) {
        warnings.push('NVIDIA 驱动版本读不到或偏旧,已按 Vulkan 推荐(CUDA 12.x 需要驱动 ≥ 550)');
    }
    if (flavor === 'vulkan' && hw.platform === 'linux')
        warnings.push('Linux 上 Vulkan 需要系统装了 Vulkan 驱动(通常 mesa-vulkan-drivers)');
    const alternatives = ranked.slice(1, 4).map((c) => {
        const model = EMBEDDING_MODELS.find((m) => m.id === c.modelId) ;
        const sizeGb = (c.bytes / 1048576 / 1024).toFixed(2);
        const why = c.blocked !== null
            ? `装不了:${c.blocked}`
            : c.bytes > best.bytes
                ? `更大(${sizeGb}GB),质量略高但更吃内存`
                : `更小(${sizeGb}GB),更省内存${model.speed >= 4 ? '、更快' : ''}`;
        return { modelId: c.modelId, variantId: c.variantId, label: c.label, why };
    });
    return {
        modelId: best.modelId,
        variantId: best.variantId,
        flavor,
        reason,
        warnings,
        alternatives,
        candidates,
    };
}


//# sourceURL=source/memory-local/src/recommend.ts