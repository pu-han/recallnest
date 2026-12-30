import { existsSync, statfsSync } from 'node:fs';
import { arch as osArch, platform as osPlatform, totalmem, homedir } from 'node:os';
import { detectPlatform } from './platform.js';
import { execFile } from 'node:child_process';
import { dirname } from 'node:path';
                                                                
                          
                                                   
                 
                          
                          
 
                               
                              
                 
                     
                       
                                  
                              
                            
                        
                             
                    
 
                               
                              
                 
                       
                         
                                     
                                           
                                        
                                         
                                     
                               
 
export const MIN_USEFUL_VRAM_MB = 4096;
export const CUDA_MIN_DRIVER_MAJOR = 550;
function run(command        , args          , timeoutMs        )                         {
    return new Promise((resolve) => {
        try {
            execFile(command, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 1 << 20 }, (error, stdout) => {
                if (error)
                    return resolve(null);
                resolve(String(stdout ?? ''));
            });
        }
        catch {
            resolve(null);
        }
    });
}
export const defaultHardwareDeps               = {
    platform: osPlatform(),
    arch: osArch(),
    cpuCount: () => detectPlatform().cpuCount,
    totalRamMb: () => Math.round(totalmem() / 1048576),
    availableRamMb: () => detectPlatform().availableMemMb,
    freeDiskMb: (dir) => {
        let probe = dir;
        for (let i = 0; i < 12 && probe !== '' && !existsSync(probe); i++)
            probe = dirname(probe);
        if (probe === '' || !existsSync(probe))
            return null;
        try {
            const fs = statfsSync(probe);
            return Math.round((Number(fs.bavail) * Number(fs.bsize)) / 1048576);
        }
        catch {
            return null;
        }
    },
    nvidiaSmi: () => run('nvidia-smi', ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits'], 2500),
    lspci: () => run('lspci', ['-nn'], 3000),
    windowsGpu: () => run('powershell', [
        '-NoProfile', '-NonInteractive', '-Command',
        'Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM | ConvertTo-Csv -NoTypeInformation',
    ], 5000),
    log: (message) => console.log(`[dsh-memory-local] ${message}`),
};
function vendorOf(name        )                    {
    const lower = name.toLowerCase();
    if (/nvidia|geforce|quadro|tesla|rtx/.test(lower))
        return 'nvidia';
    if (/amd|radeon|ati /.test(lower))
        return 'amd';
    if (/intel|arc|iris|uhd graphics/.test(lower))
        return 'intel';
    return 'unknown';
}
export function parseNvidiaSmi(stdout               )                 {
    const line = (stdout ?? '').split('\n').map((l) => l.trim()).find((l) => l.length > 0);
    if (line === undefined)
        return null;
    const parts = line.split(',').map((p) => p.trim());
    if (parts.length < 2 || parts[0] === '')
        return null;
    const vram = Number.parseInt(parts[1] ?? '', 10);
    return {
        vendor: 'nvidia',
        name: parts[0] ,
        vramMb: Number.isFinite(vram) && vram > 0 ? vram : null,
        driver: parts[2] !== undefined && parts[2] !== '' ? parts[2] : null,
    };
}
export function parseLspciGpu(stdout               )                 {
    const lines = (stdout ?? '').split('\n').map((line) => line.trim()).filter((line) => line !== '');
    let best                 = null;
    const rank = (gpu         )         => (gpu.vendor === 'nvidia' ? 3 : gpu.vendor === 'amd' ? 2 : gpu.vendor === 'intel' ? 1 : 0);
    for (const line of lines) {
        if (!/(VGA|3D|Display).*controller/iu.test(line))
            continue;
        if (/microsoft basic|remote desktop|virtual|parsec|displaylink/iu.test(line))
            continue;
        const sep = line.indexOf(']:');
        const afterColon = (sep >= 0 ? line.slice(sep + 2) : line.slice(line.lastIndexOf(': ') + 1)).trim();
        const name = afterColon.replace(/\s*\[[0-9a-f]{4}:[0-9a-f]{4}\]\s*$/iu, '').trim();
        if (name === '')
            continue;
        const candidate          = { vendor: vendorOf(name), name, vramMb: null, driver: null };
        if (best === null || rank(candidate) > rank(best))
            best = candidate;
    }
    return best;
}
export function parseWindowsGpu(stdout               )   
                 
                    
         {
    const lines = (stdout ?? '').split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
    if (lines.length < 2)
        return null;
    const notes           = [];
    let best                 = null;
    for (const line of lines.slice(1)) {
        const cells = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        const name = cells[0] ?? '';
        if (name === '' || /microsoft basic|remote|virtual|parsec|displaylink/i.test(name))
            continue;
        const raw = Number.parseInt(cells[1] ?? '', 10);
        const plausible = Number.isFinite(raw) && raw > 0 && raw < 4000 * 1048576;
        const vramMb = plausible ? Math.round(raw / 1048576) : null;
        if (!plausible && raw !== 0)
            notes.push(`系统报告 ${name} 的显存 ≥ 4GB(Windows 这里读不准),已按"未知"处理`);
        const candidate          = { vendor: vendorOf(name), name, vramMb, driver: null };
        const rank = (g         )         => (g.vendor === 'nvidia' ? 3 : g.vendor === 'amd' ? 2 : g.vendor === 'intel' ? 1 : 0) * 100000 + (g.vramMb ?? 0);
        if (best === null || rank(candidate) > rank(best))
            best = candidate;
    }
    return best === null ? null : { gpu: best, notes };
}
export function flavorsFor(hw   
                              
                        
 )                  {
    if (hw.platform === 'darwin')
        return ['metal', 'cpu'];
    const gpu = hw.gpu;
    if (gpu === null)
        return ['cpu'];
    const usable = gpu.vramMb === null || gpu.vramMb >= MIN_USEFUL_VRAM_MB;
    if (!usable)
        return ['cpu'];
    if (gpu.vendor === 'nvidia') {
        const major = Number.parseInt((gpu.driver ?? '').split('.')[0] ?? '', 10);
        const driverOk = Number.isFinite(major) && major >= CUDA_MIN_DRIVER_MAJOR;
        return driverOk ? ['cuda', 'vulkan', 'cpu'] : ['vulkan', 'cpu'];
    }
    return ['vulkan', 'cpu'];
}
export async function probeHardware(opts   
                 
  = {}, deps               = defaultHardwareDeps)                        {
    const notes           = [];
    const dir = opts.dir ?? homedir();
    let gpu                 = null;
    if (deps.platform === 'darwin') {
        notes.push('macOS:llama.cpp 走 Metal,无需选择显卡运行时');
    }
    else {
        const smi = parseNvidiaSmi(await deps.nvidiaSmi().catch(() => null));
        if (smi !== null)
            gpu = smi;
        else if (deps.platform === 'win32') {
            const win = parseWindowsGpu(await deps.windowsGpu().catch(() => null));
            if (win !== null) {
                gpu = win.gpu;
                notes.push(...win.notes);
            }
            else
                notes.push('未能探测到显卡(nvidia-smi 与系统查询都没结果),将以 CPU 运行');
        }
        else if (deps.platform === 'linux' && deps.lspci !== undefined) {
            const listed = parseLspciGpu(await deps.lspci().catch(() => null));
            if (listed !== null) {
                gpu = listed;
                notes.push(`lspci 发现 ${listed.name}；显存未能读取（按未知处理），推荐 Vulkan 运行时`);
            }
            else {
                notes.push('未能探测到显卡,将以 CPU 运行');
            }
        }
        else {
            notes.push('未能探测到显卡,将以 CPU 运行');
        }
        if (gpu !== null && gpu.vramMb === null)
            notes.push(`${gpu.name} 的显存未能读到,推荐时会按"不确定"处理`);
        if (gpu !== null && gpu.vendor === 'nvidia' && gpu.driver === null)
            notes.push('NVIDIA 驱动版本未读到,不会推荐 CUDA 运行时');
    }
    const freeDiskMb = (() => {
        try {
            return deps.freeDiskMb(dir);
        }
        catch {
            return null;
        }
    })();
    if (freeDiskMb === null)
        notes.push('未能读到磁盘剩余空间');
    const hw               = {
        platform: deps.platform,
        arch: deps.arch,
        cpuCount: Math.max(1, deps.cpuCount()),
        totalRamMb: Math.max(0, deps.totalRamMb()),
        availableRamMb: (() => {
            try {
                return deps.availableRamMb?.() ?? null;
            }
            catch {
                return null;
            }
        })(),
        freeDiskMb,
        diskPath: freeDiskMb === null ? null : dir,
        gpu,
        flavors: [],
        notes,
    };
    hw.flavors = flavorsFor(hw);
    deps.log(`硬件:${hw.cpuCount} 核 / ${Math.round(hw.totalRamMb / 1024)}GB 内存 / 显卡 ${gpu?.name ?? '无'} / 可用运行时 ${hw.flavors.join(',')}`);
    return hw;
}


//# sourceURL=source/memory-local/src/hardware.ts