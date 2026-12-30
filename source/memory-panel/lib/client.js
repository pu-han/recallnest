const clientErrorStats = new Map();
let clientErrorTotal = 0;
function noteClientError(op, error) {
    try {
        clientErrorTotal += 1;
        const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        const prev = clientErrorStats.get(op);
        clientErrorStats.set(op, { count: (prev?.count ?? 0) + 1, lastMessage: message, lastAt: Date.now() });
    } catch { void error; }
}
function clientErrorReport() {
    return { total: clientErrorTotal, ops: [...clientErrorStats.entries()].map(([op, v]) => ({ op, ...v })) };
}
window.__ModuleLoader__.load({
    id: '@pu-han/recallnest',
    factory: (require) => {
        var module = { exports: {} };
        var exports = module.exports;
        Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
        const React = require('react');
        const h = React.createElement;
        const createPortal = (() => {
            try {
                const dom = require('react-dom');
                return dom && typeof dom.createPortal === 'function' ? dom.createPortal : null;
            }
            catch {
                return null;
            }
        })();
        const API = '/memory/api';
        const CSS = [
            '.memp{display:flex;flex-direction:column;gap:14px;padding:2px 0;font-size:13px;color:var(--dsw-alias-label-primary)}',
            '.memp .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
            '.memp .toolbar input[type=text]{flex:1;min-width:170px;max-width:320px}',
            '.memp .linkbtn{background:none;border:none;padding:2px 4px;color:var(--dsw-alias-label-secondary);font-size:12px}',
            '.memp .linkbtn:hover{color:var(--dsw-alias-brand-primary);border:none}',
            '.memp .stats{display:flex;gap:10px;flex-wrap:wrap}',
            '.memp .stat{min-width:104px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:8px 14px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .stat b{display:block;font-size:17px;font-weight:600;line-height:1.35}',
            '.memp .stat span{font-size:11px;color:var(--dsw-alias-label-secondary)}',
            '.memp .muted{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .mono{font-family:var(--ds-font-family-code, ui-monospace, monospace);font-size:11px;color:var(--dsw-alias-label-secondary)}',
            '.memp .server{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:10px 12px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:8px}',
            '.memp .server-head{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
            '.memp .server-spacer{flex:1}',
            '.memp .dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--dsw-alias-border-l1)}',
            '.memp .dot.on{background:var(--dsw-alias-brand-primary)}',
            '.memp .dot.off{background:var(--dsw-alias-label-danger, #e05555)}',
            '.memp .pill{font-size:11px;line-height:1.7;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);flex:none}',
            '.memp .hint{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}',
            '.memp .selfcheck{border-top:1px solid var(--dsw-alias-border-l1);padding-top:8px;display:flex;flex-direction:column;gap:6px}',
            '.memp .selfcheck-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
            '.memp .selfcheck-row{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}',
            '.memp .selfcheck-row b{font-weight:600;color:var(--dsw-alias-label-primary)}',
            '.memp .provider-pick{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px}',
            '.memp .hint code,.memp .mono code{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:5px;padding:0 4px}',
            '.memp input[type=text],.memp input[type=search],.memp select,.memp input[type=number]{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:6px 10px;font-size:13px;outline:none}',
            '.memp input[type=text]:focus,.memp input[type=search]:focus,.memp select:focus,.memp textarea:focus{border-color:var(--dsw-alias-brand-primary)}',
            '.memp textarea{width:100%;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:6px 10px;font-size:13px;outline:none;resize:vertical;font-family:inherit}',
            '.memp button{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:5px 12px;font-size:13px;cursor:pointer;transition:border-color .12s ease,color .12s ease}',
            '.memp button:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
            '.memp button:focus{outline:none}',
            '.memp button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
            '.memp input:focus-visible,.memp select:focus-visible,.memp textarea:focus-visible,.memp summary:focus-visible,.memp a:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
            '.memp button:disabled{opacity:.5;cursor:default;border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary)}',
            '.memp .toggle{display:inline-flex;align-items:center;gap:8px;padding:4px 12px 4px 5px}',
            '.memp .toggle-track{width:34px;height:18px;border-radius:999px;background:var(--dsw-alias-border-l3);position:relative;transition:background .15s ease;flex:none;display:inline-block}',
            '.memp .toggle.on .toggle-track{background:var(--dsw-alias-brand-primary)}',
            '.memp .toggle-knob{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-switch-thumb);box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .15s ease,background .15s ease}',
            '.memp .toggle.on .toggle-knob{transform:translateX(16px);background:var(--dsw-alias-label-primary-foreground)}',
            '.memp .list{display:flex;flex-direction:column;gap:8px}',
            '.memp .rec{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:9px 12px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .rec:hover{border-color:var(--dsw-alias-brand-primary)}',
            '.memp .rec-head{display:flex;flex-wrap:wrap;gap:7px;row-gap:5px;align-items:center;font-size:11.5px;color:var(--dsw-alias-label-secondary);cursor:pointer;user-select:none}',
            '.memp .rec-head:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;border-radius:6px}',
            '.memp .chev{font-size:9px;opacity:.6;width:9px;flex:none;transition:transform .12s ease}',
            '.memp .chev.open{transform:rotate(90deg)}',
            '.memp .badge{border:1px solid var(--dsw-alias-border-l1);border-radius:5px;padding:0 6px;line-height:1.7;color:var(--dsw-alias-label-secondary);flex:none}',
            '.memp .badge.scope{color:var(--dsw-alias-brand-primary);max-width:min(100%,260px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto;min-width:0}',
            '.memp .badge.corrected{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}',
            '.memp .badge.expired{color:#C0563B;border-color:color-mix(in srgb,#C0563B 55%,transparent)}',
            '.memp .tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}',
            '.memp .tag{font-size:11px;line-height:1.7;padding:0 6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2)}',
            '.memp .meta{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
            '.memp .meta-id{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;padding:1px 6px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);cursor:pointer;user-select:all}',
            '.memp .meta-id:hover{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}',
            '.memp .meta-done{color:var(--dsw-alias-brand-primary);font-size:11.5px}',
            '.memp .footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px;margin-top:18px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1);font-size:12px;color:var(--dsw-alias-label-secondary);text-align:center}',
            '.memp .footer{flex-direction:column;align-items:stretch;text-align:center}',
            '.memp .footer-line{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px}',
            '.memp .footer-sponsor{margin-top:10px;padding-top:10px;border-top:1px dashed var(--dsw-alias-border-l1)}',
            '.memp .footer-sponsor summary{cursor:pointer;list-style:none;color:var(--dsw-alias-label-secondary)}',
            '.memp .footer-sponsor summary::-webkit-details-marker{display:none}',
            '.memp .footer-sponsor-text{max-width:520px;margin:8px auto;line-height:1.7;font-size:12px;color:var(--dsw-alias-label-secondary)}',
            '.memp .footer-sponsor-qr{display:block;width:180px;max-width:60%;margin:8px auto;border-radius:10px;box-shadow:0 2px 12px rgba(0,0,0,.08)}',
            '.memp .footer-sponsor-note{margin:6px auto 0;font-size:11px;color:var(--dsw-alias-label-secondary);opacity:.8}',
            '.memp .footer a{color:var(--dsw-alias-brand-primary);text-decoration:none}',
            '.memp .footer a:hover{text-decoration:underline}',
            '.memp .pending{flex:none}',
            '.memp .time{margin-left:auto;flex:none;white-space:nowrap}',
            '.memp .preview{margin-top:7px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--dsw-alias-label-secondary);line-height:1.5;word-break:break-word}',
            '.memp .content{margin-top:7px;white-space:pre-wrap;word-break:break-word;line-height:1.55}',
            '.memp .rec-body{margin-top:6px}',
            '.memp .acts{display:flex;gap:6px;margin-top:8px}',
            '.memp .acts button{padding:3px 10px;font-size:12px}',
            '.memp .editrow{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px}',
            '.memp .editrow input[type=text]{padding:4px 8px}',
            '.memp .editrow input[type=number]{width:64px;padding:4px 8px}',
            '.memp .err{color:var(--dsw-alias-label-danger, #e05555);font-size:12px}',
            '.memp .empty{color:var(--dsw-alias-label-secondary);font-size:12.5px;padding:16px 2px;text-align:center}',
            '.memp .toolbar .semantic{flex:none;padding:4px 10px 4px 5px}',
            '.memp .toolbar .semantic-label{font-size:12px;line-height:1.6}',
            '.memp .toolbar .semantic-state{font-size:11px;color:var(--dsw-alias-label-secondary)}',
            '.memp .toolbar .semantic.on .semantic-state{color:var(--dsw-alias-brand-primary)}',
            '.memp .search-note{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}',
            '.memp .search-note b{font-weight:600;color:var(--dsw-alias-label-primary)}',
            '.memp .search-note .muted{font-size:11.5px}',
            '.memp .badge.score{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,transparent)}',
            '.memp .maint{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}',
            '.memp .maint-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:12.5px}',
            '.memp .maint-row .grow{flex:1;min-width:160px}',
            '.memp .path{max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .danger{color:var(--dsw-alias-label-danger, #e05555);border-color:var(--dsw-alias-label-danger, #e05555)}',
            '.memp .adv{border-top:1px solid var(--dsw-alias-border-l1);padding-top:8px}',
            '.memp .adv summary{cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary);outline:none;list-style:none}',
            '.memp .adv summary::-webkit-details-marker{display:none}',
            '.memp .adv summary:hover{color:var(--dsw-alias-brand-primary)}',
            '.memp .advsum{display:flex;gap:6px;align-items:center;flex-wrap:wrap}',
            '.memp .advcaret{font-size:9px;opacity:.7;flex:none}',
            '.memp .advsum .spacer{flex:1}',
            '.memp .spacer{flex:1}',
            '.memp .advbody{display:flex;flex-direction:column;gap:8px;padding-top:8px}',
            '.memp .vec{display:flex;flex-direction:column;gap:8px}',
            '.memp .chipline{display:flex;gap:8px;align-items:center;min-width:0}',
            '.memp .chiptitle{flex:none;font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .chips{display:flex;gap:6px;align-items:center;flex:1;min-width:0;flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-ms-overflow-style:none}',
            '.memp .chips .chip{flex:none}',
            '.memp .chips::-webkit-scrollbar{display:none;width:0;height:0}',
            '.memp .chip{font-size:11px;line-height:1.75;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);white-space:nowrap}',
            '.memp .chip.rec{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
            '.memp .chip.on{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
            '.memp .drop{position:relative;display:inline-flex;flex-direction:column;align-items:flex-start}',
            '.memp .dropbtn{display:inline-flex;align-items:center;gap:6px;max-width:100%}',
            '.memp .dropname{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .drop.modeldrop .dropbtn{max-width:360px}',
            '.memp .caret{margin-left:6px;opacity:.6;font-size:10px}',
            '.memp .droplist{position:absolute;z-index:10;top:100%;left:0;margin-top:4px;max-height:264px;overflow:auto;max-width:min(90vw,460px);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 8px 24px rgba(0,0,0,.20);padding:4px}',
            '.memp .dropitem{display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:6px;cursor:pointer;white-space:nowrap;border:1px solid transparent;transition:border-color .12s ease,color .12s ease,background .12s ease}',
            '.memp .dropitem:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-2)}',
            '.memp .dropitem.on{background:var(--dsw-alias-bg-layer-2)}',
            '.memp .dropitem.on .dropname{font-weight:600;color:var(--dsw-alias-brand-primary)}',
            '.memp .warn{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .tabs{display:inline-flex;gap:2px;padding:2px;border-radius:9px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);margin-bottom:14px;max-width:100%;overflow-x:auto;white-space:nowrap;scrollbar-width:none}', '.memp .tabs::-webkit-scrollbar{display:none}',
            '.memp .tab{background:none;border:0;border-radius:7px;padding:4px 14px;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:13px;line-height:1.6;transition:background .12s ease,color .12s ease}',
            '.memp .tab:hover{color:var(--dsw-alias-label-primary)}',
            '.memp .tab.on{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.10)}',
            '.memp .subtabs{display:inline-flex;gap:2px;padding:2px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1)}',
            '.memp .subtab{background:none;border:0;border-radius:6px;padding:2px 12px;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:12px;line-height:1.7;transition:background .12s ease,color .12s ease}',
            '.memp .subtab:hover{color:var(--dsw-alias-label-primary)}',
            '.memp .subtab.on{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary);font-weight:600}',
            '.memp .scope-row{display:flex;flex-direction:column;gap:5px;padding:9px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .scope-row:hover{border-color:var(--dsw-alias-brand-primary)}',
            '.memp .scope-row-head{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:11.5px;color:var(--dsw-alias-label-secondary);min-width:0}',
            '.memp .scope-row-name{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .scope-row-desc{font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}',
            '.memp .scope-row-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .scope-row-key{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .scope-edit{display:flex;flex-direction:column;gap:5px;padding:2px 0 4px}',
            '.memp .scope-edit label{font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .scope-edit textarea{width:100%;min-height:46px;resize:vertical;font-size:12px;line-height:1.5}',
            '.memp .scope-edit input[type=text]{width:100%;font-size:12px}',
            '.memp .scope-edit-actions{display:flex;gap:6px;padding-top:2px}',
            '.memp .scope-edit-actions button{padding:3px 12px;font-size:11.5px}',
            '.memp .memp-body > * + *{margin-top:14px}',
            '.memp .stats{margin-bottom:0}',
            '.memp .setrow{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;padding:11px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}',
            '.memp .setrow .set-title{min-width:112px;font-weight:600;font-size:13px}',
            '.memp .setrow .set-desc{flex:1 1 100%;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.memp .setrow .set-field{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--dsw-alias-label-secondary)}',
            '.memp .setrow input[type=number]{width:78px}',
            '.memp .switch{position:relative;width:34px;height:20px;padding:0;border:0;border-radius:999px;background:var(--dsw-alias-border-l3);cursor:pointer;transition:background .12s ease}',
            '.memp .switch.on{background:var(--dsw-alias-brand-primary)}',
            '.memp .switch .knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-switch-thumb);transition:left .12s ease,background .12s ease;box-shadow:0 1px 2px rgba(0,0,0,.25)}',
            '.memp .switch.on .knob{left:16px;background:var(--dsw-alias-label-primary-foreground)}',
            '.memp .setfoot{display:flex;align-items:center;gap:10px;padding-top:12px}',
            '.memp .setp{display:flex;flex-direction:column;gap:10px}',
            '.memp .sethead{display:flex;align-items:flex-end;gap:12px;padding:0 2px 2px}',
            '.memp .sethead-text{flex:1;min-width:0}',
            '.memp .sethead-title{font-size:14px;font-weight:600;line-height:1.35}',
            '.memp .sethead-sub{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.5;margin-top:2px}',
            '.memp .sethead-saved{flex:none;font-size:11.5px;color:var(--dsw-alias-brand-primary);padding-bottom:2px}',
            '.memp .setcards{display:flex;flex-direction:column;gap:9px}',
            '.memp .setcard{border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
            '.memp .setcard-head{display:flex;align-items:flex-start;gap:14px;padding:11px 13px;background:linear-gradient(120deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,var(--dsw-alias-bg-layer-1)),var(--dsw-alias-bg-layer-1) 62%)}',
            '.memp .setcard-heading{flex:1;min-width:0}',
            '.memp .setcard-title{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;line-height:1.4}',
            '.memp .setcard-desc{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.55;margin-top:3px}',
            '.memp .setcard-pill{font-size:10px;font-weight:400;line-height:1.7;padding:0 7px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);white-space:nowrap}',
            '.memp .setcard-enable{display:flex;align-items:center;gap:6px;flex:none;padding-top:1px}',
            '.memp .setcard-enable-label{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .setcard-enable-state{font-size:10px;color:var(--dsw-alias-label-secondary);min-width:42px;text-align:right}',
            '.memp .setcard-body{display:grid;grid-template-columns:repeat(auto-fit,minmax(245px,1fr));gap:8px;padding:11px 13px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}',
            '.memp .setcard-body.data-body{display:block}',
            '.memp .setcard-note{padding:0 13px 11px;font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.5}',
            '.memp .setfield{display:flex;align-items:center;gap:10px;min-width:0;padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2)}',
            '.memp .setfield-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}',
            '.memp .setfield-label{font-size:12px;font-weight:500;line-height:1.45;color:var(--dsw-alias-label-primary)}',
            '.memp .setfield-hint{font-size:10.5px;line-height:1.45;color:var(--dsw-alias-label-secondary)}',
            '.memp .setfield-control{display:flex;align-items:center;gap:5px;flex:none}',
            '.memp .setfield-state{font-size:10px;color:var(--dsw-alias-label-secondary);min-width:38px;text-align:right}',
            '.memp .setfield input[type=number]{width:82px;padding:4px 7px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .setcard-body .autorecall{grid-column:1/-1}',
            '.memp .setcard-body .autorecall textarea{min-height:132px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .setcard.datacard .setcard-head{background:var(--dsw-alias-bg-layer-1)}',
            '@media (max-width:560px){.memp .setcard-head{flex-wrap:wrap}.memp .setcard-enable{margin-left:auto}.memp .setcard-body{grid-template-columns:1fr}}',
            '.memp .autorecall{flex:1 1 100%;display:flex;flex-direction:column;gap:6px;margin-top:6px}',
            '.memp .autorecall textarea{min-height:150px;font-family:var(--ds-font-family-code, ui-monospace, monospace);font-size:11px;line-height:1.5}',
            '.memp .autorecall .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
            '.memp .create{padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;margin:8px 0;background:var(--dsw-alias-bg-layer-2)}',
            '.memp .create .row{display:flex;gap:8px;align-items:center;margin:6px 0;flex-wrap:wrap}',
            '.memp .create textarea{width:100%;min-height:64px}',
            '.memp .data{padding-top:4px}',
            '.memp .data .row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px}',
            '.memp .scroll{max-height:min(52vh,460px);overflow-y:auto;overscroll-behavior:auto;padding:2px 8px 2px 2px;margin-right:-2px}',
            '.memp .scroll.is-empty{max-height:none;overflow:visible;padding-right:0}',
            '.memp .scroll{scrollbar-width:thin;scrollbar-color:color-mix(in srgb, var(--dsw-alias-label-secondary) 30%, transparent) transparent}',
            '.memp .scroll::-webkit-scrollbar{width:8px;height:8px}',
            '.memp .scroll::-webkit-scrollbar-track{background:transparent}',
            '.memp .scroll::-webkit-scrollbar-thumb{background:rgba(127,127,127,.28);background:color-mix(in srgb, var(--dsw-alias-label-secondary) 30%, transparent);border-radius:999px;border:2px solid transparent;background-clip:padding-box}',
            '.memp .scroll::-webkit-scrollbar-thumb:hover{background:rgba(127,127,127,.5);background:color-mix(in srgb, var(--dsw-alias-label-secondary) 55%, transparent);border:2px solid transparent;background-clip:padding-box}',
            '.memp .scroll::-webkit-scrollbar-corner{background:transparent}',
            '.memp .list{display:flex;flex-direction:column;gap:8px;padding-bottom:4px}',
            '.mem-page{height:100%;overflow:auto;padding:16px 20px 40px}',
            '.mem-page .memp .scroll{max-height:calc(100vh - 340px)}',
            '.mem-page-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}',
            '.mem-page-head h2{font-size:15px;font-weight:600;margin:0}',
            '.memp .tree-tab{display:flex;flex-direction:column;gap:10px}',
            '.memp .viz-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
            '.memp .tree-stats{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-left:auto}',
            '.memp .tree-stats .stat{position:relative;display:inline-flex;align-items:baseline;gap:5px;padding:3px 10px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:linear-gradient(150deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,var(--dsw-alias-bg-layer-1)),var(--dsw-alias-bg-layer-1) 78%)}',
            '.memp .tree-stats .stat b{font-size:13px;font-weight:650;font-variant-numeric:tabular-nums}',
            '.memp .tree-stats .stat span{font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .tree-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
            '.memp .tree-toolbar input[type=text]{flex:1 1 190px;min-width:150px;max-width:300px}',
            '.memp .tree-toolbar .spacer{flex:1}',
            '.memp .tree-toolbar button{padding:5px 10px;font-size:12px}',
            '.memp .tree-toolbar .kchip{padding:1px 9px 1px 7px;line-height:1.8;border-radius:999px;font-size:11.5px}',
            '.memp .tree-toolbar .linkbtn{padding:2px 4px;border:0;background:none}',
            '.memp .kindbar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;min-width:0}',
            '.memp .kindbar-label{font-size:11.5px;color:var(--dsw-alias-label-secondary);flex:none}',
            '.memp .kchip{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);border-radius:999px;padding:1px 9px 1px 7px;font-size:11.5px;line-height:1.8;cursor:pointer;transition:opacity .12s ease,border-color .12s ease,color .12s ease,background .12s ease}',
            '.memp .kchip .tdot{width:7px;height:7px;border-radius:50%;background:var(--k);box-shadow:0 0 0 3px color-mix(in srgb,var(--k) 15%,transparent)}',
            '.memp .kchip b{font-weight:600;color:var(--dsw-alias-label-primary)}',
            '.memp .kchip.off{opacity:.42;background:transparent}',
            '.memp .kchip.on{color:var(--dsw-alias-label-primary);border-color:color-mix(in srgb,#D9A441 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,#D9A441 8%,var(--dsw-alias-bg-layer-1))}',
            '.memp .kchip:hover{border-color:var(--k);color:var(--dsw-alias-label-primary)}',
            '.memp .kchip .corr-swatch{width:14px;border-top:1.5px dashed #D9A441}',
            '.memp .tree-matchinfo{font-size:11px;color:var(--dsw-alias-label-secondary);flex:none}',
            '.memp .tree-wrap{position:relative;height:clamp(280px,46vh,520px);min-height:280px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;overflow:hidden;background:radial-gradient(circle at 16% 8%,color-mix(in srgb,var(--dsw-alias-brand-primary) 9%,transparent),transparent 44%),radial-gradient(circle at 1px 1px,color-mix(in srgb,var(--dsw-alias-label-secondary) 15%,transparent) 1px,transparent 0) 0 0/22px 22px,var(--dsw-alias-bg-layer-1)}',
            '.mem-page .memp .tree-wrap{height:calc(100vh - 420px);height:calc(100dvh - 440px);min-height:240px;max-height:560px}',
            '.memp .tree-scroll{height:100%;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-secondary) 30%,transparent) transparent}',
            '.memp .tree-scroll::-webkit-scrollbar{width:9px;height:9px}',
            '.memp .tree-scroll::-webkit-scrollbar-track{background:transparent}',
            '.memp .tree-scroll::-webkit-scrollbar-thumb{background:rgba(127,127,127,.28);background:color-mix(in srgb,var(--dsw-alias-label-secondary) 30%,transparent);border-radius:999px;border:2px solid transparent;background-clip:padding-box}',
            '.memp .tree-scroll::-webkit-scrollbar-thumb:hover{background:rgba(127,127,127,.5);background:color-mix(in srgb,var(--dsw-alias-label-secondary) 55%,transparent);border:2px solid transparent;background-clip:padding-box}',
            '.memp .tree-scroll::-webkit-scrollbar-corner{background:transparent}',
            '.memp .tree-canvas{position:relative;transform-origin:0 0;transition:transform .16s ease}',
            '.memp .tree-edges{position:absolute;inset:0;overflow:visible;pointer-events:none}',
            '.memp .edge{fill:none;stroke:color-mix(in srgb,var(--dsw-alias-label-secondary) 40%,transparent);stroke-width:1.2;transition:opacity .15s ease,stroke .15s ease,stroke-width .15s ease}',
            '.memp .edge.active{stroke:var(--dsw-alias-brand-primary);stroke-width:1.8;opacity:.95}',
            '.memp .tree-canvas.focused .edge:not(.active){opacity:.28}',
            '.memp .corr-edge{fill:none;stroke:#D9A441;stroke-width:1.25;stroke-dasharray:4 3;opacity:.5;transition:opacity .15s ease,stroke-width .15s ease}',
            '.memp .corr-edge.active{opacity:1;stroke-width:2;stroke-dasharray:none}',
            '.memp .tree-canvas.focused .corr-edge:not(.active){opacity:.14}',
            '.memp .corr-dot{fill:#D9A441;opacity:.6;transition:opacity .15s ease}',
            '.memp .corr-dot.active{opacity:1}',
            '.memp .tree-node{position:absolute;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);cursor:pointer;user-select:none;transition:border-color .14s ease,box-shadow .14s ease,opacity .14s ease,background .14s ease;animation:memNodeIn .2s ease both}',
            '@keyframes memNodeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}',
            '.memp .tree-node.root{display:flex;align-items:center;gap:7px;padding:0 10px;border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1));background:linear-gradient(145deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 16%,var(--dsw-alias-bg-layer-1)),var(--dsw-alias-bg-layer-1) 72%);box-shadow:0 6px 18px color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,transparent);cursor:default}',
            '.memp .tree-node.root .root-icon{display:inline-flex;color:var(--dsw-alias-brand-primary);flex:none}',
            '.memp .tree-node.root b{display:block;font-size:13px;line-height:1.2}',
            '.memp .tree-node.root span{display:block;font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap}',
            '.memp .tree-node.scope{display:flex;align-items:center;gap:7px;padding:0 10px;background:linear-gradient(120deg,var(--dsw-alias-bg-layer-1),color-mix(in srgb,var(--dsw-alias-brand-primary) 5%,var(--dsw-alias-bg-layer-1)))}',
            '.memp .tree-node.scope:hover,.memp .tree-node.kind:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 60%,var(--dsw-alias-border-l1))}',
            '.memp .tn-ico{flex:none;width:20px;height:20px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:600;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-brand-primary)}',
            '.memp .tn-scope{flex:1;min-width:0;font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.memp .tn-count{flex:none;font-size:10.5px;color:var(--dsw-alias-label-secondary);border:1px solid var(--dsw-alias-border-l1);border-radius:999px;padding:0 6px;line-height:1.6;background:var(--dsw-alias-bg-layer-2)}',
            '.memp .tn-caret{flex:none;font-size:9px;color:var(--dsw-alias-label-secondary);opacity:.8}',
            '.memp .tree-node.collapsed{border-style:dashed}',
            '.memp .tree-node.kind{display:flex;align-items:center;gap:6px;padding:0 9px;border-radius:9px;border-left:3px solid var(--k)}',
            '.memp .tree-node.kind .tn-name{flex:1;min-width:0;font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.memp .tree-node.kind .tdot{width:6px;height:6px;border-radius:50%;background:var(--k);flex:none}',
            '.memp .tree-node.record{padding:6px 9px 6px 12px;display:flex;flex-direction:column;gap:4px;box-shadow:0 1px 2px rgba(0,0,0,.04)}',
            '.memp .tree-node.record::before{content:"";position:absolute;left:0;top:8px;bottom:8px;width:3px;border-radius:999px;background:var(--k);opacity:.85}',
            '.memp .tree-node.record:hover{border-color:var(--k);box-shadow:0 6px 16px color-mix(in srgb,var(--k) 16%,transparent)}',
            '.memp .tree-node.record.selected{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,transparent),0 8px 20px rgba(0,0,0,.10)}',
            '.memp .tree-node.record.related{border-color:color-mix(in srgb,var(--k) 70%,var(--dsw-alias-border-l1))}',
            '.memp .tree-node.record.miss{opacity:.28}',
            '.memp .tree-node.record.match{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 32%,transparent)}',
            '.memp .tree-canvas.focused .tree-node.record:not(.related){opacity:.55}',
            '.memp .tree-node.record.st-tombstoned{border-style:dashed;opacity:.62;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 72%,transparent)}',
            '.memp .tree-node.record.st-invalid{box-shadow:0 0 0 1px #d97706 inset,0 1px 2px rgba(0,0,0,.04);border-color:#d97706}',
            '.memp .tree-node.record.st-dormant{opacity:.74}',
            '.memp .tree-node.record.st-conflict{border-color:#dc2626;box-shadow:0 0 0 1px rgba(220,38,38,.38),0 6px 16px rgba(220,38,38,.12)}',
            '.memp .tree-node.record.st-quarantined{border-color:#7c3aed;box-shadow:0 0 0 1px rgba(124,58,237,.35) inset}',
            '.memp .tn-badge.st-quarantined{background:color-mix(in srgb,#7c3aed 15%,transparent);color:#6d28d9}',
            '.memp .tn-badge.st-tomb{background:color-mix(in srgb,#6b7280 18%,transparent);color:#6b7280}',
            '.memp .tn-badge.st-invalid{background:color-mix(in srgb,#d97706 16%,transparent);color:#b45309}',
            '.memp .tn-badge.st-dormant{background:color-mix(in srgb,#3b82f6 14%,transparent);color:#2563eb}',
            '.memp .tn-badge.st-conflict{background:color-mix(in srgb,#dc2626 15%,transparent);color:#b91c1c}',
            '.memp .tn-strength{display:inline-flex;align-items:flex-end;gap:2px;height:9px;flex:none;margin-left:auto;color:var(--dsw-alias-label-secondary)}',
            '.memp .tn-strength i{display:block;width:3px;border-radius:1px;background:currentColor;opacity:.28}',
            '.memp .tn-strength i.on{opacity:.95;background:var(--k,var(--dsw-alias-brand-primary))}',
            '.memp .tree-status-legend{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:10.5px;color:var(--dsw-alias-label-secondary);padding:4px 2px 0}',
            '.memp .tree-status-legend i{width:8px;height:8px;border-radius:2px;display:inline-block;margin-right:3px;vertical-align:-1px}',
            '.memp .tn-head{display:flex;align-items:center;gap:5px;min-width:0;font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .tn-head .tdot{width:6px;height:6px;border-radius:50%;background:var(--k);flex:none}',
            '.memp .tn-kind{font-weight:600;color:var(--dsw-alias-label-primary);letter-spacing:.02em;flex:none}',
            '.memp .tn-badge{border-radius:999px;padding:0 5px;line-height:1.55;font-size:9.5px;border:1px solid transparent;flex:none}',
            '.memp .tn-badge.corr{color:color-mix(in srgb,#D9A441 62%,var(--dsw-alias-label-primary));background:color-mix(in srgb,#D9A441 14%,transparent);border-color:color-mix(in srgb,#D9A441 35%,transparent)}',
            '.memp .tn-badge.old{color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1)}',
            '.memp .tn-badge.expired{color:color-mix(in srgb,#C0563B 70%,var(--dsw-alias-label-primary));background:color-mix(in srgb,#C0563B 12%,transparent);border-color:color-mix(in srgb,#C0563B 30%,transparent)}',
            '.memp .tn-time{margin-left:auto;flex:none;font-size:9.5px;opacity:.75}',
            '.memp .tn-content{font-size:11.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}',
            '.memp .tree-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:8px;color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.6;text-align:center;padding:24px;z-index:1}',
            '.memp .tree-empty .big{font-size:22px;opacity:.65}',
            '.memp .tree-empty button{padding:4px 12px;font-size:12px}',
            '@keyframes memFadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}',
            '.memp .tabs .tab{transition:background .16s ease,color .16s ease}',
            '.memp .ana{display:flex;flex-direction:column;gap:12px;padding:2px}',
            '.memp .ana-overview{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px}',
            '.memp .ana-card{display:flex;flex-direction:column;gap:2px;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .ana-card b{font-size:19px;line-height:1.1;color:var(--dsw-alias-label-primary)}',
            '.memp .ana-card span{font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-meta{display:flex;flex-wrap:wrap;gap:4px;font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-msg{color:var(--dsw-alias-brand-primary)}',
            '.memp .ana-console{display:flex;flex-direction:column;gap:8px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .ana-console-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
            '.memp .ana-console-row button,.memp .ana-relation-actions button,.memp .ana-paths button{padding:4px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font-size:11px;color:var(--dsw-alias-label-primary)}',
            '.memp .ana-primary{color:var(--dsw-alias-brand-primary)!important;border-color:var(--dsw-alias-brand-primary)!important}',
            '.memp .ana-progress{position:relative;height:22px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}',
            '.memp .ana-progress-bar{position:absolute;left:0;top:0;bottom:0;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,transparent);transition:width .3s ease}',
            '.memp .ana-progress span{position:relative;display:block;line-height:22px;text-align:center;font-size:10.5px;color:var(--dsw-alias-label-primary)}',
            '.memp .ana-history summary{cursor:pointer;font-size:11px;color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-history-row{display:flex;gap:8px;flex-wrap:wrap;font-size:10.5px;padding:3px 0}',
            '.memp .ana-views{display:flex;gap:4px;flex-wrap:wrap}',
            '.memp .ana-viewtab{padding:5px 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-viewtab.on{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent)}',
            '.memp .ana-section{display:flex;flex-direction:column;gap:8px}',
            '.memp .ana-chips{display:flex;gap:5px;flex-wrap:wrap;align-items:center}',
            '.memp .ana-empty{padding:18px;text-align:center;font-size:11.5px;color:var(--dsw-alias-label-secondary);border:1px dashed var(--dsw-alias-border-l1);border-radius:10px}',
            '.memp .ana-relation{display:flex;gap:8px;align-items:flex-start;padding:9px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .ana-relation-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}',
            '.memp .ana-relation-title{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:11.5px}',
            '.memp .ana-arrow{color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-badge{font-size:9.5px;padding:1px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-badge.strong{color:#059669;background:color-mix(in srgb,#059669 12%,transparent)}',
            '.memp .ana-badge.update{color:#2563eb;background:color-mix(in srgb,#2563eb 12%,transparent)}',
            '.memp .ana-badge.contradiction{color:#dc2626;background:color-mix(in srgb,#dc2626 12%,transparent)}',
            '.memp .ana-status{font-size:9.5px;padding:1px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}',
            '.memp .ana-status.confirmed{color:#059669}.memp .ana-status.rejected,.memp .ana-status.ignored{color:#6b7280}.memp .ana-status.pending_review{color:#d97706}',
            '.memp .ana-evidence{font-size:10px;display:flex;flex-direction:column;gap:1px}',
            '.memp .ana-detail{font-size:10.5px;display:flex;flex-direction:column;gap:2px;border-top:1px dashed var(--dsw-alias-border-l1);padding-top:4px}',
            '.memp .ana-memory-row{display:flex;gap:6px;font-size:10.5px;padding:2px 0;align-items:flex-start}',
            '.memp .ana-memory-text{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
            '.memp .ana-relation-actions{display:flex;flex-direction:column;gap:4px;flex:none}',
            '.memp .ana-conflict{display:flex;flex-direction:column;gap:5px;padding:9px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .ana-conflict-head{display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:11px}',
            '.memp .ana-conflict-pair{display:flex;flex-direction:column;gap:3px;font-size:10.5px}',
            '.memp .ana-network{overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .ana-svg{display:block}',
            '.memp .ana-edge.confirmed{stroke:#059669}.memp .ana-edge.suggested{stroke:#d97706}.memp .ana-edge.other{stroke:#9ca3af;opacity:.4}',
            '.memp .ana-legend{display:flex;gap:10px;padding:6px 10px;font-size:10px;color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-key::before{content:"";display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:3px;vertical-align:-1px}',
            '.memp .ana-key.confirmed::before{background:#059669}.memp .ana-key.suggested::before{background:#d97706}.memp .ana-key.other::before{background:#9ca3af}',
            '.memp .ana-node-label{font-size:9.5px;fill:var(--dsw-alias-label-secondary);paint-order:stroke;stroke:var(--dsw-alias-bg-layer-1);stroke-width:2px}',
            '.memp .ana-net{display:flex;flex-direction:column;gap:8px}',
            '.memp .ana-net-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
            '.memp .ana-net-tools .spacer{flex:1}',
            '.memp .ana-net-check{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-net-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
            '.memp .ana-net-back:disabled{opacity:.4}',
            '.memp .ana-net-card{filter:drop-shadow(0 1px 2px rgba(0,0,0,.10))}',
            '.memp .ana-net-card.is-center{fill:var(--dsw-alias-bg-layer-2);stroke:var(--dsw-alias-label-secondary);stroke-width:1.8}',
            '.memp .ana-net-card-label{font-size:11px;fill:var(--dsw-alias-label-primary)}',
            '.memp .ana-net-card-label.is-center{font-weight:600;font-size:12px}',
            '.memp .ana-net-card-count{font-size:9.5px;fill:var(--dsw-alias-label-secondary)}',
            '.memp .ana-net-scroll{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);overflow:auto;max-height:62vh}',
            '.memp .ana-net-svg{display:block;width:100%;height:auto;cursor:grab;touch-action:none}',
            '.memp .ana-net-svg:active{cursor:grabbing}',
            '.memp .ana-net-edge{stroke:#b3bac6;stroke-linecap:round;opacity:.45}',
            '.memp .ana-net-edge.confirmed{stroke:#94a3b8;opacity:.65}',
            '.memp .ana-net-edge.suggested{stroke:#c4cad4;opacity:.4}',
            '.memp .ana-net-edge.other{stroke:#cbd2dc;opacity:.35}',
            '.memp .ana-net-edge.dim{opacity:.08}',
            '.memp .ana-net-edge.hot{stroke:#2563eb;opacity:.9;stroke-width:1.8}',
            '.memp .ana-net-edge.group-edge{stroke:#c3cbd6;opacity:.6}',
            '.memp .ana-net-group{cursor:pointer}',
            '.memp .ana-net-group-bg{fill:var(--dsw-alias-bg-layer-2);stroke:var(--dsw-alias-border-l1)}',
            '.memp .ana-net-group-label{font-size:11px;fill:var(--dsw-alias-label-secondary)}',
            '.memp .ana-net-group-toggle{font-size:10px;fill:var(--dsw-alias-label-secondary)}',
            '.memp .ana-net-more{cursor:pointer}',
            '.memp .ana-net-more-label{font-size:10.5px;fill:#2563eb}',
            '.memp .ana-net-chip{cursor:pointer}',
            '.memp .ana-net-chip-bg{fill:var(--dsw-alias-bg-layer-2);stroke:var(--dsw-alias-border-l1)}',
            '.memp .ana-net-chip-label{font-size:10px;fill:var(--dsw-alias-label-secondary)}',
            '.memp .ana-net-edge.chip-edge{stroke:#d3d9e2;opacity:.5}',
            '.memp .ana-net-select{max-width:180px;font-size:11px;padding:3px 6px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}',
            '.memp .ana-net-type{max-width:130px}',
            '.memp .ana-net-node{cursor:pointer;transition:opacity .15s}',
            '.memp .ana-net-node.dim{opacity:.22}',
            '.memp .ana-net-edge.dim{opacity:.10}',
            '.memp .ana-net-node.dim{opacity:.28}',
            '.memp .ana-net-card-label{font-size:11px;fill:var(--dsw-alias-label-primary)}',
            '.memp .ana-net-card-count{font-size:9.5px;fill:var(--dsw-alias-label-secondary)}',
            '.memp .ana-net-card{fill:var(--dsw-alias-bg-layer-1);stroke:var(--dsw-alias-border-l1);stroke-width:1}',
            '.memp .ana-net-info{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12px;padding:6px 2px}',
            '.memp .ana-net-links{display:flex;flex-wrap:wrap;gap:6px;width:100%}',
            '.memp .ana-net-link{display:inline-flex;gap:5px;align-items:center;padding:2px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);font-size:11px;cursor:pointer}',
            '.memp .ana-net-link em{font-style:normal;color:var(--dsw-alias-label-secondary);font-size:10px}',
            '.memp .ana-clusters{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px}',
            '.memp .ana-cluster{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
            '.memp .ana-cluster-head{display:flex;gap:6px;align-items:center;padding:8px 10px;cursor:pointer;font-size:11.5px}',
            '.memp .ana-cluster-body{border-top:1px dashed var(--dsw-alias-border-l1);padding:6px 10px;display:flex;flex-direction:column;gap:3px}',
            '.memp .ana-chip{font-size:10px;padding:1px 7px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}',
            '.memp .ana-timeline{display:flex;flex-direction:column;gap:10px}',
            '.memp .ana-track h4{margin:0 0 4px;font-size:12px}',
            '.memp .ana-events{display:flex;flex-direction:column;gap:4px;border-left:2px solid var(--dsw-alias-border-l1);padding-left:10px}',
            '.memp .ana-event{display:flex;gap:6px;align-items:flex-start;font-size:10.5px}',
            '.memp .ana-event-dot{width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-brand-primary);margin-top:4px;flex:none}',
            '.memp .ana-event-dot.superseded,.memp .ana-event-dot.invalidated{background:#9ca3af}.memp .ana-event-dot.decision{background:#d97706}',
            '.memp .ana-event-date{color:var(--dsw-alias-label-secondary);flex:none;font-size:9.5px}',
            '.memp .ana-event-kind{font-size:9.5px;padding:0 5px;border-radius:999px;background:var(--dsw-alias-bg-layer-2)}',
            '.memp .ana-paths{display:flex;flex-direction:column;gap:8px}',
            '.memp .ana-path{padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:4px}',
            '.memp .ana-path-hops{font-size:11px}',
            '.memp .ana-overview-detail{font-size:11px;line-height:1.6}',
            '.memp .tree-tab,.memp .memp-body{animation:memFadeIn .18s ease-out both}',
            '.memp .tree-canvas{transition:transform .1s ease-out}',
            '.memp .kchip,.memp .tree-toolbar button{transition:background .15s ease,color .15s ease,border-color .15s ease,transform .1s ease}',
            '.memp .kchip:active,.memp .tree-toolbar button:active{transform:scale(.96)}',
            '@media (prefers-reduced-motion: reduce){.memp .tree-tab,.memp .tree-canvas,.memp .tabs .tab{animation:none!important;transition:none!important}}',
            '.memp .tree-wrap{cursor:grab}', '.memp .tree-wrap:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,transparent);outline-offset:2px}',
            '.memp .tree-wrap:active{cursor:grabbing}',
            '.memp .tree-legend{position:absolute;left:10px;bottom:10px;display:flex;gap:10px;align-items:center;font-size:10.5px;color:var(--dsw-alias-label-secondary);padding:3px 9px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 88%,transparent);border:1px solid var(--dsw-alias-border-l1);backdrop-filter:blur(6px);z-index:2;pointer-events:none}',
            '.memp .tree-legend .line{display:inline-block;width:18px;height:0;border-top:1.5px dashed #D9A441;margin-right:4px;vertical-align:middle}',
            '.memp .tree-detail{position:absolute;z-index:4;top:10px;left:10px;bottom:10px;width:min(322px,calc(100% - 20px));display:flex;flex-direction:column;gap:10px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 96%,transparent);backdrop-filter:blur(10px);box-shadow:0 16px 42px rgba(0,0,0,.22);overflow:auto;font-size:11.5px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-secondary) 30%,transparent) transparent}',
            '.memp .tree-detail::-webkit-scrollbar{width:8px}',
            '.memp .tree-detail::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-secondary) 30%,transparent);border-radius:999px;border:2px solid transparent;background-clip:padding-box}',
            '.memp .td-head{display:flex;align-items:center;gap:6px}',
            '.memp .td-head .td-title{font-weight:600;font-size:12px}',
            '.memp .td-close{margin-left:auto;background:none;border:0;font-size:15px;line-height:1;padding:2px 4px;color:var(--dsw-alias-label-secondary)}',
            '.memp .td-close:hover{color:var(--dsw-alias-brand-primary)}',
            '.memp .td-scope{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--dsw-alias-label-secondary);padding-bottom:8px;border-bottom:1px solid var(--dsw-alias-border-l1);min-width:0}',
            '.memp .td-scope .tn-scope{font-size:11px;font-weight:500}',
            '.memp .td-content{font-size:12.5px;line-height:1.62;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-primary)}',
            '.memp .td-tags{display:flex;flex-wrap:wrap;gap:4px}',
            '.memp .td-meta{display:flex;flex-direction:column;gap:5px;font-size:10.5px;color:var(--dsw-alias-label-secondary);padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1)}',
            '.memp .td-meta .rowline{display:flex;align-items:center;gap:6px;min-width:0}',
            '.memp .td-meta .rowline b{font-weight:500;color:var(--dsw-alias-label-primary);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .td-impbar{flex:1;height:4px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}',
            '.memp .td-impbar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,transparent),var(--dsw-alias-brand-primary))}',
            '.memp .td-id{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:9.5px;padding:1px 5px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);cursor:pointer;user-select:all;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .td-rel{display:flex;flex-direction:column;gap:5px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1)}',
            '.memp .td-rel-label{font-size:10px;color:var(--dsw-alias-label-secondary);letter-spacing:.04em}',
            '.memp .td-rel-btn{display:flex;align-items:flex-start;gap:6px;text-align:left;padding:6px 8px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);font-size:10.5px;line-height:1.45}',
            '.memp .td-rel-dir{flex:none;color:color-mix(in srgb,#D9A441 62%,var(--dsw-alias-label-primary));font-weight:600}',
            '.memp .td-rel-text{color:var(--dsw-alias-label-secondary);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}',
            '@media (max-width:620px){.memp .tree-stats{width:100%;margin-left:0}.memp .tree-toolbar input[type=text]{max-width:none}}',
            '.memp .audit{display:flex;flex-direction:column;gap:10px;min-height:0;height:calc(100vh - 210px);max-height:calc(100vh - 210px);overflow:hidden}',
            '.memp .audit-head{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap}',
            '.memp .audit-title{font-size:16px;font-weight:650;line-height:1.35}',
            '.memp .audit-sub{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.55;margin-top:2px}',
            '.memp .audit-mode{margin-left:auto;display:flex;gap:6px;align-items:center;flex-wrap:wrap}',
            '.memp .audit-inline-note{font-size:10.5px;color:var(--dsw-alias-brand-primary);white-space:nowrap}',
            '.memp .audit-banner{border:1px solid color-mix(in srgb,#D9A441 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,#D9A441 9%,transparent);border-radius:9px;padding:7px 10px;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-banner.bad{border-color:color-mix(in srgb,var(--dsw-alias-label-danger, #e05555) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-label-danger, #e05555) 8%,transparent)}',
            '.memp .audit-stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}',
            '.memp .audit-stat{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);padding:7px 10px;min-width:0}',
            '.memp .audit-stat b{display:block;font-size:17px;line-height:1.3;font-weight:650;font-variant-numeric:tabular-nums}',
            '.memp .audit-stat span{display:block;font-size:10.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.memp .audit-toolbar{display:flex;flex-direction:column;gap:7px;padding:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .audit-filter-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;min-width:0}',
            '.memp .audit-filter-row .dropbtn{padding:4px 9px}',
            '.memp .audit-filter-row .spacer{flex:1;min-width:8px}',
            '.memp .audit-filter-row input[type=text],.memp .audit-filter-row input[type=search]{min-width:150px;max-width:230px;padding:4px 8px}',
            '.memp .audit-filter-row input.audit-search{flex:1;min-width:180px;max-width:340px}',
            '.memp .audit-filter-row input.audit-trigger{max-width:240px}',
            '.memp .audit-filter-row input.audit-date{width:116px;min-width:0}',
            '.memp .audit-switch{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;padding:2px 4px;border-radius:7px}',
            '.memp .audit-switch .switch{width:30px;height:16px;padding:0;flex:none}',
            '.memp .audit-switch .switch .knob{width:12px;height:12px;top:2px;left:2px}',
            '.memp .audit-switch .switch.on .knob{left:16px}',
            '.memp .audit-filter-sub{padding-top:1px}',
            '.memp .audit-range-sep{color:var(--dsw-alias-label-secondary);font-size:11px;flex:none}',
            '.memp .audit-split{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:10px;min-height:0;flex:1;overflow:hidden;align-items:stretch}',
            '.memp .audit-split.has-detail{grid-template-columns:minmax(0,1fr) minmax(300px,360px)}',
            '.memp .audit-list-wrap{display:flex;flex-direction:column;min-height:0;min-width:0;overflow:hidden}',
            '.memp .audit-table-head{display:grid;grid-template-columns:62px 140px minmax(150px,1.3fr) minmax(110px,0.8fr) 112px minmax(108px,0.9fr) 92px;gap:8px;align-items:center;position:sticky;top:0;z-index:2;box-sizing:border-box;padding:6px 9px;margin-bottom:2px;font-size:10px;letter-spacing:.03em;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);border:1px solid transparent;border-bottom-color:var(--dsw-alias-border-l1)}',
            '.memp .audit-table-head span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .audit-list{display:flex;flex-direction:column;gap:5px;min-width:0;flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:5px 4px 1px 1px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dsw-alias-label-secondary) 30%,transparent) transparent}',
            '.memp .audit-list::-webkit-scrollbar{width:8px}',
            '.memp .audit-list::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-secondary) 28%,transparent);border-radius:999px;border:2px solid transparent;background-clip:padding-box}',
            '.memp .audit-list::-webkit-scrollbar-track{background:transparent}',
            '.memp .audit-row{display:grid;grid-template-columns:62px 140px minmax(150px,1.3fr) minmax(110px,0.8fr) 112px minmax(108px,0.9fr) 92px;gap:8px;align-items:center;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);padding:6px 9px;font-size:11.5px;cursor:pointer;text-align:left;color:inherit;width:100%}',
            '.memp .audit-row:hover{border-color:var(--dsw-alias-brand-primary)}',
            '.memp .audit-row.on{border-color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-layer-1))}',
            '.memp .audit-row .m{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .audit-row .t{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-row .ch{font-weight:600}',
            '.memp .audit-row .trig{color:var(--dsw-alias-label-secondary);font-size:10.5px}',
            '.memp .audit-row .nums{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-row .del{font-size:10.5px}',
            '.memp .audit-pill{display:inline-flex;align-items:center;gap:4px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);padding:0 6px;line-height:1.65;font-size:10px;white-space:nowrap;max-width:100%}',
            '.memp .audit-pill.ok{color:color-mix(in srgb,#2E9B68 78%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,#2E9B68 38%,var(--dsw-alias-border-l1))}',
            '.memp .audit-pill.warn{color:color-mix(in srgb,#D9A441 82%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,#D9A441 42%,var(--dsw-alias-border-l1))}',
            '.memp .audit-pill.bad{color:var(--dsw-alias-label-danger, #e05555);border-color:color-mix(in srgb,var(--dsw-alias-label-danger, #e05555) 42%,var(--dsw-alias-border-l1))}',
            '.memp .audit-pill.mute{color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-empty{border:1px dashed var(--dsw-alias-border-l1);border-radius:10px;padding:26px 16px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65}',
            '.memp .audit-detail{border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1);padding:10px 11px 20px;box-sizing:border-box;display:flex;flex-direction:column;gap:9px;height:auto;max-height:calc(100vh - 340px);min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}',
            '.memp .audit-detail-head{display:flex;gap:7px;align-items:center}',
            '.memp .audit-detail-head b{font-size:12.5px}',
            '.memp .audit-detail-head .spacer{flex:1}',
            '.memp .audit-close{background:none;border:0;padding:0 4px;font-size:15px;line-height:1;color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-kv{display:grid;grid-template-columns:74px minmax(0,1fr);gap:4px 8px;font-size:11px;line-height:1.5}',
            '.memp .audit-kv .k{color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-kv .v{min-width:0;overflow-wrap:anywhere}',
            '.memp .audit-sec{border-top:1px solid var(--dsw-alias-border-l1);padding-top:8px;display:flex;flex-direction:column;gap:5px}',
            '.memp .audit-sec-title{font-size:10.5px;letter-spacing:.04em;color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-budget{display:grid;grid-template-columns:64px minmax(0,1fr) 92px;gap:7px;align-items:center;font-size:10.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-budget-compact{display:flex;align-items:center;gap:5px;min-width:0;font-size:10px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
            '.memp .audit-budget-compact .bar{flex:1;min-width:18px;height:4px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}',
            '.memp .audit-budget-compact .bar i{display:block;height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary)}',
            '.memp .audit-budget-compact .bar i.over{background:var(--dsw-alias-label-danger, #e05555)}',
            '.memp .audit-budget-compact .num{flex:none;white-space:nowrap}',
            '.memp .audit-budget .bar{height:5px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);overflow:hidden}',
            '.memp .audit-budget .bar i{display:block;height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary)}',
            '.memp .audit-budget .bar i.over{background:var(--dsw-alias-label-danger, #e05555)}',
            '.memp .audit-budget .num{text-align:right;font-variant-numeric:tabular-nums}',
            '.memp .audit-json{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;line-height:1.45;white-space:pre-wrap;word-break:break-word;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:7px;max-height:220px;overflow:auto}',
            '.memp .audit-pager{display:flex;gap:6px;align-items:center;justify-content:flex-end;font-size:11px;color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-flat{display:flex;flex-wrap:wrap;gap:4px}',
            '.memp .audit-id{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;line-height:1.65;padding:1px 6px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.memp .audit-id:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
            '.memp .audit-id.omit{color:color-mix(in srgb,#D9A441 78%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,#D9A441 32%,var(--dsw-alias-border-l1))}',
            '.memp .audit-id.dedup{opacity:.75}',
            '.memp .audit-id-group{display:flex;flex-direction:column;gap:5px;padding:7px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 55%,transparent)}',
            '.memp .audit-id-group-title{display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--dsw-alias-label-secondary);letter-spacing:.02em}',
            '.memp .audit-id-group-title b{font-weight:600;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}',
            '.memp .audit-id-sub{font-size:9.5px;color:var(--dsw-alias-label-secondary);opacity:.85}',
            '.memp .audit-tip{position:fixed;z-index:120;max-width:min(380px,calc(100vw - 24px));max-height:min(300px,60vh);overflow:auto;padding:9px 10px;border:1px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l1));border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 97%,black 3%);box-shadow:0 14px 36px rgba(0,0,0,.28);pointer-events:auto;cursor:pointer;color:var(--dsw-alias-label-primary)}',
            '.memp .audit-tip-head{display:flex;align-items:center;gap:6px;margin-bottom:5px;font-size:11px;color:var(--dsw-alias-label-secondary)}',
            '.memp .audit-tip-title{font-weight:600;color:var(--dsw-alias-label-primary);font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}',
            '.memp .audit-tip-meta{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:5px}',
            '.memp .audit-tip-content{font-size:11px;line-height:1.55;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-primary);max-height:none;overflow:visible}',
            '.memp .audit-tip-foot{margin-top:6px;font-size:9.5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .rec.focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,transparent)}',
            '.memp .audit-jump{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;padding:2px 7px;font-size:10.5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);cursor:pointer}',
            '.memp .audit-jump:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}',
            '.memp .audit-jump[disabled]{opacity:.55;cursor:default}',
            '.memp .audit-jump-note{font-size:10px;color:var(--dsw-alias-label-secondary)}',
            '.mem-view{display:flex;flex-direction:column;gap:10px;padding:12px 14px 6px;min-height:0;height:100%;box-sizing:border-box;overflow:hidden;color:var(--dsw-alias-label-primary)}',
            '.mem-view-head{display:flex;align-items:center;gap:9px;flex-wrap:wrap;flex:none}',
            '.mem-view-head b{font-size:14px}',
            '.mem-view-head .muted{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
            '.mem-view-head .spacer{flex:1}',
            '.mem-view{display:flex;flex-direction:column;gap:10px;padding:12px 14px calc(var(--dsh-composer-height,152px) + 14px);min-height:0;height:100%;box-sizing:border-box;overflow:hidden;color:var(--dsw-alias-label-primary)}',
            '.mem-view-body{min-height:0;flex:1;display:flex;flex-direction:column;overflow:hidden}',
            '.mem-view .audit{height:100%;max-height:none;min-height:0;flex:1;overflow:hidden}',
            '.mem-view .audit-split{min-height:0}',
            '.mem-view .audit-detail{max-height:100%}',
            '.mem-recs{display:flex;flex-direction:column;gap:8px;min-height:0;height:100%;overflow:hidden}',
            '.mem-recs-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:none}',
            '.mem-recs-toolbar .muted{font-size:11.5px;color:var(--dsw-alias-label-secondary)}',
            '.mem-recs-toolbar .spacer{flex:1}',
            '.mem-recs-scopes{display:flex;gap:5px;flex-wrap:wrap;flex:none;max-height:60px;overflow-y:auto}',
            '.mem-recs-scopes .badge.blocked{opacity:.72;text-decoration:line-through}',
            '.mem-recs-scroll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 8px 2px 2px;margin-right:-2px}',
            '.mem-recs-scroll.is-empty{overflow:visible}',
            '.mem-traj-audit-tab{position:fixed;z-index:71;box-sizing:border-box;display:flex;align-items:center;justify-content:center;height:26px;padding:0 8px;border:0;border-bottom:2px solid transparent;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-tertiary);font-size:13px;font-weight:500;line-height:16px;white-space:nowrap;cursor:pointer;pointer-events:auto}',
            '.mem-traj-audit-tab:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}',
            '.mem-traj-audit-tab.on{color:var(--dsw-alias-state-business-primary);border-bottom-color:var(--dsw-alias-state-business-primary)}',
            '.mem-traj-audit-pane{position:fixed;z-index:72;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;border-left:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);pointer-events:auto}',
            '.mem-traj-audit-pane-head{display:flex;align-items:center;gap:8px;flex:none;padding:8px 10px;border-bottom:.5px solid var(--dsw-alias-border-l1)}',
            '.mem-traj-audit-pane-head b{font-size:12px}',
            '.mem-traj-audit-pane-head .spacer{flex:1}',
            '.mem-traj-audit-pane-body{flex:1;min-height:0;overflow:auto;padding:6px 10px 10px;display:flex;flex-direction:column;gap:6px}',
            '.mem-traj-audit-pane-foot{flex:none;display:flex;gap:6px;align-items:center;padding:8px 10px;border-top:.5px solid var(--dsw-alias-border-l1)}',
            '.mem-traj-audit-pane-foot .spacer{flex:1}',
            '.mem-traj-audit-row{display:flex;flex-direction:column;gap:4px;text-align:left;width:100%;box-sizing:border-box;padding:7px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);cursor:pointer;color:inherit;font-size:11.5px}',
            '.mem-traj-audit-row:hover{border-color:var(--dsw-alias-brand-primary)}',
            '.mem-traj-audit-row-top{display:flex;align-items:center;gap:6px;min-width:0}',
            '.mem-traj-audit-row-top .t{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10px;color:var(--dsw-alias-label-secondary);flex:none}',
            '.mem-traj-audit-row-top .ch{font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.mem-traj-audit-row-meta{font-size:10.5px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.mem-traj-audit-row-ids{display:flex;flex-wrap:wrap;gap:3px;max-height:44px;overflow:hidden}',
            '.mem-traj-audit-empty{padding:16px 8px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.6}',
            '.mem-traj-chip{position:fixed;z-index:70;display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 7px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 42%,var(--dsw-alias-border-l1));border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary);font-size:10px;line-height:1;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.18);white-space:nowrap}',
            '.mem-traj-chip:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-1))}',
            '.mem-traj-chip .dot{width:5px;height:5px;border-radius:50%;background:currentColor}',
            '.mem-traj-mark{position:fixed;z-index:69;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:0;border-radius:4px;background:transparent;color:color-mix(in srgb,var(--dsw-alias-brand-primary) 74%,var(--dsw-alias-label-secondary));cursor:pointer;pointer-events:auto;opacity:.9}',
            '.mem-traj-mark:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-brand-primary);opacity:1}',
            '.mem-traj-mark:focus-visible{outline:1px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
            '@media (max-width:900px){.memp .audit-split.has-detail{grid-template-columns:minmax(0,1fr)}.memp .audit-row{grid-template-columns:54px 120px 120px minmax(100px,1fr) 96px 100px 80px}.memp .audit-table-head{grid-template-columns:54px 120px 120px minmax(100px,1fr) 96px 100px 80px}}',
            '@media (max-width:620px){.memp .audit-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.memp .audit-table-head{display:none}.memp .audit-row{display:flex;flex-wrap:wrap;gap:4px 8px}.memp .audit-row .col-trigger,.memp .audit-row .col-budget{display:none}.memp .audit-row .col-nums{margin-left:auto}.memp .audit-row .col-time{order:1}.memp .audit-row .col-channel{order:2}.memp .audit-row .col-delivery{order:3}.memp .audit-row .col-outcome{order:4;margin-left:auto}.memp .audit-filter-row input[type=text],.memp .audit-filter-row input[type=search]{max-width:none;flex:1}.memp .audit{height:calc(100vh - 150px);max-height:calc(100vh - 150px)}.memp .audit-detail{max-height:calc(100vh - 280px)}}',
            '.mem-scope-wrap{display:inline-flex;min-width:0}',
            '.mem-scope-btn{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 55%,transparent);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1;cursor:pointer;flex:none;transition:border-color .12s ease,color .12s ease,background .12s ease}',
            '.mem-scope-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
            '.mem-scope-btn.is-absolute{border-color:var(--dsw-alias-state-warn-primary,#d9a23b);color:var(--dsw-alias-state-warn-primary,#d9a23b);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d9a23b) 10%,transparent)}',
            '.mem-scope-btn.is-normal{border-color:var(--dsw-alias-state-business-primary,#4176e6);color:var(--dsw-alias-state-business-primary,#4176e6);background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 10%,transparent)}',
            '.mem-scope-btn.is-none{border:1px dashed color-mix(in srgb,var(--dsw-alias-label-secondary) 55%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 55%,transparent)}',
            '.mem-scope-btn.is-absolute:hover,.mem-scope-btn.is-normal:hover,.mem-scope-btn.is-none:hover{background:var(--dsw-alias-interactive-bg-hover)}',
            '.mem-scope-btn svg{flex:none}',
            '.mem-scope-pop{position:fixed;z-index:900;width:340px;max-height:min(520px,72vh);display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid color-mix(in srgb,var(--dsw-alias-border-l2,var(--dsw-alias-border-l1)) 60%,transparent);border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,transparent);-webkit-backdrop-filter:blur(20px) saturate(1.35);backdrop-filter:blur(20px) saturate(1.35);box-shadow:0 10px 28px rgba(0,0,0,.18);color:var(--dsw-alias-label-primary);font-size:13px;overflow:hidden}',
            '@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.mem-scope-pop{background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1))}}',
            '.mem-scope-head{display:flex;align-items:center;gap:8px}',
            '.mem-scope-head h4{margin:0;font-size:13px;font-weight:600;line-height:1.4}',
            '.mem-scope-head .spacer{flex:1}',
            '.mem-scope-count{flex:none;padding:1px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.7}',
            '.mem-scope-pop .hint{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}',
            '.mem-scope-level{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}',
            '.mem-scope-level-btn{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:7px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11px;text-align:left;cursor:pointer;transition:border-color .12s ease,background .12s ease}',
            '.mem-scope-level-btn b{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}',
            '.mem-scope-level-btn span{font-size:9.5px;line-height:1.4;color:var(--dsw-alias-label-secondary)}',
            '.mem-scope-level-btn:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,var(--dsw-alias-border-l1))}',
            '.mem-scope-level-btn.on{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 60%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent)}',
            '.mem-scope-level-btn.on b,.mem-scope-level-btn.on span{color:var(--dsw-alias-state-business-primary)}',
            '.mem-scope-note{padding:5px 8px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d9a23b) 10%,transparent);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5}',
            '.mem-scope-search{display:flex;align-items:center;gap:6px}',
            '.mem-scope-search input[type=search]{flex:1;min-width:0;padding:5px 9px;font-size:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 78%,transparent);color:var(--dsw-alias-label-primary);outline:none}',
            '.mem-scope-search input[type=search]:focus{border-color:var(--dsw-alias-brand-primary)}',
            '.mem-scope-search .linkbtn{white-space:nowrap;padding:2px 3px;border:none;background:none;color:var(--dsw-alias-label-secondary);font-size:11px;cursor:pointer}',
            '.mem-scope-search .linkbtn:hover{color:var(--dsw-alias-brand-primary);border:none}',
            '.mem-scope-list{display:flex;flex-direction:column;gap:3px;overflow:auto;min-height:0;max-height:min(220px,32vh);padding:2px 2px 2px 0;scrollbar-width:thin}',
            '.mem-scope-list::-webkit-scrollbar{width:8px}',
            '.mem-scope-list::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dsw-alias-label-secondary) 35%,transparent);border-radius:999px;border:2px solid transparent;background-clip:padding-box}',
            '.mem-scope-item{display:flex;flex-direction:column;gap:4px;padding:5px 6px;border:1px solid transparent;border-radius:10px;cursor:pointer;user-select:none}',
            '.mem-scope-item:hover{background:var(--dsw-alias-interactive-bg-hover)}',
            '.mem-scope-item.on{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 38%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 8%,transparent)}',
            '.mem-scope-item.ai{border-style:dashed;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 32%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}',
            '.mem-scope-item.ai:hover{background:var(--dsw-alias-interactive-bg-hover)}',
            '.mem-scope-check.ai .box{background:transparent}',
            '.mem-scope-row{display:flex;align-items:center;gap:8px}',
            '.mem-scope-check{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;padding:0;border:none;background:transparent;flex:none;cursor:pointer}',
            '.mem-scope-check .box{display:flex;align-items:center;justify-content:center;width:16px;height:16px;border:1.5px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 52%,var(--dsw-alias-border-l1));border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-primary-foreground);transition:background .12s ease,border-color .12s ease}',
            '.mem-scope-check.on .box{background:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground)}',
            '.mem-scope-check.on.ai .box{background:transparent;border-style:dashed;border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 72%,var(--dsw-alias-border-l1));color:var(--dsw-alias-state-business-primary,#4176e6)}',
            '.mem-scope-check:focus-visible{outline:1px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
            '.mem-scope-label{flex:1;min-width:0;padding:0;border:none;background:transparent;color:var(--dsw-alias-label-primary);font-size:12.5px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}',
            '.mem-scope-label:hover{color:var(--dsw-alias-brand-primary);border:none}',
            '.mem-scope-row .cnt{flex:none;color:var(--dsw-alias-label-secondary);font-size:10.5px}',
            '.mem-scope-key{min-width:0;padding:0 0 0 26px;font-family:var(--ds-font-family-code, ui-monospace, monospace);font-size:10px;line-height:1.45;color:color-mix(in srgb,var(--dsw-alias-label-secondary) 88%,transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.mem-scope-item:hover .mem-scope-key{color:var(--dsw-alias-label-secondary)}',
            '.mem-scope-state-row{display:flex;align-items:center;gap:4px;padding-left:26px}',
            '.mem-scope-state{padding:1px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.65;cursor:pointer;transition:border-color .12s ease,background .12s ease,color .12s ease}',
            '.mem-scope-state:hover:not(:disabled){border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l1));color:var(--dsw-alias-label-primary)}',
            '.mem-scope-state.on{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 58%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 14%,transparent);color:var(--dsw-alias-state-business-primary)}',
            '.mem-scope-state.bind.on{border-style:dashed}',
            '.mem-scope-state.bind.locked{opacity:.82;cursor:default}',
            '.mem-scope-state:disabled{opacity:.42;cursor:default}',
            '.mem-scope-state:focus-visible{outline:1px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
            '.mem-scope-sep{width:1px;height:12px;margin:0 1px;background:var(--dsw-alias-border-l1);flex:none}',
            '.mem-scope-ai{flex:none;font-size:9.5px;line-height:1.7;padding:0 6px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 12%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 78%,var(--dsw-alias-label-primary));white-space:nowrap;cursor:help}',
            '.mem-scope-ai.inherited{border-style:dashed;background:transparent;color:var(--dsw-alias-label-secondary)}',
            '.mem-scope-ai.pending{opacity:.62;border-style:dashed;text-decoration:line-through}',
            '.mem-scope-foot{display:flex;align-items:center;gap:8px}',
            '.mem-scope-foot .spacer{flex:1}',
            '.mem-scope-reset{padding:6px 13px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;cursor:pointer;transition:border-color .12s ease,color .12s ease}',
            '.mem-scope-reset:hover:not(:disabled){border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1));color:var(--dsw-alias-brand-primary)}',
            '.mem-scope-save{padding:6px 16px;border:1px solid var(--dsw-alias-state-business-primary);border-radius:9px;background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary-foreground);font-size:12px;font-weight:600;cursor:pointer;box-shadow:0 2px 8px color-mix(in srgb,var(--dsw-alias-state-business-primary) 26%,transparent);transition:filter .12s ease}',
            '.mem-scope-save:hover:not(:disabled){filter:brightness(1.06);color:var(--dsw-alias-label-primary-foreground);border-color:var(--dsw-alias-state-business-primary)}',
            '.mem-scope-reset:disabled,.mem-scope-save:disabled{opacity:.5;cursor:default;filter:none}',
            '.mem-scope-save:disabled{color:var(--dsw-alias-label-primary-foreground)}',
            '.mem-scope-err{padding:5px 8px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d33) 10%,transparent);color:var(--dsw-alias-state-error-primary,#d33);font-size:12px;line-height:1.5}',
            '.mem-approval{box-sizing:border-box;width:100%;padding:8px calc(var(--dsh-composer-side-clearance,0px) + 16px) 12px;display:flex;flex-direction:column;align-items:center;font-size:13px;color:var(--dsw-alias-label-primary)}',
            '.mem-approval-card{box-sizing:border-box;width:100%;max-width:var(--dsh-chat-content-width,752px);border:1px solid var(--dsw-alias-state-warn-secondary,color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d9a23b) 55%,transparent));border-radius:var(--dsw-radius-xl,16px);background:var(--dsw-specific-input-major,var(--dsw-alias-bg-layer-1));box-shadow:var(--dsw-shadow-lv2,0 6px 20px rgba(0,0,0,.12));overflow:hidden}',
            '.mem-approval-strip{align-items:center;gap:8px;padding:10px 16px;font-size:13px;line-height:18px;display:flex;background:var(--dsw-alias-state-warn-tertiary,color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d9a23b) 14%,transparent));color:var(--dsw-alias-state-warn-primary,#d9a23b)}',
            '.mem-approval-dot{width:8px;height:8px;border-radius:50%;flex:none;background:currentColor;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 18%,transparent)}',
            '.mem-approval-tool{font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Consolas,monospace);font-size:11.5px;opacity:.8;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.mem-approval .spacer{flex:1}',
            '.mem-approval .muted{color:var(--dsw-alias-label-secondary);font-size:11.5px}',
            '.mem-approval-body{box-sizing:border-box;max-height:var(--dsh-composer-text-max-height,320px);display:flex;flex-direction:column;gap:6px;padding:12px 16px 0;overflow-y:auto;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2,color-mix(in srgb,var(--dsw-alias-label-secondary) 35%,transparent))}',
            '.mem-approval-headline{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:500;line-height:24px;flex:none}',
            '.mem-approval-hint{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;flex:none}',
            '.mem-approval-command{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary));font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Consolas,monospace);font-size:13px;line-height:20px;word-break:break-word;white-space:pre-wrap;max-height:72px;overflow:auto;flex:none}',
            '.mem-approval-list{display:flex;flex-direction:column;gap:6px;overflow:auto;min-height:0;padding-bottom:2px}',
            '.mem-approval-item{display:flex;align-items:flex-start;gap:8px;padding:7px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 55%,transparent)}',
            '.mem-approval-item.is-clickable{cursor:pointer;transition:border-color .12s ease,background .12s ease}',
            '.mem-approval-item.is-clickable:hover{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 42%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 6%,transparent)}',
            '.mem-approval-item.is-off{opacity:.62}',
            '.mem-approval-toggle{padding:0 2px;border:none;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:18px;cursor:pointer;flex:none}',
            '.mem-approval-toggle:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}',
            '.mem-approval-toggle:focus-visible{outline:1px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
            '.mem-approval-item-body{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}',
            '.mem-approval-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
            '.mem-approval-id{font-family:var(--ds-font-family-code,ui-monospace,SFMono-Regular,Consolas,monospace);font-size:11px;color:var(--dsw-alias-label-secondary);padding:0;border:none;background:transparent;text-align:left;line-height:1.4;cursor:pointer;border-radius:4px}',
            '.mem-approval-id:hover{color:var(--dsw-alias-state-business-primary,#4176e6);text-decoration:underline}',
            '.mem-approval-id:focus-visible{outline:1px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}',
            '.mem-approval-desc{color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.55;word-break:break-word;white-space:pre-wrap;max-height:90px;overflow:auto;flex:none}',
            '.mem-approval-bulk{display:flex;align-items:center;gap:8px;font-size:11.5px;color:var(--dsw-alias-label-secondary);flex:none}',
            '.mem-approval-bulk button{padding:0;border:none;background:transparent;color:var(--dsw-alias-state-business-primary,#4176e6);font-size:11.5px;cursor:pointer}',
            '.mem-approval-bulk button:hover:not(:disabled){text-decoration:underline}',
            '.mem-approval-bulk button:disabled{color:var(--dsw-alias-label-secondary);opacity:.55;cursor:default;text-decoration:none}',
            '.mem-approval-summary{color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.5;word-break:break-word}',
            '.mem-approval-code{margin:0;padding:8px 10px;max-height:260px;overflow:auto;white-space:pre-wrap;word-break:break-word;border-radius:8px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary);font-family:var(--ds-font-family-code,ui-monospace,monospace);font-size:11px;line-height:1.55}',
            '.mem-approval-check{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-top:1px;padding:0;border:none;background:transparent;flex:none;cursor:pointer}',
            '.mem-approval-check .box{display:flex;align-items:center;justify-content:center;width:16px;height:16px;border:1.5px solid color-mix(in srgb,var(--dsw-alias-label-secondary) 52%,var(--dsw-alias-border-l1));border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);color:var(--dsw-alias-label-primary-foreground);transition:background .12s ease,border-color .12s ease}',
            '.mem-approval-check.on .box{background:var(--dsw-alias-state-business-primary,#4176e6);border-color:var(--dsw-alias-state-business-primary,#4176e6);color:var(--dsw-alias-label-primary-foreground)}',
            '.mem-approval-check:focus-visible{outline:1px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}',
            '.mem-approval-check .tick{font-size:11px;line-height:1}',
            '.mem-approval-err{padding:5px 8px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d33) 10%,transparent);color:var(--dsw-alias-state-error-primary,#d33);font-size:12px;line-height:1.5}',
            '.mem-approval-actionrow{justify-content:flex-end;gap:8px;padding:14px 16px;display:flex}',
            '.mem-approval-reject{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 16px;border:1px solid var(--dsw-alias-border-l2,var(--dsw-alias-border-l1));border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;cursor:pointer;transition:background .12s ease,border-color .12s ease,color .12s ease}',
            '.mem-approval-reject:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger,color-mix(in srgb,var(--dsw-alias-state-error-primary,#d33) 10%,transparent));color:var(--dsw-alias-state-error-primary,#d33);border-color:transparent}',
            '.mem-approval-allow{display:inline-flex;align-items:center;justify-content:center;height:32px;padding:0 18px;border:1px solid var(--dsw-alias-state-business-primary,#4176e6);border-radius:8px;background:var(--dsw-alias-state-business-primary,#4176e6);color:var(--dsw-alias-label-primary-foreground);font-size:13px;font-weight:600;cursor:pointer;transition:filter .12s ease}',
            '.mem-approval-allow:hover:not(:disabled){filter:brightness(1.06)}',
            '.mem-approval-reject:disabled,.mem-approval-allow:disabled{opacity:.5;cursor:default;filter:none}',
            '.mem-approval-allow:disabled{color:var(--dsw-alias-label-primary-foreground)}',
            '.memp .hooks{display:flex;flex-direction:column;gap:10px;padding:12px 14px 18px}',
            '.memp .atts{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 4px}',
            '.memp .att{flex:0 1 140px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:6px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .att-img{display:block;max-width:100%;max-height:140px;border-radius:6px;object-fit:contain}',
            '.memp .att-file{font-size:11.5px;word-break:break-all}',
            '.memp .att-cap{font-size:11px;color:var(--dsw-alias-label-secondary);margin-top:4px;word-break:break-word}',
            '.memp .att-size{font-size:10px;color:var(--dsw-alias-label-secondary)}',
            '.memp .hooks-head{display:flex;align-items:flex-start;gap:14px}',
            '.memp .hooks-head-text{flex:1;min-width:0}',
            '.memp .hooks-head-title{font-size:13px;font-weight:600;line-height:1.4}',
            '.memp .hooks-head-sub{font-size:11.5px;color:var(--dsw-alias-label-secondary);line-height:1.6;margin-top:3px}',
            '.memp .hooks-head-actions{display:flex;align-items:center;gap:8px;flex:none}',
            '.memp .hooks-settings{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);font-size:12px}',
            '.memp .hook-list{display:flex;flex-direction:column;gap:10px}',
            '.memp .hook-card{border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
            '.memp .hook-card.folded .hook-card-head{border-bottom:none}',
            '.memp .hook-caret{cursor:pointer;user-select:none;color:var(--dsw-alias-label-secondary);font-size:12px;width:14px;flex:none}',
            '.memp .hook-pill.ok{color:var(--dsw-alias-state-success-primary,#2a8);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2a8) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2a8) 8%,transparent)}',
            '.memp .hook-filters{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;font-size:12px}',
            '.memp .hook-filters label{display:flex;align-items:center;gap:5px;color:var(--dsw-alias-label-secondary)}',
            '.memp .hook-trial-raw{margin:5px 0 0;padding:6px 8px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);font-family:var(--ds-font-family-code,ui-monospace,monospace);font-size:11px;white-space:pre-wrap;word-break:break-all}',
            '.memp .hook-trial-close{margin-left:auto}',
            '.memp .hook-card-head{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);flex-wrap:wrap}',
            '.memp .hook-card-title{display:flex;align-items:center;gap:7px;flex:1;min-width:0;flex-wrap:wrap}',
            '.memp .hook-name{font-size:12.5px;font-weight:600}',
            '.memp .hook-pill{font-size:10px;line-height:1.7;padding:0 7px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);white-space:nowrap}',
            '.memp .hook-pill.warn{color:var(--dsw-alias-state-warning-primary,#c80);border-color:color-mix(in srgb,var(--dsw-alias-state-warning-primary,#c80) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warning-primary,#c80) 8%,transparent)}',
            '.memp .hook-card-actions{display:flex;align-items:center;gap:4px;flex:none;flex-wrap:wrap}',
            '.memp .linkbtn.danger:hover{color:var(--dsw-alias-state-error-primary,#d33)}',
            '.memp .hook-card-meta{padding:7px 12px;font-size:11px;line-height:1.6;color:var(--dsw-alias-label-secondary);border-bottom:1px solid var(--dsw-alias-border-l1)}',
            '.memp .hook-code-preview{margin:0;padding:10px 12px;font-family:var(--ds-font-family-code,ui-monospace,monospace);font-size:11px;line-height:1.55;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1);max-height:190px;overflow:auto;white-space:pre}',
            '.memp .hook-edit{padding:10px 12px;display:flex;flex-direction:column;gap:8px}',
            '.memp .hook-edit-head{display:flex;align-items:baseline;gap:8px}',
            '.memp .hook-edit-title{font-size:12.5px;font-weight:600}',
            '.memp .hook-edit-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}',
            '.memp .hook-edit-hint{font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.5}',
            '.memp .hook-edit-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
            '.memp .hook-code{width:100%;box-sizing:border-box;min-height:190px;resize:vertical;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-family:var(--ds-font-family-code,ui-monospace,monospace);font-size:11.5px;line-height:1.6;tab-size:2}',
            '.memp .hook-code:focus{border-color:var(--dsw-alias-state-business-primary,#4176e6);outline:none}',
            '.memp .hook-trial{padding:9px 12px;border-top:1px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;gap:6px;background:var(--dsw-alias-bg-layer-1)}',
            '.memp .hook-trial input[type=text]{width:100%;box-sizing:border-box}',
            '.memp .hook-trial-result{font-size:11.5px;line-height:1.55;padding:5px 8px;border-radius:8px;word-break:break-word}',
            '.memp .hook-trial-result.ok{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#1a7f37) 10%,transparent);color:var(--dsw-alias-state-success-primary,#1a7f37)}',
            '.memp .hook-trial-result.rej{background:color-mix(in srgb,var(--dsw-alias-state-warning-primary,#c80) 12%,transparent);color:var(--dsw-alias-state-warning-primary,#c80)}',
            '.memp .hook-trial-result.err{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d33) 10%,transparent);color:var(--dsw-alias-state-error-primary,#d33)}',
        ].join('');
        async function api(method, body) {
            const res = await fetch(`${API}/${method}`, {
                method: body === undefined ? 'GET' : 'POST',
                headers: body === undefined ? undefined : { 'content-type': 'application/json' },
                body: body === undefined ? undefined : JSON.stringify(body),
            });
            let wire;
            try {
                wire = await res.json();
            }
            catch {
                throw new Error(`memory api: bad response (${res.status})`);
            }
            if (!wire || wire.ok !== true)
                throw new Error((wire && wire.error && wire.error.message) || `memory api: ${method} failed`);
            return wire.value;
        }
        function fmtTime(ts) {
            if (!ts)
                return '—';
            const d = new Date(ts);
            const pad = (n) => String(n).padStart(2, '0');
            return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
        }
        function grantPermissionText(permissions) {
            return (Array.isArray(permissions) ? permissions : [])
                .map((permission) => (permission === 'write' ? '可写' : '只读'))
                .join(' / ');
        }
        function expiryText(ts) {
            if (!ts)
                return '永不过期';
            const diff = Number(ts) - Date.now();
            const abs = Math.abs(diff);
            const days = Math.floor(abs / 86400000);
            const hours = Math.floor((abs % 86400000) / 3600000);
            const span = days > 0 ? `${days} 天${hours > 0 ? ` ${hours} 小时` : ''}` : `${Math.max(1, hours)} 小时`;
            return diff >= 0 ? `还剩 ${span}` : `已过期 ${span}`;
        }
        function isExpired(rec) {
            return rec && rec.expiredAt !== null && rec.expiredAt !== undefined && Number(rec.expiredAt) < Date.now();
        }
        function fmtScore(value) {
            return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : '—';
        }
        function traceSummary(trace) {
            if (!trace)
                return '';
            const parts = [];
            if (trace.lexical) {
                const ratio = trace.lexical.ratio;
                parts.push(`词法 ${fmtScore(trace.lexical.score)}${typeof ratio === 'number' ? `（覆盖 ${Math.round(ratio * 100)}%）` : ''}`);
            }
            if (trace.vector)
                parts.push(`向量 ${fmtScore(trace.vector.score)}`);
            if (trace.graphExpanded === true)
                parts.push('图补召回');
            if (typeof trace.recallScore === 'number')
                parts.push(`相关 ${fmtScore(trace.recallScore)}`);
            if (typeof trace.rankBeforeRerank === 'number' && typeof trace.rank === 'number' && trace.rankBeforeRerank !== trace.rank)
                parts.push(`名次 ${trace.rankBeforeRerank}→${trace.rank}`);
            else if (typeof trace.rank === 'number')
                parts.push(`名次 #${trace.rank}`);
            if (trace.reranked === true)
                parts.push('重排');
            return parts.join(' · ');
        }
        function diagnosticsSummary(diag) {
            if (!diag)
                return '';
            const parts = [];
            if (typeof diag.latencyMs === 'number')
                parts.push(`耗时 ${Number(diag.latencyMs).toFixed(1)}ms`);
            if (typeof diag.candidateCount === 'number')
                parts.push(`候选 ${diag.candidateCount}`);
            if (typeof diag.returned === 'number')
                parts.push(`返回 ${diag.returned}`);
            if (typeof diag.belowFloorDropped === 'number')
                parts.push(`低分淘汰 ${diag.belowFloorDropped}`);
            if (typeof diag.dedupeMerged === 'number')
                parts.push(`去重合并 ${diag.dedupeMerged}`);
            if (diag.fastPath === true)
                parts.push('快通道');
            if (typeof diag.effectiveMinCoverage === 'number')
                parts.push(`阈值 ${Number(diag.effectiveMinCoverage).toFixed(2)}`);
            if (diag.vectorUsed === false)
                parts.push('未用向量');
            if (diag.rerank && diag.rerank !== 'none')
                parts.push(`重排 ${diag.rerank}`);
            return parts.join(' · ');
        }
        const SESSION_SHORT_ID_CHARS = 16;
        function sessionShortId(sessionId) {
            return String(sessionId === null || sessionId === undefined ? '' : sessionId).slice(0, SESSION_SHORT_ID_CHARS);
        }
        function scopeTypePrefix(scope) {
            if (scope === 'global')
                return 'global:';
            const value = String(scope);
            if (value.startsWith('project:'))
                return 'project:';
            if (value.startsWith('session:'))
                return 'session:';
            return 'custom:';
        }
        function scopeDefaultName(scope) {
            if (scope === 'global')
                return '全局';
            const value = String(scope);
            if (value.startsWith('project:'))
                return value.slice('project:'.length);
            if (value.startsWith('session:'))
                return sessionShortId(value.slice('session:'.length));
            return value;
        }
        function scopeDisplayName(scope, humanName) {
            const name = typeof humanName === 'string' && humanName.length > 0 ? humanName : scopeDefaultName(scope);
            return `${scopeTypePrefix(scope)}${name}`;
        }
        function scopeLabel(scope, labels) {
            const mapped = labels && labels[scope];
            if (typeof mapped === 'string' && mapped.length > 0)
                return mapped;
            return scopeDisplayName(scope);
        }
        function scopeTitle(scope, label) {
            const key = String(scope === null || scope === undefined ? '' : scope);
            const name = typeof label === 'string' && label !== '' ? label : scopeDisplayName(scope);
            return key === '' || key === name ? key : `${name} → ${key}`;
        }
        function compactScopeLabel(label, max = 34) {
            const text = String(label === null || label === undefined ? '' : label);
            if (text.length <= max)
                return text;
            const sep = text.indexOf(':');
            const prefix = sep >= 0 ? text.slice(0, sep + 1) : '';
            const body = sep >= 0 ? text.slice(sep + 1) : text;
            const parts = body.split('/').filter((part) => part !== '');
            if (parts.length >= 2)
                return `${prefix}…/${parts.slice(-2).join('/')}`;
            const room = Math.max(1, max - prefix.length - 1);
            return `${prefix}${body.slice(0, room)}…`;
        }
        const KIND_ORDER = ['fact', 'decision', 'preference', 'procedure', 'note', 'rule', 'state', 'todo', 'profile', 'reflection'];
        const KIND_META = {
            fact: { label: '事实', color: '#5B8DEF' },
            decision: { label: '决策', color: '#D99A2B' },
            preference: { label: '偏好', color: '#D868A8' },
            procedure: { label: '流程', color: '#3FAE7A' },
            note: { label: '笔记', color: '#7C8AA0' },
            rule: { label: '规则', color: '#9B6BE0' },
            state: { label: '状态', color: '#4AA3B8' },
            todo: { label: '待办', color: '#D96C3B' },
        };
        function kindMeta(kind) {
            return KIND_META[kind] || { label: String(kind), color: '#8B93A7' };
        }
        function kindRank(kind) {
            const index = KIND_ORDER.indexOf(kind);
            return index < 0 ? KIND_ORDER.length : index;
        }
        function scopeRank(scope) {
            if (scope === 'global')
                return 0;
            if (scope.startsWith('project:'))
                return 1;
            if (scope.startsWith('session:'))
                return 2;
            return 3;
        }
        function scopeGlyph(scope) {
            if (scope === 'global')
                return '全';
            if (scope.startsWith('project:'))
                return '项';
            if (scope.startsWith('session:'))
                return '会';
            return '自';
        }
        function shortTime(ts) {
            if (!ts)
                return '';
            const date = new Date(ts);
            const pad = (n) => String(n).padStart(2, '0');
            const now = new Date();
            if (date.toDateString() === now.toDateString())
                return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
            return `${date.getMonth() + 1}/${date.getDate()}`;
        }
        function excerpt(text, limit = 64) {
            const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
            return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
        }
        const TREE_METRICS = {
            rootW: 100, rootH: 48,
            scopeW: 202, scopeH: 42,
            kindW: 128, kindH: 30,
            recordW: 236, recordH: 56,
            padX: 26, padY: 24,
            colGap: 54, leafGap: 8, groupGap: 16,
            arcRoom: 104,
        };
        function buildMemoryTree(records, options = {}) {
            const M = TREE_METRICS;
            const labels = options.labels || {};
            const collapsed = options.collapsed instanceof Set ? options.collapsed : new Set(options.collapsed || []);
            const activeKinds = options.activeKinds instanceof Set ? options.activeKinds : new Set(KIND_ORDER);
            const scopeFilter = typeof options.scopeFilter === 'string' ? options.scopeFilter : '';
            const query = String(options.query ?? '').trim().toLowerCase();
            const byScope = new Map();
            for (const rec of records) {
                if (!activeKinds.has(rec.kind))
                    continue;
                if (scopeFilter !== '' && rec.scope !== scopeFilter)
                    continue;
                let kinds = byScope.get(rec.scope);
                if (kinds === undefined) {
                    kinds = new Map();
                    byScope.set(rec.scope, kinds);
                }
                let list = kinds.get(rec.kind);
                if (list === undefined) {
                    list = [];
                    kinds.set(rec.kind, list);
                }
                list.push(rec);
            }
            const scopeGroups = [];
            for (const [scope, kindMap] of byScope) {
                const kinds = [];
                for (const [kind, list] of kindMap) {
                    kinds.push({ kind, records: list.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)) });
                }
                kinds.sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || String(a.kind).localeCompare(String(b.kind)));
                let count = 0;
                for (const entry of kinds)
                    count += entry.records.length;
                scopeGroups.push({ scope, label: scopeLabel(scope, labels), kinds, count });
            }
            scopeGroups.sort((a, b) => scopeRank(a.scope) - scopeRank(b.scope) || a.label.localeCompare(b.label, 'zh'));
            const scopeKey = (scope) => `scope:${scope}`;
            const kindKey = (scope, kind) => `kind:${scope}|${kind}`;
            const recordKey = (id) => `record:${id}`;
            const scopeBlocks = scopeGroups.map((group) => {
                const collapsedScope = collapsed.has(scopeKey(group.scope));
                const kindBlocks = collapsedScope ? [] : group.kinds.map((entry) => {
                    const collapsedKind = collapsed.has(kindKey(group.scope, entry.kind));
                    const recordsHeight = entry.records.length * M.recordH
                        + Math.max(0, entry.records.length - 1) * M.leafGap;
                    return {
                        ...entry,
                        collapsed: collapsedKind,
                        height: collapsedKind ? M.kindH : Math.max(M.kindH, recordsHeight),
                    };
                });
                let body = 0;
                for (const entry of kindBlocks)
                    body += entry.height;
                const height = collapsedScope
                    ? M.scopeH
                    : Math.max(M.scopeH, body + Math.max(0, kindBlocks.length - 1) * M.groupGap);
                return { ...group, collapsed: collapsedScope, kindBlocks, height };
            });
            let scopesHeight = 0;
            for (const block of scopeBlocks)
                scopesHeight += block.height;
            if (scopeBlocks.length > 1)
                scopesHeight += (scopeBlocks.length - 1) * M.groupGap;
            const contentHeight = Math.max(M.rootH, scopesHeight);
            const nodes = [];
            const nodeByKey = new Map();
            const recordNode = new Map();
            const edges = [];
            const corrections = [];
            const addNode = (node) => { nodes.push(node); nodeByKey.set(node.key, node); };
            const rootX = M.padX;
            const rootY = M.padY + (contentHeight - M.rootH) / 2;
            const scopeX = rootX + M.rootW + M.colGap;
            const kindX = scopeX + M.scopeW + M.colGap;
            const recordX = kindX + M.kindW + M.colGap;
            let visibleRecords = 0;
            addNode({
                key: 'root', type: 'root',
                x: rootX, y: rootY, w: M.rootW, h: M.rootH,
                count: scopeGroups.reduce((sum, group) => sum + group.count, 0),
            });
            let top = M.padY;
            for (const scope of scopeBlocks) {
                const sKey = scopeKey(scope.scope);
                addNode({
                    key: sKey, type: 'scope',
                    x: scopeX, y: top + (scope.height - M.scopeH) / 2, w: M.scopeW, h: M.scopeH,
                    scope: scope.scope, label: scope.label, count: scope.count, collapsed: scope.collapsed,
                });
                edges.push({ key: `root>${sKey}`, type: 'tree', fromKey: 'root', toKey: sKey, toType: 'scope', toId: scope.scope });
                let kindTop = top;
                for (const entry of scope.kindBlocks) {
                    const kKey = kindKey(scope.scope, entry.kind);
                    addNode({
                        key: kKey, type: 'kind',
                        x: kindX, y: kindTop + (entry.height - M.kindH) / 2, w: M.kindW, h: M.kindH,
                        scope: scope.scope, kind: entry.kind, count: entry.records.length, collapsed: entry.collapsed,
                    });
                    edges.push({
                        key: `${sKey}>${kKey}`, type: 'tree',
                        fromKey: sKey, toKey: kKey, toType: 'kind', toId: `${scope.scope}|${entry.kind}`,
                    });
                    if (!entry.collapsed) {
                        const recordsHeight = entry.records.length * M.recordH
                            + Math.max(0, entry.records.length - 1) * M.leafGap;
                        const recordTop = kindTop + (entry.height - recordsHeight) / 2;
                        entry.records.forEach((rec, index) => {
                            const rKey = recordKey(rec.id);
                            const y = recordTop + index * (M.recordH + M.leafGap);
                            addNode({
                                key: rKey, type: 'record',
                                x: recordX, y, w: M.recordW, h: M.recordH,
                                scope: rec.scope, kind: rec.kind, rec,
                            });
                            recordNode.set(rec.id, rKey);
                            edges.push({ key: `${kKey}>${rKey}`, type: 'tree', fromKey: kKey, toKey: rKey, toType: 'record', toId: rec.id });
                            visibleRecords += 1;
                        });
                    }
                    kindTop += entry.height + M.groupGap;
                }
                top += scope.height + M.groupGap;
            }
            for (const node of nodes) {
                if (node.type !== 'record')
                    continue;
                const rec = node.rec;
                const oldKey = rec.supersedes ? recordNode.get(rec.supersedes) : undefined;
                if (oldKey === undefined)
                    continue;
                corrections.push({
                    key: `corr:${rec.id}>${rec.supersedes}`,
                    fromKey: node.key, toKey: oldKey, fromId: rec.id, toId: rec.supersedes,
                });
            }
            const matches = new Set();
            if (query !== '') {
                for (const node of nodes) {
                    if (node.type !== 'record')
                        continue;
                    const rec = node.rec;
                    const haystack = [
                        rec.content, rec.kind, kindMeta(rec.kind).label,
                        (rec.tags || []).join(' '), node.scope, scopeLabel(node.scope, labels),
                    ].join(' ').toLowerCase();
                    if (haystack.includes(query))
                        matches.add(rec.id);
                }
            }
            const visibleKinds = new Set();
            for (const group of scopeGroups)
                for (const entry of group.kinds)
                    visibleKinds.add(entry.kind);
            const width = recordX + M.recordW + M.padX + M.arcRoom;
            const height = M.padY * 2 + contentHeight;
            return {
                nodes, edges, corrections, nodeByKey, recordNode, matches,
                width, height,
                counts: {
                    records: visibleRecords,
                    scopes: scopeGroups.length,
                    kinds: visibleKinds.size,
                    corrections: corrections.length,
                },
            };
        }
        function treeEdgePath(from, to) {
            const x1 = from.x + from.w;
            const y1 = from.y + from.h / 2;
            const x2 = to.x;
            const y2 = to.y + to.h / 2;
            const bend = Math.max(18, Math.abs(x2 - x1) * 0.48);
            return `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`;
        }
        function treeCorrectionPath(from, to) {
            const x1 = from.x + from.w;
            const y1 = from.y + from.h / 2;
            const x2 = to.x + to.w;
            const y2 = to.y + to.h / 2;
            const bend = 34 + Math.min(66, Math.abs(y2 - y1) * 0.09);
            return `M${x1},${y1} C${x1 + bend},${y1} ${x2 + bend},${y2} ${x2},${y2}`;
        }
        function KindDot({ kind }) {
            return h('span', {
                className: 'tdot',
                style: { '--k': kindMeta(kind).color },
                'aria-hidden': 'true',
            });
        }
        function RecordCard({ rec, vectorOn, labels, onSaved, onDeleted, focus = false, score = null, onUnblock = null }) {
            const [expanded, setExpanded] = React.useState(false);
            const [editing, setEditing] = React.useState(false);
            const [content, setContent] = React.useState(rec.content);
            const [kind, setKind] = React.useState(rec.kind);
            const [tags, setTags] = React.useState(rec.tags.join(', '));
            const [triggers, setTriggers] = React.useState((rec.triggers ?? []).join(', '));
            const [importance, setImportance] = React.useState(rec.importance);
            const [ttlDays, setTtlDays] = React.useState(rec.expiredAt ? Math.max(1, Math.round((Number(rec.expiredAt) - Date.now()) / 86400000)) : 7);
            const [ttlTouched, setTtlTouched] = React.useState(false);
            const [busy, setBusy] = React.useState(false);
            const [error, setError] = React.useState('');
            const [copied, setCopied] = React.useState(false);
            const cardRef = React.useRef(null);
            React.useEffect(() => {
                if (!focus)
                    return undefined;
                setExpanded(true);
                const node = cardRef.current;
                if (node === null || typeof node.scrollIntoView !== 'function')
                    return undefined;
                const timer = setTimeout(() => {
                    try {
                        node.scrollIntoView({ block: 'center', behavior: 'smooth' });
                    }
                    catch (error) { noteClientError('client', error); }
                }, 60);
                return () => clearTimeout(timer);
            }, [focus]);
            const copyId = () => {
                try {
                    if (navigator?.clipboard?.writeText)
                        void navigator.clipboard.writeText(rec.id);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1200);
                }
                catch (error) { noteClientError('client', error); }
            };
            const open = expanded || editing;
            const toggle = () => { if (!editing)
                setExpanded((v) => !v); };
            const save = async () => {
                setBusy(true);
                setError('');
                try {
                    await api('update', {
                        id: rec.id,
                        content,
                        kind,
                        importance: Number(importance) || 0,
                        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
                        ...(kind === 'procedure' ? { triggers: triggers.split(',').map((t) => t.trim()).filter(Boolean) } : {}),
                        ...(kind === 'state' && ttlTouched
                            ? { ttlMs: Math.max(1, Number(ttlDays) || 7) * 86400000 }
                            : (rec.expiredAt ? { expiresAt: Number(rec.expiredAt) } : {})),
                    });
                    setEditing(false);
                    onSaved();
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                finally {
                    setBusy(false);
                }
            };
            const del = async () => {
                if (!window.confirm('删除这条记忆？\n0.33.0 起删除是软删（墓碑），30 天内可在面板恢复；到期才物理清理。'))
                    return;
                setBusy(true);
                setError('');
                try {
                    await api('delete', { id: rec.id });
                    onDeleted();
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                finally {
                    setBusy(false);
                }
            };
            const restore = async () => {
                setBusy(true);
                setError('');
                try {
                    await api('restore', { id: rec.id });
                    onSaved && onSaved();
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                finally {
                    setBusy(false);
                }
            };
            const restoreValidity = async () => {
                setBusy(true);
                setError('');
                try {
                    await api('restore-validity', { id: rec.id });
                    onSaved && onSaved();
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                finally {
                    setBusy(false);
                }
            };
            const canRestoreValidity = !rec.tombstoned && !rec.quarantined && !rec.supersededBy && !isExpired(rec)
                && (rec.invalidated || (Array.isArray(rec.conflictWith) && rec.conflictWith.length > 0));
            const cancelEdit = () => {
                setEditing(false);
                setContent(rec.content);
                setKind(rec.kind);
                setTags(rec.tags.join(', '));
                setImportance(rec.importance);
                setTriggers((rec.triggers ?? []).join(', '));
                setTtlDays(rec.expiredAt ? Math.max(1, Math.round((Number(rec.expiredAt) - Date.now()) / 86400000)) : 7);
            };
            return h('div', { className: 'rec' + (focus ? ' focus' : ''), ref: cardRef }, h('div', {
                className: 'rec-head',
                role: 'button',
                tabIndex: 0,
                'aria-expanded': open,
                title: open ? '收起' : '展开查看完整内容',
                onClick: toggle,
                onKeyDown: (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggle();
                    }
                },
            }, h('span', { className: open ? 'chev open' : 'chev' }, '▶'), h('span', {
                className: 'badge scope',
                title: scopeTitle(rec.scope, scopeLabel(rec.scope, labels)),
            }, compactScopeLabel(scopeLabel(rec.scope, labels))), h('span', { className: 'badge' }, rec.kind), score !== null && score !== undefined && Number.isFinite(Number(score))
                ? h('span', {
                    className: 'badge score',
                    title: '检索得分 = 向量/词法命中 × 重要度 × 时效 × 访问次数；只用于结果排序，可能大于 1',
                }, `得分 ${Number(score).toFixed(2)}`)
                : null, rec.supersedes
                ? h('span', {
                    className: 'badge corrected',
                    title: `修正版:它覆盖了旧记录 #${rec.supersedes}（旧记录仍可检索，只是排序降权）`,
                }, `修正自 ${rec.supersedes.slice(0, 8)}`)
                : null, rec.supersededBy
                ? h('span', {
                    className: 'badge',
                    title: `已被 #${rec.supersededBy} 修正（旧记录仍可检索，只是排序降权）`,
                }, '已被修正')
                : null, isExpired(rec)
                ? h('span', {
                    className: 'badge expired',
                    title: `过期于 ${fmtTime(rec.expiredAt)}；默认检索/摘要/召回会隐藏，memory_get 仍可取`,
                }, '已过期')
                : null, !rec.embedded && vectorOn ? h('span', { className: 'pending', title: '待嵌入:向量服务就绪后会自动补上' }, '待嵌入') : null, rec.blocked
                ? h('span', {
                    className: 'badge',
                    title: rec.blockedLevel === 'workspace'
                        ? '工作区级屏蔽：这个工作区的所有会话都不会检索 / 注入它；解除后立刻复原'
                        : '会话级屏蔽：只有本会话不会检索 / 注入它；解除后立刻复原',
                }, rec.blockedLevel === 'workspace' ? '已屏蔽 · 工作区级' : '已屏蔽 · 会话级')
                : null, h('span', { className: 'time', title: `更新于 ${fmtTime(rec.updatedAt)}` }, fmtTime(rec.updatedAt))), !open ? h('div', { className: 'preview' }, rec.content) : null, open
                ? h('div', { className: 'rec-body' }, editing
                    ? h('div', null, h('textarea', { rows: 4, value: content, onChange: (e) => setContent(e.target.value) }), h('div', { className: 'editrow' }, h(Dropdown, {
                        items: ['fact', 'decision', 'preference', 'procedure', 'note', 'rule', 'state'].map((k) => ({ value: k, label: k })),
                        value: kind,
                        disabled: busy,
                        onChange: (next) => setKind(next),
                    }), h('input', { type: 'text', style: { width: 170 }, value: tags, placeholder: '标签, 逗号分隔', onChange: (e) => setTags(e.target.value) }), kind === 'procedure'
                        ? h('input', { type: 'text', style: { width: 170 }, value: triggers, placeholder: '触发词(工具名/关键词)', onChange: (e) => setTriggers(e.target.value) })
                        : null, h('label', null, '重要度 ', h('input', { type: 'number', min: 0, max: 1, step: 0.1, value: importance, onChange: (e) => setImportance(e.target.value) })), kind === 'state'
                        ? h('label', null, '有效期(天) ', h('input', { type: 'number', min: 1, max: 365, step: 1, value: ttlDays, onChange: (e) => { setTtlTouched(true); setTtlDays(e.target.value); } }))
                        : null), h('div', { className: 'acts' }, h('button', { disabled: busy, onClick: save }, busy ? '保存中…' : '保存修正版'), h('button', { disabled: busy, onClick: cancelEdit }, '取消')), h('div', { className: 'hint' }, '保存会新建一条修正版（supersedes 当前记录），旧记录保留；记录页默认隐藏已被修正的旧版本。'))
                    : h('div', null, h('div', { className: 'content' }, rec.content), rec.attachments && rec.attachments.length > 0
                        ? h('div', { className: 'atts' }, rec.attachments.map((a) => h('div', { className: 'att', key: a.sha256 || a.id }, String(a.mime || '').startsWith('image/') ? h('img', { className: 'att-img', src: `${API}/attachments?sha=${a.sha256}`, alt: a.name || a.caption || '附件', loading: 'lazy' }) : h('div', { className: 'att-file' }, `📄 ${a.name || '附件'}`), a.caption ? h('div', { className: 'att-cap' }, a.caption) : null, a.bytes ? h('div', { className: 'att-size' }, `${Math.round(Number(a.bytes) / 1024)} KB`) : null)))
                        : null, h('div', { className: 'meta' }, h('span', { className: 'meta-label' }, 'id'), h('code', { className: 'meta-id', title: '点击复制完整 id', onClick: copyId }, rec.id), copied ? h('span', { className: 'meta-done' }, '已复制') : null), h('div', { className: 'tags' }, rec.tombstoned ? h('span', { className: 'tag', key: 'tombstoned', title: rec.tombstoneExpiresAt ? `恢复截止 ${fmtTime(rec.tombstoneExpiresAt)}` : '可恢复' }, '已删除（可恢复）') : null, rec.invalidated ? h('span', { className: 'tag', key: 'invalidated', title: rec.validUntil ? `失效于 ${fmtTime(rec.validUntil)}` : '已失效' }, '已失效') : null, rec.dormant ? h('span', { className: 'tag', key: 'dormant' }, '休眠') : null, rec.conflictWith && rec.conflictWith.length > 0 ? h('span', { className: 'tag', key: 'conflict', title: `与 ${rec.conflictWith.length} 条记忆冲突（置信度 ${(Number(rec.conflictConfidence) || 0).toFixed(2)}）` }, '冲突') : null, rec.quarantined ? h('span', { className: 'tag', key: 'quarantined', title: `可疑写入已隔离${Array.isArray(rec.quarantineReasons) && rec.quarantineReasons.length > 0 ? '：' + rec.quarantineReasons.join(' / ') : ''}` }, '隔离待复核') : null, rec.generation > 1 ? h('span', { className: 'tag', key: 'gen' }, `第 ${rec.generation} 版`) : null), (rec.stability !== null && rec.stability !== undefined) || (rec.utility !== null && rec.utility !== undefined)
                        ? h('div', { className: 'meta' }, h('span', { className: 'meta-label' }, '强度'), h('span', null, `稳定 ${rec.stability !== null && rec.stability !== undefined ? Number(rec.stability).toFixed(1) : '-'} 天 · 效用 ${rec.utility !== null && rec.utility !== undefined ? Number(rec.utility).toFixed(2) : '-'} · 取用 ${rec.useCount ?? 0} 次`))
                        : null, rec.tags && rec.tags.length > 0
                        ? h('div', { className: 'tags' }, rec.tags.map((tag) => h('span', { className: 'tag', key: tag }, tag)))
                        : null, rec.triggers && rec.triggers.length > 0
                        ? h('div', { className: 'tags' }, h('span', { className: 'meta-label' }, '触发'), rec.triggers.map((trigger) => h('span', { className: 'tag', key: trigger }, trigger)))
                        : null, rec.trace
                        ? h('div', { className: 'meta' }, h('span', { className: 'meta-label' }, '检索解释'), h('span', null, traceSummary(rec.trace)))
                        : null, rec.expiredAt
                        ? h('div', { className: 'meta' }, h('span', { className: 'meta-label' }, '过期'), h('span', { className: isExpired(rec) ? 'meta-done' : '' }, `${fmtTime(rec.expiredAt)}（${expiryText(rec.expiredAt)}）`))
                        : null))
                : null, error ? h('div', { className: 'err' }, error) : null, open && !editing
                ? h('div', { className: 'acts' }, rec.tombstoned
                    ? h('button', { disabled: busy, onClick: restore }, busy ? '…' : '恢复这条记忆')
                    : h('button', { onClick: () => setEditing(true) }, '编辑'), canRestoreValidity
                    ? h('button', {
                        disabled: busy,
                        title: '清除自动失效/冲突标记并恢复休眠状态；不会绕过墓碑、隔离或新版取代',
                        onClick: restoreValidity,
                    }, busy ? '…' : rec.invalidated ? '恢复失效' : '清除冲突标记')
                    : null, typeof onUnblock === 'function' && rec.blocked
                    ? h('button', {
                        className: 'linkbtn',
                        disabled: busy,
                        title: '解除屏蔽：这条记忆立刻重新参与检索与注入（正文一字不改）',
                        onClick: async () => {
                            setBusy(true);
                            setError('');
                            try {
                                await onUnblock(rec);
                            }
                            catch (e) {
                                setError(String(e.message || e));
                            }
                            finally {
                                setBusy(false);
                            }
                        },
                    }, '解除屏蔽')
                    : null, rec.tombstoned
                    ? null
                    : h('button', { disabled: busy, onClick: del }, busy ? '…' : '删除'), rec.quarantined
                    ? h('button', {
                        disabled: busy,
                        onClick: async () => {
                            setBusy(true);
                            setError('');
                            try {
                                await api('quarantine/release', { id: rec.id });
                                onSaved && onSaved();
                            }
                            catch (e) {
                                setError(String(e.message || e));
                            }
                            finally {
                                setBusy(false);
                            }
                        },
                    }, '解除隔离')
                    : null)
                : null);
        }
        function TreeRecordNode({ node, selected, related, miss, match, onSelect, onHover }) {
            const rec = node.rec;
            const meta = kindMeta(rec.kind);
            const classes = ['tree-node', 'record'];
            if (selected)
                classes.push('selected');
            if (related)
                classes.push('related');
            if (miss)
                classes.push('miss');
            if (match)
                classes.push('match');
            if (rec.tombstoned)
                classes.push('st-tombstoned');
            if (rec.invalidated)
                classes.push('st-invalid');
            if (rec.dormant)
                classes.push('st-dormant');
            if (Array.isArray(rec.conflictWith) && rec.conflictWith.length > 0)
                classes.push('st-conflict');
            if (rec.quarantined)
                classes.push('st-quarantined');
            const pick = () => onSelect(rec.id);
            return h('div', {
                className: classes.join(' '),
                style: { left: node.x, top: node.y, width: node.w, height: node.h, '--k': meta.color },
                title: rec.content,
                role: 'button',
                tabIndex: 0,
                'aria-pressed': Boolean(selected),
                onClick: pick,
                onKeyDown: (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        pick();
                    }
                },
                onMouseEnter: () => onHover(rec.id),
                onMouseLeave: () => onHover(null),
                onFocus: () => onHover(rec.id),
                onBlur: () => onHover(null),
            }, h('div', { className: 'tn-head' }, h(KindDot, { kind: rec.kind }), h('span', { className: 'tn-kind' }, meta.label), rec.supersedes
                ? h('span', { className: 'tn-badge corr', title: `这条记录修正了旧记录 #${rec.supersedes}` }, '修正版')
                : null, rec.supersededBy
                ? h('span', { className: 'tn-badge old', title: `已被 #${rec.supersededBy} 修正` }, '已修正')
                : null, isExpired(rec)
                ? h('span', { className: 'tn-badge expired', title: `过期于 ${fmtTime(rec.expiredAt)}` }, '已过期')
                : null, rec.tombstoned
                ? h('span', { className: 'tn-badge st-tomb', title: rec.tombstoneExpiresAt ? `恢复截止 ${fmtTime(rec.tombstoneExpiresAt)}` : '可恢复' }, '已删除')
                : null, rec.invalidated
                ? h('span', { className: 'tn-badge st-invalid', title: rec.validUntil ? `失效于 ${fmtTime(rec.validUntil)}` : '已失效' }, '已失效')
                : null, rec.dormant
                ? h('span', { className: 'tn-badge st-dormant', title: '长期未访问，默认不进摘要/召回' }, '休眠')
                : null, Array.isArray(rec.conflictWith) && rec.conflictWith.length > 0
                ? h('span', { className: 'tn-badge st-conflict', title: `与 ${rec.conflictWith.length} 条记忆冲突，置信度 ${(Number(rec.conflictConfidence) || 0).toFixed(2)}` }, '冲突')
                : null, rec.quarantined
                ? h('span', { className: 'tn-badge st-quarantined', title: rec.quarantineReasons && rec.quarantineReasons.length > 0 ? rec.quarantineReasons.join(' / ') : '可疑写入，待人工复核' }, '隔离')
                : null, (() => {
                const level = strengthLevel(rec);
                if (level === 0 && !(Number(rec.utility) > 0))
                    return null;
                return h('span', {
                    className: 'tn-strength',
                    title: `稳定 ${Number.isFinite(Number(rec.stability)) ? Number(rec.stability).toFixed(1) : '-'} 天 · 效用 ${Number.isFinite(Number(rec.utility)) ? Number(rec.utility).toFixed(2) : '-'} · 取用 ${rec.useCount ?? 0} 次`,
                }, h('i', { className: level >= 1 ? 'on' : '' }), h('i', { className: level >= 2 ? 'on' : '' }), h('i', { className: level >= 3 ? 'on' : '' }), Number(rec.utility) > 0 ? h('i', { className: 'on', style: { background: '#059669', opacity: 1 } }) : null);
            })(), h('span', { className: 'tn-time' }, shortTime(rec.updatedAt))), h('div', { className: 'tn-content' }, rec.content));
        }
        function TreeScopeNode({ node, onToggle }) {
            return h('div', {
                className: 'tree-node scope' + (node.collapsed ? ' collapsed' : ''),
                style: { left: node.x, top: node.y, width: node.w, height: node.h },
                role: 'button',
                tabIndex: 0,
                'aria-expanded': !node.collapsed,
                title: `${scopeTitle(node.scope, node.label)} · 点击${node.collapsed ? '展开' : '折叠'}`,
                onClick: () => onToggle(node.scope),
                onKeyDown: (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onToggle(node.scope);
                    }
                },
            }, h('span', { className: 'tn-ico' }, scopeGlyph(node.scope)), h('span', { className: 'tn-scope' }, node.label), h('span', { className: 'tn-count' }, String(node.count)), h('span', { className: 'tn-caret' }, node.collapsed ? '▸' : '▾'));
        }
        function TreeKindNode({ node, onToggle }) {
            const meta = kindMeta(node.kind);
            return h('div', {
                className: 'tree-node kind' + (node.collapsed ? ' collapsed' : ''),
                style: { left: node.x, top: node.y, width: node.w, height: node.h, '--k': meta.color },
                role: 'button',
                tabIndex: 0,
                'aria-expanded': !node.collapsed,
                title: `${node.kind} · ${meta.label} · 点击${node.collapsed ? '展开' : '折叠'}`,
                onClick: () => onToggle(node.scope, node.kind),
                onKeyDown: (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onToggle(node.scope, node.kind);
                    }
                },
            }, h('span', { className: 'tdot' }), h('span', { className: 'tn-name' }, meta.label), h('span', { className: 'tn-count' }, String(node.count)), h('span', { className: 'tn-caret' }, node.collapsed ? '▸' : '▾'));
        }
        function TreeRootNode({ node }) {
            return h('div', {
                className: 'tree-node root',
                style: { left: node.x, top: node.y, width: node.w, height: node.h },
                title: '所有作用域的记忆',
            }, h('span', { className: 'root-icon' }, h(NavLineIcon, { size: 19 })), h('span', null, h('b', null, '记忆系统'), h('span', null, `${node.count} 条`)));
        }
        function TreeDetail({ rec, labels, byId, onClose, onJump }) {
            const [copied, setCopied] = React.useState(false);
            const meta = kindMeta(rec.kind);
            const older = rec.supersedes ? byId.get(rec.supersedes) : undefined;
            const newer = rec.supersededBy ? byId.get(rec.supersededBy) : undefined;
            const copyId = () => {
                try {
                    if (navigator?.clipboard?.writeText)
                        void navigator.clipboard.writeText(rec.id);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1200);
                }
                catch (error) { noteClientError('client', error); }
            };
            return h('aside', { className: 'tree-detail', 'aria-label': '记忆详情' }, h('div', { className: 'td-head' }, h(KindDot, { kind: rec.kind }), h('span', { className: 'td-title' }, meta.label), h('span', { className: 'tn-count' }, rec.kind), h('button', { className: 'td-close', title: '关闭详情', onClick: onClose }, '×')), h('div', { className: 'td-scope' }, h('span', { className: 'tn-ico' }, scopeGlyph(rec.scope)), h('span', { className: 'tn-scope' }, scopeLabel(rec.scope, labels))), h('div', { className: 'td-content' }, rec.content), rec.tags && rec.tags.length > 0
                ? h('div', { className: 'td-tags' }, rec.tags.map((tag) => h('span', { className: 'tag', key: tag }, tag)))
                : null, rec.triggers && rec.triggers.length > 0
                ? h('div', { className: 'td-tags' }, h('span', { className: 'meta-label' }, '触发'), rec.triggers.map((trigger) => h('span', { className: 'tag', key: trigger }, trigger)))
                : null, h('div', { className: 'td-meta' }, h('div', { className: 'rowline' }, h('span', null, '重要度'), h('span', { className: 'td-impbar' }, h('i', { style: { width: `${Math.round((Number(rec.importance) || 0) * 100)}%` } })), h('span', null, `${Math.round((Number(rec.importance) || 0) * 100)}%`)), h('div', { className: 'rowline' }, h('span', null, '创建'), h('b', null, fmtTime(rec.createdAt))), h('div', { className: 'rowline' }, h('span', null, '更新'), h('b', null, fmtTime(rec.updatedAt))), rec.expiredAt
                ? h('div', { className: 'rowline' }, h('span', null, '过期'), h('b', null, `${fmtTime(rec.expiredAt)}（${expiryText(rec.expiredAt)}）`), isExpired(rec) ? h('span', { className: 'tn-badge expired' }, '已过期') : null)
                : null, h('div', { className: 'rowline' }, h('span', null, 'id'), h('code', { className: 'td-id', title: '点击复制完整 id', onClick: copyId }, rec.id), copied ? h('span', { className: 'meta-done' }, '已复制') : null)), h('div', { className: 'td-rel' }, h('span', { className: 'td-rel-label' }, '修正关系'), older
                ? h('button', { className: 'td-rel-btn', title: `跳转到被修正的旧记录 #${older.id}`, onClick: () => onJump(older.id) }, h('span', { className: 'td-rel-dir' }, '修正自'), h('span', { className: 'td-rel-text' }, excerpt(older.content)))
                : null, newer
                ? h('button', { className: 'td-rel-btn', title: `跳转到修正它的新记录 #${newer.id}`, onClick: () => onJump(newer.id) }, h('span', { className: 'td-rel-dir' }, '已被修正为'), h('span', { className: 'td-rel-text' }, excerpt(newer.content)))
                : null, !older && !newer ? h('span', { className: 'muted' }, '这条记忆没有修正关系。') : null, older && newer
                ? h('span', { className: 'muted' }, '这条记录处在一条修正链的中间。')
                : null));
        }
        function isIssueRecord(rec) {
            return Boolean(rec && (rec.tombstoned || rec.invalidated || rec.dormant || rec.quarantined || (Array.isArray(rec.conflictWith) && rec.conflictWith.length > 0)));
        }
        function strengthLevel(rec) {
            const stability = Number(rec && rec.stability);
            if (!Number.isFinite(stability) || stability <= 0)
                return 0;
            if (stability >= 30)
                return 3;
            if (stability >= 7)
                return 2;
            return 1;
        }
        const TREE_ZOOM_KEY = 'dsh-memory:tree-zoom';
        const TREE_ZOOM_MIN = 0.05;
        const TREE_ZOOM_MAX = 10;
        function loadTreeZoom() {
            try {
                const value = Number(window.localStorage.getItem(TREE_ZOOM_KEY));
                return Number.isFinite(value) && value >= TREE_ZOOM_MIN && value <= TREE_ZOOM_MAX ? value : 1;
            }
            catch {
                return 1;
            }
        }
        function clampTreeZoom(value) {
            if (!Number.isFinite(value))
                return 1;
            return Math.max(TREE_ZOOM_MIN, Math.min(TREE_ZOOM_MAX, Math.round(value * 1000) / 1000));
        }
        const KG_TYPE_META = {
            path: { label: '路径', color: '#2563eb' },
            url: { label: '网址', color: '#0ea5e9' },
            port: { label: '端口', color: '#d97706' },
            ip: { label: 'IP', color: '#7c3aed' },
            version: { label: '版本', color: '#059669' },
            date: { label: '日期', color: '#db2777' },
            arch: { label: '架构', color: '#0891b2' },
            os: { label: '系统', color: '#4f46e5' },
            tool: { label: '工具', color: '#ea580c' },
            tag: { label: '标签', color: '#65a30d' },
            identifier: { label: '标识符', color: '#0f766e' },
        };
        const KG_FORCE_CACHE = new Map();
        function kgCacheKey(nodes, edges, width, height) {
            let key = `${width}x${height}`;
            for (const node of nodes)
                key += `|${node.id}:${node.type || ''}:${node.count || 0}:${String(node.label || '').length}`;
            for (const edge of edges)
                key += `#${edge.a}>${edge.b}:${edge.status || ''}:${edge.confidence || 0}`;
            return key;
        }
        function kgCharWidth(ch) {
            return /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? 8.6 : 6.4;
        }
        function kgTextWidth(text) {
            let width = 0;
            for (const ch of String(text))
                width += kgCharWidth(ch);
            return width;
        }
        function kgEllipsis(text, maxWidth) {
            const value = String(text);
            if (kgTextWidth(value) <= maxWidth)
                return value;
            let out = '';
            let width = 0;
            for (const ch of value) {
                if (width + kgCharWidth(ch) + 8 > maxWidth)
                    break;
                out += ch;
                width += kgCharWidth(ch);
            }
            return `${out}…`;
        }
        const KG_MAX_PER_GROUP = 8;
        const KG_MAX_CHIPS = 3;
        function kgStructuredLayout(input) {
            const centerWidth = Math.max(180, Math.min(300, 64 + kgTextWidth(input.centerLabel)));
            const centerHeight = 40;
            const centerX = 26 + centerWidth / 2;
            const groupX = 26 + centerWidth + 64;
            const cardX = groupX + 200;
            const headerHeight = 26;
            const cardHeight = 34;
            const chipHeight = 24;
            const rowGap = 8;
            const groupGap = 26;
            const topPad = 34;
            const rows = [];
            for (const group of input.groups) {
                const visible = group.expanded ? group.nodes : group.nodes.slice(0, KG_MAX_PER_GROUP);
                const columns = visible.length > KG_MAX_PER_GROUP ? 2 : 1;
                const cardWidths = visible.map((node) => Math.max(150, Math.min(340, 46 + kgTextWidth(node.label))));
                const chipWidths = visible.map((node) => Math.min(KG_MAX_CHIPS, (node.children ?? []).length) * 94);
                const columnWidth = Math.max(150, ...cardWidths, ...chipWidths);
                const perColumn = Math.ceil(visible.length / Math.max(1, columns));
                let columnHeights = new Array(columns).fill(0);
                visible.forEach((node, index) => {
                    const column = Math.floor(index / perColumn);
                    const hasChips = (node.children ?? []).length > 0;
                    columnHeights[column] += cardHeight + rowGap + (hasChips ? chipHeight + 4 : 0);
                });
                const height = headerHeight + Math.max(...columnHeights);
                rows.push({ group, visible, columns, perColumn, cardWidths, columnWidth, headerHeight, cardHeight, chipHeight, rowGap, height });
            }
            const contentHeight = topPad + rows.reduce((sum, row) => sum + row.height + groupGap, 0) - groupGap + 30;
            let maxRight = 0;
            for (const row of rows)
                maxRight = Math.max(maxRight, cardX + row.columns * (row.columnWidth + 18));
            const width = Math.max(1180, maxRight + 30);
            const height = Math.max(600, contentHeight);
            let y = topPad;
            const groups = [];
            for (const row of rows) {
                const entry = {
                    type: row.group.type,
                    label: row.group.label,
                    color: row.group.color,
                    count: row.group.nodes.length,
                    hidden: row.group.nodes.length - row.visible.length,
                    expanded: row.group.expanded === true,
                    x: groupX,
                    headerY: y + headerHeight / 2,
                    cards: [],
                };
                const cursors = new Array(row.columns).fill(y + headerHeight + 10);
                row.visible.forEach((node, index) => {
                    const column = Math.floor(index / row.perColumn);
                    const cardW = row.cardWidths[index] ?? row.columnWidth;
                    const cardY = cursors[column] + row.cardHeight / 2;
                    const children = (node.children ?? []).slice(0, KG_MAX_CHIPS);
                    const chips = children.map((child, chipIndex) => ({
                        node: child,
                        x: cardX + column * (row.columnWidth + 18) - cardW / 2 + 6 + chipIndex * 96,
                        y: cursors[column] + row.cardHeight + 6 + row.chipHeight / 2,
                        w: 88,
                        h: 22,
                    }));
                    entry.cards.push({ node, x: cardX + column * (row.columnWidth + 18), y: cardY, w: cardW, h: row.cardHeight, chips, hiddenChildren: Math.max(0, (node.children ?? []).length - children.length) });
                    cursors[column] += row.cardHeight + row.rowGap + (chips.length > 0 ? row.chipHeight + 4 : 0);
                });
                groups.push(entry);
                y += row.height + groupGap;
            }
            return {
                width,
                height,
                center: { x: centerX, y: height / 2, w: centerWidth, h: centerHeight },
                groupX,
                groups,
            };
        }
        function NetworkGraph({ nodes, edges, meta }) {
            const typeList = [];
            const typeCounts = new Map();
            for (const node of nodes) {
                if (!typeCounts.has(node.type))
                    typeList.push(node.type);
                typeCounts.set(node.type, (typeCounts.get(node.type) || 0) + 1);
            }
            const degree = new Map();
            const adjacency = new Map();
            for (const edge of edges) {
                degree.set(edge.a, (degree.get(edge.a) || 0) + 1);
                degree.set(edge.b, (degree.get(edge.b) || 0) + 1);
                const left = adjacency.get(edge.a) ?? [];
                left.push({ other: edge.b, edge });
                adjacency.set(edge.a, left);
                const right = adjacency.get(edge.b) ?? [];
                right.push({ other: edge.a, edge });
                adjacency.set(edge.b, right);
            }
            const byId = new Map(nodes.map((node) => [node.id, node]));
            const deviceWords = ['本机', '设备', '手机', 'NX721J', 'NX741J', 'nubia', 'Termux', 'Android', '内核', '系统'];
            const deviceRank = (node) => {
                const label = String(node.label);
                for (let i = 0; i < deviceWords.length; i += 1) {
                    if (label.includes(deviceWords[i]))
                        return deviceWords.length - i;
                }
                return 0;
            };
            const connectedNodes = nodes.filter((node) => (degree.get(node.id) || 0) > 0);
            const rootPool = connectedNodes.length > 0 ? connectedNodes : nodes;
            const top = [...rootPool].sort((a, b) => (degree.get(b.id) || 0) - (degree.get(a.id) || 0) || deviceRank(b) - deviceRank(a) || String(a.label).localeCompare(String(b.label)))[0];
            const [focus, setFocus] = React.useState(top ? top.id : null);
            const [history, setHistory] = React.useState([]);
            const [typeFilter, setTypeFilter] = React.useState('');
            const [confirmedOnly, setConfirmedOnly] = React.useState(false);
            const [depth, setDepth] = React.useState(2);
            const [collapsed, setCollapsed] = React.useState(new Set());
            const [expanded, setExpanded] = React.useState(new Set());
            const [hovered, setHovered] = React.useState(null);
            const [view, setView] = React.useState({ x: 0, y: 0, k: 1 });
            const svgRef = React.useRef(null);
            const dragRef = React.useRef(null);
            const movedRef = React.useRef(false);
            const focusNode = focus === null ? undefined : byId.get(focus);
            const best = new Map();
            if (focus !== null) {
                for (const edge of edges) {
                    let other = null;
                    if (edge.a === focus)
                        other = edge.b;
                    else if (edge.b === focus)
                        other = edge.a;
                    if (other === null || !byId.has(other))
                        continue;
                    if (confirmedOnly && edge.status !== 'confirmed')
                        continue;
                    const previous = best.get(other);
                    const score = (edge.status === 'confirmed' ? 10 : 0) + (Number(edge.confidence) || 0);
                    if (previous === undefined || score > previous.score)
                        best.set(other, { edge, score });
                }
            }
            const childMap = new Map();
            if (depth >= 2) {
                for (const levelOneId of best.keys()) {
                    const children = new Map();
                    for (const item of adjacency.get(levelOneId) ?? []) {
                        if (item.other === focus || best.has(item.other) || !byId.has(item.other))
                            continue;
                        if (typeFilter !== '' && byId.get(item.other).type !== typeFilter)
                            continue;
                        if (confirmedOnly && item.edge.status !== 'confirmed')
                            continue;
                        const previous = children.get(item.other);
                        const score = (item.edge.status === 'confirmed' ? 10 : 0) + (Number(item.edge.confidence) || 0);
                        if (previous === undefined || score > previous.score)
                            children.set(item.other, { node: byId.get(item.other), score });
                    }
                    childMap.set(levelOneId, [...children.values()].sort((a, b) => b.score - a.score || String(a.node.label).localeCompare(String(b.node.label))).slice(0, 6).map((entry) => entry.node));
                }
            }
            const typeRank = new Map(typeList.map((type, i) => [type, i]));
            const grouped = new Map();
            for (const [id, entry] of best) {
                const node = byId.get(id);
                if (typeFilter !== '' && node.type !== typeFilter)
                    continue;
                const list = grouped.get(node.type) ?? [];
                list.push({ node: { ...node, children: childMap.get(node.id) ?? [] }, edge: entry.edge });
                grouped.set(node.type, list);
            }
            const groups = [...grouped.entries()]
                .map(([type, items]) => {
                    items.sort((a, b) => {
                        const sa = (a.edge.status === 'confirmed' ? 10 : 0) + (Number(a.edge.confidence) || 0);
                        const sb = (b.edge.status === 'confirmed' ? 10 : 0) + (Number(b.edge.confidence) || 0);
                        return sb - sa || String(a.node.label).localeCompare(String(b.node.label));
                    });
                    return {
                        type,
                        label: (meta[type] || {}).label || type,
                        color: (meta[type] || {}).color || '#6b7280',
                        nodes: items.map((item) => item.node),
                        expanded: expanded.has(type),
                    };
                })
                .sort((a, b) => (typeRank.get(a.type) ?? 99) - (typeRank.get(b.type) ?? 99));
            const layout = focusNode === undefined ? null : kgStructuredLayout({ centerLabel: String(focusNode.label), groups });
            const toggleCollapsed = (type) => {
                const next = new Set(collapsed);
                if (next.has(type))
                    next.delete(type);
                else
                    next.add(type);
                setCollapsed(next);
            };
            const toggleExpanded = (type) => {
                const next = new Set(expanded);
                if (next.has(type))
                    next.delete(type);
                else
                    next.add(type);
                setExpanded(next);
            };
            const go = (id) => {
                if (focus === id)
                    return;
                setHistory((previous) => [...previous, focus]);
                setFocus(id);
                setView({ x: 0, y: 0, k: 1 });
            };
            const back = () => {
                if (history.length === 0)
                    return;
                const previous = history[history.length - 1];
                setHistory(history.slice(0, -1));
                setFocus(previous);
                setView({ x: 0, y: 0, k: 1 });
            };
            const root = () => {
                setHistory([]);
                setFocus(top ? top.id : null);
                setView({ x: 0, y: 0, k: 1 });
            };
            const zoomBy = (factor) => setView((current) => ({ ...current, k: Math.max(0.3, Math.min(3, current.k * factor)) }));
            const scaleOf = () => {
                const el = svgRef.current;
                const rect = el !== null && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
                return rect !== null && rect.width > 0 ? (layout === null ? 1 : layout.width / rect.width) : 1;
            };
            const onPointerDown = (event) => {
                movedRef.current = false;
                dragRef.current = { x: event.clientX, y: event.clientY, vx: view.x, vy: view.y, moved: false };
            };
            const onPointerMove = (event) => {
                const drag = dragRef.current;
                if (drag === null)
                    return;
                const dx = (event.clientX - drag.x) * scaleOf();
                const dy = (event.clientY - drag.y) * scaleOf();
                if (Math.abs(dx) + Math.abs(dy) > 3) {
                    drag.moved = true;
                    movedRef.current = true;
                }
                setView({ x: drag.vx + dx, y: drag.vy + dy, k: view.k });
            };
            const onPointerUp = () => {
                dragRef.current = null;
            };
            const pick = (id) => {
                if (movedRef.current)
                    return;
                go(id);
            };
            const nodeCard = (node, x, y, w, height, isCenter) => {
                const labelText = kgEllipsis(node.label, w - 58);
                const typeMeta = meta[node.type] || { label: node.type, color: '#6b7280' };
                return h('g', {
                    key: node.id,
                    className: 'ana-net-node' + (isCenter ? ' center' : '') + (hovered === node.id ? ' hot' : ''),
                    transform: `translate(${x - w / 2},${y - height / 2})`,
                    onClick: () => {
                        if (!isCenter)
                            pick(node.id);
                    },
                    onPointerEnter: () => setHovered(node.id),
                    onPointerLeave: () => setHovered(null),
                }, h('title', null, `${typeMeta.label} · ${node.label}（${degree.get(node.id) || 0} 条关系）`), h('rect', { className: 'ana-net-card' + (isCenter ? ' is-center' : ''), width: w, height, rx: 10, ry: 10 }), h('rect', { width: 4, height, rx: 2, ry: 2, fill: typeMeta.color }), h('circle', { cx: 16, cy: height / 2, r: 3.4, fill: typeMeta.color }), h('text', { x: 27, y: height / 2, className: 'ana-net-card-label' + (isCenter ? ' is-center' : ''), dominantBaseline: 'central' }, labelText), Number(node.count) > 0 ? h('text', { x: w - 9, y: height / 2, className: 'ana-net-card-count', textAnchor: 'end', dominantBaseline: 'central' }, String(node.count)) : null);
            };
            const body = focusNode === undefined || layout === null ? h('div', { className: 'ana-empty' }, '还没有关系图谱，先运行分析。') : h('div', { className: 'ana-net-scroll' }, h('svg', {
                ref: svgRef,
                viewBox: `0 0 ${layout.width} ${layout.height}`,
                className: 'ana-net-svg',
                onPointerDown,
                onPointerMove,
                onPointerUp,
                onPointerLeave: onPointerUp,
                onWheel: (event) => {
                    if (typeof event.preventDefault === 'function')
                        event.preventDefault();
                    zoomBy(event.deltaY < 0 ? 1.12 : 0.89);
                },
            }, h('g', { transform: `translate(${view.x},${view.y}) scale(${view.k})` }, layout.groups.map((group) => {
                const header = h('g', { key: `g:${group.type}`, className: 'ana-net-group', onClick: () => toggleCollapsed(group.type) }, h('rect', { x: group.x - 8, y: group.headerY - 13, width: 176, height: 26, rx: 8, ry: 8, className: 'ana-net-group-bg' }), h('circle', { cx: group.x + 6, cy: group.headerY, r: 4, fill: group.color }), h('text', { x: group.x + 18, y: group.headerY, className: 'ana-net-group-label', dominantBaseline: 'central' }, `${group.label} ${group.count}`), h('text', { x: group.x + 160, y: group.headerY, className: 'ana-net-group-toggle', textAnchor: 'end', dominantBaseline: 'central' }, collapsed.has(group.type) ? '▸' : '▾'));
                const centreEdge = h('path', {
                    key: `ce:${group.type}`,
                    className: 'ana-net-edge group-edge',
                    d: `M ${layout.center.x + layout.center.w / 2} ${layout.center.y} Q ${group.x - 40} ${group.headerY} ${group.x - 6} ${group.headerY}`,
                    fill: 'none',
                });
                if (collapsed.has(group.type))
                    return h('g', { key: `cg:${group.type}` }, centreEdge, header);
                const children = [];
                for (const card of group.cards) {
                    children.push(h('g', { key: `c:${card.node.id}` }, h('path', {
                        className: 'ana-net-edge' + (hovered === card.node.id ? ' hot' : ''),
                        d: `M ${group.x + 168} ${group.headerY} C ${group.x + 200} ${group.headerY}, ${card.x - card.w / 2 - 34} ${card.y}, ${card.x - card.w / 2 - 2} ${card.y}`,
                        fill: 'none',
                    }), nodeCard(card.node, card.x, card.y, card.w, card.h, false)));
                    for (const chip of card.chips) {
                        const chipNode = chip.node;
                        const typeMeta = meta[chipNode.type] || { label: chipNode.type, color: '#6b7280' };
                        children.push(h('g', { key: `chip:${chipNode.id}:${card.node.id}`, className: 'ana-net-chip', onClick: (event) => { if (event !== undefined && typeof event.stopPropagation === 'function')
                                event.stopPropagation(); go(chipNode.id); } }, h('path', { className: 'ana-net-edge chip-edge', d: `M ${card.x + card.w / 2} ${card.y} Q ${chip.x - 12} ${chip.y} ${chip.x - 44} ${chip.y}`, fill: 'none' }), h('rect', { x: chip.x - 44, y: chip.y - chip.h / 2, width: chip.w, height: chip.h, rx: 11, ry: 11, className: 'ana-net-chip-bg' }), h('circle', { cx: chip.x - 34, cy: chip.y, r: 2.6, fill: typeMeta.color }), h('text', { x: chip.x - 26, y: chip.y, className: 'ana-net-chip-label', dominantBaseline: 'central' }, kgEllipsis(chipNode.label, 60))));
                    }
                    if (card.hiddenChildren > 0) {
                        children.push(h('text', { key: `more:${card.node.id}`, x: card.x + card.w / 2 - 2, y: card.chips[card.chips.length - 1].y + 14, textAnchor: 'end', className: 'ana-net-more-label' }, `+${card.hiddenChildren}`));
                    }
                }
                const lastCard = group.cards[group.cards.length - 1];
                const moreY = lastCard ? lastCard.y + lastCard.h / 2 + (lastCard.chips.length > 0 ? 34 : 14) : group.headerY + 22;
                const more = group.hidden > 0 ? h('g', { key: `more:${group.type}`, className: 'ana-net-more', onClick: () => toggleExpanded(group.type) }, h('text', { x: group.x + 18, y: moreY, dominantBaseline: 'central', className: 'ana-net-more-label' }, `+ ${group.hidden} 个，点击展开`)) : null;
                return h('g', { key: `grp:${group.type}` }, centreEdge, header, children, more);
            }), nodeCard(focusNode, layout.center.x, layout.center.y, layout.center.w, layout.center.h, true))));
            return h('div', { className: 'ana-net' }, h('div', { className: 'ana-net-tools' }, h('button', { className: 'ana-net-back', disabled: history.length === 0, onClick: back }, '← 返回'), h('select', {
                className: 'ana-net-select',
                value: focus ?? '',
                onChange: (event) => {
                    const id = event.target.value;
                    if (id === '')
                        return;
                    if (top !== undefined && id === top.id)
                        root();
                    else
                        go(id);
                },
            }, nodes.map((node) => h('option', { key: node.id, value: node.id }, `${String(node.label).slice(0, 30)}（${degree.get(node.id) || 0}）`))), h('select', {
                className: 'ana-net-select ana-net-type',
                value: typeFilter,
                onChange: (event) => setTypeFilter(event.target.value),
            }, h('option', { value: '' }, `全部类型（${nodes.length}）`), typeList.map((type) => h('option', { key: type, value: type }, `${(meta[type] || {}).label || type}（${typeCounts.get(type) || 0}）`))), h('label', { className: 'ana-net-check' }, h('input', { type: 'checkbox', checked: depth >= 2, onChange: () => setDepth(depth >= 2 ? 1 : 2) }), '展开两级'), h('label', { className: 'ana-net-check' }, h('input', { type: 'checkbox', checked: confirmedOnly, onChange: () => setConfirmedOnly(!confirmedOnly) }), '只看已确认'), h('span', { className: 'spacer' }), h('button', { onClick: () => zoomBy(1.2) }, '放大'), h('button', { onClick: () => zoomBy(0.83) }, '缩小'), h('button', { onClick: () => setView({ x: 0, y: 0, k: 1 }) }, '重置')), body, focusNode === undefined ? null : h('div', { className: 'ana-net-info muted' }, grouped.size === 0 ? '这个节点没有直接关系。换一个实体，或先跑一次「全量分析」。' : `核心：${String(focusNode.label)} · 一级关系 ${[...grouped.values()].reduce((sum, list) => sum + list.length, 0)} 个${depth >= 2 ? '，二级关系已展开（小胶囊，可点击）' : ''} · 点击卡片切换核心`));
        }
        function ForceNetwork({ nodes, edges, meta }) {
            const [selectedType, setSelectedType] = React.useState('');
            const [query, setQuery] = React.useState('');
            const [confirmedOnly, setConfirmedOnly] = React.useState(false);
            const [activeId, setActiveId] = React.useState(null);
            const [view, setView] = React.useState({ x: 0, y: 0, k: 1 });
            const svgRef = React.useRef(null);
            const dragRef = React.useRef(null);
            const movedRef = React.useRef(false);
            const allById = new Map(nodes.map((node) => [node.id, node]));
            const usableEdges = edges.filter((edge) => allById.has(edge.a) && allById.has(edge.b) && (!confirmedOnly || edge.status === 'confirmed'));
            const degree = new Map();
            for (const edge of usableEdges) {
                degree.set(edge.a, (degree.get(edge.a) || 0) + 1);
                degree.set(edge.b, (degree.get(edge.b) || 0) + 1);
            }
            const typeList = [...new Set(nodes.map((node) => node.type))];
            const needle = query.trim().toLowerCase();
            const matchedIds = new Set();
            if (needle !== '') {
                for (const node of nodes) {
                    if (String(node.label).toLowerCase().includes(needle))
                        matchedIds.add(node.id);
                }
            }
            const candidates = nodes
                .filter((node) => (degree.get(node.id) || 0) > 0 || matchedIds.has(node.id))
                .filter((node) => selectedType === '' || node.type === selectedType)
                .sort((a, b) => (degree.get(b.id) || 0) - (degree.get(a.id) || 0) || (b.count || 0) - (a.count || 0) || String(a.label).localeCompare(String(b.label)));
            const visible = candidates.slice(0, 110);
            const visibleIds = new Set(visible.map((node) => node.id));
            const visibleEdges = usableEdges.filter((edge) => visibleIds.has(edge.a) && visibleIds.has(edge.b));
            const memo = typeof React.useMemo === 'function' ? React.useMemo : (fn) => fn();
            const layout = memo(() => {
                const list = visible;
                const count = list.length;
                const index = new Map(list.map((node, i) => [node.id, i]));
                const pos = list.map((node, i) => {
                    const angle = (i / Math.max(1, count)) * Math.PI * 2;
                    const radius = 140 + (i % 7) * 18;
                    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
                });
                const pairs = [];
                for (const edge of visibleEdges) {
                    const a = index.get(edge.a);
                    const b = index.get(edge.b);
                    if (a !== undefined && b !== undefined)
                        pairs.push({ a, b, edge });
                }
                const iterations = count <= 40 ? 160 : count <= 80 ? 120 : 90;
                let temperature = 20;
                for (let step = 0; step < iterations; step += 1) {
                    const fx = new Array(count).fill(0);
                    const fy = new Array(count).fill(0);
                    for (let i = 0; i < count; i += 1) {
                        for (let j = i + 1; j < count; j += 1) {
                            const dx = pos[i].x - pos[j].x;
                            const dy = pos[i].y - pos[j].y;
                            const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
                            const force = Math.min(60, 4200 / (dist * dist));
                            const ux = dx / dist;
                            const uy = dy / dist;
                            fx[i] += ux * force;
                            fy[i] += uy * force;
                            fx[j] -= ux * force;
                            fy[j] -= uy * force;
                        }
                    }
                    for (const pair of pairs) {
                        const dx = pos[pair.b].x - pos[pair.a].x;
                        const dy = pos[pair.b].y - pos[pair.a].y;
                        const dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
                        const force = (dist - 90) * 0.06;
                        const ux = dx / dist;
                        const uy = dy / dist;
                        fx[pair.a] += ux * force;
                        fy[pair.a] += uy * force;
                        fx[pair.b] -= ux * force;
                        fy[pair.b] -= uy * force;
                    }
                    for (let i = 0; i < count; i += 1) {
                        fx[i] -= pos[i].x * 0.012;
                        fy[i] -= pos[i].y * 0.012;
                        const len = Math.sqrt(fx[i] * fx[i] + fy[i] * fy[i]) || 1;
                        const cap = Math.min(len, temperature);
                        pos[i].x += (fx[i] / len) * cap * 0.5;
                        pos[i].y += (fy[i] / len) * cap * 0.5;
                    }
                    temperature *= 0.985;
                }
                const xs = pos.map((item) => item.x);
                const ys = pos.map((item) => item.y);
                const minX = Math.min(...xs, -60) - 90;
                const minY = Math.min(...ys, -60) - 70;
                const width = Math.max(...xs, 60) + 90 - minX;
                const height = Math.max(...ys, 60) + 70 - minY;
                return {
                    width,
                    height,
                    nodes: list.map((node, i) => ({ node, x: pos[i].x - minX, y: pos[i].y - minY })),
                    edges: pairs.map((pair) => ({ a: pair.a, b: pair.b, edge: pair.edge })),
                };
            }, [nodes, edges, selectedType, confirmedOnly, needle]);
            const activeNode = activeId === null ? undefined : allById.get(activeId);
            const neighborIds = new Set();
            if (activeId !== null) {
                neighborIds.add(activeId);
                for (const edge of usableEdges) {
                    if (edge.a === activeId)
                        neighborIds.add(edge.b);
                    else if (edge.b === activeId)
                        neighborIds.add(edge.a);
                }
            }
            const zoomBy = (factor) => setView((current) => ({ ...current, k: Math.max(0.3, Math.min(3, current.k * factor)) }));
            const scaleOf = () => {
                const el = svgRef.current;
                const rect = el !== null && typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
                return rect !== null && rect.width > 0 ? layout.width / rect.width : 1;
            };
            const onPointerDown = (event) => {
                movedRef.current = false;
                dragRef.current = { x: event.clientX, y: event.clientY, vx: view.x, vy: view.y };
            };
            const onPointerMove = (event) => {
                const drag = dragRef.current;
                if (drag === null)
                    return;
                const dx = (event.clientX - drag.x) * scaleOf();
                const dy = (event.clientY - drag.y) * scaleOf();
                if (Math.abs(dx) + Math.abs(dy) > 3)
                    movedRef.current = true;
                setView({ x: drag.vx + dx, y: drag.vy + dy, k: view.k });
            };
            const onPointerUp = () => {
                dragRef.current = null;
            };
            const pick = (id) => {
                if (movedRef.current)
                    return;
                setActiveId((current) => current === id ? null : id);
            };
            const body = visible.length === 0
                ? h('div', { className: 'ana-empty' }, '还没有关系图谱，先运行分析。')
                : h('div', { className: 'ana-net-scroll' }, h('svg', {
                    ref: svgRef,
                    viewBox: `0 0 ${layout.width} ${layout.height}`,
                    className: 'ana-net-svg',
                    onPointerDown,
                    onPointerMove,
                    onPointerUp,
                    onPointerLeave: onPointerUp,
                    onWheel: (event) => {
                        if (typeof event.preventDefault === 'function')
                            event.preventDefault();
                        zoomBy(event.deltaY < 0 ? 1.12 : 0.89);
                    },
                }, h('g', { transform: `translate(${view.x},${view.y}) scale(${view.k})` },
                    layout.edges.map((item, i) => {
                        const left = layout.nodes[item.a];
                        const right = layout.nodes[item.b];
                        const inFocus = activeId === null || neighborIds.has(left.node.id) && neighborIds.has(right.node.id);
                        return h('line', {
                            key: `e${i}`,
                            x1: left.x,
                            y1: left.y,
                            x2: right.x,
                            y2: right.y,
                            stroke: item.edge.status === 'confirmed' ? '#9ca3af' : '#d1d5db',
                            strokeWidth: Math.max(0.6, Math.min(3, (Number(item.edge.confidence) || 0.5) * 2.5)),
                            strokeDasharray: item.edge.status === 'confirmed' ? undefined : '4 3',
                            opacity: inFocus ? 0.85 : 0.12,
                        });
                    }),
                    layout.nodes.map((entry) => {
                        const node = entry.node;
                        const typeMeta = meta[node.type] || { label: node.type, color: '#6b7280' };
                        const happens = matchedIds.has(node.id);
                        const dimmed = (activeId !== null && !neighborIds.has(node.id)) || (needle !== '' && !happens && activeId === null);
                        const radius = Math.max(5, Math.min(16, 4.5 + Math.sqrt(degree.get(node.id) || 1) * 2.2));
                        return h('g', {
                            key: node.id,
                            transform: `translate(${entry.x},${entry.y})`,
                            style: { cursor: 'pointer' },
                            onClick: () => pick(node.id),
                        }, h('title', null, `${typeMeta.label} · ${node.label}（${degree.get(node.id) || 0} 条关系）`), h('circle', {
                            r: radius,
                            fill: typeMeta.color,
                            fillOpacity: dimmed ? 0.18 : 0.85,
                            stroke: activeId === node.id ? '#111827' : happens ? '#f59e0b' : 'rgba(255,255,255,0.85)',
                            strokeWidth: activeId === node.id ? 2.5 : happens ? 2 : 1,
                        }), h('text', {
                            y: radius + 11,
                            textAnchor: 'middle',
                            className: 'ana-net-card-label',
                            fill: dimmed ? '#9ca3af' : '#374151',
                            style: { fontSize: 11, pointerEvents: 'none' },
                        }, String(node.label).slice(0, 14)));
                    }))));
            const info = activeNode === undefined
                ? `共 ${visible.length} 个实体 · ${visibleEdges.length} 条关系 · 点击节点聚焦邻居，滚轮缩放、拖拽平移`
                : `核心：${String(activeNode.label)} · ${degree.get(activeNode.id) || 0} 条关系 · 再点一次取消聚焦`;
            return h('div', { className: 'ana-net' },
                h('div', { className: 'ana-net-tools' },
                    h('input', {
                        type: 'text',
                        className: 'ana-net-search',
                        placeholder: '搜索实体…',
                        value: query,
                        onChange: (event) => setQuery(event.target.value),
                    }),
                    h('select', {
                        className: 'ana-net-select ana-net-type',
                        value: selectedType,
                        onChange: (event) => setSelectedType(event.target.value),
                    }, h('option', { value: '' }, `全部类型（${typeList.length}）`), typeList.map((type) => h('option', { key: type, value: type }, `${(meta[type] || {}).label || type}`))),
                    h('label', { className: 'ana-net-check' }, h('input', { type: 'checkbox', checked: confirmedOnly, onChange: () => setConfirmedOnly(!confirmedOnly) }), '只看已确认'),
                    h('span', { className: 'spacer' }),
                    h('button', { onClick: () => zoomBy(1.2) }, '放大'),
                    h('button', { onClick: () => zoomBy(0.83) }, '缩小'),
                    h('button', { onClick: () => { setView({ x: 0, y: 0, k: 1 }); setActiveId(null); } }, '重置')),
                body,
                h('div', { className: 'ana-net-info muted' }, info));
        }
        function MemoryTreeTab({ records, scopes, loading, error, onRefresh }) {
            const [query, setQuery] = React.useState('');
            const [scopeFilter, setScopeFilter] = React.useState('');
            const [kindFilter, setKindFilter] = React.useState(null);
            const [collapsed, setCollapsed] = React.useState(new Set());
            const [selectedId, setSelectedId] = React.useState(null);
            const [hoverId, setHoverId] = React.useState(null);
            const [showCorrections, setShowCorrections] = React.useState(true);
            const [onlyIssues, setOnlyIssues] = React.useState(false);
            const [zoom, setZoom] = React.useState(loadTreeZoom());
            const zoomRef = React.useRef(zoom);
            zoomRef.current = zoom;
            const [autoFitDone, setAutoFitDone] = React.useState(false);
            const wrapRef = React.useRef(null);
            const labels = {};
            for (const entry of scopes) {
                if (entry && typeof entry.scope === 'string' && typeof entry.label === 'string')
                    labels[entry.scope] = entry.label;
            }
            const recordById = new Map();
            const kindCounts = new Map();
            const presentKinds = [];
            const presentScopes = [];
            for (const rec of records) {
                recordById.set(rec.id, rec);
                kindCounts.set(rec.kind, (kindCounts.get(rec.kind) || 0) + 1);
                if (!presentKinds.includes(rec.kind))
                    presentKinds.push(rec.kind);
                if (!presentScopes.includes(rec.scope))
                    presentScopes.push(rec.scope);
            }
            presentKinds.sort((a, b) => kindRank(a) - kindRank(b) || String(a).localeCompare(String(b)));
            presentScopes.sort((a, b) => scopeRank(a) - scopeRank(b) || scopeLabel(a, labels).localeCompare(scopeLabel(b, labels), 'zh'));
            const allKinds = new Set(presentKinds);
            const activeKinds = kindFilter === null
                ? allKinds
                : new Set(presentKinds.filter((kind) => kindFilter.has(kind)));
            const treeRecords = onlyIssues ? records.filter(isIssueRecord) : records;
            const issueTotal = records.filter(isIssueRecord).length;
            const layout = buildMemoryTree(treeRecords, {
                labels, collapsed, activeKinds, scopeFilter, query,
            });
            React.useEffect(() => {
                if (autoFitDone || layout.counts.records === 0)
                    return;
                const wrap = wrapRef.current;
                const scroll = wrap && typeof wrap.querySelector === 'function' ? wrap.querySelector('.tree-scroll') : null;
                if (!scroll || scroll.clientWidth <= 0 || layout.width <= 0)
                    return;
                const widthFit = (scroll.clientWidth - 28) / layout.width;
                if (widthFit < 0.99)
                    setZoom(Math.max(0.62, Math.round(widthFit * 100) / 100));
                setAutoFitDone(true);
            }, [autoFitDone, layout.counts.records, layout.width]);
            React.useEffect(() => {
                if (!autoFitDone)
                    return;
                const wrap = wrapRef.current;
                const scroll = wrap && typeof wrap.querySelector === 'function' ? wrap.querySelector('.tree-scroll') : null;
                const root = layout.nodeByKey.get('root');
                if (!scroll || !root)
                    return;
                const max = Math.max(0, scroll.scrollHeight - scroll.clientHeight);
                const target = (root.y + root.h / 2) * zoom - scroll.clientHeight / 2;
                scroll.scrollTop = Math.max(0, Math.min(target, max));
            }, [autoFitDone, zoom]);
            React.useEffect(() => {
                if (selectedId === null)
                    return;
                const wrap = wrapRef.current;
                const scroll = wrap && typeof wrap.querySelector === 'function' ? wrap.querySelector('.tree-scroll') : null;
                const node = scroll ? scroll.querySelector('.tree-node.record.selected') : null;
                if (!scroll || !node)
                    return;
                const top = node.offsetTop * zoom;
                const bottom = top + node.offsetHeight * zoom;
                const viewTop = scroll.scrollTop;
                const viewBottom = viewTop + scroll.clientHeight;
                if (top < viewTop + 12)
                    scroll.scrollTop = Math.max(0, top - 12);
                else if (bottom > viewBottom - 12)
                    scroll.scrollTop = bottom - scroll.clientHeight + 12;
            }, [selectedId]);
            const focusId = hoverId || selectedId;
            const related = new Set();
            if (focusId) {
                related.add(focusId);
                for (const correction of layout.corrections) {
                    if (correction.fromId === focusId)
                        related.add(correction.toId);
                    if (correction.toId === focusId)
                        related.add(correction.fromId);
                }
            }
            const pathKeys = new Set();
            for (const id of related) {
                const rec = recordById.get(id);
                if (rec) {
                    pathKeys.add(`scope:${rec.scope}`);
                    pathKeys.add(`kind:${rec.scope}|${rec.kind}`);
                }
            }
            const edgeActive = (edge) => {
                if (focusId === null)
                    return false;
                if (edge.type === 'correction')
                    return related.has(edge.fromId) || related.has(edge.toId);
                if (edge.toType === 'record')
                    return related.has(edge.toId);
                if (edge.toType === 'kind' || edge.toType === 'scope')
                    return pathKeys.has(edge.toKey);
                return false;
            };
            const toggleScope = (scope) => {
                const key = `scope:${scope}`;
                setCollapsed((previous) => {
                    const next = new Set(previous);
                    if (next.has(key))
                        next.delete(key);
                    else
                        next.add(key);
                    return next;
                });
            };
            const toggleKind = (scope, kind) => {
                const key = `kind:${scope}|${kind}`;
                setCollapsed((previous) => {
                    const next = new Set(previous);
                    if (next.has(key))
                        next.delete(key);
                    else
                        next.add(key);
                    return next;
                });
            };
            const toggleKindFilter = (kind) => {
                setKindFilter((previous) => {
                    const next = previous === null ? new Set(presentKinds) : new Set(previous);
                    if (next.has(kind))
                        next.delete(kind);
                    else
                        next.add(kind);
                    return next;
                });
            };
            const resetFilters = () => {
                setQuery('');
                setScopeFilter('');
                setKindFilter(null);
                setCollapsed(new Set());
            };
            const jumpTo = (id) => {
                setKindFilter(null);
                setScopeFilter('');
                setQuery('');
                setCollapsed(new Set());
                setSelectedId(id);
                setHoverId(null);
                setShowCorrections(true);
            };
            const fitViewRef = React.useRef(null);
            const stepZoom = (delta) => {
                setZoom((value) => Math.max(0.45, Math.min(1.6, Math.round((value + delta) * 100) / 100)));
            };
            const fitView = () => {
                try {
                    const wrap = wrapRef.current;
                    const scroll = wrap && typeof wrap.querySelector === 'function' ? wrap.querySelector('.tree-scroll') : null;
                    if (!scroll || layout.width <= 0 || layout.height <= 0) {
                        setZoom(1);
                        return;
                    }
                    const next = Math.min((scroll.clientWidth - 28) / layout.width, Math.max((scroll.clientHeight - 28) / layout.height, 0.72), 1.15);
                    setZoom(clampTreeZoom(next));
                }
                catch {
                    setZoom(1);
                }
            };
            fitViewRef.current = fitView;
            React.useEffect(() => {
                try {
                    window.localStorage.setItem(TREE_ZOOM_KEY, String(zoom));
                }
                catch (error) { noteClientError('client', error); }
            }, [zoom]);
            const selected = selectedId === null ? undefined : recordById.get(selectedId);
            const scopeItems = [{ value: '', label: '全部作用域' }];
            for (const scope of presentScopes)
                scopeItems.push({ value: scope, label: scopeLabel(scope, labels) });
            const correctionsTotal = records.reduce((sum, rec) => sum + (rec.supersedes ? 1 : 0), 0);
            const scopeTotal = new Set(records.map((rec) => rec.scope)).size;
            const shownCount = layout.counts.records;
            const emptyText = records.length === 0
                ? (loading ? '正在加载记忆…' : '还没有记忆。去「记录」里新建一条，或让 Agent 用 memory_save 写一条。')
                : shownCount === 0
                    ? '当前筛选下没有记忆。'
                    : '';
            const showEmpty = emptyText !== '' || (Boolean(error) && records.length === 0);
            React.useEffect(() => {
                const wrap = wrapRef.current;
                const scroll = wrap && typeof wrap.querySelector === 'function' ? wrap.querySelector('.tree-scroll') : null;
                if (!scroll || typeof scroll.addEventListener !== 'function')
                    return;
                const applyZoom = (nextRaw, localX, localY, event) => {
                    const old = zoomRef.current;
                    const next = clampTreeZoom(nextRaw);
                    if (event && typeof event.preventDefault === 'function' && event.cancelable !== false)
                        event.preventDefault();
                    if (next === old)
                        return false;
                    const ratio = next / old;
                    setZoom(next);
                    try {
                        scroll.scrollLeft = Math.max(0, (scroll.scrollLeft + localX) * ratio - localX);
                        scroll.scrollTop = Math.max(0, (scroll.scrollTop + localY) * ratio - localY);
                    }
                    catch (error) { noteClientError('client', error); }
                    return true;
                };
                const point = (event, touches) => {
                    const rect = typeof scroll.getBoundingClientRect === 'function' ? scroll.getBoundingClientRect() : { left: 0, top: 0 };
                    const list = touches ?? (event.touches && event.touches.length > 0 ? event.touches : null);
                    let clientX, clientY;
                    if (list !== null && list.length >= 2) {
                        clientX = (list[0].clientX + list[1].clientX) / 2;
                        clientY = (list[0].clientY + list[1].clientY) / 2;
                    }
                    else if (list !== null && list.length === 1) {
                        clientX = list[0].clientX;
                        clientY = list[0].clientY;
                    }
                    else {
                        clientX = event.clientX;
                        clientY = event.clientY;
                    }
                    const x = Number(clientX ?? 0) - rect.left;
                    const y = Number(clientY ?? 0) - rect.top;
                    return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
                };
                const onWheel = (event) => {
                    const delta = Number(event.deltaY);
                    if (!Number.isFinite(delta) || delta === 0)
                        return;
                    const { x, y } = point(event);
                    applyZoom(zoomRef.current * Math.exp(-delta * 0.0015), x, y, event);
                };
                let pinch = null;
                const distance = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
                const onTouchStart = (event) => {
                    if (event.touches && event.touches.length === 2) {
                        pinch = { distance: distance(event.touches), zoom: zoomRef.current, center: point(event, event.touches) };
                    }
                    else {
                        pinch = null;
                    }
                };
                const onTouchMove = (event) => {
                    if (pinch === null || !event.touches || event.touches.length !== 2)
                        return;
                    if (typeof event.preventDefault === 'function' && event.cancelable !== false)
                        event.preventDefault();
                    const ratio = distance(event.touches) / Math.max(1, pinch.distance);
                    applyZoom(pinch.zoom * ratio, pinch.center.x, pinch.center.y, event);
                };
                const onTouchEnd = () => { pinch = null; };
                const onTouchCancel = () => { pinch = null; };
                const onDoubleClick = () => { if (typeof fitViewRef.current === 'function')
                    fitViewRef.current(); };
                scroll.addEventListener('wheel', onWheel, { passive: false });
                scroll.addEventListener('touchstart', onTouchStart, { passive: true });
                scroll.addEventListener('touchmove', onTouchMove, { passive: false });
                scroll.addEventListener('touchend', onTouchEnd, { passive: true });
                scroll.addEventListener('touchcancel', onTouchCancel, { passive: true });
                if (typeof scroll.addEventListener === 'function')
                    scroll.addEventListener('dblclick', onDoubleClick);
                return () => {
                    try {
                        scroll.removeEventListener('wheel', onWheel);
                        scroll.removeEventListener('touchstart', onTouchStart);
                        scroll.removeEventListener('touchmove', onTouchMove);
                        scroll.removeEventListener('touchend', onTouchEnd);
                        scroll.removeEventListener('touchcancel', onTouchCancel);
                        scroll.removeEventListener('dblclick', onDoubleClick);
                    }
                    catch (error) { noteClientError('client', error); }
                };
            }, [showEmpty, layout.width, layout.height]);
            const stats = h('div', { className: 'tree-stats' }, h('div', { className: 'stat' }, h('b', null, String(records.length)), h('span', null, '条记忆')), h('div', { className: 'stat' }, h('b', null, String(scopeTotal)), h('span', null, '个作用域')), h('div', { className: 'stat' }, h('b', null, String(presentKinds.length)), h('span', null, '种类型')), h('div', { className: 'stat' }, h('b', null, String(correctionsTotal)), h('span', null, '处修正')));
            const vizHead = h('div', { className: 'viz-head' }, stats);
            const toolbar = h('div', { className: 'tree-toolbar' }, h('input', {
                type: 'text',
                placeholder: '搜索内容、类型、标签或作用域',
                value: query,
                onChange: (event) => setQuery(event.target.value),
            }), h(Dropdown, {
                items: scopeItems,
                value: scopeFilter,
                disabled: loading,
                onChange: setScopeFilter,
            }), h('button', {
                className: 'kchip' + (showCorrections ? ' on' : ' off'),
                title: '显示 / 隐藏修正关系连线',
                onClick: () => setShowCorrections((value) => !value),
            }, h('span', { className: 'corr-swatch' }), '修正连线'), h('button', {
                className: 'kchip' + (onlyIssues ? ' on' : ' off'),
                title: '只看需要处理的记忆：已删除 / 已失效 / 休眠 / 冲突',
                onClick: () => setOnlyIssues((value) => !value),
            }, '只看问题', h('b', null, String(issueTotal))), query.trim() !== ''
                ? h('span', { className: 'tree-matchinfo' }, `匹配 ${layout.matches.size} 条`)
                : null, h('span', { className: 'spacer' }), h('button', { onClick: () => setCollapsed(new Set()) }, '全部展开'), h('button', { onClick: () => setCollapsed(new Set(presentScopes.map((scope) => `scope:${scope}`))) }, '只看作用域'), h('button', {
                disabled: loading,
                onClick: () => { if (typeof onRefresh === 'function')
                    onRefresh(); },
            }, loading ? '刷新中…' : '刷新'));
            const kindbar = h('div', { className: 'kindbar' }, h('span', { className: 'kindbar-label' }, '类型'), presentKinds.map((kind) => h('button', {
                key: kind,
                className: 'kchip' + (activeKinds.has(kind) ? '' : ' off'),
                style: { '--k': kindMeta(kind).color },
                title: `${kind} · ${kindMeta(kind).label}`,
                onClick: () => toggleKindFilter(kind),
            }, h('span', { className: 'tdot' }), kindMeta(kind).label, h('b', null, String(kindCounts.get(kind) || 0)))), presentKinds.length > 0 && presentKinds.every((kind) => activeKinds.has(kind))
                ? null
                : h('button', { className: 'linkbtn', onClick: () => setKindFilter(null) }, '恢复全部类型'));
            const detail = selected
                ? h(TreeDetail, {
                    rec: selected,
                    labels,
                    byId: recordById,
                    onClose: () => setSelectedId(null),
                    onJump: jumpTo,
                })
                : null;
            const emptyNode = (icon) => h('div', { className: 'tree-empty' }, h('span', { className: 'big' }, icon), h('span', null, emptyText || String(error)), emptyText === '当前筛选下没有记忆。'
                ? h('button', { onClick: resetFilters }, '清空筛选')
                : null);
            const nodes = [];
            const add = (child) => { if (child !== null)
                nodes.push(child); };
            for (const node of layout.nodes) {
                if (node.type === 'root') {
                    add(h(TreeRootNode, { key: node.key, node }));
                }
                else if (node.type === 'scope') {
                    add(h(TreeScopeNode, { key: node.key, node, onToggle: toggleScope }));
                }
                else if (node.type === 'kind') {
                    add(h(TreeKindNode, { key: node.key, node, onToggle: toggleKind }));
                }
                else {
                    const rec = node.rec;
                    add(h(TreeRecordNode, {
                        key: node.key,
                        node,
                        selected: rec.id === selectedId,
                        related: related.has(rec.id),
                        miss: query.trim() !== '' && !layout.matches.has(rec.id),
                        match: query.trim() !== '' && layout.matches.has(rec.id),
                        onSelect: (id) => setSelectedId((current) => current === id ? null : id),
                        onHover: setHoverId,
                    }));
                }
            }
            const edgePaths = [];
            for (const edge of layout.edges) {
                const from = layout.nodeByKey.get(edge.fromKey);
                const to = layout.nodeByKey.get(edge.toKey);
                if (!from || !to)
                    continue;
                edgePaths.push(h('path', {
                    key: edge.key,
                    className: 'edge' + (edgeActive(edge) ? ' active' : ''),
                    d: treeEdgePath(from, to),
                }));
            }
            if (showCorrections) {
                for (const edge of layout.corrections) {
                    const from = layout.nodeByKey.get(edge.fromKey);
                    const to = layout.nodeByKey.get(edge.toKey);
                    if (!from || !to)
                        continue;
                    const active = edgeActive(edge);
                    edgePaths.push(h('path', {
                        key: edge.key,
                        className: 'corr-edge' + (active ? ' active' : ''),
                        d: treeCorrectionPath(from, to),
                    }));
                    edgePaths.push(h('circle', {
                        key: `${edge.key}:dot`,
                        className: 'corr-dot' + (active ? ' active' : ''),
                        cx: to.x + to.w,
                        cy: to.y + to.h / 2,
                        r: 2.6,
                    }));
                }
            }
            const canvas = h('div', {
                className: 'tree-canvas' + (focusId !== null ? ' focused' : ''),
                style: { width: layout.width, height: layout.height, transform: `scale(${zoom})` },
            }, h('svg', {
                className: 'tree-edges',
                width: layout.width,
                height: layout.height,
                viewBox: `0 0 ${layout.width} ${layout.height}`,
                'aria-hidden': 'true',
            }, edgePaths), nodes);
            const statusLegend = h('div', { className: 'tree-status-legend' }, records.some((r) => r.conflictWith && r.conflictWith.length > 0) ? h('span', null, h('i', { style: { background: '#dc2626' } }), '冲突') : null, records.some((r) => r.invalidated) ? h('span', null, h('i', { style: { background: '#d97706' } }), '已失效') : null, records.some((r) => r.tombstoned) ? h('span', null, h('i', { style: { background: '#6b7280' } }), '已删除（可恢复）') : null, records.some((r) => r.dormant) ? h('span', null, h('i', { style: { background: '#3b82f6' } }), '休眠') : null, records.some((r) => r.quarantined) ? h('span', null, h('i', { style: { background: '#7c3aed' } }), '隔离待复核') : null, h('span', null, h('i', { style: { background: 'var(--dsw-alias-brand-primary)' } }), '强度条：越高越稳（1~3 格）'));
            const handleZoomKey = (event, current) => {
                if (event.key === '+' || event.key === '=') {
                    event.preventDefault();
                    setZoom((value) => clampTreeZoom(value * 1.25));
                }
                else if (event.key === '-' || event.key === '_') {
                    event.preventDefault();
                    setZoom((value) => clampTreeZoom(value / 1.25));
                }
                else if (event.key === '0') {
                    event.preventDefault();
                    setZoom(1);
                }
                else if (event.key === 'f' || event.key === 'F') {
                    event.preventDefault();
                    if (fitViewRef.current)
                        fitViewRef.current();
                }
            };
            const treeWrap = h('div', {
                className: 'tree-wrap',
                ref: wrapRef,
                tabIndex: 0,
                title: '滚轮 / 双指缩放 · 双击适应 · 键盘 + − 0 F',
                onKeyDown: (event) => handleZoomKey(event, zoom),
            }, h('div', { className: 'tree-scroll' }, h('div', {
                className: 'tree-zoomspace',
                style: { width: Math.ceil(layout.width * zoom), height: Math.ceil(layout.height * zoom) },
            }, canvas)), showEmpty
                ? h('div', { className: 'tree-empty' }, h('span', { className: 'big' }, '🌳'), h('span', null, emptyText || String(error)), emptyText === '当前筛选下没有记忆。'
                    ? h('button', { onClick: resetFilters }, '清空筛选')
                    : null)
                : null, showCorrections && layout.corrections.length > 0 && !showEmpty
                ? h('div', { className: 'tree-legend' }, h('span', null, h('i', { className: 'line' }), '修正关系'))
                : null, detail);
            return h('div', { className: 'tree-tab' }, vizHead, toolbar, kindbar, statusLegend, error && records.length > 0 ? h('div', { className: 'err' }, error) : null, treeWrap);
        }
        function diskText(freeDiskMb) {
            return freeDiskMb >= 1024 ? `${(freeDiskMb / 1024).toFixed(0)}GB` : `${freeDiskMb.toFixed(0)}MB`;
        }
        function sizeText(bytes) {
            const mb = bytes / 1048576;
            return mb >= 1024 ? `${(mb / 1024).toFixed(1)}GB` : `${Math.round(mb)}MB`;
        }
        function Chip({ children, tone, title }) {
            return h('span', { className: `chip${tone ? ` ${tone}` : ''}`, ...(title ? { title } : {}) }, children);
        }
        function flavorLabel(flavor) {
            if (flavor === 'cuda')
                return 'CUDA（显卡）';
            if (flavor === 'vulkan')
                return 'Vulkan（显卡）';
            if (flavor === 'metal')
                return 'Metal（显卡）';
            return 'CPU';
        }
        function Dropdown({ items, value, disabled, title, onChange, className }) {
            const [open, setOpen] = React.useState(false);
            const current = items.find((item) => item.value === value) || items[0] || null;
            React.useEffect(() => {
                if (!open)
                    return undefined;
                const doc = typeof document !== 'undefined' ? document : undefined;
                if (doc === undefined || typeof doc.addEventListener !== 'function')
                    return undefined;
                const inside = (target) => Boolean(target && typeof target.closest === 'function' && target.closest('.drop'));
                const onDown = (event) => { if (!inside(event && event.target))
                    setOpen(false); };
                const onKey = (event) => { if (event && event.key === 'Escape')
                    setOpen(false); };
                doc.addEventListener('click', onDown);
                doc.addEventListener('keydown', onKey);
                return () => {
                    doc.removeEventListener('click', onDown);
                    doc.removeEventListener('keydown', onKey);
                };
            }, [open]);
            return h('div', { className: `drop${className ? ` ${className}` : ''}` }, h('button', {
                className: 'dropbtn',
                disabled,
                ...(title ? { title } : {}),
                'aria-haspopup': 'listbox',
                'aria-expanded': open,
                onClick: () => setOpen(!open),
            }, h('span', { className: 'dropname' }, current === null ? '—' : current.label), ...(current === null ? [] : (current.chips ?? []).map((text, i) => h(Chip, { key: `c${i}` }, text))), current !== null && current.recommended ? h(Chip, { tone: 'rec' }, '推荐') : null, h('span', { className: 'caret' }, '▾')), open
                ? h('div', { className: 'droplist', role: 'listbox' }, items.map((item) => h('div', {
                    key: item.value,
                    role: 'option',
                    'aria-selected': item.value === value,
                    className: `dropitem${item.value === value ? ' on' : ''}`,
                    onClick: () => { setOpen(false); onChange(item.value); },
                }, h('span', { className: 'dropname' }, item.label), ...(item.chips ?? []).map((text, i) => h(Chip, { key: `c${i}` }, text)), item.recommended ? h(Chip, { tone: 'rec' }, '推荐') : null)))
                : null);
        }
        function ProviderPicker({ status, api, onChanged }) {
            const current = status && typeof status.provider === 'string' ? status.provider : '';
            const [busy, setBusy] = React.useState(false);
            const [message, setMessage] = React.useState('');
            const [failed, setFailed] = React.useState(false);
            const change = async (e) => {
                const next = e.target.value;
                if (!next || next === current)
                    return;
                setBusy(true);
                setMessage('');
                setFailed(false);
                try {
                    const value = await api('provider', { provider: next });
                    setMessage(String((value && value.message) || (value && value.ok ? '已切换' : '切换失败')));
                    setFailed(!(value && value.ok));
                    if (typeof onChanged === 'function')
                        await onChanged();
                }
                catch (err) {
                    setMessage(String((err && err.message) || err));
                    setFailed(true);
                }
                setBusy(false);
            };
            if (!current)
                return null;
            const hint = current === 'local'
                ? (status && status.runtimeSource === 'system'
                    ? '系统 llama-server（pkg 安装，bionic 原生，无需 glibc）'
                    : '本机 llama-server（插件下载并托管）')
                : current === 'off'
                    ? '纯词法检索，不联网'
                    : current === 'ollama'
                        ? '需要 endpoint 指向 Ollama（如 http://127.0.0.1:11434）'
                        : '任意 OpenAI 兼容 /v1/embeddings 服务';
            return h('div', { className: 'provider-pick' }, h('span', { className: 'muted' }, '嵌入后端'), h('select', {
                value: current,
                disabled: busy,
                title: 'local = 本机 llama-server；openai/ollama 需 endpoint 指向对应服务；off = 纯词法',
                onChange: change,
            }, h('option', { value: 'local' }, 'local（本机 llama-server）'), h('option', { value: 'openai' }, 'openai（兼容接口）'), h('option', { value: 'ollama' }, 'ollama'), h('option', { value: 'off' }, 'off（纯词法）')), h('span', { className: 'muted' }, busy ? '切换中…' : hint), message ? h('span', { className: failed ? 'hint err' : 'hint' }, message) : null);
        }
        function SelfCheck({ status, api }) {
            const [report, setReport] = React.useState(null);
            const [busy, setBusy] = React.useState(false);
            const [error, setError] = React.useState('');
            const run = async () => {
                setBusy(true);
                setError('');
                try {
                    const value = await api('selfcheck');
                    setReport(value || null);
                }
                catch (e) {
                    setError(String((e && e.message) || e));
                }
                setBusy(false);
            };
            const summary = status && typeof status.platformSummary === 'string' ? status.platformSummary : '';
            const rows = report && Array.isArray(report.checks)
                ? report.checks.map((c) => h('div', { key: c.id, className: 'selfcheck-row' }, c.ok === true ? '✓ ' : c.ok === false ? '✗ ' : '· ', h('b', null, c.label), '：', String(c.detail || '')))
                : null;
            return h('div', { className: 'selfcheck' }, h('div', { className: 'selfcheck-head' }, summary ? h('span', { className: 'mono' }, summary) : h('span', { className: 'muted' }, '环境信息不可用'), h('span', { className: 'server-spacer' }), h('button', { type: 'button', disabled: busy, onClick: run }, busy ? '自检中…' : '环境自检')), status && status.lastError
                ? h('div', { className: 'hint err' }, `最近一次失败：${status.lastError}`)
                : null, status && status.unavailable && !status.lastError
                ? h('div', { className: 'hint err' }, '后端当前不可用，检索走词法降级')
                : null, status && typeof status.restarts === 'number' && status.restarts > 0
                ? h('div', { className: 'hint' }, `后端已自愈重拉 ${status.restarts} 次${status.lastError ? `（最近失败：${status.lastError}）` : ''}`)
                : null, rows, error ? h('div', { className: 'hint err' }, error) : null);
        }
        function UpdateCheck({ api }) {
            const [info, setInfo] = React.useState(null);
            const [busy, setBusy] = React.useState(false);
            const [error, setError] = React.useState('');
            const run = async () => {
                setBusy(true);
                setError('');
                try {
                    const value = await api('update-check');
                    setInfo(value || null);
                }
                catch (e) {
                    setError(String((e && e.message) || e));
                }
                setBusy(false);
            };
            const current = info && info.current ? String(info.current) : '';
            const latest = info && info.latest ? String(info.latest) : '';
            return h('div', { className: 'selfcheck' }, h('div', { className: 'selfcheck-head' }, h('b', null, '版本'),
                current ? h('span', { className: 'mono' }, `当前 v${current}`) : null,
                h('span', { className: 'server-spacer' }),
                busy ? h('span', { className: 'muted' }, '检查中…') : h('button', { onClick: () => { void run(); } }, '检查更新')),
                info && info.error ? h('div', { className: 'hint err' }, `检查更新失败：${info.error}`) : null,
                info && !info.error && info.updateAvailable ? h('div', { className: 'hint' }, `发现新版本 v${latest}`, info.htmlUrl ? h('a', { href: info.htmlUrl, target: '_blank', rel: 'noreferrer' }, info.source === 'npm' ? ' 查看 npm 页面' : ' 查看 Release') : null) : null,
                info && !info.error && !info.updateAvailable && latest !== '' ? h('div', { className: 'muted' }, latest === current ? '已是最新版本' : `最新版本 v${latest}`) : null,
                error ? h('div', { className: 'hint err' }, error) : null);
        }
        function CandidatesCard({ api, onChanged }) {
            const [items, setItems] = React.useState(null);
            const [busy, setBusy] = React.useState('');
            const [error, setError] = React.useState('');
            const load = async () => {
                try {
                    const value = await api('candidates');
                    setItems(Array.isArray(value && value.candidates) ? value.candidates : []);
                    setError('');
                }
                catch (e) {
                    setError(String((e && e.message) || e));
                    setItems([]);
                }
            };
            React.useEffect(() => { void load(); }, []);
            const resolve = async (id, action) => {
                setBusy(id + action);
                setError('');
                try {
                    await api('candidates/resolve', { id, action });
                    await load();
                    if (onChanged)
                        onChanged();
                }
                catch (e) {
                    setError(String((e && e.message) || e));
                }
                setBusy('');
            };
            if (items === null || (items.length === 0 && error === ''))
                return null;
            return h('div', { className: 'selfcheck' },
                h('div', { className: 'selfcheck-head' }, h('b', null, `待确认候选记忆（${items.length}）`),
                    h('span', { className: 'server-spacer' }),
                    h('button', { onClick: () => { void load(); } }, '刷新')),
                h('div', { className: 'hint' }, '候选记忆默认不参与检索与注入；批准后才成为正式记忆，拒绝会删除。'),
                items.map((item) => h('div', { key: item.id, className: 'selfcheck-row' },
                    h('span', { className: 'mono' }, String(item.id).slice(0, 8)), ' · ', h('span', { className: 'pill' }, String(item.kind || 'note')), ' · ', h('span', { className: 'muted' }, String(item.scope || '')),
                    h('div', null, String(item.content || '')),
                    h('div', { className: 'acts' },
                        h('button', { disabled: busy !== '', onClick: () => { void resolve(item.id, 'approve'); } }, busy === item.id + 'approve' ? '处理中…' : '批准'),
                        h('button', { disabled: busy !== '', onClick: () => { void resolve(item.id, 'reject'); } }, busy === item.id + 'reject' ? '处理中…' : '拒绝')))),
                error ? h('div', { className: 'hint err' }, error) : null);
        }
        function ModelPicker({ busy, installing, installedBackend, current, onInstall }) {
            const [open, setOpen] = React.useState(false);
            const [report, setReport] = React.useState(null);
            const [err, setErr] = React.useState('');
            const [preset, setPreset] = React.useState('');
            const [variant, setVariant] = React.useState('');
            const [flavor, setFlavor] = React.useState('');
            const [customOpen, setCustomOpen] = React.useState(false);
            const [url, setUrl] = React.useState('');
            const [dims, setDims] = React.useState('');
            const load = async (force) => {
                setErr('');
                try {
                    setReport(await api(force ? 'embed/model/refresh' : 'embed/model', force ? {} : undefined));
                }
                catch (e) {
                    setErr(String(e.message || e));
                }
            };
            React.useEffect(() => { if (report === null && err === '')
                load(false); }, []);
            const catalog = (report && report.catalog) || [];
            const rec = report && report.recommendation;
            const hw = report && report.hardware;
            const options = [];
            for (const m of catalog) {
                for (const v of m.variants) {
                    options.push({
                        key: `${m.id}/${v.id}`,
                        name: m.label,
                        variantLabel: v.label,
                        modelId: m.id,
                        variantId: v.id,
                        bytes: v.bytes,
                        dims: m.dims,
                        pooling: m.pooling,
                        installed: Boolean(v.installed),
                        recommended: Boolean(rec && rec.modelId === m.id && rec.variantId === v.id),
                    });
                }
            }
            const configured = Boolean(current && current.presetId && current.presetId !== 'custom');
            const fallbackKey = configured
                ? `${current.presetId}/${current.variantId}`
                : (rec ? `${rec.modelId}/${rec.variantId}` : (options[0] ? options[0].key : ''));
            const selectedKey = preset !== '' && variant !== '' ? `${preset}/${variant}` : fallbackKey;
            const selected = options.find((o) => o.key === selectedKey) || options[0] || null;
            const flavors = (hw && hw.flavors) || ['cpu'];
            const flavorValue = flavor !== '' ? flavor : (configured ? (current.flavor || 'cpu') : (rec ? rec.flavor : 'cpu'));
            const machine = hw === null || hw === undefined
                ? []
                : [
                    `${hw.cpuCount} 核`,
                    `${Math.round(hw.totalRamMb / 1024)}GB 内存`,
                    hw.gpu ? `显卡 ${hw.gpu.name}${hw.gpu.vramMb ? `(${Math.round(hw.gpu.vramMb / 1024)}GB)` : ''}` : '无独立显卡',
                    hw.freeDiskMb !== null ? `磁盘剩余 ${diskText(hw.freeDiskMb)}` : '磁盘剩余未知',
                ];
            const currentChips = [];
            if (configured) {
                const [name, variantLabel] = String(current.modelLabel || current.model || '').split(' · ');
                currentChips.push(name, variantLabel, current.dims ? `${current.dims} 维` : null, current.pooling, current.flavor);
            }
            else if (selected !== null) {
                currentChips.push(selected.name, selected.variantLabel, `${selected.dims} 维`, selected.pooling, flavorValue);
            }
            const chipList = currentChips.filter(Boolean);
            const alreadyInstalled = selected !== null && (selected.installed
                || (Boolean(installedBackend) && configured && selectedKey === `${current.presetId}/${current.variantId}`));
            const hasInstalled = Boolean(installedBackend) || options.some((o) => o.installed);
            const needUninstall = selected !== null && !alreadyInstalled && hasInstalled;
            const [seenState, setSeenState] = React.useState(null);
            React.useEffect(() => {
                const now = `${installing ? 'running' : 'idle'}:${installedBackend ? 'in' : 'out'}`;
                if (seenState === null) {
                    setSeenState(now);
                    return;
                }
                if (seenState === now)
                    return;
                setSeenState(now);
                load(false);
            }, [installing, installedBackend, seenState]);
            const pickFlavor = (next) => setFlavor(next);
            const doInstall = () => {
                if (selected === null)
                    return;
                onInstall({ preset: selected.modelId, variant: selected.variantId, flavor: flavorValue });
            };
            const doCustom = () => {
                if (url.trim() === '' || !(Number(dims) > 0)) {
                    setErr('自定义模型需要填 URL 与维度');
                    return;
                }
                onInstall({ custom: { url: url.trim(), dims: Number(dims) } });
            };
            return h('div', { className: 'vec' }, h('div', { className: 'chipline' }, h('span', { className: 'chiptitle' }, '本机配置：'), h('div', { className: 'chips' }, (machine.length > 0 ? machine : ['读取中…']).map((label, i) => h(Chip, { key: i }, label))), h('button', { disabled: busy, onClick: () => load(true) }, '重新检测硬件')), h('div', { className: 'chipline' }, h('span', { className: 'chiptitle' }, '当前模型：'), h('div', { className: 'chips' }, chipList.map((label, i) => h(Chip, { key: i }, label))), h('button', {
                className: 'install',
                disabled: busy || installing || selected === null || alreadyInstalled || needUninstall,
                ...(installing ? { title: '正在下载,进度见上方向量服务那一行' }
                    : alreadyInstalled ? { title: '这一档已经装好了' }
                        : needUninstall ? { title: '已经装过一个模型了。要换模型,请先在下面的「维护」里卸载向量服务' } : {}),
                onClick: doInstall,
            }, busy ? '处理中…'
                : installing ? '下载中…'
                    : alreadyInstalled ? '已安装'
                        : needUninstall ? '需先卸载'
                            : '下载并安装')), h('details', { className: 'adv', onToggle: (e) => setOpen(Boolean(e.target.open)) }, h('summary', { className: 'advsum' }, h('span', { className: 'advcaret' }, open ? '▾' : '▸'), h('span', null, '模型与硬件')), h('div', { className: 'advbody' }, report === null && err === '' ? h('div', { className: 'muted' }, '正在读取…') : null, err ? h('div', { className: 'err' }, err) : null, h('div', { className: 'row' }, h('span', { className: 'hint' }, '向量检索为可选功能，可以自定义配置任意 OpenAI 兼容的服务')), selected !== null
                ? h('div', { className: 'row' }, h(Dropdown, {
                    items: options.map((o) => ({
                        value: o.key,
                        label: o.name,
                        chips: [o.variantLabel, sizeText(o.bytes)],
                        recommended: o.recommended,
                    })),
                    value: selectedKey,
                    disabled: busy,
                    className: 'modeldrop',
                    onChange: (key) => {
                        const [pid, vid] = key.split('/');
                        setPreset(pid);
                        setVariant(vid);
                    },
                }), h(Dropdown, {
                    items: flavors.map((f) => ({ value: f, label: flavorLabel(f) })),
                    value: flavorValue,
                    disabled: busy,
                    title: '运行时:CPU 最稳,GPU 更快',
                    onChange: (next) => pickFlavor(next),
                }))
                : null, h('div', { className: 'row' }, h('button', { onClick: () => setCustomOpen(!customOpen) }, customOpen ? '收起自定义模型' : '自定义 GGUF…')), customOpen
                ? h('div', { className: 'row' }, h('input', { type: 'text', placeholder: 'https://…/model.gguf', value: url, onChange: (e) => setUrl(e.target.value) }), h('input', { type: 'number', placeholder: '维度', value: dims, style: { width: 80 }, onChange: (e) => setDims(e.target.value) }), h('button', { disabled: busy, onClick: doCustom }, '安装'))
                : null, report && report.records > 0
                ? h('div', { className: 'muted' }, `换模型会让这 ${report.records} 条记忆重新嵌入;期间检索暂时用词法匹配。`)
                : null)));
        }
        function Switch({ checked, disabled, onChange, title, label }) {
            const aria = title || label;
            return h('button', {
                type: 'button',
                className: 'switch' + (checked ? ' on' : ''),
                role: 'switch',
                'aria-checked': Boolean(checked),
                disabled: Boolean(disabled),
                ...(title ? { title } : {}),
                ...(aria ? { 'aria-label': aria } : {}),
                onClick: () => onChange(!checked),
            }, h('span', { className: 'knob' }));
        }
        let autoSaveTimer = null;
        const SETTINGS_GROUPS = [
            {
                key: 'llm', title: 'LLM 模型选择',
                desc: '默认使用当前 DSH 会话模型；也可以指定已注册的第三方 provider/model。设置后，自动抽取、自动调参、回放、归纳和检索重排都使用该路由。',
                fields: [
                    { k: 'mode', label: '模型来源', type: 'select', options: [{ value: 'current', label: '当前会话模型（默认）' }, { value: 'selected', label: '指定模型' }], hint: '选“指定模型”时必须同时填写 provider 与 model；未填完整时自动回退到当前模型。' },
                    { k: 'provider', label: 'Provider', type: 'text', hint: '宿主已注册的 provider id；第三方模型需先在 DSH 的模型 provider 配置中添加。' },
                    { k: 'model', label: 'Model', type: 'text', hint: 'provider 下的模型 id；默认留空使用当前会话模型。' },
                ],
            },
            {
                key: 'recall', title: '每轮召回',
                desc: '按本轮用户消息检索记忆并插入上下文；内容没变不会重复注入。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭后每轮不再按问题检索记忆。' },
                    { k: 'topK', label: '最多条数', type: 'num', min: 1, max: 20, step: 1, hint: '每次最多注入几条相关记忆。' },
                    { k: 'tokenBudget', label: 'token 预算', type: 'num', min: 50, max: 4000, step: 50, hint: '召回块允许占用的最大 token 数。' },
                ],
            },
            {
                key: 'impression', title: '印象形态',
                desc: '召回时只给每条记忆的开头，模型需要细节时再用 memory_get 取全文。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭后召回直接给长文摘要。' },
                    { k: 'chars', label: '每条字数', type: 'num', min: 40, max: 800, step: 20, hint: '每条记忆在召回块里保留多少字。' },
                    { k: 'dynamic', label: '按相关度分配字数', type: 'bool', hint: '0.70.0：高相关记忆多给正文（最多 1.30×）、弱命中收紧（最低 0.55×，下限 48 字）；关掉则每条固定字数。' },
                ],
            },
            {
                key: 'digest', title: '会话摘要',
                desc: '新会话第一步给一次项目 / 全局记忆概览；正文被截断时附一条可检索的标签索引。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭后新会话不再收到记忆摘要。' },
                    { k: 'topK', label: '最多条数', type: 'num', min: 1, max: 30, step: 1, hint: '摘要正文最多列几条。' },
                    { k: 'tokenBudget', label: '正文预算', type: 'num', min: 50, max: 4000, step: 50, hint: '正文摘要的 token 预算；超出部分转成标签索引。' },
                    { k: 'hintBudget', label: '标签预算', type: 'num', min: 30, max: 1000, step: 10, hint: '标签索引独立预算，不占正文。' },
                    { k: 'hintMaxItems', label: '标签条数', type: 'num', min: 1, max: 30, step: 1, hint: '标签索引最多列几条。' },
                ],
            },
            {
                key: 'policy', title: '记忆使用策略',
                desc: '系统提示常驻段：什么时候该查记忆、查到后怎么用、查不到怎么办、无关记忆什么时候该屏蔽。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭只移除这段提示，不影响记忆检索。' },
                ],
            },
            {
                key: 'state', title: '状态记忆',
                desc: 'kind=state 的默认有效期；注入时带「状态，使用前验证」前缀，过期后默认不进检索/摘要/召回。',
                hint: '过期不会自动删除：面板和 memory_get 仍能取到，方便核对历史。',
                fields: [
                    { k: 'ttlMs', label: '默认有效期(天)', type: 'num', min: 1, max: 365, step: 1, scale: 86400000, hint: '设置里存毫秒；面板按天编辑。' },
                ],
            },
            {
                key: 'rules', title: '硬性规则',
                desc: '把 kind=rule 的记忆放进系统提示常驻段；旧会话下一轮补一条新增 / 变更的规则。',
                hint: '关闭只影响系统提示常驻段，规则本身仍可被 memory_search 检索。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭后规则不再进入系统提示常驻段。' },
                    { k: 'maxItems', label: '最多条数', type: 'num', min: 1, max: 40, step: 1, hint: '规则段最多列几条。' },
                    { k: 'tokenBudget', label: 'token 预算', type: 'num', min: 50, max: 4000, step: 50, hint: '规则段的 token 上限；mandatory 溢出会额外警告。' },
                    { k: 'delta', label: '变更提醒', type: 'bool', hint: '旧会话在下一轮第一步补一条新增 / 编辑过的规则；没变化不重复。' },
                ],
            },
            {
                key: 'procedures', title: '流程索引',
                desc: '把当前工作区与任务触发词命中的 procedure 列成目录（id · 触发词 → 标题），需要细节时模型用 memory_get 取全文。',
                hint: '只在系统提示里占几行，不复制流程正文；没有命中项时不注入。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭后流程只能靠 memory_search 主动检索。' },
                    { k: 'maxItems', label: '最多条数', type: 'num', min: 1, max: 30, step: 1, hint: '流程索引最多列几条。' },
                    { k: 'tokenBudget', label: 'token 预算', type: 'num', min: 50, max: 4000, step: 50, hint: '流程索引的 token 上限。' },
                ],
            },
            {
                key: 'autoRecall', title: '自动召回',
                desc: '从可见文本（assistant 输出、任务清单、命令 / 工具描述、失败信息）匹配记忆标签，命中即检索。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭后只保留普通每轮召回与工具失败召回。' },
                    { k: 'useToolDescription', label: '使用工具 description', type: 'bool', hint: '失败或命中时优先用工具调用自己写的 description 做检索。' },
                    { k: 'useMemoryTags', label: '使用记忆标签', type: 'bool', hint: '自动把记忆库里已有的标签并入触发词。' },
                    { k: 'maxQueryChars', label: '查询字数上限', type: 'num', min: 40, max: 500, step: 10, hint: '单次自动召回查询最多多少字，避免把整段命令塞进检索。' },
                ],
            },
            {
                key: 'turnEnd', title: '轮末提醒',
                desc: '下一轮开头提醒把本轮结论落盘；默认关闭，避免打断连续对话。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '开启后每轮结束会给一条“有结论就记一条”的提醒。' },
                ],
            },
            {
                key: 'sidebar', title: '侧栏入口',
                desc: '在左侧栏「插件」下方显示「记忆系统」入口，点击在主界面打开面板。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭只隐藏侧栏入口，设置页仍然可用。' },
                ],
            },
            {
                key: 'graph', title: '检索 · 图增强',
                desc: '图增强多跳召回（GraphRAG / HippoRAG 风格）：与命中记忆共享实体/谱系的记忆会被补充进候选，面板改完立即生效。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '关闭后只走词法+向量，不再做多跳联想（候选记忆里的 graphExpanded 标记也会消失）。' },
                    { k: 'weight', label: '融合权重', type: 'num', min: 0.2, max: 1.5, step: 0.05, hint: '图通道在 RRF 融合里的权重（默认 0.8）；代码/标识符型查询会在此基础上再自动降权。' },
                ],
            },
            {
                key: 'extract', title: 'LLM 自动抽取',
                desc: '每轮对话结束后用模型提炼值得长期保存的候选记忆（默认关闭）；候选进入待确认队列，批准后才生效。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '默认关闭；开启后每轮结束会用当前 DSH 模型调用一次。' },
                    { k: 'scope', label: '写入作用域', type: 'select', options: [{ value: 'project', label: 'project（当前工作区）' }, { value: 'global', label: 'global（全局）' }], hint: 'project = 当前工作区（没有工作区时落 global）；global = 全局。' },
                    { k: 'maxItems', label: '每次最多候选', type: 'num', min: 1, max: 10, step: 1, hint: '每轮最多产生几条候选记忆。' },
                    { k: 'minChars', label: '最小对话字数', type: 'num', min: 100, max: 5000, step: 50, hint: '一轮对话少于这个字数就不调用模型。' },
                    { k: 'maxPerDay', label: '每日最多抽取', type: 'num', min: 1, max: 200, step: 1, hint: '当天最多调用几次提取模型（进程重启会重新计数）。' },
                ],
            },
            {
                key: 'selfTune', title: 'LLM 自动调参',
                desc: '让模型根据健康报告、审计统计与候选积压自动调整召回/摘要/抽取等参数；只允许白名单参数，越界会夹紧，改动写入审计。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '默认关闭；启用后按间隔自动运行一次参数调整，使用当前 DSH 模型。' },
                    { k: 'intervalHours', label: '调整间隔（小时）', type: 'num', min: 1, max: 168, step: 1, hint: '两次自动调参的最小间隔（进程内计时，重启后重新开始）。' },
                    { k: 'maxChanges', label: '每次最多调整项', type: 'num', min: 1, max: 10, step: 1, hint: '一次最多改几个参数。' },
                ],
            },
            {
                key: 'replay', title: 'LLM 回放巩固',
                desc: '按 utility×不稳定×冲突×新鲜度采样记忆，让模型合并或抽象出候选记忆；只写入待确认队列，批准才生效。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '默认关闭；启用后按间隔自动回放，使用当前 DSH 模型。' },
                    { k: 'intervalHours', label: '回放间隔（小时）', type: 'num', min: 1, max: 168, step: 1, hint: '两次回放的最小间隔（进程内计时）。' },
                    { k: 'maxItems', label: '每次最多候选', type: 'num', min: 1, max: 10, step: 1, hint: '一次回放最多产出几条候选。' },
                    { k: 'batchSize', label: '回放取样条数', type: 'num', min: 2, max: 30, step: 1, hint: '每次取多少条记忆交给模型复盘。' },
                ],
            },
            {
                key: 'induction', title: 'LLM 归纳（重复经历）',
                desc: '把共享标签/类型的重复 episode 聚类成模式，再让模型归纳成规则/流程候选；只进待确认队列。',
                fields: [
                    { k: 'enabled', label: '启用', type: 'bool', hint: '默认关闭；启用后按间隔自动归纳，使用当前 DSH 模型。' },
                    { k: 'intervalHours', label: '归纳间隔（小时）', type: 'num', min: 1, max: 168, step: 1, hint: '两次归纳的最小间隔（进程内计时）。' },
                    { k: 'minEpisodes', label: '最少重复次数', type: 'num', min: 2, max: 10, step: 1, hint: '至少多少个相似 episode 才归纳出一条模式。' },
                    { k: 'maxItems', label: '每次最多候选', type: 'num', min: 1, max: 5, step: 1, hint: '一次归纳最多产出几条候选。' },
                ],
            },
        ];
        function settingsGroupsWithModels(catalog, settings) {
            if (!catalog || !Array.isArray(catalog.providers) || catalog.providers.length === 0)
                return SETTINGS_GROUPS;
            const providers = catalog.providers.filter((provider) => provider && typeof provider.id === 'string' && provider.id !== '');
            if (providers.length === 0)
                return SETTINGS_GROUPS;
            const current = settings && settings.llm && typeof settings.llm === 'object' ? settings.llm : {};
            const providerId = typeof current.provider === 'string' ? current.provider : '';
            const modelId = typeof current.model === 'string' ? current.model : '';
            const providerOptions = [{ value: '', label: '— 不指定（使用当前会话模型）—' }, ...providers.map((provider) => ({
                value: provider.id,
                label: typeof provider.name === 'string' && provider.name !== '' ? `${provider.name} (${provider.id})` : provider.id,
            }))];
            if (providerId !== '' && !providerOptions.some((option) => option.value === providerId))
                providerOptions.push({ value: providerId, label: providerId });
            const modelList = catalog.models && Array.isArray(catalog.models[providerId]) ? catalog.models[providerId] : [];
            const modelOptions = [{ value: '', label: providerId === '' ? '先选择 provider' : '— 不指定 —' }, ...modelList.map((model) => ({
                value: model.id,
                label: typeof model.name === 'string' && model.name !== '' ? `${model.name} (${model.id})` : model.id,
            }))];
            if (modelId !== '' && !modelOptions.some((option) => option.value === modelId))
                modelOptions.push({ value: modelId, label: modelId });
            const activeText = catalog.active && typeof catalog.active.provider === 'string' && typeof catalog.active.model === 'string'
                ? `当前有效路由：${catalog.active.provider}/${catalog.active.model}（${catalog.active.source === 'selected' ? '指定模型' : '当前会话模型'}）。`
                : '';
            const errors = Array.isArray(catalog.errors) && catalog.errors.length > 0
                ? `有 provider 模型目录读取失败：${catalog.errors.map((entry) => entry && typeof entry.message === 'string' ? entry.message : '未知错误').slice(0, 2).join('；')}`
                : '';
            return SETTINGS_GROUPS.map((group) => {
                if (group.key !== 'llm')
                    return group;
                const fields = group.fields.map((field) => {
                    if (field.k === 'provider')
                        return { ...field, type: 'select', options: providerOptions };
                    if (field.k === 'model' && modelList.length > 0)
                        return { ...field, type: 'select', options: modelOptions };
                    return field;
                });
                return {
                    ...group,
                    fields,
                    desc: `${group.desc}${activeText ? ` ${activeText}` : ''}${errors ? ` ${errors}` : ''}`,
                };
            });
        }
        function AutoRecallTagsEditor({ tags, onSave }) {
            const [text, setText] = React.useState((tags ?? []).join('\n'));
            return h('div', { className: 'autorecall' }, h('div', { className: 'hint' }, '每行一个额外标签。记忆库里已有的标签会自动并入（可关）；', '可见文本命中任一个就触发召回，工具失败时始终用 description 检索。'), h('textarea', {
                rows: 8,
                spellCheck: false,
                value: text,
                placeholder: 'release\npublish\ndeploy\ndatabase\ncredentials\n发布\n部署',
                onChange: (e) => setText(e.target.value),
            }), h('div', { className: 'row' }, h('button', {
                onClick: () => onSave(text.split(/[\n,，]+/).map((tag) => tag.trim()).filter(Boolean)),
            }, '保存标签'), h('span', { className: 'muted' }, '额外标签为空时仍会使用记忆库标签和失败召回')));
        }
        function SettingField({ field, value, onPatch }) {
            if (field.type === 'bool') {
                const checked = Boolean(value);
                return h('div', { className: 'setfield' }, h('div', { className: 'setfield-main' }, h('span', { className: 'setfield-label' }, field.label), field.hint ? h('span', { className: 'setfield-hint' }, field.hint) : null), h('div', { className: 'setfield-control' }, h(Switch, {
                    checked,
                    label: field.label,
                    title: field.hint || field.label,
                    onChange: onPatch,
                }), h('span', { className: 'setfield-state' }, checked ? '已开启' : '已关闭')));
            }
            if (field.type === 'text') {
                return h('label', { className: 'setfield' }, h('span', { className: 'setfield-main' }, h('span', { className: 'setfield-label' }, field.label), field.hint ? h('span', { className: 'setfield-hint' }, field.hint) : null), h('input', {
                    type: 'text',
                    value: value === undefined || value === null ? '' : String(value),
                    onChange: (e) => onPatch(e.target.value),
                }));
            }
            if (field.type === 'select') {
                return h('label', { className: 'setfield' }, h('span', { className: 'setfield-main' }, h('span', { className: 'setfield-label' }, field.label), field.hint ? h('span', { className: 'setfield-hint' }, field.hint) : null), h('select', {
                    value: value === undefined || value === null ? '' : String(value),
                    onChange: (e) => onPatch(e.target.value),
                }, ...(field.options ?? []).map((option) => h('option', { value: option.value }, option.label))));
            }
            return h('label', { className: 'setfield' }, h('span', { className: 'setfield-main' }, h('span', { className: 'setfield-label' }, field.label), field.hint ? h('span', { className: 'setfield-hint' }, field.hint) : null), h('input', {
                type: 'number', min: field.min, max: field.max, step: field.step,
                value: field.scale ? Math.round(Number(value) / field.scale) : value,
                onChange: (e) => onPatch(field.scale ? Number(e.target.value) * field.scale : Number(e.target.value)),
            }));
        }
        function SettingsCard({ group, value, rulesCount, patch, tags }) {
            const enabledField = group.fields.find((field) => field.k === 'enabled' && field.type === 'bool');
            const fields = group.fields.filter((field) => field !== enabledField);
            const enabled = enabledField ? Boolean(value[enabledField.k]) : true;
            return h('section', { className: 'setcard' }, h('div', { className: 'setcard-head' }, h('div', { className: 'setcard-heading' }, h('div', { className: 'setcard-title' }, group.title, group.key === 'rules' && rulesCount !== null
                ? h('span', { className: 'setcard-pill' }, `${rulesCount.total} 条规则 / ${rulesCount.scopes} 个作用域`)
                : null), h('div', { className: 'setcard-desc' }, group.desc)), enabledField
                ? h('div', { className: 'setcard-enable' }, h('span', { className: 'setcard-enable-label' }, enabledField.label || '启用'), h(Switch, {
                    checked: enabled,
                    label: enabledField.label,
                    title: enabledField.hint || `${group.title}：${enabledField.label}`,
                    onChange: (next) => patch(group.key, enabledField.k, next),
                }), h('span', { className: 'setcard-enable-state' }, enabled ? '已开启' : '已关闭'))
                : null), fields.length > 0 || group.key === 'autoRecall'
                ? h('div', { className: 'setcard-body' }, fields.map((field) => h(SettingField, {
                    key: field.k,
                    field,
                    value: value[field.k],
                    onPatch: (next) => patch(group.key, field.k, next),
                })), group.key === 'autoRecall'
                    ? h(AutoRecallTagsEditor, {
                        tags,
                        onSave: (next) => patch('autoRecall', 'tags', next),
                    })
                    : null)
                : null, group.hint ? h('div', { className: 'setcard-note' }, group.hint) : null);
        }
        function HooksTab() {
            const [data, setData] = React.useState(null);
            const [error, setError] = React.useState('');
            const [notice, setNotice] = React.useState('');
            const [draft, setDraft] = React.useState(null);
            const [busy, setBusy] = React.useState(false);
            const [trial, setTrial] = React.useState(null);
            const [trialText, setTrialText] = React.useState('记忆内容规范：这段是合规样例');
            const [expanded, setExpanded] = React.useState(new Set());
            const [filterPhase, setFilterPhase] = React.useState('');
            const [filterScope, setFilterScope] = React.useState('');
            const [filterApproval, setFilterApproval] = React.useState('');
            const [trialClosed, setTrialClosed] = React.useState(new Set());
            const load = async () => {
                setError('');
                try {
                    const value = await api('hooks');
                    setData(value);
                }
                catch (e) {
                    setError(String(e.message || e));
                }
            };
            React.useEffect(() => { load(); }, []);
            const phaseText = {
                'before-save': '保存前校验',
                'after-save': '保存后观察',
                'before-inject': '注入前解析',
            };
            const phaseHint = {
                'before-save': 'memory_save 落盘之前运行；返回 { ok: false } 会拒绝这次保存。',
                'after-save': '记录落盘之后运行；只能附注，不影响已经完成的结果。',
                'before-inject': '记忆进入上下文之前运行；返回 { content } 改写正文，{ drop: true } 丢弃整条。',
            };
            const flash = (text) => {
                setNotice(text);
                setTimeout(() => setNotice(''), 2200);
            };
            const startNew = () => {
                setTrial(null);
                setDraft({
                    id: '',
                    name: '',
                    phase: 'before-save',
                    code: [
                        '// 记忆内容规范：必须以「概括句：正文」的格式保存',
                        'function verify(memory) {',
                        '  const text = memory.content',
                        '  const at = text.indexOf(\'：\')',
                        '  if (at < 0) {',
                        '    return { ok: false, message: \'必须以「概括句：正文」格式保存：缺少全角冒号「：」\' }',
                        '  }',
                        '  if (text.slice(0, at).trim() === \'\') {',
                        '    return { ok: false, message: \'冒号前是空的：概括句必须能独立看懂\' }',
                        '  }',
                        '  return { ok: true }',
                        '}',
                    ].join('\n'),
                    scopes: [],
                    kinds: [],
                    enabled: true,
                });
            };
            const edit = (hook) => {
                setTrial(null);
                setDraft({
                    id: hook.id,
                    name: hook.name,
                    phase: hook.phase,
                    code: hook.code,
                    scopes: Array.isArray(hook.scopes) ? hook.scopes : [],
                    kinds: Array.isArray(hook.kinds) ? hook.kinds : [],
                    enabled: hook.enabled !== false,
                });
            };
            const save = async () => {
                if (draft === null)
                    return;
                setBusy(true);
                setError('');
                try {
                    await api('hooks', {
                        action: 'save',
                        ...(draft.id !== '' ? { id: draft.id } : {}),
                        name: draft.name,
                        phase: draft.phase,
                        code: draft.code,
                        scopes: draft.scopes,
                        kinds: draft.kinds,
                        enabled: draft.enabled,
                        by: 'user',
                    });
                    setDraft(null);
                    await load();
                    flash('已保存（你保存的代码视为已批准）');
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                setBusy(false);
            };
            const remove = async (hook) => {
                if (!window.confirm(`确定删除钩子「${hook.name || hook.id}」吗？\n\n这一步不可逆：规则代码会从 hooks.json 直接移除，没有回收站。若只是想让它停下，请点「撤销批准」（代码保留、不再运行）。`))
                    return;
                setBusy(true);
                setError('');
                try {
                    await api('hooks', { action: 'delete', id: hook.id });
                    if (draft !== null && draft.id === hook.id)
                        setDraft(null);
                    await load();
                    flash('已删除');
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                setBusy(false);
            };
            const approve = async (hook) => {
                setBusy(true);
                try {
                    await api('hooks', { action: 'approve', id: hook.id });
                    await load();
                    flash('已批准，这段代码从现在起会运行');
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                setBusy(false);
            };
            const revokeApproval = async (hook) => {
                setBusy(true);
                try {
                    await api('hooks', { action: 'revoke-approval', id: hook.id });
                    await load();
                    flash('已撤销批准，代码保留但不会运行');
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                setBusy(false);
            };
            const run = async (hook) => {
                setBusy(true);
                setTrial(null);
                setTrialClosed((prev) => { const next = new Set(prev); next.delete(hook.id); return next; });
                try {
                    const value = await api('hooks', { action: 'run', id: hook.id, content: trialText });
                    const outcome = Array.isArray(value.outcomes) ? value.outcomes[0] : undefined;
                    setTrial({ hookId: hook.id, outcome });
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                setBusy(false);
            };
            const updateSettings = async (patch) => {
                const next = { ...(data && data.settings ? data.settings : {}), ...patch };
                setData({ ...(data || {}), settings: next });
                try {
                    await api('hooks', { action: 'settings', settings: next });
                    flash('已保存');
                }
                catch (e) {
                    setError(String(e.message || e));
                }
            };
            if (data === null)
                return h('div', { className: 'empty' }, error || '加载规则代码…');
            const hooks = Array.isArray(data.hooks) ? data.hooks : [];
            const settings = data.settings || {};
            const pendingCount = hooks.filter((hook) => hook.pendingApproval).length;
            const allScopes = [...new Set(hooks.flatMap((hook) => (Array.isArray(hook.scopes) ? hook.scopes : [])))];
            const shownHooks = hooks.filter((hook) => {
                if (filterPhase && hook.phase !== filterPhase)
                    return false;
                if (filterScope && !(Array.isArray(hook.scopes) && hook.scopes.includes(filterScope)))
                    return false;
                if (filterApproval === 'approved' && hook.pendingApproval)
                    return false;
                if (filterApproval === 'pending' && !hook.pendingApproval)
                    return false;
                return true;
            });
            const phaseTrialLabel = (phase) => phase === 'before-save' ? '保存前校验' : phase === 'after-save' ? '保存后观察' : phase === 'before-inject' ? '注入前解析' : '脚本';
            const renderEditor = () => h('div', { className: 'hook-edit' }, h('div', { className: 'hook-edit-head' }, h('span', { className: 'hook-edit-title' }, draft.id === '' ? '新建规则代码' : `编辑 ${draft.name || draft.id}`), draft.id === '' ? null : h('span', { className: 'muted' }, draft.id)), h('div', { className: 'hook-edit-row' }, h('label', { className: 'set-field' }, '名称 ', h('input', {
                type: 'text', style: { width: 220 },
                placeholder: '例如 记忆内容规范',
                value: draft.name,
                onChange: (e) => setDraft({ ...draft, name: e.target.value }),
            })), h('label', { className: 'set-field' }, '运行时机 ', h(Dropdown, {
                items: [
                    { value: 'before-save', label: '保存前校验（可拒绝保存）' },
                    { value: 'after-save', label: '保存后观察（不阻断）' },
                    { value: 'before-inject', label: '注入前解析（可改写/丢弃）' },
                ],
                value: draft.phase,
                onChange: (value) => setDraft({ ...draft, phase: value }),
            })), h('label', { className: 'set-field' }, '作用域 ', h('input', {
                type: 'text', style: { width: 200 },
                placeholder: 'global / project:<路径> / session:<id> / 自定义名；空 = 全部',
                value: draft.scopes.join(', '),
                onChange: (e) => setDraft({
                    ...draft,
                    scopes: e.target.value.split(',').map((item) => item.trim()).filter((item) => item !== ''),
                }),
            })), h('label', { className: 'set-field' }, '类型 ', h('input', {
                type: 'text', style: { width: 150 },
                placeholder: 'fact / rule / …；空 = 全部',
                value: draft.kinds.join(', '),
                onChange: (e) => setDraft({
                    ...draft,
                    kinds: e.target.value.split(',').map((item) => item.trim()).filter((item) => item !== ''),
                }),
            }))), h('div', { className: 'hook-edit-hint' }, phaseHint[draft.phase] || ''), h('textarea', {
                className: 'hook-code',
                rows: Math.min(26, Math.max(10, draft.code.split('\n').length + 2)),
                spellCheck: false,
                value: draft.code,
                onChange: (e) => setDraft({ ...draft, code: e.target.value }),
            }), h('div', { className: 'hook-edit-actions' }, h('button', { onClick: save, disabled: busy || draft.code.trim() === '' }, busy ? '保存中…' : '保存'), h('button', { className: 'linkbtn', onClick: () => setDraft(null), disabled: busy }, '取消'), h('span', { className: 'muted' }, '保存后会以「已批准」状态生效，因为这是你本人写的代码。')), error ? h('div', { className: 'err' }, error) : null);
            const renderCard = (hook) => {
                const editing = draft !== null && draft.id === hook.id;
                const folded = !editing && !expanded.has(hook.id);
                const toggleFold = () => setExpanded((prev) => {
                    const next = new Set(prev);
                    if (next.has(hook.id))
                        next.delete(hook.id);
                    else
                        next.add(hook.id);
                    return next;
                });
                const trialOutcome = trial !== null && trial.hookId === hook.id ? trial.outcome : undefined;
                const showTrial = trialOutcome !== undefined && trialOutcome !== null && !trialClosed.has(hook.id);
                const approved = !hook.pendingApproval;
                let rawText = '';
                if (trialOutcome && trialOutcome.raw !== undefined) {
                    try {
                        rawText = JSON.stringify(trialOutcome.raw);
                    }
                    catch {
                        rawText = String(trialOutcome.raw);
                    }
                }
                return h('div', { className: 'hook-card' + (folded ? ' folded' : ''), key: hook.id }, h('div', { className: 'hook-card-head' }, h('span', { className: 'hook-caret', role: 'button', tabIndex: 0, 'aria-expanded': !folded,
                    title: folded ? '展开代码' : '折叠代码', onClick: toggleFold,
                    onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleFold();
                    } } }, folded ? '▸' : '▾'), h('div', { className: 'hook-card-title', onClick: toggleFold, style: { cursor: 'pointer' } }, h('span', { className: 'hook-name' }, hook.name), h('span', { className: 'hook-pill' }, phaseText[hook.phase] || hook.phase), approved
                    ? h('span', { className: 'hook-pill ok' }, '已批准 · 会运行')
                    : h('span', { className: 'hook-pill warn' }, '未批准 · 不会运行'), hook.ruleId ? h('span', { className: 'hook-pill' }, `规则 ${String(hook.ruleId).slice(0, 8)}`) : null), h('div', { className: 'hook-card-actions' }, h('button', { className: 'linkbtn', onClick: () => (editing ? setDraft(null) : edit(hook)), disabled: busy }, editing ? '收起' : '编辑代码'), h('button', { className: 'linkbtn', onClick: () => run(hook), disabled: busy }, '试跑'), approved
                    ? h('button', { className: 'linkbtn', onClick: () => revokeApproval(hook), disabled: busy }, '撤销批准')
                    : h('button', { className: 'linkbtn', onClick: () => approve(hook), disabled: busy }, '批准'), h('button', { className: 'linkbtn danger', onClick: () => remove(hook), disabled: busy }, '删除'))), folded ? null : h('div', null, h('div', { className: 'hook-card-meta' }, (hook.scopes && hook.scopes.length > 0 ? `作用域 ${hook.scopes.join(' / ')}` : '作用域：全部'), ' · ', (hook.kinds && hook.kinds.length > 0 ? `类型 ${hook.kinds.join(' / ')}` : '类型：全部'), hook.runCount > 0 ? ` · 运行 ${hook.runCount} 次` : ' · 还没运行过', hook.rejectCount > 0 ? ` / 拒绝 ${hook.rejectCount}` : '', hook.errorCount > 0 ? ` / 出错 ${hook.errorCount}` : '', hook.lastOutcome === 'error' ? ` · 最近出错：${hook.lastMessage || '（无说明）'}` : '', hook.lastOutcome === 'rejected' ? ` · 最近拒绝：${hook.lastMessage || '（无说明）'}` : ''), editing ? renderEditor() : h('pre', { className: 'hook-code-preview' }, hook.code), h('div', { className: 'hook-trial' }, h('input', {
                    type: 'text',
                    placeholder: '拿一段样例正文试跑（不写记忆）',
                    value: trialText,
                    onChange: (e) => setTrialText(e.target.value),
                }), showTrial
                    ? h('div', { className: 'hook-trial-result ' + (trialOutcome.error ? 'err' : trialOutcome.ok ? 'ok' : 'rej') }, h('div', { style: { display: 'flex', alignItems: 'center' } }, h('span', null, `${phaseTrialLabel(hook.phase)} · `, trialOutcome.error
                        ? `运行失败：${trialOutcome.error}`
                        : hook.phase === 'before-save'
                            ? (trialOutcome.ok ? '允许保存（通过）' : `拒绝保存 · ${trialOutcome.message || '（无理由）'}`)
                            : hook.phase === 'after-save'
                                ? (trialOutcome.ok ? '观察通过（不阻断）' : `附注 · ${trialOutcome.message || '（无说明）'}`)
                                : (trialOutcome.ok ? '保留并记录（通过）' : `不通过 · ${trialOutcome.message || '（无理由）'}`), ` （${trialOutcome.durationMs}ms）`, trialOutcome.drop === true ? ' · 整条丢弃' : ''), h('button', { className: 'linkbtn hook-trial-close', onClick: () => setTrialClosed((prev) => new Set(prev).add(hook.id)), title: '关闭试跑输出' }, '×')), trialOutcome.content !== undefined ? h('div', null, `改写后正文：${trialOutcome.content}`) : null, trialOutcome.logs && trialOutcome.logs.length > 0 ? h('div', null, `日志：${trialOutcome.logs.join(' / ')}`) : null, rawText !== '' ? h('pre', { className: 'hook-trial-raw' }, `脚本真实输出：${rawText}`) : null)
                    : null)));
            };
            return h('div', { className: 'hooks' }, h('div', { className: 'hooks-head' }, h('div', { className: 'hooks-head-text' }, h('div', { className: 'hooks-head-title' }, '规则代码'), h('div', { className: 'hooks-head-sub' }, '随规则记忆一起保存的校验脚本。代码存在 hooks.json，不进记忆检索；在 DSH 进程的沙箱里运行（无网络、无文件、同步、超时中断）。')), h('div', { className: 'hooks-head-actions' }, notice ? h('span', { className: 'sethead-saved' }, notice) : null, h('button', { onClick: startNew, disabled: busy }, '新建代码'))), h('div', { className: 'hooks-settings' }, h('label', { className: 'set-field' }, h('input', {
                type: 'checkbox',
                checked: settings.enabled !== false,
                onChange: (e) => updateSettings({ enabled: e.target.checked }),
            }), ' 启用规则代码'), h('label', { className: 'set-field' }, '超时(ms) ', h('input', {
                type: 'number', min: 20, max: 5000, step: 10, style: { width: 90 },
                value: settings.timeoutMs,
                onChange: (e) => updateSettings({ timeoutMs: Number(e.target.value) || 120 }),
            })), h('label', { className: 'set-field' }, h('input', {
                type: 'checkbox',
                checked: settings.requireApproval !== false,
                onChange: (e) => updateSettings({ requireApproval: e.target.checked }),
            }), ' Agent 提交的新代码需要我批准'), pendingCount > 0
                ? h('span', { className: 'warn' }, `${pendingCount} 条代码还在等批准，未批准不会运行`)
                : null), h('div', { className: 'hook-filters' }, h('span', null, '筛选：'), h('label', null, '时机 ', h(Dropdown, {
                items: [{ value: '', label: '全部' }, { value: 'before-save', label: '保存前校验' }, { value: 'after-save', label: '保存后观察' }, { value: 'before-inject', label: '注入前解析' }],
                value: filterPhase, onChange: setFilterPhase,
            })), h('label', null, '作用域 ', h(Dropdown, {
                items: [{ value: '', label: '全部' }, ...allScopes.map((scope) => ({ value: scope, label: scope }))],
                value: filterScope, onChange: setFilterScope,
            })), h('label', null, '批准状态 ', h(Dropdown, {
                items: [{ value: '', label: '全部' }, { value: 'approved', label: '已批准' }, { value: 'pending', label: '未批准' }],
                value: filterApproval, onChange: setFilterApproval,
            })), h('span', { className: 'muted' }, `${shownHooks.length} / ${hooks.length} 条`)), draft !== null && draft.id === '' ? renderEditor() : null, error && draft === null ? h('div', { className: 'err' }, error) : null, shownHooks.length === 0
                ? h('div', { className: 'empty' }, hooks.length === 0
                    ? '还没有规则代码。可以让 Agent 在 memory_save 时带 hookCode，或点右上角「新建代码」。'
                    : '没有符合筛选条件的规则代码。')
                : h('div', { className: 'hook-list' }, shownHooks.map(renderCard)));
        }
        function SettingsTab() {
            const [settings, setSettings] = React.useState(null);
            const [error, setError] = React.useState('');
            const [notice, setNotice] = React.useState('');
            const [rulesCount, setRulesCount] = React.useState(null);
            const [dataNotice, setDataNotice] = React.useState('');
            const [llmCatalog, setLlmCatalog] = React.useState(null);
            React.useEffect(() => {
                api('settings').then(setSettings).catch((e) => setError(String(e.message || e)));
                api('llm/models').then(setLlmCatalog).catch(() => setLlmCatalog(null));
                api('status')
                    .then((status) => setRulesCount(status && status.rules ? status.rules : null))
                    .catch(() => setRulesCount(null));
            }, []);
            const exportAll = async () => {
                setDataNotice('');
                try {
                    const doc = await api('export');
                    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `dsh-memory-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 2000);
                    setDataNotice(`已导出 ${doc.records.length} 条（${doc.records.length > 0 ? '含作用域与类型' : '暂无记忆'}）`);
                }
                catch (e) {
                    setDataNotice(`导出失败：${String(e.message || e)}`);
                }
            };
            const importFile = async (event) => {
                const file = event && event.target && event.target.files && event.target.files[0];
                if (!file)
                    return;
                setDataNotice('');
                try {
                    const text = await file.text();
                    const doc = JSON.parse(text);
                    const result = await api('import', doc);
                    const firstError = result.errors && result.errors.length > 0 ? `；${result.errors[0]}` : '';
                    setDataNotice(`导入完成：新增 ${result.imported}，跳过重复 ${result.skipped}，失败 ${result.rejected}${firstError}`);
                    if (result.imported > 0 && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
                        try {
                            window.dispatchEvent(new CustomEvent('dsh-memory:refresh'));
                        }
                        catch (error) { noteClientError('client', error); }
                    }
                }
                catch (e) {
                    setDataNotice(`导入失败：${String(e.message || e)}`);
                }
                event.target.value = '';
            };
            const patch = (group, key, value) => {
                if (!settings)
                    return;
                const next = { ...settings, [group]: { ...settings[group], [key]: value } };
                setSettings(next);
                autoSave(next);
            };
            const autoSave = (next) => {
                if (autoSaveTimer !== null)
                    clearTimeout(autoSaveTimer);
                setError('');
                autoSaveTimer = setTimeout(async () => {
                    autoSaveTimer = null;
                    try {
                        await api('settings', next);
                        setNotice('已保存');
                        setTimeout(() => setNotice(''), 1500);
                        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
                            try {
                                window.dispatchEvent(new CustomEvent('dsh-memory:settings'));
                            }
                            catch (error) { noteClientError('client', error); }
                        }
                    }
                    catch (e) {
                        setError(String(e.message || e));
                    }
                }, 250);
            };
            if (!settings)
                return h('div', { className: 'empty' }, error || '加载设置…');
            const groups = settingsGroupsWithModels(llmCatalog, settings);
            return h('div', { className: 'setp' }, h('div', { className: 'sethead' }, h('div', { className: 'sethead-text' }, h('div', { className: 'sethead-title' }, '注入设置'), h('div', { className: 'sethead-sub' }, '修改后立即保存到 settings.json；开关旁显示当前状态，字段下方是说明。')), notice ? h('span', { className: 'sethead-saved' }, notice) : null), h('div', { className: 'setcards' }, groups.map((group) => h(SettingsCard, {
                key: group.key,
                group,
                value: settings[group.key] || {},
                rulesCount,
                patch,
                tags: settings.autoRecall && Array.isArray(settings.autoRecall.tags) ? settings.autoRecall.tags : [],
            }))), h('section', { className: 'setcard datacard' }, h('div', { className: 'setcard-head' }, h('div', { className: 'setcard-heading' }, h('div', { className: 'setcard-title' }, '数据'), h('div', { className: 'setcard-desc' }, '导出文本不含向量；导入按当前模型重新嵌入，并按「作用域 + 内容」去重。'))), h('div', { className: 'setcard-body data-body' }, h('div', { className: 'row' }, h('button', { onClick: exportAll }, '导出全部'), h('label', { className: 'set-field' }, '导入文件', h('input', { type: 'file', accept: '.json,application/json', onChange: importFile })), dataNotice ? h('span', { className: 'muted' }, dataNotice) : null))), error ? h('div', { className: 'err' }, error) : null);
        }
        function CreateForm({ scopes, onCancel, onCreated }) {
            const [scope, setScope] = React.useState('global');
            const [customScope, setCustomScope] = React.useState('');
            const [kind, setKind] = React.useState('note');
            const [content, setContent] = React.useState('');
            const [tags, setTags] = React.useState('');
            const [triggers, setTriggers] = React.useState('');
            const [importance, setImportance] = React.useState(0.6);
            const [ttlDays, setTtlDays] = React.useState(7);
            const [busy, setBusy] = React.useState(false);
            const [error, setError] = React.useState('');
            const scopeItems = [
                { value: 'global', label: '全局（global）' },
                ...scopes
                    .filter((s) => s.scope !== 'global')
                    .map((s) => ({ value: s.scope, label: s.label || scopeLabel(s.scope) })),
                { value: '__custom__', label: '自定义 / 指定作用域…' },
            ];
            const resolvedScope = scope === '__custom__' ? customScope.trim() : scope;
            const submit = async () => {
                setBusy(true);
                setError('');
                try {
                    await api('create', {
                        scope: resolvedScope,
                        kind,
                        content,
                        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
                        ...(kind === 'procedure' ? { triggers: triggers.split(',').map((t) => t.trim()).filter(Boolean) } : {}),
                        importance: Number(importance),
                        ...(kind === 'state' && ttlTouched
                            ? { ttlMs: Math.max(1, Number(ttlDays) || 7) * 86400000 }
                            : (rec.expiredAt ? { expiresAt: Number(rec.expiredAt) } : {})),
                    });
                    setBusy(false);
                    onCreated();
                }
                catch (e) {
                    setError(String(e.message || e));
                    setBusy(false);
                }
            };
            return h('div', { className: 'create' }, h('div', { className: 'row' }, h(Dropdown, { items: scopeItems, value: scope, disabled: busy, onChange: setScope }), scope === '__custom__'
                ? h('input', {
                    type: 'text', style: { width: 260 },
                    placeholder: 'project:<路径> / session:<id> / 自定义名',
                    value: customScope, onChange: (e) => setCustomScope(e.target.value),
                })
                : null, h(Dropdown, {
                items: ['fact', 'decision', 'preference', 'procedure', 'note', 'rule', 'state'].map((k) => ({ value: k, label: k })),
                value: kind, disabled: busy, onChange: setKind,
            }), kind === 'rule' ? h('span', { className: 'warn' }, '规则会进入系统提示常驻段') : null, kind === 'state' ? h('span', { className: 'warn' }, '状态会带“使用前验证”前缀，过期后默认隐藏') : null), h('div', { className: 'row' }, h('textarea', {
                rows: 3,
                placeholder: '内容：一句自洽的话，脱离上下文也能读懂（写之前先搜一下有没有重复）',
                value: content, onChange: (e) => setContent(e.target.value),
            })), h('div', { className: 'row' }, h('label', { className: 'set-field' }, '标签 ', h('input', {
                type: 'text', style: { width: 190 }, placeholder: '逗号分隔，例如 pnpm, 工具链',
                value: tags, onChange: (e) => setTags(e.target.value),
            })), kind === 'procedure'
                ? h('label', { className: 'set-field' }, '触发词 ', h('input', {
                    type: 'text', style: { width: 190 }, placeholder: '工具名 / 关键词，例如 npm, deploy',
                    value: triggers, onChange: (e) => setTriggers(e.target.value),
                }))
                : null, h('label', null, '重要度 ', h('input', { type: 'number', min: 0, max: 1, step: 0.1, value: importance, onChange: (e) => setImportance(e.target.value) })), kind === 'state'
                ? h('label', null, '有效期(天) ', h('input', { type: 'number', min: 1, max: 365, step: 1, value: ttlDays, onChange: (e) => setTtlDays(e.target.value) }))
                : null, h('button', { onClick: submit, disabled: busy || content.trim() === '' || resolvedScope === '' }, busy ? '保存中…' : '保存'), h('button', { className: 'linkbtn', onClick: onCancel, disabled: busy }, '取消')), error ? h('div', { className: 'err' }, error) : null);
        }
        let clientCtx = null;
        const AUDIT_FOCUS_EVENT = 'dsh-memory:audit-focus';
        let pendingAuditFocus = null;
        function safeSlots() {
            try {
                return clientCtx?.get?.('slots');
            }
            catch {
                return undefined;
            }
        }
        function uiWorkspace() {
            try {
                return clientCtx?.get?.('uiWorkspace');
            }
            catch {
                return undefined;
            }
        }
        function openSessionById(id) {
            if (typeof id !== 'string' || id === '')
                return;
            try {
                const workspace = uiWorkspace();
                if (workspace && typeof workspace.openSession === 'function') {
                    workspace.openSession(id);
                    return;
                }
                if (typeof window !== 'undefined')
                    window.location.hash = `#/s/${encodeURIComponent(id)}`;
            }
            catch (error) { noteClientError('client', error); }
        }
        function currentSessionId() {
            try {
                const snapshot = uiWorkspace()?.sessions?.list?.getSnapshot?.();
                const rows = snapshot && snapshot.byId ? Object.values(snapshot.byId) : [];
                const current = rows.find((row) => row && row.retainedBy && (row.retainedBy.mainView ?? 0) > 0);
                return current && typeof current.id === 'string' ? current.id : undefined;
            }
            catch {
                return undefined;
            }
        }
        function auditEntryCallId(entry) {
            if (!entry || typeof entry !== 'object')
                return undefined;
            if (typeof entry.operationId === 'string' && entry.operationId !== '')
                return entry.operationId;
            const signalCall = entry.signal && typeof entry.signal.callId === 'string' ? entry.signal.callId : '';
            return signalCall !== '' ? signalCall : undefined;
        }
        function trajectoryRowCallId(row) {
            try {
                const raw = row && typeof row.getAttribute === 'function' ? row.getAttribute('data-trajectory-row-key') : '';
                if (typeof raw !== 'string' || raw === '')
                    return undefined;
                let key = raw;
                try {
                    key = decodeURIComponent(raw);
                }
                catch (error) { noteClientError('client', error); }
                const sep = '\u0000call\u0000';
                const at = key.indexOf(sep);
                if (at < 0)
                    return undefined;
                const rest = key.slice(at + sep.length);
                const cut = rest.indexOf('\u0000');
                const callId = cut < 0 ? rest : rest.slice(0, cut);
                return callId === '' ? undefined : callId;
            }
            catch {
                return undefined;
            }
        }
        function trajectoryRowClip(row) {
            try {
                if (!row || typeof row.closest !== 'function')
                    return null;
                const pane = row.closest('[class*="_tablePane"]');
                if (!pane)
                    return null;
                const paneRect = pane.getBoundingClientRect();
                if (paneRect.height <= 0)
                    return null;
                const table = row.closest('table');
                const head = table && typeof table.querySelector === 'function' ? table.querySelector('thead') : null;
                const headRect = head ? head.getBoundingClientRect() : null;
                let bottom = paneRect.bottom;
                const root = typeof row.closest === 'function' ? row.closest('[class*="_scrollBody"]') : null;
                let composer = null;
                try {
                    composer = root && typeof root.querySelector === 'function'
                        ? root.querySelector('[class*="_composerSeat"]')
                        : (typeof document !== 'undefined' ? document.querySelector('[class*="_composerSeat"]') : null);
                }
                catch {
                    composer = null;
                }
                if (composer !== null) {
                    const composerRect = composer.getBoundingClientRect();
                    if (composerRect.height > 0 && composerRect.top > paneRect.top) {
                        bottom = Math.min(bottom, composerRect.top);
                    }
                }
                return {
                    top: Math.max(paneRect.top, headRect ? headRect.bottom : paneRect.top),
                    bottom,
                };
            }
            catch {
                return null;
            }
        }
        function conversationStoreFor(sessionId) {
            if (typeof sessionId !== 'string' || sessionId === '')
                return undefined;
            try {
                const slots = safeSlots();
                const entries = slots?.entries?.('conversation.session') ?? [];
                const handle = entries.map((entry) => entry?.store).find((value) => value !== undefined);
                if (handle === undefined)
                    return undefined;
                const record = slots?._stores?.get?.(handle);
                const instances = record && record.instances;
                if (!(instances instanceof Map))
                    return undefined;
                const direct = instances.get(sessionId);
                if (direct !== undefined)
                    return direct;
                for (const [key, store] of instances) {
                    if (String(key) === sessionId || String(key).endsWith(sessionId))
                        return store;
                }
                if (instances.size === 1)
                    return [...instances.values()][0];
                return undefined;
            }
            catch {
                return undefined;
            }
        }
        function setConversationView(sessionId, view, focus) {
            const store = conversationStoreFor(sessionId);
            const actions = store && store.actions;
            if (!actions)
                return false;
            try {
                if (typeof actions.openView === 'function') {
                    actions.openView(view, focus);
                    return true;
                }
                if (typeof actions.setView === 'function') {
                    actions.setView(view);
                    return true;
                }
            }
            catch (error) { noteClientError('client', error); }
            return false;
        }
        async function jumpToTrajectory(sessionId, focus) {
            if (typeof sessionId !== 'string' || sessionId === '')
                return { opened: false, focused: false };
            openSessionById(sessionId);
            for (let attempt = 0; attempt < 40; attempt += 1) {
                const store = conversationStoreFor(sessionId);
                const actions = store && store.actions;
                if (actions) {
                    try {
                        if (focus !== undefined && typeof actions.openView === 'function') {
                            actions.openView('trajectory', focus);
                            return { opened: true, focused: true };
                        }
                        if (typeof actions.setView === 'function') {
                            actions.setView('trajectory');
                            return { opened: true, focused: false };
                        }
                    }
                    catch (error) { noteClientError('client', error); }
                }
                await new Promise((resolve) => setTimeout(resolve, 75));
            }
            return { opened: false, focused: false };
        }
        async function resolveAuditFocus(entry) {
            const direct = auditEntryCallId(entry);
            if (direct !== undefined)
                return direct;
            if (!entry || typeof entry.sessionId !== 'string' || entry.sessionId === '')
                return undefined;
            if (typeof entry.turn !== 'number' && typeof entry.step !== 'number')
                return undefined;
            try {
                const params = new URLSearchParams({ session: entry.sessionId });
                if (typeof entry.turn === 'number')
                    params.set('turn', String(entry.turn));
                if (typeof entry.step === 'number')
                    params.set('step', String(entry.step));
                const value = await api(`anchor?${params.toString()}`);
                return value && typeof value.callId === 'string' && value.callId !== '' ? value.callId : undefined;
            }
            catch {
                return undefined;
            }
        }
        async function jumpAuditEntryToTrajectory(entry) {
            if (!entry || typeof entry.sessionId !== 'string' || entry.sessionId === '') {
                return { opened: false, focused: false, reason: 'no_session' };
            }
            const focus = await resolveAuditFocus(entry);
            const result = await jumpToTrajectory(entry.sessionId, focus);
            return { ...result, reason: focus === undefined ? 'no_anchor' : 'focused' };
        }
        function requestAuditFocus(target) {
            pendingAuditFocus = target && typeof target === 'object' ? { ...target, at: Date.now() } : null;
            try {
                if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                    window.dispatchEvent(new CustomEvent(AUDIT_FOCUS_EVENT, { detail: pendingAuditFocus }));
                }
            }
            catch (error) { noteClientError('client', error); }
        }
        function takeAuditFocus(audience) {
            const target = pendingAuditFocus;
            if (!target)
                return null;
            if (audience && target.audience && target.audience !== audience)
                return null;
            pendingAuditFocus = null;
            return target;
        }
        function peekAuditFocus(audience) {
            const target = pendingAuditFocus;
            if (!target)
                return null;
            if (audience && target.audience && target.audience !== audience)
                return null;
            return target;
        }
        const RECORD_FOCUS_EVENT = 'dsh-memory:record-focus';
        let pendingRecordFocus = null;
        function requestRecordFocus(target) {
            pendingRecordFocus = target && typeof target === 'object' ? { ...target, at: Date.now() } : null;
            try {
                if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                    window.dispatchEvent(new CustomEvent(RECORD_FOCUS_EVENT, { detail: pendingRecordFocus }));
                }
            }
            catch (error) { noteClientError('client', error); }
        }
        function takeRecordFocus() {
            const target = pendingRecordFocus;
            if (!target)
                return null;
            pendingRecordFocus = null;
            return target;
        }
        function peekRecordFocus() {
            return pendingRecordFocus;
        }
        function openMemoryRecordPanel(id, scope, record) {
            if (typeof id !== 'string' || id === '')
                return 'none';
            requestRecordFocus({ id, scope: typeof scope === 'string' ? scope : '', record: record || null });
            try {
                const main = safeSlots()?.entries?.('main') ?? [];
                if (main.some((entry) => entry?.options?.key === 'memory')) {
                    try {
                        clientCtx?.get?.('layout')?.selectPanel?.('memory');
                    }
                    catch (error) { noteClientError('client', error); }
                    return 'panel';
                }
            }
            catch (error) { noteClientError('client', error); }
            try {
                const settings = clientCtx?.get?.('settings');
                const openSection = settings?.store?.actions?.openSection ?? settings?.actions?.openSection ?? settings?.openSection;
                if (typeof openSection === 'function') {
                    openSection('memory');
                    return 'settings';
                }
            }
            catch (error) { noteClientError('client', error); }
            try {
                clientCtx?.get?.('layout')?.selectPanel?.('settings');
            }
            catch (error) { noteClientError('client', error); }
            return 'settings';
        }
        function openMemoryAuditPanel(target) {
            const sessionId = target && typeof target.sessionId === 'string' ? target.sessionId : undefined;
            try {
                const main = safeSlots()?.entries?.('main') ?? [];
                if (main.some((entry) => entry?.options?.key === 'memory')) {
                    requestAuditFocus({ ...target, audience: 'panel' });
                    try {
                        clientCtx?.get?.('layout')?.selectPanel?.('memory');
                    }
                    catch (error) { noteClientError('client', error); }
                    return 'panel';
                }
            }
            catch (error) { noteClientError('client', error); }
            try {
                const views = safeSlots()?.entries?.('conversation.view') ?? [];
                const hasView = views.some((entry) => entry?.options?.id === 'memory');
                if (hasView && sessionId !== undefined && conversationStoreFor(sessionId) !== undefined) {
                    requestAuditFocus({ ...target, audience: 'view' });
                    if (setConversationView(sessionId, 'memory'))
                        return 'view';
                }
            }
            catch (error) { noteClientError('client', error); }
            requestAuditFocus({ ...target, audience: 'panel' });
            try {
                clientCtx?.get?.('layout')?.selectPanel?.('settings');
            }
            catch (error) { noteClientError('client', error); }
            return 'settings';
        }
        const AUDIT_CHANNEL_META = {
            digest: '摘要', recall: '召回', rules: '规则', rules_delta: '规则增量',
            policy: '策略', nudge: '提醒', signal: '信号', lifecycle: '生命周期', extract: '自动抽取', tune: 'AI 调参', replay: '回放巩固', induction: '归纳',
        };
        const AUDIT_OUTCOME_META = {
            success: { label: '成功', tone: 'ok' },
            failed: { label: '失败', tone: 'bad' },
            skipped: { label: '跳过', tone: 'mute' },
            partial: { label: '部分', tone: 'warn' },
            unknown: { label: '未知', tone: 'mute' },
        };
        const AUDIT_DELIVERY_META = {
            appended: { label: '已投递', tone: 'ok' },
            suppressed: { label: '被抑制', tone: 'warn' },
            rejected: { label: '被拒绝', tone: 'bad' },
            not_attempted: { label: '未尝试', tone: 'mute' },
            unknown: { label: '未确认', tone: 'mute' },
        };
        function readAuditSession() {
            try {
                return window.localStorage.getItem('dsh-memory:audit-session') || '';
            }
            catch {
                return '';
            }
        }
        function writeAuditSession(value) {
            try {
                if (value)
                    window.localStorage.setItem('dsh-memory:audit-session', value);
                else
                    window.localStorage.removeItem('dsh-memory:audit-session');
            }
            catch (error) { noteClientError('client', error); }
        }
        function auditChannelLabel(channel) {
            return AUDIT_CHANNEL_META[channel] || String(channel || '未知');
        }
        function auditOutcomeMeta(outcome) {
            return AUDIT_OUTCOME_META[outcome] || { label: String(outcome || '未知'), tone: 'mute' };
        }
        function auditDeliveryMeta(entry) {
            const delivery = entry && entry.delivery;
            if (!delivery || !delivery.status)
                return { label: '未记录', tone: 'mute', detail: '' };
            let meta = AUDIT_DELIVERY_META[delivery.status] || { label: String(delivery.status), tone: 'mute' };
            if (delivery.status === 'unknown' && entry.reasonCode === 'prepared') {
                meta = { label: '已准备（投递未确认）', tone: 'warn' };
            }
            const reason = delivery.suppressedBy ? `（${delivery.suppressedBy}）` : '';
            return { ...meta, detail: reason };
        }
        function auditPill(text, tone, title) {
            return h('span', { className: `audit-pill ${tone || 'mute'}`, ...(title ? { title } : {}) }, text);
        }
        function auditBudgetOf(entry) {
            const budgets = entry && entry.budgets ? entry.budgets : null;
            if (!budgets)
                return null;
            const name = Object.keys(budgets)[0];
            return name ? { name, ...budgets[name] } : null;
        }
        function auditSummaryLine(entry) {
            if (!entry)
                return '';
            if (entry.kind === 'delivery') {
                const meta = auditDeliveryMeta(entry);
                return `${meta.label}${meta.detail}${entry.delivery && entry.delivery.textChars ? ` · ${entry.delivery.textChars} 字符` : ''}`;
            }
            if (entry.kind === 'signal') {
                if (entry.stage === 'tool_call')
                    return `记忆工具调用${entry.signal && entry.signal.tool ? ` · ${entry.signal.tool}` : ''}`;
                const stage = entry.stage === 'signal_consumed' ? '信号已消费' : entry.stage === 'signal_dropped' ? '信号被丢弃' : '信号已排队';
                return `${stage}${entry.signal && entry.signal.reason ? ` · ${entry.signal.reason}` : ''}`;
            }
            if (entry.error)
                return `失败：${entry.error.code}（${entry.error.stage}）`;
            if (entry.reasonCode === 'no_candidates')
                return '没有候选';
            if (entry.reasonCode === 'all_omitted')
                return '候选全部被省略';
            if (entry.reasonCode === 'deduped')
                return '全部命中已注入去重';
            if (entry.reasonCode === 'retrieval_failed')
                return '检索失败';
            if (entry.selected && entry.selected.count > 0)
                return `选中 ${entry.selected.count} 条`;
            return entry.reasonCode || '—';
        }
        async function copyAuditText(text, setNotice) {
            try {
                if (navigator?.clipboard?.writeText) {
                    await navigator.clipboard.writeText(text);
                    setNotice('已复制');
                    setTimeout(() => setNotice(''), 2200);
                    return;
                }
            }
            catch (error) { noteClientError('client', error); }
            setNotice('复制失败：浏览器不允许访问剪贴板');
        }
        const AUDIT_RANGE_META = [
            { value: '', label: '全部时间', ms: null },
            { value: '15m', label: '近 15 分钟', ms: 15 * 60000 },
            { value: '1h', label: '近 1 小时', ms: 60 * 60000 },
            { value: '24h', label: '近 24 小时', ms: 24 * 60 * 60000 },
            { value: '7d', label: '近 7 天', ms: 7 * 24 * 60 * 60000 },
            { value: '30d', label: '近 30 天', ms: 30 * 24 * 60 * 60000 },
            { value: 'custom', label: '自定义日期…', ms: null },
        ];
        const AUDIT_OMIT_LABEL = {
            top_k: '条数上限', budget: '预算', superseded: '已退役', expired: '已过期',
            tag_mismatch: '标签不匹配', dedup: '去重', excluded: '被排除', skipped: '跳过', conflict: '冲突（保留更重要/更新的一条）',
        };
        function AuditTab({ scopes, records = [], openRecord, openSession, sessionInfo, audience = 'panel', lockSession, openTrajectory, }) {
            const [entries, setEntries] = React.useState([]);
            const [stats, setStats] = React.useState(null);
            const [total, setTotal] = React.useState(0);
            const [nextCursor, setNextCursor] = React.useState(null);
            const [cursorStack, setCursorStack] = React.useState([]);
            const [cursor, setCursor] = React.useState('');
            const [loading, setLoading] = React.useState(true);
            const [error, setError] = React.useState('');
            const [copyNotice, setCopyNotice] = React.useState('');
            const [exportNotice, setExportNotice] = React.useState('');
            const [focusNotice, setFocusNotice] = React.useState('');
            const [focusBusy, setFocusBusy] = React.useState(false);
            const [autoRefresh, setAutoRefresh] = React.useState(true);
            const [refreshMs, setRefreshMs] = React.useState(500);
            const loadingRef = React.useRef(false);
            const [session, setSession] = React.useState(lockSession || readAuditSession());
            const [channel, setChannel] = React.useState('');
            const [outcome, setOutcome] = React.useState('');
            const [trigger, setTrigger] = React.useState('');
            const [search, setSearch] = React.useState('');
            const [problem, setProblem] = React.useState(false);
            const [range, setRange] = React.useState('');
            const [since, setSince] = React.useState('');
            const [until, setUntil] = React.useState('');
            const [selectedId, setSelectedId] = React.useState(null);
            const [reloadTick, setReloadTick] = React.useState(0);
            const [tip, setTip] = React.useState(null);
            const [recordCache, setRecordCache] = React.useState({});
            const tipTimer = React.useRef(null);
            const hideTimer = React.useRef(null);
            const effectiveSession = lockSession || session;
            function queryParams(cursorValue) {
                const params = new URLSearchParams();
                if (effectiveSession)
                    params.set('session', effectiveSession);
                if (channel)
                    params.set('channel', channel);
                if (outcome)
                    params.set('outcome', outcome);
                if (trigger.trim())
                    params.set('trigger', trigger.trim());
                const needle = search.trim();
                if (needle) {
                    if (needle.startsWith('trace:'))
                        params.set('trace', needle.slice(6).trim());
                    else if (needle.startsWith('op:'))
                        params.set('operation', needle.slice(3).trim());
                    else
                        params.set('memory', needle);
                }
                if (problem)
                    params.set('problem', '1');
                const rangeMeta = AUDIT_RANGE_META.find((item) => item.value === range);
                if (rangeMeta && rangeMeta.ms !== null)
                    params.set('since', String(Date.now() - rangeMeta.ms));
                if (range === 'custom') {
                    if (since)
                        params.set('since', String(new Date(`${since}T00:00:00`).getTime()));
                    if (until)
                        params.set('until', String(new Date(`${until}T23:59:59.999`).getTime()));
                }
                if (cursorValue)
                    params.set('cursor', cursorValue);
                params.set('limit', '50');
                return params;
            }
            async function load(cursorValue, stack, options = {}) {
                const silent = options.silent === true;
                if (silent && loadingRef.current)
                    return;
                loadingRef.current = true;
                if (!silent) {
                    setLoading(true);
                    setError('');
                }
                try {
                    const value = await api(`audit?${queryParams(cursorValue)}`);
                    const list = Array.isArray(value.entries) ? value.entries : [];
                    setEntries(list);
                    setStats(value.stats || null);
                    setTotal(typeof value.total === 'number' ? value.total : list.length);
                    setNextCursor(typeof value.nextCursor === 'string' ? value.nextCursor : null);
                    setCursor(cursorValue || '');
                    if (stack !== undefined)
                        setCursorStack(stack);
                    if (selectedId !== null && !list.some((entry) => entry.id === selectedId)) {
                        setSelectedId(null);
                        setCopyNotice('');
                    }
                    if (silent)
                        setError('');
                }
                catch (e) {
                    setError(String(e.message || e));
                    if (!silent)
                        setEntries([]);
                }
                loadingRef.current = false;
                if (!silent)
                    setLoading(false);
            }
            React.useEffect(() => { load('', []); }, [reloadTick]);
            React.useEffect(() => {
                const applyFocus = () => {
                    const target = takeAuditFocus(audience);
                    if (!target)
                        return;
                    if (!lockSession && typeof target.sessionId === 'string' && target.sessionId !== '') {
                        setSession(target.sessionId);
                        writeAuditSession(target.sessionId);
                    }
                    if (typeof target.callId === 'string' && target.callId !== '') {
                        setSearch(`op:${target.callId}`);
                        setFocusNotice(`已定位到轨迹调用 ${target.callId.slice(0, 12)}`);
                    }
                    else if (!lockSession) {
                        setSearch('');
                    }
                    if (typeof target.entryId === 'string' && target.entryId !== '')
                        setSelectedId(target.entryId);
                    setReloadTick((n) => n + 1);
                };
                applyFocus();
                const onFocus = () => applyFocus();
                try {
                    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function')
                        window.addEventListener(AUDIT_FOCUS_EVENT, onFocus);
                }
                catch (error) { noteClientError('client', error); }
                return () => {
                    try {
                        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function')
                            window.removeEventListener(AUDIT_FOCUS_EVENT, onFocus);
                    }
                    catch (error) { noteClientError('client', error); }
                };
            }, [audience, lockSession]);
            React.useEffect(() => {
                if (!autoRefresh)
                    return undefined;
                const timer = setInterval(() => {
                    if (typeof document !== 'undefined' && document.hidden)
                        return;
                    load(cursor, cursorStack, { silent: true });
                }, refreshMs);
                return () => clearInterval(timer);
            }, [autoRefresh, refreshMs, cursor, cursorStack, effectiveSession, channel, outcome, trigger, search, problem, range, since, until]);
            const resetAndReload = () => { setCursor(''); setCursorStack([]); setReloadTick((n) => n + 1); };
            const selected = selectedId === null ? null : entries.find((entry) => entry.id === selectedId) || null;
            const recordMap = {};
            for (const rec of records)
                if (rec && rec.id)
                    recordMap[rec.id] = rec;
            for (const [id, rec] of Object.entries(recordCache))
                if (!recordMap[id])
                    recordMap[id] = rec;
            const findRecord = (id) => {
                if (recordMap[id])
                    return recordMap[id];
                return records.find((rec) => rec && rec.id && rec.id.startsWith(id)) || recordCache[id];
            };
            const fetchRecord = async (id) => {
                const known = findRecord(id);
                if (known)
                    return known;
                try {
                    const value = await api(`records?id=${encodeURIComponent(id)}`);
                    const rec = Array.isArray(value.records) ? value.records[0] : undefined;
                    if (rec !== undefined)
                        setRecordCache((prev) => ({ ...prev, [rec.id]: rec, [id]: rec }));
                    return rec;
                }
                catch {
                    return undefined;
                }
            };
            const clearTipTimers = () => {
                if (tipTimer.current !== null) {
                    clearTimeout(tipTimer.current);
                    tipTimer.current = null;
                }
                if (hideTimer.current !== null) {
                    clearTimeout(hideTimer.current);
                    hideTimer.current = null;
                }
            };
            React.useEffect(() => () => clearTipTimers(), []);
            const positionForAnchor = (element) => {
                const width = typeof window !== 'undefined' ? window.innerWidth : 1200;
                const height = typeof window !== 'undefined' ? window.innerHeight : 800;
                const rect = element && typeof element.getBoundingClientRect === 'function' ? element.getBoundingClientRect() : null;
                if (rect === null)
                    return { x: 12, y: 12 };
                const tipWidth = Math.min(380, width - 24);
                const tipHeight = 240;
                const x = Math.max(12, Math.min(rect.left, width - tipWidth - 12));
                let y = rect.bottom + 8;
                if (y + tipHeight > height - 12)
                    y = Math.max(12, rect.top - tipHeight - 8);
                return { x, y };
            };
            const scheduleTip = (build, element) => {
                clearTipTimers();
                if (tip !== null && tip.id !== build().id)
                    setTip(null);
                tipTimer.current = setTimeout(() => {
                    tipTimer.current = null;
                    setTip({ ...build(), ...positionForAnchor(element) });
                }, 350);
            };
            const cancelHideTip = () => {
                if (hideTimer.current !== null) {
                    clearTimeout(hideTimer.current);
                    hideTimer.current = null;
                }
            };
            const scheduleHideTip = () => {
                if (tipTimer.current !== null) {
                    clearTimeout(tipTimer.current);
                    tipTimer.current = null;
                }
                cancelHideTip();
                hideTimer.current = setTimeout(() => { hideTimer.current = null; setTip(null); }, 220);
            };
            const hideTip = () => { clearTipTimers(); setTip(null); };
            const showMemoryTip = (id, element) => {
                const known = findRecord(id);
                const box = { record: known };
                scheduleTip(() => ({ type: 'memory', id, record: box.record, loading: box.record === undefined }), element);
                if (known === undefined) {
                    fetchRecord(id).then((record) => {
                        if (record === undefined)
                            return;
                        box.record = record;
                        setTip((prev) => prev !== null && prev.id === id ? { ...prev, record, loading: false } : prev);
                    });
                }
            };
            const showSessionTip = (id, element) => {
                const summary = typeof sessionInfo === 'function' ? (() => { try {
                    return sessionInfo(id);
                }
                catch {
                    return undefined;
                } })() : undefined;
                scheduleTip(() => ({ type: 'session', id, summary }), element);
            };
            const openMemoryId = async (id) => {
                const record = findRecord(id) || await fetchRecord(id);
                hideTip();
                if (typeof openRecord === 'function')
                    openRecord(record?.id ?? id, record?.scope, record);
            };
            const openSessionId = (id) => {
                hideTip();
                if (typeof openSession === 'function')
                    openSession(id);
            };
            const idChip = (id, tone = '', title = undefined) => h('button', {
                key: `${tone}:${id}`,
                className: 'audit-id' + (tone ? ` ${tone}` : ''),
                'aria-label': title || id,
                onMouseEnter: (event) => showMemoryTip(id, event.currentTarget),
                onMouseLeave: scheduleHideTip,
                onClick: () => openMemoryId(id),
            }, id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id);
            const prepared = entries.filter((entry) => entry.delivery && entry.delivery.status === 'unknown' && entry.reasonCode === 'prepared').length;
            const suppressed = entries.filter((entry) => entry.delivery && (entry.delivery.status === 'suppressed' || entry.delivery.status === 'not_attempted')).length;
            const failed = entries.filter((entry) => entry.outcome === 'failed').length;
            const persistence = stats && stats.persistence ? stats.persistence : 'memory';
            const capacity = stats && typeof stats.capacity === 'number' ? stats.capacity : null;
            const dropped = stats && typeof stats.dropped === 'number' ? stats.dropped : 0;
            const writeErrors = stats && typeof stats.writeErrors === 'number' ? stats.writeErrors : 0;
            const sessionOptions = [{ value: '', label: '全部会话（显式）' }]
                .concat((scopes || []).filter((scope) => scope.scope?.startsWith('session:')).map((scope) => ({
                value: scope.scope.slice('session:'.length),
                label: scope.label || scopeDisplayName(scope.scope),
            })));
            if (effectiveSession && !sessionOptions.some((item) => item.value === effectiveSession)) {
                sessionOptions.push({ value: effectiveSession, label: scopeDisplayName(`session:${effectiveSession}`) });
            }
            const channelOptions = [{ value: '', label: '全部通道' }].concat(Object.keys(AUDIT_CHANNEL_META).map((key) => ({ value: key, label: AUDIT_CHANNEL_META[key] })));
            const outcomeOptions = [{ value: '', label: '全部结果' }].concat(Object.keys(AUDIT_OUTCOME_META).map((key) => ({ value: key, label: AUDIT_OUTCOME_META[key].label })));
            const rangeOptions = AUDIT_RANGE_META.map((item) => ({ value: item.value, label: item.label }));
            const refreshOptions = [500, 1000, 2000, 5000, 10000].map((ms) => ({ value: String(ms), label: `${ms / 1000} 秒` }));
            const exportAudit = async (format) => {
                setExportNotice('');
                try {
                    const res = await fetch(`${API}/audit/export?${queryParams('')}&format=${format}`);
                    if (!res.ok)
                        throw new Error(`HTTP ${res.status}`);
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `dsh-memory-audit.${format}`;
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    setExportNotice(`已导出当前筛选（${format.toUpperCase()}）。`);
                    setTimeout(() => setExportNotice(''), 2200);
                }
                catch (e) {
                    setExportNotice(`导出失败：${String(e.message || e)}`);
                }
            };
            const banner = [];
            if (persistence === 'memory') {
                banner.push(h('div', { className: 'audit-banner', key: 'mem' }, `内存模式：重启后记录不会保留${capacity === null ? '' : `；当前容量 ${capacity} 条`}${dropped > 0 ? `，已有 ${dropped} 条被容量策略丢弃` : ''}。`));
            }
            else if (persistence === 'degraded') {
                banner.push(h('div', { className: 'audit-banner bad', key: 'deg' }, '审计存储处于降级状态：部分记录可能缺失。'));
            }
            if (writeErrors > 0) {
                banner.push(h('div', { className: 'audit-banner bad', key: 'err' }, `审计写入失败 ${writeErrors} 次；面板数据可能不完整。`));
            }
            const filterActive = Boolean(effectiveSession || channel || outcome || trigger || search || problem || range);
            const toolbar = h('div', { className: 'audit-toolbar' }, h('div', { className: 'audit-filter-row' }, lockSession
                ? h('span', { className: 'audit-pill mute', title: lockSession }, scopeDisplayName(`session:${lockSession}`))
                : h(Dropdown, {
                    items: sessionOptions, value: session, disabled: loading,
                    onChange: (next) => { setSession(next); writeAuditSession(next); resetAndReload(); },
                }), h(Dropdown, {
                items: channelOptions, value: channel, disabled: loading,
                onChange: (next) => { setChannel(next); resetAndReload(); },
            }), h(Dropdown, {
                items: outcomeOptions, value: outcome, disabled: loading,
                onChange: (next) => { setOutcome(next); resetAndReload(); },
            }), h(Dropdown, {
                items: rangeOptions, value: range, disabled: loading,
                onChange: (next) => { setRange(next); resetAndReload(); },
            }), h('input', {
                type: 'search', className: 'audit-search', placeholder: '搜索 memory / trace: / op:', value: search,
                'aria-label': '按 memory / trace / operation ID 搜索',
                onChange: (e) => setSearch(e.target.value),
                onKeyDown: (e) => { if (e.key === 'Enter')
                    resetAndReload(); },
            }), h('span', { className: 'audit-switch' }, h(Switch, { checked: problem, disabled: loading, label: '仅看问题', onChange: (next) => { setProblem(next); resetAndReload(); } }), '仅看问题'), h('span', { className: 'spacer' }), h('button', { disabled: loading, onClick: () => setReloadTick((n) => n + 1) }, loading ? '刷新中…' : '刷新')), h('div', { className: 'audit-filter-row audit-filter-sub' }, h('span', { className: 'audit-switch' }, h(Switch, { checked: autoRefresh, disabled: loading, label: '自动刷新', onChange: (next) => setAutoRefresh(next) }), '自动刷新'), h(Dropdown, {
                items: refreshOptions, value: String(refreshMs), disabled: loading || !autoRefresh,
                onChange: (next) => setRefreshMs(Number(next)),
            }), h('input', {
                type: 'text', className: 'audit-trigger', placeholder: '触发源', value: trigger,
                'aria-label': '按触发源筛选',
                onChange: (e) => setTrigger(e.target.value),
                onKeyDown: (e) => { if (e.key === 'Enter')
                    resetAndReload(); },
            }), range === 'custom'
                ? h('input', {
                    type: 'text', className: 'audit-date', placeholder: '开始 YYYY-MM-DD', value: since,
                    'aria-label': '自定义开始日期', inputMode: 'numeric',
                    onChange: (e) => setSince(e.target.value),
                    onKeyDown: (e) => { if (e.key === 'Enter')
                        resetAndReload(); },
                })
                : null, range === 'custom' ? h('span', { className: 'audit-range-sep' }, '→') : null, range === 'custom'
                ? h('input', {
                    type: 'text', className: 'audit-date', placeholder: '结束 YYYY-MM-DD', value: until,
                    'aria-label': '自定义结束日期', inputMode: 'numeric',
                    onChange: (e) => setUntil(e.target.value),
                    onKeyDown: (e) => { if (e.key === 'Enter')
                        resetAndReload(); },
                })
                : null, filterActive
                ? h('button', { className: 'linkbtn', onClick: () => {
                        setSession(lockSession || '');
                        if (!lockSession)
                            writeAuditSession('');
                        setChannel('');
                        setOutcome('');
                        setTrigger('');
                        setSearch('');
                        setProblem(false);
                        setRange('');
                        setSince('');
                        setUntil('');
                        resetAndReload();
                    } }, '清空筛选')
                : null, h('span', { className: 'spacer' }), h('button', { disabled: loading, onClick: () => exportAudit('jsonl') }, '导出 JSONL'), h('button', { disabled: loading, onClick: () => exportAudit('json') }, '导出 JSON'), exportNotice ? h('span', { className: 'audit-inline-note' }, exportNotice) : null));
            const row = (entry) => {
                const delivery = auditDeliveryMeta(entry);
                const outcomeMeta = auditOutcomeMeta(entry.outcome);
                const budget = auditBudgetOf(entry);
                const picked = entry.selected ? entry.selected.count : 0;
                const omitted = Array.isArray(entry.omitted) ? entry.omitted.length : 0;
                const candidates = typeof entry.candidates === 'number' ? entry.candidates : '—';
                return h('button', {
                    key: entry.id,
                    className: 'audit-row' + (entry.id === selectedId ? ' on' : ''),
                    onClick: () => { setSelectedId(entry.id); setCopyNotice(''); },
                }, h('span', { className: 'm t col-time', title: fmtTime(entry.at) }, shortTime(entry.at)), h('span', { className: 'm col-channel' }, h('b', { className: 'ch' }, auditChannelLabel(entry.channel)), h('span', { className: 'trig' }, ` · ${entry.kind || 'event'}`)), h('span', { className: 'm trig col-trigger', title: `${entry.trigger || ''} ${entry.phase || ''}` }, `${entry.trigger || '—'}${entry.phase ? ` / ${entry.phase}` : ''}`), h('span', { className: 'm nums col-nums' }, `${candidates} / ${picked} / ${omitted}`), h('span', { className: 'm col-budget' }, budget
                    ? h('span', { className: 'audit-budget-compact' }, h('span', { className: 'bar' }, h('i', { className: budget.over ? 'over' : '', style: { width: `${budget.budget > 0 ? Math.min(100, Math.round((budget.used / budget.budget) * 100)) : 100}%` } })), h('span', { className: 'num' }, `${budget.used}/${budget.budget}`))
                    : h('span', { className: 'muted' }, '—')), h('span', { className: 'm del col-delivery' }, auditPill(delivery.label + delivery.detail, delivery.tone, delivery.detail || undefined)), h('span', { className: 'm col-outcome' }, auditPill(outcomeMeta.label, outcomeMeta.tone)));
            };
            const detail = selected ? (() => {
                const delivery = auditDeliveryMeta(selected);
                const budgetRows = Object.entries(selected.budgets || {}).map(([name, budget]) => {
                    const pct = budget.budget > 0 ? Math.min(100, Math.round((budget.used / budget.budget) * 100)) : 100;
                    return h('div', { className: 'audit-budget', key: name }, h('span', null, name), h('span', { className: 'bar' }, h('i', { className: budget.over ? 'over' : '', style: { width: `${pct}%` } })), h('span', { className: 'num' }, `${budget.used}/${budget.budget}${budget.over ? ' 超' : ''}`));
                });
                const selectedIds = selected.selected ? selected.selected.contentIds : (selected.contentIds || []);
                const hintIds = selected.selected ? selected.selected.hintIds : (selected.hintIds || []);
                const newlyAddedIds = selected.selected && Array.isArray(selected.selected.newlyAddedIds) ? selected.selected.newlyAddedIds : [];
                const omitted = Array.isArray(selected.omitted) ? selected.omitted : [];
                const dedupIds = selected.dedup && Array.isArray(selected.dedup.ids) ? selected.dedup.ids : [];
                const omitGroups = new Map();
                for (const item of omitted) {
                    const reason = item.reason || 'other';
                    if (!omitGroups.has(reason))
                        omitGroups.set(reason, []);
                    omitGroups.get(reason).push(item);
                }
                const sameIdSet = (a, b) => a.length === b.length && a.every((id) => b.includes(id));
                const idGroup = (label, ids, tone, empty = '无', titleOf = undefined) => h('div', { className: 'audit-id-group' }, h('div', { className: 'audit-id-group-title' }, h('span', null, label), h('b', null, String(ids.length))), ids.length > 0
                    ? h('div', { className: 'audit-flat' }, ids.map((id) => idChip(id, tone, titleOf ? titleOf(id) : undefined)))
                    : h('span', { className: 'audit-id-sub' }, empty));
                const kv = (label, value) => (value === undefined || value === null || value === '')
                    ? null
                    : [h('span', { className: 'k', key: `k-${label}` }, label), h('span', { className: 'v', key: `v-${label}` }, String(value))];
                const sessionNode = selected.sessionId
                    ? [h('span', { className: 'k', key: 'k-session' }, '会话'),
                        h('span', { className: 'v', key: 'v-session' }, h('button', {
                            className: 'audit-id',
                            'aria-label': selected.sessionId,
                            onMouseEnter: (event) => showSessionTip(selected.sessionId, event.currentTarget),
                            onMouseLeave: scheduleHideTip,
                            onClick: () => openSessionId(selected.sessionId),
                        }, selected.sessionId))]
                    : null;
                const directCall = auditEntryCallId(selected);
                const hasStep = typeof selected.turn === 'number' || typeof selected.step === 'number';
                const jumpTarget = directCall !== undefined
                    ? `callId ${directCall}`
                    : hasStep ? `第 ${selected.turn ?? '?'} 轮 / 第 ${selected.step ?? '?'} 步（按步查找）` : undefined;
                const onJump = async () => {
                    if (!selected.sessionId)
                        return;
                    setFocusBusy(true);
                    setFocusNotice('');
                    try {
                        const focus = await resolveAuditFocus(selected);
                        if (typeof openTrajectory === 'function') {
                            const result = await openTrajectory(focus, selected);
                            if (result && result.focused === true)
                                setFocusNotice('已定位到轨迹');
                            else if (result && result.opened === true)
                                setFocusNotice('已切到轨迹页（未找到精确锚点）');
                            else if (result === undefined)
                                setFocusNotice(focus === undefined ? '已切到轨迹页（这条没有精确锚点）' : '已定位到轨迹');
                            else
                                setFocusNotice('定位失败');
                            return;
                        }
                        const result = await jumpAuditEntryToTrajectory(selected);
                        setFocusNotice(result.focused ? '已定位到轨迹' : result.opened ? '已切到轨迹页（未找到精确锚点）' : '打开轨迹失败');
                    }
                    catch {
                        setFocusNotice('定位失败');
                    }
                    finally {
                        setFocusBusy(false);
                    }
                };
                const json = JSON.stringify(selected, null, 2);
                return h('div', { className: 'audit-detail' }, h('div', { className: 'audit-detail-head' }, h('b', null, auditSummaryLine(selected)), h('span', { className: 'spacer' }), selected.sessionId
                    ? h('button', {
                        className: 'audit-jump',
                        disabled: focusBusy,
                        title: jumpTarget === undefined ? '切到该会话的轨迹页（本条没有 callId/turn/step 锚点）' : `在轨迹中定位：${jumpTarget}`,
                        onClick: onJump,
                    }, focusBusy ? '定位中…' : '在轨迹中定位')
                    : null, h('button', { className: 'linkbtn', onClick: () => copyAuditText(selected.id, setCopyNotice) }, '复制 ID'), copyNotice ? h('span', { className: 'audit-inline-note' }, copyNotice) : null, h('button', { className: 'audit-close', title: '关闭', onClick: () => { setSelectedId(null); setCopyNotice(''); } }, '×')), focusNotice ? h('div', { className: 'audit-jump-note' }, focusNotice) : null, h('div', { className: 'audit-kv' }, kv('事件', selected.id), kv('序号', selected.seq), kv('时间', fmtTime(selected.at)), kv('schema', selected.schemaVersion || '旧版'), sessionNode, kv('step', selected.step), kv('轨迹锚点', jumpTarget), kv('通道', `${auditChannelLabel(selected.channel)} / ${selected.kind}`), kv('阶段', selected.stage), kv('触发', selected.trigger), kv('phase', selected.phase), kv('原因', selected.reasonCode), kv('作用域', (selected.scopes || []).join(' → '))), selected.query ? h('div', { className: 'audit-sec' }, h('div', { className: 'audit-sec-title' }, '查询（已脱敏）'), h('div', null, selected.query.text || '（文本已脱敏/为空）'), h('div', { className: 'muted' }, `${selected.query.chars} 字符${selected.query.redacted ? ' · 命中凭据脱敏' : ''}${selected.query.hash ? ` · ${selected.query.hash}` : ''}`)) : null, selected.filter ? h('div', { className: 'audit-sec' }, h('div', { className: 'audit-sec-title' }, '检索与过滤'), h('div', { className: 'audit-kv' }, kv('原始命中', selected.filter.rawHits), kv('标签过滤', selected.filter.tagFiltered), kv('退役排除', selected.filter.supersededExcluded), kv('最终候选', selected.filter.candidates), kv('图增强多跳', selected.graph && selected.graph.expanded !== undefined ? selected.graph.expanded : undefined))) : null, h('div', { className: 'audit-sec' }, h('div', { className: 'audit-sec-title' }, '选择与省略'), h('div', { className: 'audit-kv' }, kv('候选', selected.candidates), kv('选中', selectedIds.length), kv('新增', selected.selected && selected.selected.newlyAddedIds ? selected.selected.newlyAddedIds.length : '—'), kv('hint', hintIds.length), kv('省略', omitted.length), kv('去重跳过', selected.dedup ? selected.dedup.skipped : '—')), idGroup(selected.channel === 'rules' ? '选中规则' : '选中正文', selectedIds, '', '没有选中 ID'), (() => {
                    const graphIds = selected.graph && Array.isArray(selected.graph.ids) ? selected.graph.ids : [];
                    return graphIds.length > 0 ? idGroup('图增强联想（补召回）', graphIds, '', '无') : null;
                })(), h('div', { className: 'audit-id-sub' }, '候选中的可枚举 ID = 选中 + 省略；标签过滤 / 退役排除只在上方计数里。'), newlyAddedIds.length > 0 && !sameIdSet(newlyAddedIds, selectedIds)
                    ? idGroup('本次新增到消息', newlyAddedIds, '', '无')
                    : null, hintIds.length > 0 ? idGroup('标签索引（只给 ID，未注入正文）', hintIds, '', '无') : null, ...Array.from(omitGroups.entries()).map(([reason, items]) => idGroup(`省略 · ${AUDIT_OMIT_LABEL[reason] || reason}`, items.map((item) => item.id), 'omit', '无', (id) => {
                    const item = items.find((entry) => entry.id === id);
                    return `${id}${item && item.tags && item.tags.length > 0 ? ` · ${item.tags.join(', ')}` : ''}`;
                })), dedupIds.length > 0 ? idGroup('去重跳过', dedupIds, 'dedup', '无') : null, selectedIds.length + hintIds.length + omitted.length + dedupIds.length === 0
                    ? h('div', { className: 'audit-id-sub' }, '这条事件没有可枚举的记忆 ID。')
                    : null), budgetRows.length > 0 ? h('div', { className: 'audit-sec' }, h('div', { className: 'audit-sec-title' }, '预算'), ...budgetRows) : null, selected.delivery ? h('div', { className: 'audit-sec' }, h('div', { className: 'audit-sec-title' }, '投递'), h('div', { className: 'audit-kv' }, kv('状态', delivery.label + delivery.detail), kv('appended', selected.delivery.appended === null ? '未知' : String(selected.delivery.appended)), kv('抑制原因', selected.delivery.suppressedBy), kv('字符数', selected.delivery.textChars), kv('内容 hash', selected.delivery.textHash))) : null, selected.error ? h('div', { className: 'audit-sec' }, h('div', { className: 'audit-sec-title' }, '失败'), h('div', null, `${selected.error.stage} / ${selected.error.code}`), h('div', { className: 'muted' }, '审计只保留稳定错误码，不包含堆栈或异常原文。')) : null, selected.signal ? h('div', { className: 'audit-sec' }, h('div', { className: 'audit-sec-title' }, '信号'), h('div', { className: 'audit-kv' }, kv('key', selected.signal.key), kv('reason', selected.signal.reason), kv('tool', selected.signal.tool), kv('tag', selected.signal.tag), kv('errorClass', selected.signal.errorClass), kv('source', selected.signal.source))) : null, h('details', { className: 'audit-sec' }, h('summary', { className: 'audit-sec-title' }, '原始结构化事件'), h('pre', { className: 'audit-json' }, json), h('div', { className: 'row' }, h('button', { className: 'linkbtn', onClick: () => copyAuditText(json, setCopyNotice) }, '复制 JSON'), copyNotice ? h('span', { className: 'audit-inline-note' }, copyNotice) : null)));
            })() : null;
            const listHeader = h('div', { className: 'audit-table-head' }, h('span', null, '时间'), h('span', null, '通道 / 事件'), h('span', null, '触发 / 阶段'), h('span', null, '候选 / 选中 / 省略'), h('span', null, '预算'), h('span', null, '投递'), h('span', null, '结果'));
            const listBody = loading
                ? h('div', { className: 'audit-empty' }, '加载审计事件…')
                : entries.length === 0
                    ? h('div', { className: 'audit-empty' }, error ? '加载失败。' : '当前筛选没有审计事件。', error ? null : h('div', { className: 'muted' }, '开始一轮任务后，这里会出现注入评估与投递记录。'), error ? h('div', { className: 'err' }, error) : null, error ? h('div', null, h('button', { onClick: () => setReloadTick((n) => n + 1) }, '重试')) : null)
                    : h('div', { className: 'audit-list' }, listHeader, entries.map(row));
            const listArea = h('div', { className: 'audit-list-wrap' }, listBody);
            const tipNode = tip === null ? null : (() => {
                if (tip.type === 'session') {
                    const summary = tip.summary || {};
                    const title = summary.title || summary.name || sessionShortId(tip.id);
                    return h('div', { className: 'audit-tip', style: { left: tip.x, top: tip.y }, onMouseEnter: cancelHideTip, onMouseLeave: hideTip, onClick: () => openSessionId(tip.id) }, h('div', { className: 'audit-tip-head' }, h('span', null, '会话'), h('span', { className: 'audit-tip-title' }, title)), h('div', { className: 'audit-tip-meta' }, auditPill(`${sessionShortId(tip.id)}…`, 'mute'), summary.running === true ? auditPill('运行中', 'ok') : null, summary.archived === true ? auditPill('已归档', 'warn') : null), summary.cwd ? h('div', { className: 'audit-tip-content' }, summary.cwd) : null, h('div', { className: 'audit-tip-content' }, `ID ${tip.id}`), summary.updatedAt ? h('div', { className: 'audit-tip-foot' }, `更新于 ${fmtTime(summary.updatedAt)}`) : null, h('div', { className: 'audit-tip-foot' }, '点击打开会话'));
                }
                const record = tip.record;
                return h('div', { className: 'audit-tip', style: { left: tip.x, top: tip.y }, onMouseEnter: cancelHideTip, onMouseLeave: hideTip, onClick: () => openMemoryId(tip.id) }, h('div', { className: 'audit-tip-head' }, h('span', null, '记忆'), h('span', { className: 'audit-tip-title' }, record ? record.id : tip.id)), record
                    ? h('div', null, h('div', { className: 'audit-tip-meta' }, auditPill(record.kind, 'mute'), auditPill(record.scope, 'mute'), auditPill(`重要度 ${Number(record.importance ?? 0).toFixed(2)}`, 'mute')), record.tags && record.tags.length > 0
                        ? h('div', { className: 'audit-flat' }, record.tags.map((tag) => h('span', { className: 'tag', key: tag }, tag)))
                        : null, h('div', { className: 'audit-tip-content' }, String(record.content || '')))
                    : h('div', { className: 'audit-tip-content' }, tip.loading ? '加载记录…' : '记录未找到（可能已删除或不在已加载作用域）'), h('div', { className: 'audit-tip-foot' }, '点击跳转到「记录」页并展开'));
            })();
            return h('div', { className: 'audit' }, ...banner, h('div', { className: 'audit-stats' }, h('div', { className: 'audit-stat' }, h('b', null, String(total)), h('span', null, '筛选内事件')), h('div', { className: 'audit-stat' }, h('b', null, String(prepared)), h('span', null, '本页已准备（投递未确认）')), h('div', { className: 'audit-stat' }, h('b', null, String(suppressed)), h('span', null, '本页被抑制/未尝试')), h('div', { className: 'audit-stat' }, h('b', null, String(failed)), h('span', null, '本页失败')), h('div', { className: 'audit-stat' }, h('b', null, dropped > 0 ? String(dropped) : '0'), h('span', null, capacity === null ? '已丢弃' : `已丢弃 / 容量 ${capacity}`))), toolbar, error && entries.length > 0 ? h('div', { className: 'err' }, error) : null, h('div', { className: 'audit-split' + (selected ? ' has-detail' : '') }, listArea, detail), h('div', { className: 'audit-pager' }, h('button', { disabled: loading || cursorStack.length === 0, onClick: () => {
                    const stack = cursorStack.slice();
                    const prev = stack.pop() || '';
                    setCursorStack(stack);
                    load(prev, stack);
                } }, '上一页'), h('span', null, `${total} 条${nextCursor ? '' : ' · 已到末页'}`), h('button', { disabled: loading || !nextCursor, onClick: () => {
                    const stack = cursorStack.concat(cursor || '');
                    setCursorStack(stack);
                    load(nextCursor, stack);
                } }, '下一页')), tipNode);
        }
        const PENDING_POLL_LIMIT = 300;
        const CAPABILITY_FEATURE_LABELS = {
            vectorSearch: '向量检索',
            dualProcess: '双过程快路径',
            graphExpansion: '图扩展',
            rerank: 'LLM 重排',
            extract: 'LLM 自动抽取',
            selfTune: 'LLM 自动调参',
            replay: 'LLM 回放巩固',
            induction: 'LLM 归纳',
        };
        const CAPABILITY_REASON_LABELS = {
            ok: '正常',
            'vector-disabled': '向量已关闭',
            'vector-unconfigured': '向量未配置',
            'vector-warming': '向量预热中',
            'vector-unhealthy': '向量不可用',
            'llm-unavailable': 'LLM 服务不可用',
            'no-model': '未选择可用模型',
            'provider-unavailable': '模型 provider 未注册',
            'model-unavailable': '模型不在宿主目录',
            'model-checking': '模型校验中',
            'llm-circuit-open': 'LLM 熔断中',
            'llm-probe-failed': '能力探测失败',
        };
        function capabilityReason(reason) {
            if (typeof reason !== 'string' || reason === '')
                return '';
            return CAPABILITY_REASON_LABELS[reason] ?? reason;
        }
        function CapabilityCard({ capability }) {
            if (!capability || typeof capability !== 'object')
                return null;
            const vector = capability.vector ?? {};
            const llm = capability.llm ?? {};
            const vectorHealth = vector.available ? '可用' : vector.enabled ? (capabilityReason(vector.reason) || '不可用') : '关闭';
            const llmHealth = llm.available ? '可用' : llm.enabled ? (capabilityReason(llm.reason) || '不可用') : '关闭';
            const issues = Array.isArray(capability.issues) ? capability.issues : [];
            const features = Object.entries(capability.features ?? {});
            return h('div', { className: 'server' },
                h('div', { className: 'server-head' },
                    h('b', null, '能力状态'),
                    h('span', { className: 'pill' }, capability.label || capability.mode || '未知'),
                    h('span', { className: 'muted' }, `revision ${capability.revision ?? '—'}`),
                    capability.generatedAt ? h('span', { className: 'muted' }, fmtTime(capability.generatedAt)) : null
                ),
                h('div', { className: 'hint' },
                    `向量：${vectorHealth}${vector.model ? ` · ${vector.model}${vector.dims ? ` (${vector.dims}d)` : ''}` : ''}`),
                h('div', { className: 'hint' },
                    `LLM：${llmHealth}${llm.provider || llm.model ? ` · ${llm.provider || '?'}/${llm.model || '?'}` : ''}${llm.source && llm.source !== 'none' ? ` · ${llm.source === 'selected' ? '指定模型' : '当前模型'}` : ''}`),
                features.length > 0
                    ? h('div', { className: 'hint', style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, features.map(([id, feature]) => {
                        const label = CAPABILITY_FEATURE_LABELS[id] || id;
                        const state = feature && feature.available
                            ? '可用'
                            : feature && feature.enabled
                                ? `不可用${feature.reason ? `（${capabilityReason(feature.reason)}）` : ''}`
                                : '关闭';
                        return h('span', { key: id, className: 'pill' }, `${label}: ${state}`);
                    }))
                    : null,
                issues.length > 0
                    ? h('div', { className: 'hint err' }, issues.map((issue) => `${issue.code}: ${issue.message}`).join('；'))
                    : null,
                Array.isArray(capability.reasons) && capability.reasons.length > 0
                    ? h('div', { className: 'hint' }, `回退原因：${capability.reasons.map(capabilityReason).join('、')}`)
                    : null,
                capability.cause
                    ? h('div', { className: 'muted' }, `最近触发：${capability.cause}`)
                    : null
            );
        }
        function HealthCard({ api, onChanged }) {
            const [health, setHealth] = React.useState(null);
            const [conflicts, setConflicts] = React.useState([]);
            const [busy, setBusy] = React.useState(false);
            const [msg, setMsg] = React.useState('');
            const refresh = async () => {
                try {
                    const [h, c] = await Promise.all([api('health'), api('conflicts')]);
                    setHealth(h);
                    setConflicts(Array.isArray(c.conflicts) ? c.conflicts : []);
                }
                catch (e) {
                    setMsg(`健康度读取失败：${String(e.message || e)}`);
                }
            };
            React.useEffect(() => { void refresh(); }, []);
            const resolveOne = async (id) => {
                setBusy(true);
                setMsg('');
                try {
                    const res = await api('conflicts/resolve', { id });
                    setMsg(`已处理：${res.action}（${res.reason}）`);
                    await refresh();
                    if (typeof onChanged === 'function')
                        onChanged();
                }
                catch (e) {
                    setMsg(`处理失败：${String(e.message || e)}`);
                }
                finally {
                    setBusy(false);
                }
            };
            const resolveAll = async () => {
                setBusy(true);
                setMsg('');
                let done = 0;
                try {
                    for (const item of conflicts.slice(0, 20)) {
                        try {
                            await api('conflicts/resolve', { id: item.id });
                            done += 1;
                        }
                        catch (error) { noteClientError('client', error); }
                    }
                    setMsg(`已自动处理 ${done} 条冲突`);
                    await refresh();
                    if (typeof onChanged === 'function')
                        onChanged();
                }
                catch (e) {
                    setMsg(`批量处理失败：${String(e.message || e)}`);
                }
                finally {
                    setBusy(false);
                }
            };
            if (health === null) {
                return h('div', { className: 'server' }, h('div', { className: 'server-head' }, h('b', null, '记忆健康'), h('span', { className: 'muted' }, msg || '读取中…')));
            }
            const pct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;
            const scoreColor = health.score >= 80 ? '#059669' : health.score >= 50 ? '#d97706' : '#dc2626';
            return h('div', { className: 'server' }, h('div', { className: 'server-head' }, h('b', null, '记忆健康'), h('span', { style: { color: scoreColor, fontWeight: 700, fontSize: '15px' } }, `${Math.round(health.score)} / 100`), h('span', { className: 'muted' }, `${health.live} 活跃 · ${health.total} 总量`), h('span', { className: 'server-spacer' }), health.duplicateRate > 0.05
                ? h('button', {
                    disabled: busy,
                    title: '把同簇重复记忆合并成一条稳定结论（旧记录保留为退役历史）',
                    onClick: async () => {
                        setBusy(true);
                        setMsg('');
                        try {
                            const out = await api('consolidate', {});
                            setMsg(`巩固完成：新建 ${Array.isArray(out.created) ? out.created.length : 0} 条，合并 ${out.merged ?? 0} 条`);
                            await refresh();
                            if (typeof onChanged === 'function')
                                onChanged();
                        }
                        catch (e) {
                            setMsg(`巩固失败：${String(e.message || e)}`);
                        }
                        finally {
                            setBusy(false);
                        }
                    },
                }, busy ? '处理中…' : `去重巩固（${Math.round(Number(health.duplicateRate) * 100)}%）`)
                : null, h('button', { disabled: busy, onClick: () => void refresh() }, '重新体检')), h('div', { className: 'stats', style: { marginTop: '8px' } }, h('div', { className: 'stat' }, h('b', null, pct(health.conflictRate)), h('span', null, '冲突率')), h('div', { className: 'stat' }, h('b', null, pct(health.duplicateRate)), h('span', null, `重复率(抽样 ${health.duplicateSampled})`)), h('div', { className: 'stat' }, h('b', null, pct(health.invalidRate)), h('span', null, '失效率')), h('div', { className: 'stat' }, h('b', null, String(health.quarantined)), h('span', null, '待复核隔离')), h('div', { className: 'stat' }, h('b', null, pct(health.pendingEmbedRate)), h('span', null, '待嵌入')), h('div', { className: 'stat' }, h('b', null, String(Number(health.avgStability || 0).toFixed(1))), h('span', null, '平均稳定天数'))), conflicts.length > 0
                ? h('div', { className: 'maint-row', style: { alignItems: 'flex-start' } }, h('span', { className: 'grow' }, `冲突中心：${conflicts.length} 条待处理`), h('button', { disabled: busy, onClick: () => void resolveAll() }, busy ? '处理中…' : '全部自动解决'))
                : h('div', { className: 'hint' }, '没有待处理冲突。'), conflicts.slice(0, 8).map((item) => h('div', { key: item.id, className: 'maint-row' }, h('span', { className: 'grow', title: item.content }, `${item.content.slice(0, 48)}${item.content.length > 48 ? '…' : ''}`), h('span', { className: 'muted' }, `置信度 ${Number(item.conflictConfidence || 0).toFixed(2)}`), h('button', { disabled: busy, onClick: () => void resolveOne(item.id) }, '自动解决'))), msg ? h('div', { className: 'hint' }, msg) : null, h('div', { className: 'hint' }, '健康度 = 100 −（冲突/失效/重复/隔离/墓碑/休眠/待嵌入 的加权扣分）；重复率是抽样估计。'));
        }
        const A_REL_STATUS = [['', '全部'], ['suggested', '推荐'], ['pending_review', '待确认'], ['confirmed', '已确认'], ['rejected', '已拒绝'], ['ignored', '已忽略']];
        const A_CF_STATUS = [['', '全部'], ['new', '新发现'], ['pending_review', '待确认'], ['confirmed', '已确认'], ['resolved', '已解决'], ['ignored', '已忽略']];
        const A_STRENGTH = { strong: '强关联', medium: '中等关联', weak: '弱关联', unverified: '待验证' };
        const A_REL_TYPE = { semantic: '语义关联', entity: '实体关联', temporal: '时间关联', reasoning: '推理关联', manual: '手动关系' };
        const entityLabelOf = (id) => {
            const text = String(id ?? '');
            const i = text.indexOf(':');
            if (i <= 0)
                return text;
            const meta = KG_TYPE_META[text.slice(0, i)];
            return meta ? `${meta.label} · ${text.slice(i + 1)}` : text.slice(i + 1);
        };
        function AnalysisTab({ api, records, scopes }) {
            const [overview, setOverview] = React.useState(null);
            const [task, setTask] = React.useState(null);
            const [history, setHistory] = React.useState([]);
            const [view, setView] = React.useState('overview');
            const [relStatus, setRelStatus] = React.useState('');
            const [relations, setRelations] = React.useState([]);
            const [checked, setChecked] = React.useState(new Set());
            const [expanded, setExpanded] = React.useState(null);
            const [cfStatus, setCfStatus] = React.useState('');
            const [conflicts, setConflicts] = React.useState([]);
            const [graph, setGraph] = React.useState(null);
            const [clusters, setClusters] = React.useState([]);
            const [tracks, setTracks] = React.useState([]);
            const [visual, setVisual] = React.useState('network');
            const [netMode, setNetMode] = React.useState('global');
            const [paths, setPaths] = React.useState([]);
            const [pathFrom, setPathFrom] = React.useState('');
            const [pathTo, setPathTo] = React.useState('');
            const [scope, setScope] = React.useState('');
            const [entityType, setEntityType] = React.useState('');
            const [sinceDays, setSinceDays] = React.useState(0);
            const [busy, setBusy] = React.useState(false);
            const [msg, setMsg] = React.useState('');
            const recordById = new Map();
            for (const rec of records ?? [])
                recordById.set(rec.id, rec);
            const safe = async (fn) => { try {
                return await fn();
            }
            catch (e) {
                setMsg(String(e.message || e));
                return null;
            } };
            const loadOverview = async () => {
                const data = await safe(() => api('analysis/overview'));
                if (data)
                    setOverview(data);
                const latest = await safe(() => api('analysis/tasks/latest'));
                if (latest !== null)
                    setTask(latest);
                const hist = await safe(() => api('analysis/history?limit=10'));
                if (hist)
                    setHistory(hist.tasks ?? []);
            };
            const loadRelations = async () => { const data = await safe(() => api(`analysis/relations?status=${encodeURIComponent(relStatus)}&limit=500`)); if (data)
                setRelations(data.relations ?? []); };
            const loadConflicts = async () => { const data = await safe(() => api(`analysis/conflicts?status=${encodeURIComponent(cfStatus)}&limit=500`)); if (data)
                setConflicts(data.conflicts ?? []); };
            const loadVisual = async () => {
                const [g, c, e] = await Promise.all([safe(() => api('analysis/graph')), safe(() => api('analysis/clusters')), safe(() => api('analysis/evolution?limit=200'))]);
                if (g)
                    setGraph(g);
                if (c)
                    setClusters(c.clusters ?? []);
                if (e)
                    setTracks(e.tracks ?? []);
            };
            React.useEffect(() => { void loadOverview(); }, []);
            React.useEffect(() => { void loadRelations(); }, [relStatus]);
            React.useEffect(() => { void loadConflicts(); }, [cfStatus]);
            React.useEffect(() => { if (view === 'visual')
                void loadVisual(); }, [view]);
            React.useEffect(() => {
                if (task === null || (task.status !== 'running' && task.status !== 'queued'))
                    return undefined;
                const timer = setInterval(() => { void loadOverview(); void loadRelations(); void loadConflicts(); }, 1500);
                return () => clearInterval(timer);
            }, [task?.status]);
            React.useEffect(() => {
                if (task === null || (task.status !== 'done' && task.status !== 'failed'))
                    return undefined;
                void loadRelations();
                void loadConflicts();
                if (view === 'visual')
                    void loadVisual();
                return undefined;
            }, [task?.status]);
            const run = async (mode) => {
                setBusy(true);
                setMsg('');
                try {
                    const body = { mode, ...(scope !== '' ? { scopes: [scope] } : {}), ...(entityType !== '' ? { entityTypes: [entityType] } : {}), ...(sinceDays > 0 ? { since: Date.now() - sinceDays * 86400000 } : {}) };
                    const started = await api('analysis/run', body);
                    setTask(started);
                    setMsg(mode === 'full' ? '全量分析已启动' : '增量分析已启动');
                }
                catch (e) {
                    setMsg(`启动失败：${String(e.message || e)}`);
                }
                finally {
                    setBusy(false);
                }
            };
            const pause = async () => { try {
                await api('analysis/pause', {});
                setMsg('已请求暂停');
            }
            catch (e) {
                setMsg(String(e.message || e));
            } };
            const relAction = async (id, action) => { try {
                await api('analysis/relations/action', { id, action });
                setMsg('关系状态已更新');
                await loadOverview();
                await loadRelations();
            }
            catch (e) {
                setMsg(String(e.message || e));
            } };
            const batch = async (action) => { const ids = [...checked]; if (ids.length === 0) {
                setMsg('先勾选关系');
                return;
            } for (const id of ids) {
                try {
                    await api('analysis/relations/action', { id, action });
                }
                catch (error) { noteClientError('client', error); }
            } setChecked(new Set()); setMsg(`批量处理 ${ids.length} 条`); await loadOverview(); await loadRelations(); };
            const cfAction = async (id, action) => { try {
                await api('analysis/conflicts/action', { id, action });
                setMsg('冲突状态已更新');
                await loadOverview();
                await loadConflicts();
            }
            catch (e) {
                setMsg(String(e.message || e));
            } };
            const findPaths = async () => {
                if (pathFrom === '' || pathTo === '') {
                    setMsg('请选择起点和终点');
                    return;
                }
                try {
                    const data = await api(`analysis/paths?from=${encodeURIComponent(pathFrom)}&to=${encodeURIComponent(pathTo)}&maxHops=3`);
                    setPaths(data.paths ?? []);
                }
                catch (e) {
                    setMsg(String(e.message || e));
                }
            };
            const confirmPath = async (path) => {
                const labels = Array.isArray(path.labels) ? path.labels : (path.hops ?? []).map((hop) => hop.label ?? hop.entityId);
                try {
                    await api('analysis/relations/create', { sourceEntityId: path.fromEntityId, targetEntityId: path.toEntityId, relationshipType: 'reasoning', evidenceText: `多跳推理：${labels.join(' → ')}`, sourceMemoryIds: path.sourceMemoryIds ?? [] });
                    setMsg('已根据推理路径建立关系');
                    await loadOverview();
                }
                catch (e) {
                    setMsg(String(e.message || e));
                }
            };
            const running = task !== null && (task.status === 'running' || task.status === 'queued');
            const cards = [['已分析记忆', `${overview?.analyzedMemories ?? 0}/${overview?.totalMemories ?? '—'}`], ['已建立关系', overview?.relations ?? 0], ['潜在关系', overview?.suggested ?? 0], ['待确认冲突', overview?.conflictsPending ?? 0], ['知识簇', overview?.clusters ?? 0], ['分析版本', overview?.analysisVersion ?? '—']];
            const nodeOptions = (graph?.nodes ?? []).map((node) => ({ value: node.id, label: node.label }));
            const renderNetwork = () => {
                if ((graph?.nodes ?? []).length === 0)
                    return h('div', { className: 'ana-empty' }, '还没有关系图谱，先运行分析。');
                return h('div', null,
                    h('div', { className: 'ana-chips' },
                        [['global', '全局网络'], ['focus', '聚焦星图']].map(([value, label]) => h('button', { key: value, className: 'kchip' + (netMode === value ? ' on' : ' off'), onClick: () => setNetMode(value) }, label)),
                        h('span', { className: 'spacer' }),
                        h('span', { className: 'muted' }, `共 ${graph.nodes.length} 个实体 · ${(graph.edges ?? []).length} 条关系`)),
                    netMode === 'focus'
                        ? h(NetworkGraph, { nodes: graph.nodes, edges: graph.edges ?? [], meta: KG_TYPE_META })
                        : h(ForceNetwork, { nodes: graph.nodes, edges: graph.edges ?? [], meta: KG_TYPE_META }));
            };
            const renderClusters = () => {
                if (clusters.length === 0)
                    return h('div', { className: 'ana-empty' }, '还没有知识簇，先运行分析。');
                return h('div', { className: 'ana-clusters' }, clusters.map((cluster) => h('section', { key: cluster.id, className: 'ana-cluster' }, h('div', { className: 'ana-cluster-head' }, h('b', null, cluster.topic), h('span', { className: 'muted' }, `${cluster.count} 条记忆`)), h('div', { className: 'ana-chips' }, (cluster.topEntities ?? []).map((entity) => h('span', { key: entity.id, className: 'ana-chip' }, entity.label))), (cluster.memoryIds ?? []).slice(0, 5).map((id) => h('div', { key: id, className: 'ana-memory-row' }, h('span', { className: 'muted' }, id.slice(0, 6)), h('span', { className: 'ana-memory-text' }, recordById.get(id)?.content ?? id))))));
            };
            const renderTimeline = () => {
                if (tracks.length === 0)
                    return h('div', { className: 'ana-empty' }, '还没有演化数据，先运行分析。');
                const kindText = { created: '新增', updated: '更新', superseded: '被替代', invalidated: '失效', decision: '决策' };
                return h('div', { className: 'ana-timeline' }, tracks.map((track) => h('section', { key: track.entityId, className: 'ana-track' }, h('h4', null, track.label ?? track.entityLabel ?? entityLabelOf(track.entityId), h('span', { className: 'muted' }, ` ${(track.events ?? []).length} 个节点`)), h('div', { className: 'ana-events' }, (track.events ?? []).map((event, index) => h('div', { key: `${track.entityId}:${index}`, className: 'ana-event' }, h('span', { className: 'ana-event-dot ' + (event.type ?? event.kind) }), h('span', { className: 'ana-event-date' }, fmtTime(event.at)), h('span', { className: 'ana-event-kind ' + (event.type ?? event.kind) }, kindText[event.type ?? event.kind] ?? event.type ?? event.kind), h('span', { className: 'ana-event-text' }, recordById.get(event.memoryId)?.content ?? event.detail ?? event.memoryId)))))));
            };
            const renderPaths = () => h('div', { className: 'ana-paths' }, h('div', { className: 'ana-console-row' }, h(Dropdown, { items: [{ value: '', label: '起点实体' }, ...nodeOptions], value: pathFrom, onChange: setPathFrom }), h(Dropdown, { items: [{ value: '', label: '终点实体' }, ...nodeOptions], value: pathTo, onChange: setPathTo }), h('button', { onClick: () => void findPaths() }, '查找路径')), paths.length === 0 ? h('div', { className: 'ana-empty' }, '选择两个实体，查找 2~3 跳推理路径。') : null, paths.map((path) => {
                const labels = Array.isArray(path.labels) ? path.labels : (path.hops ?? []).map((hop) => hop.label ?? hop.entityId);
                const confidence = Number(path.confidence ?? path.confidenceScore) || 0;
                return h('div', { key: path.id, className: 'ana-path' }, h('div', { className: 'ana-path-hops' }, labels.join(' → ')), h('div', { className: 'muted' }, `置信度 ${Math.round(confidence * 100)}%${path.inferred ? ' · 推断（非事实）' : ''}`), h('div', { className: 'ana-relation-actions' }, h('button', { onClick: () => void confirmPath(path) }, '确认并建立关系')));
            }));
            return h('div', { className: 'ana' }, h('div', { className: 'ana-overview' }, cards.map(([label, value]) => h('div', { key: label, className: 'ana-card' }, h('b', null, String(value)), h('span', null, label)))), h('div', { className: 'ana-meta' }, h('span', null, `最近分析：${overview?.lastAnalyzedAt ? fmtTime(overview.lastAnalyzedAt) : '尚未分析'}`), running ? h('span', { className: 'muted' }, ` · ${task.status} ${task.analyzed ?? 0}/${task.total ?? 0}`) : null, msg !== '' ? h('span', { className: 'ana-msg' }, ` · ${msg}`) : null), h('div', { className: 'ana-console' }, h('div', { className: 'ana-console-row' }, h('button', { className: 'ana-primary', disabled: busy || running, onClick: () => void run('incremental') }, '增量分析'), h('button', { disabled: busy || running, onClick: () => void run('full') }, '全量分析'), h('button', { disabled: !running, onClick: () => void pause() }, '暂停'), h('span', { className: 'spacer' }), h('span', { className: 'muted' }, '范围'), h(Dropdown, { items: [{ value: '', label: '全部作用域' }, ...(scopes ?? []).map((entry) => ({ value: entry.scope, label: entry.label ?? entry.scope }))], value: scope, onChange: setScope }), h(Dropdown, { items: [{ value: '', label: '全部实体' }, ...Object.entries(KG_TYPE_META).map(([value, meta]) => ({ value, label: meta.label }))], value: entityType, onChange: setEntityType }), h(Dropdown, { items: [{ value: 0, label: '全部时间' }, { value: 7, label: '近 7 天' }, { value: 30, label: '近 30 天' }], value: sinceDays, onChange: setSinceDays })), running ? h('div', { className: 'ana-progress' }, h('div', { className: 'ana-progress-bar', style: { width: `${Math.round((Number(task.progress) || 0) * 100)}%` } }), h('span', null, `${Math.round((Number(task.progress) || 0) * 100)}% · ${task.mode === 'full' ? '全量' : '增量'}分析中`)) : null, h('details', { className: 'ana-history' }, h('summary', null, `分析历史（${history.length}）`), history.map((item) => h('div', { key: item.id, className: 'ana-history-row' }, h('span', { className: `ana-status ${item.status}` }, item.status), h('span', null, item.mode === 'full' ? '全量' : '增量'), h('span', { className: 'muted' }, fmtTime(item.startedAt)), h('span', { className: 'muted' }, item.error ? `失败：${item.error}` : `${item.analyzed ?? 0}/${item.total ?? 0}`))))), h('div', { className: 'ana-views' }, [['overview', '分析概览'], ['relations', '关系发现'], ['conflicts', '冲突中心'], ['visual', '可视化']].map(([value, label]) => h('button', { key: value, className: 'ana-viewtab' + (view === value ? ' on' : ''), onClick: () => setView(value) }, label))), view === 'overview' ? h('div', { className: 'ana-section ana-overview-detail' }, h('div', null, h('b', null, '关系发现'), h('p', { className: 'muted' }, '基于语义相似、实体共现、时间相关性与来源可信度自动生成，强关系自动确认、弱关系自动忽略；可随时人工调整。')), h('div', null, h('b', null, '冲突检测'), h('p', { className: 'muted' }, '区分信息更新、真实冲突与不同语境；分析冲突由规则自动裁决并留痕（不自动删改记忆），可随时人工调整。')), h('div', null, h('b', null, '安全机制'), h('p', { className: 'muted' }, '推断关系与事实关系分开存储；原始记忆不可被静默覆盖；确认/拒绝/忽略全部留痕。'))) : null, view === 'relations' ? h('div', { className: 'ana-section' }, h('div', { className: 'ana-chips' }, A_REL_STATUS.map(([value, label]) => h('button', { key: value, className: 'kchip' + (relStatus === value ? ' on' : ' off'), onClick: () => setRelStatus(value) }, label)), h('span', { className: 'spacer' }), h('button', { disabled: checked.size === 0, onClick: () => void batch('confirm') }, `批量确认（${checked.size}）`), h('button', { disabled: checked.size === 0, onClick: () => void batch('reject') }, '批量拒绝')), relations.length === 0 ? h('div', { className: 'ana-empty' }, '该状态下没有关系。') : null, relations.map((relation) => h('div', { key: relation.id, className: 'ana-relation' }, h('input', { type: 'checkbox', checked: checked.has(relation.id), onChange: () => setChecked((prev) => { const next = new Set(prev); if (next.has(relation.id))
                    next.delete(relation.id);
                else
                    next.add(relation.id); return next; }) }), h('div', { className: 'ana-relation-main' }, h('div', { className: 'ana-relation-title' }, h('b', null, entityLabelOf(relation.sourceEntityId)), h('span', { className: 'ana-arrow' }, '⇄'), h('b', null, entityLabelOf(relation.targetEntityId)), h('span', { className: 'ana-badge' }, A_REL_TYPE[relation.relationshipType] ?? relation.relationshipType), h('span', { className: 'ana-badge strong' }, A_STRENGTH[relation.strength] ?? relation.strength), h('span', { className: 'ana-badge' }, `${Math.round((Number(relation.confidenceScore) || 0) * 100)}%`), h('span', { className: `ana-status ${relation.status}` }, relation.status)), (relation.evidence ?? []).slice(0, 2).map((evidence, index) => h('div', { key: index, className: 'ana-evidence' }, `• ${evidence.text}`)), expanded === relation.id ? h('div', { className: 'ana-detail' }, (relation.sourceMemoryIds ?? []).slice(0, 6).map((id) => h('div', { key: id, className: 'ana-memory-row' }, h('span', { className: 'muted' }, id.slice(0, 8)), h('span', { className: 'ana-memory-text' }, recordById.get(id)?.content ?? id)))) : null), h('div', { className: 'ana-relation-actions' }, h('button', { onClick: () => void relAction(relation.id, 'confirm') }, '确认'), h('button', { onClick: () => void relAction(relation.id, 'reject') }, '拒绝'), h('button', { onClick: () => void relAction(relation.id, 'ignore') }, '忽略'), h('button', { className: 'linkbtn', onClick: () => setExpanded((current) => current === relation.id ? null : relation.id) }, '详情'))))) : null, view === 'conflicts' ? h('div', { className: 'ana-section' }, h('div', { className: 'ana-chips' }, A_CF_STATUS.map(([value, label]) => h('button', { key: value, className: 'kchip' + (cfStatus === value ? ' on' : ' off'), onClick: () => setCfStatus(value) }, label))), conflicts.length === 0 ? h('div', { className: 'ana-empty' }, '该状态下没有冲突。') : null, conflicts.map((conflict) => {
                const oldRec = recordById.get(conflict.oldMemoryId), newRec = recordById.get(conflict.newMemoryId);
                return h('div', { key: conflict.id, className: 'ana-conflict' }, h('div', { className: 'ana-conflict-head' }, h('span', { className: 'ana-badge update' }, conflict.kind === 'update' ? '信息更新' : conflict.kind === 'contradiction' ? '真实冲突' : conflict.kind === 'context' ? '不同语境' : '未知'), h('span', { className: 'ana-badge' }, `相似 ${Math.round((Number(conflict.similarity) || 0) * 100)}%`), h('span', { className: 'ana-badge' }, `矛盾 ${Math.round((Number(conflict.contradiction) || 0) * 100)}%`), h('span', { className: `ana-status ${conflict.status}` }, conflict.status)), h('div', { className: 'ana-conflict-pair' }, h('div', null, h('span', { className: 'muted' }, '旧：'), oldRec ? oldRec.content : conflict.oldMemoryId), h('div', null, h('span', { className: 'muted' }, '新：'), newRec ? newRec.content : conflict.newMemoryId)), h('div', { className: 'muted' }, conflict.summary ?? ''), conflict.resolution ? h('div', { className: 'muted' }, `自动裁决：${conflict.resolution.decision ?? ''}${conflict.resolution.reason ? ` · ${conflict.resolution.reason}` : ''}${typeof conflict.resolution.confidence === 'number' ? ` · 置信度 ${Math.round(conflict.resolution.confidence * 100)}%` : ''}`) : null, h('div', { className: 'ana-relation-actions' }, h('button', { onClick: () => void cfAction(conflict.id, 'confirmed') }, '确认冲突'), h('button', { onClick: () => void cfAction(conflict.id, 'resolved') }, '标记已解决'), h('button', { onClick: () => void cfAction(conflict.id, 'ignored') }, '忽略')));
            })) : null, view === 'visual' ? h('div', { className: 'ana-section' }, h('div', { className: 'ana-chips' }, [['network', '关系网络'], ['clusters', '知识聚类'], ['timeline', '演化时间轴'], ['paths', '多跳推理']].map(([value, label]) => h('button', { key: value, className: 'kchip' + (visual === value ? ' on' : ' off'), onClick: () => setVisual(value) }, label))), visual === 'network' ? renderNetwork() : visual === 'clusters' ? renderClusters() : visual === 'timeline' ? renderTimeline() : renderPaths()) : null);
        }
        function MemoryPanel({ openSession, sessionInfo, audience = 'panel', lockSession } = {}) {
            const [records, setRecords] = React.useState([]);
            const [scopes, setScopes] = React.useState([]);
            const [embedServer, setEmbedServer] = React.useState(null);
            const [capabilities, setCapabilities] = React.useState(null);
            const [embedBusy, setEmbedBusy] = React.useState(false);
            const [embedNotice, setEmbedNotice] = React.useState('');
            const [installRequested, setInstallRequested] = React.useState(false);
            const [dangerAsk, setDangerAsk] = React.useState('');
            const [scopeFilter, setScopeFilter] = React.useState('');
            const [supersededFilter, setSupersededFilter] = React.useState('hide');
            const [q, setQ] = React.useState('');
            const [semantic, setSemantic] = React.useState(false);
            const [searchInfo, setSearchInfo] = React.useState(null);
            const [focusRecord, setFocusRecord] = React.useState(null);
            const [focusRecordData, setFocusRecordData] = React.useState(null);
            const [loading, setLoading] = React.useState(true);
            const [error, setError] = React.useState('');
            const [tab, setTab] = React.useState('data');
            const [dataView, setDataView] = React.useState('memories');
            const [scopeQuery, setScopeQuery] = React.useState('');
            const [showArchived, setShowArchived] = React.useState(false);
            const [editingScope, setEditingScope] = React.useState('');
            const [scopeDraftDescription, setScopeDraftDescription] = React.useState('');
            const [scopeDraftName, setScopeDraftName] = React.useState('');
            const [scopeBusy, setScopeBusy] = React.useState(false);
            const [scopeError, setScopeError] = React.useState('');
            const [scopeSaved, setScopeSaved] = React.useState('');
            const [pendingTick, setPendingTick] = React.useState(0);
            const [creating, setCreating] = React.useState(false);
            React.useEffect(() => {
                const sync = () => { if (peekAuditFocus(audience) !== null)
                    setTab('audit'); };
                sync();
                try {
                    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function')
                        window.addEventListener(AUDIT_FOCUS_EVENT, sync);
                }
                catch (error) { noteClientError('client', error); }
                return () => {
                    try {
                        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function')
                            window.removeEventListener(AUDIT_FOCUS_EVENT, sync);
                    }
                    catch (error) { noteClientError('client', error); }
                };
            }, [audience]);
            const load = async (query, scopeF, semanticF, extraF) => {
                setLoading(true);
                setError('');
                try {
                    const params = new URLSearchParams();
                    const qq = query !== undefined ? query : q;
                    const ss = scopeF !== undefined ? scopeF : scopeFilter;
                    const sem = semanticF !== undefined ? semanticF : semantic;
                    const withArchived = extraF?.archived !== undefined ? extraF.archived : showArchived;
                    const semanticSearch = sem && qq.trim() !== '';
                    if (ss)
                        params.set('scope', ss);
                    if (qq.trim())
                        params.set('q', qq.trim());
                    if (withArchived)
                        params.set('archived', '1');
                    const suffix = params.toString() ? `?${params}` : '';
                    const [listVal, status] = await Promise.all([
                        api(`${semanticSearch ? 'search' : 'records'}${suffix}`),
                        api('status'),
                    ]);
                    setRecords(semanticSearch ? listVal.hits : listVal.records);
                    setSearchInfo(semanticSearch
                        ? {
                            mode: listVal.mode === 'vector' ? 'vector' : 'lexical',
                            reason: listVal.reason,
                            embedded: Number(listVal.embedded) || 0,
                            total: Number(listVal.total) || 0,
                            query: qq.trim(),
                            diagnostics: listVal.diagnostics,
                        }
                        : null);
                    setScopes(status.scopes);
                    setEmbedServer(status.embedServer ?? null);
                    setCapabilities(status.capabilities ?? null);
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                setLoading(false);
            };
            React.useEffect(() => { load('', ''); }, []);
            const openRecord = (id, scope, record = null) => {
                setFocusRecord(id);
                setFocusRecordData(record && record.id ? record : null);
                setTab('data');
                setDataView('memories');
                setQ('');
                setSemantic(false);
                setSearchInfo(null);
                const nextScope = scope || '';
                setScopeFilter(nextScope);
                load('', nextScope, false);
            };
            const openScopeRecords = (scope) => {
                setDataView('memories');
                setScopeFilter(scope);
                setQ('');
                setSupersededFilter('hide');
                setSemantic(false);
                setSearchInfo(null);
                load('', scope, false);
            };
            const beginScopeEdit = (row) => {
                setEditingScope(row.scope);
                setScopeDraftDescription(row.descriptionSource === 'custom' ? row.description : '');
                setScopeDraftName(row.name === undefined ? '' : row.name);
                setScopeError('');
                setScopeSaved('');
            };
            const cancelScopeEdit = () => {
                setEditingScope('');
                setScopeError('');
            };
            const saveScopeEdit = async (row) => {
                setScopeBusy(true);
                setScopeError('');
                setScopeSaved('');
                try {
                    await api('scope-meta', {
                        scope: row.scope,
                        description: scopeDraftDescription.trim(),
                        ...(row.canAlias ? { name: scopeDraftName.trim() } : {}),
                    });
                    setEditingScope('');
                    setScopeSaved(row.scope);
                    await load();
                }
                catch (e) {
                    setScopeError(String(e.message || e));
                }
                finally {
                    setScopeBusy(false);
                }
            };
            const restoreArchivedScope = async (scope) => {
                setScopeBusy(true);
                setScopeError('');
                setScopeSaved('');
                try {
                    await api('archive', { scope, restore: true });
                    setScopeSaved(scope);
                    await load();
                }
                catch (e) {
                    setScopeError(String(e.message || e));
                }
                finally {
                    setScopeBusy(false);
                }
            };
            React.useEffect(() => {
                const applyFocus = () => {
                    const target = takeRecordFocus();
                    if (!target || typeof target.id !== 'string' || target.id === '')
                        return;
                    openRecord(target.id, target.scope, target.record || null);
                };
                applyFocus();
                if (typeof window === 'undefined' || typeof window.addEventListener !== 'function')
                    return undefined;
                window.addEventListener(RECORD_FOCUS_EVENT, applyFocus);
                return () => window.removeEventListener(RECORD_FOCUS_EVENT, applyFocus);
            }, []);
            React.useEffect(() => {
                if (typeof window === 'undefined' || typeof window.addEventListener !== 'function')
                    return undefined;
                const onRefresh = () => { load('', ''); };
                window.addEventListener('dsh-memory:refresh', onRefresh);
                return () => window.removeEventListener('dsh-memory:refresh', onRefresh);
            }, []);
            const embedAction = async (action, body = {}) => {
                setEmbedBusy(true);
                setEmbedNotice('');
                try {
                    const value = await api(`embed/${action}`, body);
                    setEmbedServer(value.embedServer ? { ...value.embedServer } : value);
                    if (action === 'install') {
                        setInstallRequested(true);
                    }
                    else if (action === 'install/cancel') {
                        setInstallRequested(false);
                        setEmbedNotice('已请求取消下载');
                    }
                    else if (action === 'start') {
                        setEmbedNotice(value.state === 'disabled'
                            ? '未配置自启(spawn.enabled),无法启动'
                            : value.reachable ? `已启动(pid ${value.pid ?? '?'})` : '已请求启动,但健康检查未通过,请看 llama-server.log');
                    }
                    else {
                        setEmbedNotice(value.stopped
                            ? '已停止'
                            : value.reason === 'EXTERNAL_INSTANCE'
                                ? '这是应用外部启动的实例,不受本应用管理,未关闭'
                                : '当前没有由本应用管理的进程');
                    }
                }
                catch (e) {
                    setEmbedNotice(`操作失败: ${String(e.message || e)}`);
                }
                setEmbedBusy(false);
            };
            const maintenanceAction = async (which) => {
                if (dangerAsk !== which) {
                    setDangerAsk(which);
                    setEmbedNotice('');
                    return;
                }
                setDangerAsk('');
                setEmbedBusy(true);
                setEmbedNotice('');
                try {
                    const value = which === 'uninstall'
                        ? await api('embed/uninstall', {})
                        : which === 'reindex'
                            ? await api('embed/reindex', {})
                            : await api('data/wipe', { confirm: 'delete' });
                    setEmbedServer(value.embedServer ? { ...value.embedServer } : value);
                    if (which === 'uninstall') {
                        setEmbedNotice(value.removed
                            ? `已卸载向量服务，释放约 ${((value.freedBytes ?? 0) / 1048576).toFixed(1)} MB。向量检索已关闭，词法检索照常。`
                            : value.reason === 'EXTERNAL_BACKEND'
                                ? '当前后端不在本插件管理的目录里（是你自己装的），没有删除任何东西。'
                                : '没有找到本插件安装的向量服务文件。');
                    }
                    else if (which === 'reindex') {
                        setPendingTick(0);
                        setEmbedNotice(`已开始重建 ${value.records ?? 0} 条的向量；「待嵌入向量」会逐步下降，期间检索暂时只用词法。`);
                    }
                    else {
                        setEmbedNotice(`已清空 ${value.removed ?? 0} 条记忆（${(value.scopes ?? []).length} 个作用域）。`);
                    }
                    await load('', '');
                }
                catch (e) {
                    setEmbedNotice(`操作失败: ${String(e.message || e)}`);
                }
                setEmbedBusy(false);
            };
            const install = (embedServer && embedServer.install) || null;
            const maintenance = (embedServer && embedServer.maintenance) || null;
            const usageMb = maintenance ? (maintenance.usageBytes / 1048576).toFixed(1) : '0.0';
            const installPhase = install && install.phase ? install.phase : 'idle';
            const installRunning = installPhase !== 'idle' && installPhase !== 'done' && installPhase !== 'error';
            const installBusy = installRunning;
            const installed = Boolean(install && install.installed);
            const shouldPoll = shouldPollInstall(installPhase, installRequested);
            React.useEffect(() => {
                if (!shouldPoll)
                    return undefined;
                const timer = setInterval(() => { load('', ''); }, 1500);
                return () => clearInterval(timer);
            }, [shouldPoll]);
            React.useEffect(() => {
                if (installRequested && (installPhase === 'done' || installPhase === 'error'))
                    setInstallRequested(false);
            }, [installRequested, installPhase]);
            const total = scopes.reduce((n, s) => n + s.records, 0);
            const pending = scopes.reduce((n, s) => n + s.pendingEmbeds, 0);
            React.useEffect(() => {
                if (pending === 0 || pendingTick >= PENDING_POLL_LIMIT)
                    return undefined;
                if (!configured || !vectorEnabled)
                    return undefined;
                const timer = setTimeout(() => {
                    setPendingTick((n) => n + 1);
                    load();
                }, 1500);
                return () => clearTimeout(timer);
            }, [pendingTick, pending]);
            const labels = {};
            for (const s of scopes)
                if (s && s.scope && typeof s.label === 'string')
                    labels[s.scope] = s.label;
            const mode = embedServer && embedServer.mode
                ? embedServer.mode
                : (embedServer && embedServer.baseUrl ? 'managed' : 'off');
            const vectorEnabled = embedServer ? Boolean(embedServer.enabled) : false;
            const configured = Boolean(embedServer && (embedServer.configured !== undefined
                ? embedServer.configured
                : mode !== 'off'));
            const serverOn = Boolean(embedServer && embedServer.reachable);
            const managed = mode === 'managed';
            const canToggle = Boolean(embedServer) && managed && vectorEnabled;
            const toggleTitle = !embedServer
                ? '当前 provider 未提供向量服务管理'
                : mode === 'external' ? '这是外部服务（云端或你自己跑的），不由本应用启停'
                    : !vectorEnabled ? '向量检索已在配置里关闭'
                        : serverOn ? '点击关闭向量服务' : '点击启动向量服务';
            const mb = (n) => (n / 1048576).toFixed(1);
            const installPercent = install && install.totalBytes ? Math.min(100, Math.round((install.receivedBytes / install.totalBytes) * 100)) : null;
            const dotClass = serverOn ? 'dot on' : 'dot off';
            let stateText;
            if (!embedServer)
                stateText = '不可用';
            else if (mode === 'off')
                stateText = installBusy ? '正在安装' : installed ? '检测到本地文件' : '未配置';
            else if (!vectorEnabled)
                stateText = '已在配置里关闭';
            else if (serverOn)
                stateText = '运行中';
            else
                stateText = managed ? '已停止' : '未连接';
            const endpoint = embedServer ? String(embedServer.baseUrl || embedServer.endpoint || '') : '';
            const endpointLabel = (() => {
                if (!endpoint)
                    return '';
                try {
                    return new URL(endpoint).host;
                }
                catch {
                    return endpoint.replace(/^https?:\/\//, '').split('/')[0];
                }
            })();
            const endpointTitle = [endpoint, embedServer && embedServer.pid ? `pid ${embedServer.pid}` : '', embedServer && embedServer.model ? `模型 ${embedServer.model}` : ''].filter(Boolean).join(' · ');
            const actions = [];
            if (installBusy) {
                actions.push(h('span', { className: 'muted', key: 'prog' }, `${install.message || install.phase}${installPercent === null ? '' : ` ${installPercent}%`}`
                    + (install.totalBytes ? `（${mb(install.receivedBytes)}/${mb(install.totalBytes)} MB）` : '')));
                actions.push(h('button', { key: 'cancel', disabled: embedBusy, onClick: () => embedAction('install/cancel') }, '取消'));
            }
            else if (install && install.phase === 'error') {
                actions.push(h('button', { key: 'retry', disabled: embedBusy, onClick: () => embedAction('install') }, '重试下载'));
            }
            else if (canToggle) {
                actions.push(h('button', {
                    key: 'toggle',
                    className: serverOn ? 'toggle on' : 'toggle',
                    role: 'switch',
                    'aria-checked': serverOn,
                    disabled: embedBusy,
                    title: toggleTitle,
                    onClick: () => embedAction(serverOn ? 'stop' : 'start'),
                }, h('span', { className: 'toggle-track' }, h('span', { className: 'toggle-knob' })), h('span', null, embedBusy ? '处理中…' : serverOn ? '已开启' : '已关闭')));
            }
            let notice = null;
            if (mode !== 'off' && !vectorEnabled) {
                notice = h('div', { className: 'hint' }, '配置里关掉了向量检索（', h('code', null, 'retrieval.vector.enabled'), ' 改回 true 并重启即可）。');
            }
            else if (install && install.phase === 'error') {
                notice = h('div', { className: 'hint err' }, `安装失败：${install.error || install.message}`);
            }
            const filtering = q.trim() !== '' || scopeFilter !== '' || supersededFilter !== 'hide';
            const statsCard = h('div', { className: 'stats' }, h('div', { className: 'stat' }, h('b', null, String(total)), h('span', null, '条记忆')), h('div', { className: 'stat' }, h('b', null, String(scopes.length)), h('span', null, '个作用域')), configured && vectorEnabled
                ? h('div', { className: 'stat' }, h('b', null, String(pending)), h('span', null, '待嵌入向量'))
                : h('div', { className: 'stat' }, h('b', null, '—'), h('span', null, '向量未启用')));
            const serverCard = h('div', { className: 'server' }, h('div', { className: 'server-head' }, h('span', { className: dotClass }), h('b', null, '向量服务'), h('span', { className: 'muted' }, stateText), endpointLabel ? h('span', { className: 'mono', title: endpointTitle }, endpointLabel) : null, configured && vectorEnabled ? h('span', { className: 'pill' }, managed ? '由本应用托管' : '外部服务') : null, h('span', { className: 'server-spacer' }), actions), notice, embedNotice ? h('div', { className: 'muted' }, embedNotice) : null, h(ProviderPicker, { status: embedServer, api, onChanged: () => load() }), h(SelfCheck, { status: embedServer, api }), h(ModelPicker, {
                busy: embedBusy,
                installing: installBusy || installRequested,
                installedBackend: installed,
                current: embedServer
                    ? { presetId: embedServer.presetId, variantId: embedServer.variantId, model: embedServer.model, modelLabel: embedServer.modelLabel, dims: embedServer.dims, pooling: embedServer.pooling, flavor: embedServer.flavor }
                    : null,
                onInstall: (override) => embedAction('install', override),
            }));
            const canReindex = Boolean(embedServer && embedServer.enabled && (embedServer.configured === undefined ? Boolean(embedServer.baseUrl) : embedServer.configured));
            const [maintMsg, setMaintMsg] = React.useState('');
            const [bakMsg, setBakMsg] = React.useState('');
            const [backups, setBackups] = React.useState([]);
            const [backupBusy, setBackupBusy] = React.useState('');
            const loadBackups = async () => {
                try {
                    const out = await api('backups');
                    setBackups(Array.isArray(out && out.backups) ? out.backups : []);
                }
                catch (e) {
                    setBakMsg(`读取备份列表失败：${String(e.message || e)}`);
                }
            };
            React.useEffect(() => { void loadBackups(); }, []);
            const runBackup = async () => {
                if (backupBusy !== '')
                    return;
                setBackupBusy('create');
                setBakMsg('备份中…');
                try {
                    const out = await api('backups', {});
                    setBakMsg(`已备份：${out.name}（${out.records} 条 / ${(Number(out.bytes) / 1024).toFixed(1)} KB）`);
                    await loadBackups();
                }
                catch (e) {
                    setBakMsg(`备份失败：${String(e.message || e)}`);
                }
                finally {
                    setBackupBusy('');
                }
            };
            const runRestoreBackup = async (name) => {
                const target = typeof name === 'string' && name !== '' ? name : '';
                if (!window.confirm(target === ''
                    ? '从最近一次本地备份恢复？\n恢复只做「补齐缺失记录」，不会覆盖现有记忆。'
                    : `从备份 ${target} 恢复？\n恢复只做「补齐缺失记录」，不会覆盖现有记忆。`))
                    return;
                setBackupBusy('restore');
                setBakMsg('恢复中…');
                try {
                    const out = await api('backups/restore', target === '' ? {} : { name: target });
                    setBakMsg(`已从 ${out.restoredFrom} 恢复：新增 ${out.imported}，跳过 ${out.skipped}`);
                    await load();
                }
                catch (e) {
                    setBakMsg(`恢复失败：${String(e.message || e)}`);
                }
                finally {
                    setBackupBusy('');
                }
            };
            const runDownloadBackup = async (name) => {
                if (backupBusy !== '')
                    return;
                setBackupBusy('download');
                setBakMsg('导出备份中…');
                try {
                    const res = await fetch(`${API}/backups/download?name=${encodeURIComponent(name)}`);
                    if (!res.ok) {
                        let detail = `HTTP ${res.status}`;
                        try {
                            const wire = await res.json();
                            detail = (wire && wire.error && wire.error.message) || detail;
                        }
                        catch (error) { noteClientError('client', error); }
                        throw new Error(detail);
                    }
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = name;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 2000);
                    setBakMsg(`已导出备份：${name}`);
                }
                catch (e) {
                    setBakMsg(`导出备份失败：${String(e.message || e)}`);
                }
                finally {
                    setBackupBusy('');
                }
            };
            const runDeleteBackup = async (name) => {
                if (backupBusy !== '')
                    return;
                if (!window.confirm(`删除备份 ${name}？\n只删除这一份本地快照及对应的核心块备份，不会改动当前记忆。`))
                    return;
                setBackupBusy('delete');
                setBakMsg('删除备份中…');
                try {
                    const out = await api('backups/delete', { name });
                    setBakMsg(`已删除备份：${out.name}`);
                    await loadBackups();
                }
                catch (e) {
                    setBakMsg(`删除备份失败：${String(e.message || e)}`);
                }
                finally {
                    setBackupBusy('');
                }
            };
            const runConsolidate = async () => {
                setMaintMsg('巩固中…');
                try {
                    const out = await api('consolidate', {});
                    setMaintMsg(`巩固完成：新增 ${Array.isArray(out.created) ? out.created.length : 0} 条，合并 ${out.merged ?? 0} 条`);
                    setTimeout(() => setMaintMsg(''), 4000);
                }
                catch (e) {
                    setMaintMsg(`巩固失败：${String(e.message || e)}`);
                }
            };
            const maintenanceCard = maintenance
                ? h('div', { className: 'maint' }, h('div', { className: 'maint-row' }, h('b', null, '维护'), h('span', { className: 'muted' }, '卸载插件不会移除已配置的向量服务与记忆文件')), h('div', { className: 'maint-row' }, h('span', { className: 'grow' }, `向量服务：${usageMb} MB`), maintenance.usageBytes > 0
                    ? (dangerAsk === 'uninstall'
                        ? [h('button', { key: 'ok', className: 'danger', disabled: embedBusy, onClick: () => maintenanceAction('uninstall') }, `确认卸载（释放 ${usageMb} MB）`),
                            h('button', { key: 'no', disabled: embedBusy, onClick: () => setDangerAsk('') }, '取消')]
                        : h('button', { key: 'ask', disabled: embedBusy, onClick: () => maintenanceAction('uninstall') }, '卸载向量服务'))
                    : h('span', { className: 'muted' }, '未安装')), h('div', { className: 'maint-row' }, h('span', { className: 'grow' }, `向量索引：${maintenance.records} 条`), canReindex
                    ? (maintenance.records > 0
                        ? (dangerAsk === 'reindex'
                            ? [h('button', { key: 'ok', className: 'danger', disabled: embedBusy, onClick: () => maintenanceAction('reindex') }, `确认重建 ${maintenance.records} 条的向量`),
                                h('button', { key: 'no', disabled: embedBusy, onClick: () => setDangerAsk('') }, '取消')]
                            : h('button', { key: 'ask', disabled: embedBusy, onClick: () => maintenanceAction('reindex') }, '重建全部向量'))
                        : h('span', { className: 'muted' }, '无'))
                    : h('span', { className: 'muted' }, '向量未启用')), h('div', { className: 'maint-row' }, h('span', { className: 'grow' }, `记忆巩固：${maintMsg || '把同簇的零散记忆合并成一条稳定结论'}`), h('button', { onClick: runConsolidate }, '立即巩固')), h('div', { className: 'maint-row' }, h('span', { className: 'grow' }, bakMsg || '本地备份：纯手动，不会自动创建或删除；文件位于 <storeDir>/backups'), h('button', { disabled: backupBusy !== '', title: '手动创建一份本地备份；不会自动触发', onClick: runBackup }, backupBusy === 'create' ? '备份中…' : '立即备份'), h('button', { disabled: backupBusy !== '', title: '重新读取备份列表', onClick: () => void loadBackups() }, '刷新列表')), backups.length === 0
                    ? h('div', { className: 'maint-row' }, h('span', { className: 'muted' }, '还没有本地备份；点击「立即备份」手动创建一份。'))
                    : backups.map((backup) => h('div', { className: 'maint-row', key: backup.name }, h('span', { className: 'grow' }, `${backup.name} · ${fmtTime(backup.createdAt)} · ${(Number(backup.bytes) / 1024).toFixed(1)} KB`), h('button', { disabled: backupBusy !== '', title: '从这份备份恢复（只补齐缺失记录）', onClick: () => void runRestoreBackup(backup.name) }, backupBusy === 'restore' ? '恢复中…' : '恢复'), h('button', { disabled: backupBusy !== '', title: '导出这份本地备份（下载快照文件）', onClick: () => void runDownloadBackup(backup.name) }, backupBusy === 'download' ? '导出中…' : '导出'), h('button', { disabled: backupBusy !== '', title: '删除这份本地备份及其核心块备份', onClick: () => void runDeleteBackup(backup.name) }, backupBusy === 'delete' ? '删除中…' : '删除'))), h('div', { className: 'maint-row' }, h('span', { className: 'grow' }, `记忆数据：${maintenance.records} 条`), maintenance.storeDir ? h('span', { className: 'muted path', title: maintenance.storeDir }, maintenance.storeDir) : null, maintenance.records > 0
                    ? (dangerAsk === 'wipe'
                        ? [h('button', { key: 'ok', className: 'danger', disabled: embedBusy, onClick: () => maintenanceAction('wipe') }, `确认清空 ${maintenance.records} 条（不可恢复）`),
                            h('button', { key: 'no', disabled: embedBusy, onClick: () => setDangerAsk('') }, '取消')]
                        : h('button', { key: 'ask', disabled: embedBusy, onClick: () => maintenanceAction('wipe') }, '清空记忆数据'))
                    : h('span', { className: 'muted' }, '无')))
                : null;
            const toolbar = h('div', { className: 'row toolbar' }, h('input', {
                type: 'text',
                placeholder: semantic ? '描述你要找的记忆，回车语义检索' : '搜索内容、类型或标签',
                value: q,
                onChange: (e) => setQ(e.target.value),
                onKeyDown: (e) => { if (e.key === 'Enter')
                    load(q, scopeFilter); },
            }), h('button', {
                type: 'button',
                className: 'toggle semantic' + (semantic ? ' on' : ''),
                role: 'switch',
                'aria-checked': semantic,
                disabled: !(configured && vectorEnabled),
                title: configured && vectorEnabled
                    ? (semantic ? '语义检索已开启：按语义相似度排序，点击切回关键词过滤' : '按语义相似度检索（向量 + 词法；未命中时结果会标注已回退）')
                    : '需要先在「服务」页配置并启用向量检索',
                onClick: () => {
                    const next = !semantic;
                    setSemantic(next);
                    if (q.trim() !== '')
                        load(q, scopeFilter, next);
                },
            }, h('span', { className: 'toggle-track' }, h('span', { className: 'toggle-knob' })), h('span', { className: 'semantic-label' }, '语义检索'), h('span', { className: 'semantic-state' }, semantic ? '已开启' : '已关闭')), h(Dropdown, {
                items: [
                    { value: '', label: '全部作用域' },
                    ...scopes.map((s) => ({ value: s.scope, label: s.label || scopeLabel(s.scope) })),
                ],
                value: scopeFilter,
                disabled: loading,
                onChange: (next) => { setScopeFilter(next); load(q, next); },
            }), h(Dropdown, {
                items: [
                    { value: 'hide', label: '隐藏已修正' },
                    { value: 'all', label: '显示全部' },
                    { value: 'only', label: '只看已修正' },
                ],
                value: supersededFilter,
                disabled: loading,
                title: '是否被修正：默认隐藏已被新版本取代的旧记录',
                onChange: setSupersededFilter,
            }), h('button', { onClick: () => setCreating((v) => !v), disabled: loading }, creating ? '收起' : '新建'), h('button', {
                className: 'linkbtn' + (showArchived ? ' on' : ''),
                title: '已归档作用域（会话归档 / 工作区已移除）里的记录默认不列出来；勾上才显示',
                onClick: () => { const next = !showArchived; setShowArchived(next); load(q, scopeFilter, semantic, { archived: next }); },
            }, showArchived ? '隐藏已归档' : '显示已归档'), h('button', { onClick: () => load(q, scopeFilter), disabled: loading }, loading ? '刷新中…' : '刷新'), filtering ? h('button', { className: 'linkbtn', onClick: () => { setQ(''); setScopeFilter(''); setSupersededFilter('hide'); setSearchInfo(null); load('', '', semantic); } }, '清空筛选') : null);
            const fallbackReason = {
                'vector-disabled': '向量检索未启用',
                'no-vectors': '记录尚未嵌入向量',
                'no-records': '没有可检索的记录',
                'embed-failed': '向量服务没有响应',
                'provider-lexical': '当前 provider 不支持语义检索',
            };
            const searchNoteNode = searchInfo
                ? h('div', { className: 'search-note' }, h('span', { className: 'pill' }, searchInfo.mode === 'vector' ? '语义排序' : '关键词回退'), h('b', null, `「${excerpt(searchInfo.query, 28)}」`), h('span', null, `命中 ${records.length} 条`), searchInfo.mode === 'vector'
                    ? h('span', { className: 'muted' }, `向量覆盖 ${searchInfo.embedded}/${searchInfo.total} 条`)
                    : h('span', { className: 'muted' }, searchInfo.reason === 'no-records'
                        ? '该作用域没有记录'
                        : `${fallbackReason[searchInfo.reason] || '向量不可用'}，本次按关键词排序`), searchInfo.diagnostics ? h('span', { className: 'muted' }, diagnosticsSummary(searchInfo.diagnostics)) : null)
                : semantic
                    ? h('div', { className: 'search-note' }, h('span', { className: 'muted' }, '输入一句话描述你要找的记忆，按回车开始语义检索。'))
                    : null;
            const createForm = creating
                ? h(CreateForm, {
                    scopes,
                    onCancel: () => setCreating(false),
                    onCreated: () => {
                        setCreating(false);
                        setPendingTick(0);
                        setQ('');
                        setSemantic(false);
                        setSearchInfo(null);
                        load('', '', false);
                    },
                })
                : null;
            const emptyText = searchInfo ? '没有语义相关的记忆' : filtering ? '没有匹配的记忆' : '还没有记忆';
            const supersededRecords = supersededFilter === 'all'
                ? records
                : supersededFilter === 'only'
                    ? records.filter((rec) => Boolean(rec.supersededBy))
                    : records.filter((rec) => !rec.supersededBy);
            const displayRecords = focusRecordData !== null && !supersededRecords.some((rec) => rec.id === focusRecordData.id)
                ? [focusRecordData, ...supersededRecords]
                : supersededRecords;
            const listBody = !loading && !error && displayRecords.length === 0
                ? h('div', { className: 'empty' }, emptyText, searchInfo ? h('div', { className: 'muted' }, '换个说法试试；刚写入的记录可能还没嵌入向量。') : null)
                : h('div', { className: 'list' }, displayRecords.map((rec) => h(RecordCard, { key: rec.id, rec, score: rec.score, focus: focusRecord === rec.id, vectorOn: configured && vectorEnabled, labels: labels, onSaved: () => { setPendingTick(0); load(); }, onDeleted: () => { setPendingTick(0); load(); } })));
            const footer = h('div', { className: 'footer' }, h('div', { className: 'footer-line' }, '觉得好用？', h('a', { href: 'https://github.com/pu-han/recallnest', target: '_blank', rel: 'noreferrer' }, '⭐ 去 GitHub 点个 Star'), ' · ', h('a', { href: 'https://github.com/pu-han/recallnest/issues/new', target: '_blank', rel: 'noreferrer' }, '💬 反馈建议 / 提 issue'), ' · ', h('a', { href: 'https://github.com/pu-han/recallnest#支持这个项目', target: '_blank', rel: 'noreferrer' }, '💛 赞赏作者')), h('details', { className: 'footer-sponsor' }, h('summary', null, '🧋 想请作者喝杯奶茶？'), h('p', { className: 'footer-sponsor-text' }, '这个项目免费、本地、没有付费墙。觉得好用就随手扫一下，请作者喝杯奶茶；不扫也完全没关系——点个 Star、提个能复现的 issue，一样是支持。随缘就好～'), h('img', { className: 'footer-sponsor-qr', src: 'data:image/png;base64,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RmlpKfbv34+MjAyEh4cjJSUFPXv2hEajUfXaREREbaVGpmPoJCKibkOWZUiSBEEQIIqiKtVyL3Zta8jtqOsSERG1hRqZjsNriYioW7AGTFEUOzxwAg0h09qzycBJRETdCUMnERF1C9ag1/TrpboPIiKi7oKhk4iIiIiIiFTD0ElERERERESqYegkIiIiIiIi1TB0EhERERERkWoYOomIiIiIiEg1DJ1ERERERESkGoZOIiIiIiIiUg1DJxEREREREamGoZOIiIiIiIhUw9BJREREREREqmHoJCIiIiIiItUwdBIREREREZFqGDqJiIiIiIhINQydREREREREpBqGTiIiIiIiIlINQycRERERERGphqGTiIiIiIiIVMPQSURERERERKph6CQiIiIiIiLVMHQSERERERGRahg6iYiIiIiISDUMnURERERERKQahk4iIiIiIiJSDUMnERERERERqYahk4iIiIiIiFTD0ElERERERESqYegkIiIiIiIi1TB0EhERERERkWoYOomIiIiIiEg1DJ1ERERERESkGoZOIiIiIiIiUg1DJxEREREREamGoZOIiIiIiIhUw9BJREREREREqmHoJCIiIiIiItUwdBIREREREZFqGDqJiIiIiIhINQydREREREREpBqGTiIiIiIiIlINQycRERERERGphqGTiIiIiIiIVMPQSURERERERKph6CQiIiIiIiLVMHQSERERERGRahg6iYiIiIiISDUMnURERERERKQahk4iIiIiIiJSDUMnERERERERqYahk4iIiIiIiFTD0ElERERERESqYegkIiIiIiIi1TB0EhERERERkWoYOomIiIiIiEg1DJ1ERERERESkGoZOIiIiIiIiUg1DJxEREREREamGoZOIiIiIiIhUw9BJREREREREqmHoJCIiIiIiItUwdBIREREREZFqGDqJiIiIiIhINQydREREREREpBqGTiIiIiIiIlINQycRERERERGphqGTiIiIiIiIVMPQSURERERERKph6CQiIiIiIiLVMHQSERERERGRahg6iYiIiIiISDUMnURERERERKQahk4iIiIiIiJSDUMnERERERERqYahk4iIiIiIiFTD0ElERERERESqYegkIiIiIiIi1TB0EhERERERkWoYOomIiIiIiEg1DJ1ERERERESkGoZOIiIiIiIiUg1DJxEREREREamGoZOIiIiIiIhUw9BJREREREREqmHoJCIiIiIiItUwdBIREREREZFqGDqJiIiIiIhINQydREREREREpBqGTiIiIiIiIlINQycRERERERGphqGTiIiIiIiIVMPQSURERERERKph6CQiIiIiIiLVMHQSERERERGRarSX+gaIiKhzkiQJH374IQ4fPoy4uDjMnTsXBoNBOW6xWPD1119DEARcf/31l/BOAVmWcfLkSdTW1iI+Ph5arWv/vFVWVqKwsBBRUVHw9PR081227IcffsB//vMfCIKAmTNnIjU1tUOvb1VaWop33nkHxcXFGDt2LK677rp2t5mXl4e9e/fC19cXV199NTw8PNxwp0RE1FUIsizL7mrsfHEpAKBHcKC7miQiokvkzJkzGDp0qLL94Ycf4uqrr1a2//a3v+HZZ58FADz//POYP3++y9eqrq7G1q1b0b9/f8THx7f5+Z988gkeeeQRAMDs2bPx2muvtbmNsrIypKWlobCwEImJifj666+h0Wja3I6rUlNTkZ+fDwAYNGgQvvrqqw67tq1NmzZhwYIFAAAPDw9kZ2e3u820tDQcPXoUALBs2TLcc8897W6TiIjUoUamY08nERE5FRgYCJ1OB5PJBAAoLCy0Ox4VFaU8Xrx4MbRaLW677bY2X6e0tBTz5s1Deno6IiMjsWHDBkRHR7epjd27dyuPvb2923wPwIVeTgA4duwYjEZjh/Z21tbWKo/r6uo67LpNSZLk9vsoKytTHtfU1LilTSIi6jo4p5OIiJzS6/VISEhQtouKiuyO33jjjXj55ZeV7SeeeMKl3rlff/0V6enpAID8/HwsXLgQ5eXlrX6+2WzGN998o2wPHz68zfdARERE6mHoJCLqYDk5OVi/fr1DzyHQEKC2bNmCb7/9Fm6c/eCyvn37Ko+tQz9tzZ07F0899ZSy/dBDD+Hw4cNtusaoUaMwd+5cZTs9PR1Lliyx63FryfHjx3HmzBlle9iwYW26Pl1eSkpKsHHjRnz++eeorq52OL5nzx6sX78eGRkZl+DuiIi6Jw6vJSLqQKWlpZg9ezby8/MxYcIEvPfee3bHV61ahZdeegkAsHHjRowYMeJS3KbCdphrTk6O03Puv/9+nDhxAh999BGqqqpQUFCAQYMGtfoaoihi6dKlyMzMxJ49ewAA69evx9ChQ5udJyrLMk6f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/DH2798Pg8GAefPm4ZFHHnGYO+qK+Ph4xMfH4/z58y2eV1NTY9eLGxAQgLKysmbPHzdunBI6O6LQkbe3N1avXo1bbrkFmZmZABp6hxcuXIiVK1ciODjY7vyffvoJCxYssBsmHBERgb///e/tqlZr5WoF3YiICPz5z39WtjMyMvDhhx/i+uuvx4gRI9rU1owZM5TQOXz4cPzlL39x6Z6IiKhzY+gkIuqCvL290aNHDxQWFgIAnn322RbnvFVUVGDbtm2ora3FNddcg4iICLvjS5cuxZkzZ3DmzBnccsstWLt2bbPLrji7lzlz5mDatGn/z959x0la1fke/z6pYuc4mYFhgIFhhixBEXRhwV1QVNyLEXAXXfEiKigmwgriXrleV6+gV1FZBfXiRTcgRoKuRCXDjMAAw6SenunclZ9w/3iqq6umqzrXBPy8Xy9eVU8+1TNAffuc8zuKRCIyDGPSpVlmqq2tTffee++k5wwMDOicc84pzQm84oordMYZZ+iUU06pec3hhx+uf/mXf9Hy5ct17LHHatOmTfPW5loWLVqkm2++We94xztKa57ec889esc73qEbb7xRBx98sDzP0/e//31dddVVFT283d3duuWWW7RixYq6t3O6Nm3apLe97W3q6+vT9773PX3jG9/Q6aefvqebBQDYy7BkCgDsg5YuXar/+I//0NVXX60vfvGLevvb367t27fr4osv1uc+97kJBVl+8IMf6OKLL9Zll12ma6+9dsL9LrjggtL7F154QX/3d3+ndevWTastPT09uvDCC7Vy5Urdeuut8xo4y5/x5S9/uWrFVN/3ddVVV5U+8yGHHKL3v//9U97TNE2de+65M64iO1crV67U9773vYrgv27dOp1zzjn6yU9+or//+7/Xpz/96YrAuf/+++vWW2/V6tWrd2tbp7Jly5bSkjPZbFbnn3++fvKTn+zhVgEA9jaETgDYRy1atEgXXXSR3vve98owDP3rv/6rfvrTn+rmm2/WW9/61oqhpuXvq63Hee6551Ysx7Ft2zadf/75evHFF6dsx/e//3394he/kCR9+tOf1n333TeXjzXB5s2b9b73vU833HBD1Xv/4Ac/qAg6//zP/6xkMjmvbZhva9eu1Y9+9KOK3uTBwUFdcsklE4r4HHfccbr99tt16KGH7u5mTun444/XDTfcULHvkksu0Y9+9KM91CIAwN6I0AkArwL9/f2lyqhSuMxFLBab0T3e9ra36Rvf+EZpe9OmTbrgggsmXXpEkt7+9rdXVKi99NJL522o6jPPPKPzzjtPTz31lCSVKuWO+cUvfqErrriitP3pT396t/dcztbKlSt1yy23TFrd9/3vf79uvfVWLVq0aDe2bGbe+c53TgieH/vYx3TnnXfuoRYBAPY2hE4AeBX47ne/W7Gkxvve975Z3efss8+uKFD0/PPPV1TI7e/v129/+9uK4bv7779/RWGZ7du36/LLL686FHYmfvrTn+ptb3ubNmzYIEmKxWIVa5COFeEpb/sHP/jBOT1zd0mn07rjjjt00UUXqb+/v+Z5AwMD2rx5825s2ey8853v1Oc///mKfR/60IemnIsLAPjLQOgEgH3cpk2b9PWvf720feqpp+qEE06Y9f3e97736cMf/rCksDeufC3Mr3zlK3rPe96jU045pWII5VlnnVWxPMrvfvc7fec735l1G6SwuNFYkO7s7NRtt91W6sW8//779Q//8A+lYcNHHXWUrr/++rrMJ51PmzZt0o033qiTTz5ZH/7wh/XMM89Mev4dd9yhU089VR//+Mf15JNP7qZWzs6FF16oSy+9tLRdKBR02WWX7cEWAQD2FoROANjH3XDDDRVzNj/60Y/OeukUSTIMQ5dffrluu+02/fSnP1VHR0fp2EMPPVR6P1Y5d8wnP/lJHX744aXt66+/Xk8//fSs2zFm5cqVuv3223X88cdLCoPYeeedVwqk+++/v77xjW+otbV1Ts8pXxtyPqXTaf3qV7/Shz70Ib3mNa/RtddeW3XI8l//9V/rtttu01vf+tYJx374wx/qjDPO0Hnnnac777xTqVSqLm2dC8Mw9PGPf1znnXdead9pp5026TWu69a7WQCAvcDe/SthAMCk7r77bt1+++2l7XPPPVfHHHPMpNeUD8OtxXGcCcuNbN26tTS3UpIOO+ywiuONjY265pprSqHJdV1dddVV+uEPf6hIJDLlM6udc/bZZ+u6665Te3u7PM/T17/+dX3xi18sHV+6dKluueUWLVmyZMK1+Xx+ymeW2/XnMpfgns1m9ac//Um/+tWvdMcdd5QqvFZz2mmn6QMf+IBOOOEEGYahU045RW9/+9t1ww036NFHH60497777tN9992ntrY2nXvuuTrttNN09NFHKxqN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', width: 220, alt: '赞赏码 · 感谢支持' }), h('p', { className: 'footer-sponsor-note' }, '不用想太多，扫一点是一点，不扫也真的没关系 🙂')));
            const overviewBody = h('div', { className: 'memp-body' }, h(CapabilityCard, { capability: capabilities }), h(HealthCard, { api, onChanged: () => load() }), serverCard, maintenanceCard, h(UpdateCheck, { api }), footer);
            const scopeRows = (() => {
                const needle = scopeQuery.trim().toLowerCase();
                return scopes
                    .map((s) => ({
                    scope: s.scope,
                    label: scopeLabel(s.scope, labels),
                    description: typeof s.description === 'string' ? s.description.trim() : '',
                    descriptionSource: s.descriptionSource === 'custom' ? 'custom' : (s.descriptionSource === 'default' ? 'default' : 'none'),
                    name: typeof s.name === 'string' && s.name !== '' ? s.name : undefined,
                    canAlias: !(String(s.scope) === 'global' || String(s.scope).startsWith('session:')),
                    records: Number(s.records) || 0,
                    pendingEmbeds: Number(s.pendingEmbeds) || 0,
                    updatedAt: Number(s.updatedAt) || 0,
                    archived: s.archived === true,
                    archivedKind: s.archivedKind === 'project' ? 'project' : (s.archivedKind === 'session' ? 'session' : undefined),
                }))
                    .filter((row) => showArchived || !row.archived)
                    .filter((row) => needle === ''
                    || row.label.toLowerCase().includes(needle)
                    || row.scope.toLowerCase().includes(needle)
                    || row.description.toLowerCase().includes(needle)
                    || (row.name !== undefined && row.name.toLowerCase().includes(needle)))
                    .sort((a, b) => b.records - a.records || b.updatedAt - a.updatedAt || a.label.localeCompare(b.label));
            })();
            const archivedCount = scopes.filter((s) => s.archived === true).length;
            const viewSwitch = h('div', { className: 'row' }, h('div', { className: 'subtabs' }, h('button', {
                className: 'subtab' + (dataView === 'memories' ? ' on' : ''),
                onClick: () => setDataView('memories'),
            }, '记忆'), h('button', {
                className: 'subtab' + (dataView === 'scopes' ? ' on' : ''),
                onClick: () => setDataView('scopes'),
            }, '作用域')));
            const scopeToolbar = h('div', { className: 'row toolbar' }, h('input', {
                type: 'text',
                placeholder: '搜索作用域名称 / 用途 / 键',
                value: scopeQuery,
                onChange: (e) => setScopeQuery(e.target.value),
            }), h('button', { onClick: () => load(), disabled: loading }, loading ? '刷新中…' : '刷新'), archivedCount > 0
                ? h('button', {
                    className: 'linkbtn' + (showArchived ? ' on' : ''),
                    title: '归档的作用域不参与检索与注入；勾上才能在清单里看到并解除归档',
                    onClick: () => setShowArchived((v) => !v),
                }, `${showArchived ? '隐藏' : '显示'}已归档 ${archivedCount}`)
                : null, scopeQuery.trim() !== '' ? h('button', { className: 'linkbtn', onClick: () => setScopeQuery('') }, '清空筛选') : null);
            const scopeListBody = !loading && !error && scopeRows.length === 0
                ? h('div', { className: 'empty' }, scopeQuery.trim() !== '' ? '没有匹配的作用域' : '还没有作用域')
                : h('div', { className: 'list' }, scopeRows.map((row) => {
                    const editing = editingScope === row.scope;
                    return h('div', { className: 'scope-row', key: row.scope }, h('div', { className: 'scope-row-head' }, h('span', { className: 'scope-row-name', title: scopeTitle(row.scope, row.label) }, row.label), h('span', { className: 'badge' }, `${row.records} 条记忆`), row.archived
                        ? h('span', {
                            className: 'badge',
                            title: row.archivedKind === 'project'
                                ? '所属工作区已从侧边栏移除（或手动归档）：作用域与记忆被冻结；工作区重新加入时自动恢复，也可在这里解除归档'
                                : '所属会话已归档：作用域与记忆被冻结，取消归档后自动恢复读写',
                        }, '已归档')
                        : null, row.pendingEmbeds > 0
                        ? h('span', { className: 'pending', title: '待嵌入向量：向量服务就绪后会自动补上' }, `待嵌入 ${row.pendingEmbeds}`)
                        : null, scopeSaved === row.scope ? h('span', { className: 'meta-done' }, '已保存') : null, h('span', {
                        className: 'time',
                        title: row.updatedAt > 0 ? `最近更新 ${fmtTime(row.updatedAt)}` : '还没有记录',
                    }, row.updatedAt > 0 ? fmtTime(row.updatedAt) : '—')), editing
                        ? h('div', { className: 'scope-edit' }, h('label', null, '用途'), h('textarea', {
                            rows: 2,
                            value: scopeDraftDescription,
                            placeholder: '一句话说明这个作用域放什么；留空保存 = 清空，回退到按类型的默认描述',
                            onChange: (e) => setScopeDraftDescription(e.target.value),
                        }), row.canAlias
                            ? h('label', null, '别名（可选）')
                            : h('div', { className: 'hint' }, 'global / session 作用域不支持别名：显示名跟随类型与会话 id。'), row.canAlias
                            ? h('input', {
                                type: 'text',
                                value: scopeDraftName,
                                placeholder: '只影响显示与引用；留空保存 = 移除别名。不改作用域键本身。',
                                onChange: (e) => setScopeDraftName(e.target.value),
                            })
                            : null, scopeError !== '' ? h('div', { className: 'err' }, scopeError) : null, h('div', { className: 'scope-edit-actions' }, h('button', { disabled: scopeBusy, onClick: () => saveScopeEdit(row) }, scopeBusy ? '保存中…' : '保存'), h('button', { disabled: scopeBusy, onClick: cancelScopeEdit }, '取消')))
                        : h('div', { className: 'scope-row-desc' }, row.description === '' ? '（未填写用途）' : row.description, row.descriptionSource === 'default' ? h('span', { className: 'muted' }, ' · 默认描述') : null), editing
                        ? null
                        : h('div', { className: 'scope-row-foot' }, h('span', { className: 'scope-row-key', title: '作用域键：工具参数直接用它（自定义作用域传裸名）' }, row.scope), h('span', { style: { flex: 1 } }), row.records > 0
                            ? h('button', {
                                className: 'linkbtn',
                                title: '切到「记忆」并只看这个作用域',
                                onClick: () => openScopeRecords(row.scope),
                            }, '查看记忆')
                            : null, h('button', {
                            className: 'linkbtn',
                            title: '编辑这个作用域的用途与别名（别名可选）',
                            onClick: () => beginScopeEdit(row),
                        }, '编辑'), row.archived && row.archivedKind === 'project'
                            ? h('button', {
                                className: 'linkbtn',
                                title: '解除归档：这个作用域的记忆立刻重新参与检索与注入',
                                onClick: () => restoreArchivedScope(row.scope),
                            }, '解除归档')
                            : null));
                }));
            const scopeDescriptionMissing = scopes.length > 0
                && scopes.every((s) => !(typeof s.description === 'string' && s.description.trim() !== ''));
            const dataBody = h('div', { className: 'memp-body' }, viewSwitch, statsCard, h(CandidatesCard, { api, onChanged: () => { setPendingTick(0); load('', ''); } }), dataView === 'scopes' ? scopeToolbar : toolbar, dataView === 'scopes' ? null : searchNoteNode, dataView === 'scopes'
                ? (scopeDescriptionMissing
                    ? h('div', { className: 'hint' }, '当前 provider 没有返回作用域用途（升级 @pu-han/recallnest 后即可显示）。')
                    : null)
                : createForm, error ? h('div', { className: 'err' }, error) : null, h('div', {
                className: 'scroll' + ((dataView === 'scopes' ? scopeRows.length > 0 : records.length > 0) || loading ? '' : ' is-empty'),
            }, dataView === 'scopes' ? scopeListBody : listBody));
            const treeBody = h(MemoryTreeTab, {
                records,
                scopes,
                loading,
                error,
                onRefresh: () => { setPendingTick(0); load('', ''); },
            });
            return h('div', { className: 'memp' }, h('div', { className: 'tabs' }, h('button', { className: 'tab' + (tab === 'records' ? ' on' : ''), onClick: () => setTab('records') }, '服务'), h('button', { className: 'tab' + (tab === 'data' ? ' on' : ''), onClick: () => { if (tab !== 'data')
                    load(); setTab('data'); } }, '记录'), h('button', {
                className: 'tab' + (tab === 'tree' ? ' on' : ''),
                onClick: () => { if (tab !== 'tree')
                    load('', ''); setTab('tree'); },
            }, '记忆图'), h('button', {
                className: 'tab' + (tab === 'analysis' ? ' on' : ''),
                onClick: () => { if (tab !== 'analysis')
                    load('', ''); setTab('analysis'); },
            }, '关系分析'), h('button', {
                className: 'tab' + (tab === 'hooks' ? ' on' : ''),
                onClick: () => setTab('hooks'),
                title: '随规则记忆保存的校验脚本：保存前校验 / 保存后观察 / 注入前解析',
            }, '规则代码'), h('button', { className: 'tab' + (tab === 'settings' ? ' on' : ''), onClick: () => setTab('settings') }, '设置'), h('button', { className: 'tab' + (tab === 'audit' ? ' on' : ''), onClick: () => setTab('audit') }, '审计')), tab === 'analysis'
                ? h(AnalysisTab, { api, records, scopes })
                : tab === 'settings'
                    ? h(SettingsTab, {})
                    : tab === 'hooks'
                        ? h(HooksTab, {})
                        : tab === 'data'
                            ? dataBody
                            : tab === 'tree'
                                ? treeBody
                                : tab === 'audit'
                                    ? h(AuditTab, {
                                        scopes,
                                        records,
                                        openRecord,
                                        openSession,
                                        sessionInfo,
                                        audience,
                                        lockSession,
                                    })
                                    : overviewBody);
        }
        function SessionRecordsTab({ sessionId }) {
            const [records, setRecords] = React.useState([]);
            const [scopes, setScopes] = React.useState([]);
            const [blockedCount, setBlockedCount] = React.useState(0);
            const [workspaceKey, setWorkspaceKey] = React.useState('');
            const [showBlocked, setShowBlocked] = React.useState(false);
            const [loading, setLoading] = React.useState(true);
            const [error, setError] = React.useState('');
            const [notice, setNotice] = React.useState('');
            const labels = {};
            for (const entry of scopes) {
                if (entry && typeof entry.scope === 'string' && typeof entry.label === 'string')
                    labels[entry.scope] = entry.label;
            }
            const load = async (withBlocked) => {
                const wantBlocked = withBlocked !== undefined ? withBlocked : showBlocked;
                setLoading(true);
                setError('');
                try {
                    const params = new URLSearchParams({ session: sessionId });
                    if (wantBlocked)
                        params.set('blocked', '1');
                    const value = await api(`session-records?${params}`);
                    setRecords(Array.isArray(value.records) ? value.records : []);
                    setScopes(Array.isArray(value.scopes) ? value.scopes : []);
                    setBlockedCount(Number(value.blockedCount) || 0);
                    setWorkspaceKey(typeof value.workspace === 'string' ? value.workspace : '');
                }
                catch (e) {
                    setError(String(e.message || e));
                }
                setLoading(false);
            };
            React.useEffect(() => { load(false); }, [sessionId]);
            const unblock = async (rec) => {
                const level = rec.blockedLevel === 'workspace' ? 'workspace' : 'session';
                const workspace = workspaceKey !== ''
                    ? workspaceKey
                    : (typeof rec.scope === 'string' && rec.scope.startsWith('project:') ? rec.scope : '');
                const value = await api('blocks', {
                    level,
                    session: sessionId,
                    workspace,
                    scope: rec.scope,
                    ...(typeof rec.blockedId === 'string' && rec.blockedId !== '' ? { id: rec.blockedId } : {}),
                    restore: true,
                });
                const removed = Array.isArray(value?.removed) ? value.removed.reduce((sum, item) => sum + (Number(item?.removed) || 0), 0) : 0;
                setNotice(removed > 0 ? '已解除屏蔽' : '这条屏蔽已经不在了');
                setTimeout(() => setNotice(''), 2200);
                await load();
            };
            const scopeRows = scopes
                .filter((s) => s && typeof s.scope === 'string')
                .sort((a, b) => (Number(b.records) || 0) - (Number(a.records) || 0) || a.scope.localeCompare(b.scope));
            return h('div', { className: 'mem-recs' }, h('div', { className: 'mem-recs-toolbar' }, h('span', { className: 'muted' }, `本会话可见 ${scopeRows.length} 个作用域 · ${records.length} 条记忆`), h('span', { className: 'spacer' }), blockedCount > 0
                ? h('button', {
                    className: 'linkbtn' + (showBlocked ? ' on' : ''),
                    title: '被 Agent 屏蔽的记录不参与检索与注入；勾上才显示，并可在卡片里解除',
                    onClick: () => { const next = !showBlocked; setShowBlocked(next); load(next); },
                }, `${showBlocked ? '隐藏' : '显示'}已屏蔽 ${blockedCount}`)
                : null, h('button', { onClick: () => load(), disabled: loading }, loading ? '刷新中…' : '刷新'), notice !== '' ? h('span', { className: 'meta-done' }, notice) : null), scopeRows.length > 0
                ? h('div', { className: 'mem-recs-scopes' }, scopeRows.map((row) => h('span', {
                    key: row.scope,
                    className: 'badge scope' + (row.blocked ? ' blocked' : ''),
                    title: scopeTitle(row.scope, scopeLabel(row.scope, labels))
                        + (row.blocked ? `\n已屏蔽（${row.blockedLevel === 'workspace' ? '工作区级' : '会话级'}）：本会话不会检索 / 注入它` : ''),
                }, `${scopeLabel(row.scope, labels)} · ${Number(row.records) || 0}`)))
                : null, error ? h('div', { className: 'err' }, error) : null, h('div', { className: 'mem-recs-scroll' + (records.length > 0 || loading ? '' : ' is-empty') }, records.length === 0 && !loading
                ? h('div', { className: 'empty' }, error === '' ? '这个会话的可见域里还没有记忆' : '加载失败')
                : h('div', { className: 'list' }, records.map((rec) => h(RecordCard, {
                    key: rec.id,
                    rec,
                    labels,
                    vectorOn: false,
                    onSaved: () => load(),
                    onDeleted: () => load(),
                    onUnblock: unblock,
                })))));
        }
        function MemoryAuditView({ sessionId, openView, sessionInfo }) {
            const [view, setView] = React.useState('records');
            const openTrajectory = (focus) => {
                try {
                    if (typeof openView === 'function') {
                        openView('trajectory', focus);
                        return { opened: true, focused: focus !== undefined };
                    }
                }
                catch (error) { noteClientError('client', error); }
                return { opened: false, focused: false };
            };
            return h('div', {
                className: 'memp mem-view',
                'data-conversation-composer-overlay': '',
            }, h('div', { className: 'mem-view-head' }, h('div', { className: 'subtabs' }, h('button', {
                className: 'subtab' + (view === 'records' ? ' on' : ''),
                onClick: () => setView('records'),
            }, '记录'), h('button', {
                className: 'subtab' + (view === 'audit' ? ' on' : ''),
                onClick: () => setView('audit'),
            }, '审计')), h('span', { className: 'muted' }, view === 'records'
                ? '本会话权限范围内的记忆；被屏蔽的可以点开「显示已屏蔽」再解除。'
                : '本会话的注入评估、投递与记忆工具调用；选中一条可在轨迹里精确定位。'), h('span', { className: 'spacer' }), h('button', {
                className: 'linkbtn',
                onClick: () => openMemoryAuditPanel({ sessionId }),
            }, '打开完整面板')), h('div', { className: 'mem-view-body' }, view === 'records'
                ? h(SessionRecordsTab, { sessionId })
                : h(AuditTab, {
                    scopes: [],
                    records: [],
                    sessionInfo,
                    lockSession: sessionId,
                    audience: 'view',
                    openTrajectory,
                })));
        }
        function TrajectoryMemoryBadge() {
            const [badge, setBadge] = React.useState(null);
            const cache = React.useRef(new Map());
            React.useEffect(() => {
                let disposed = false;
                let raf = 0;
                const rafFn = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : ((fn) => setTimeout(fn, 16));
                const cancelFn = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : ((id) => clearTimeout(id));
                const schedule = () => {
                    if (disposed || raf !== 0)
                        return;
                    raf = rafFn(() => { raf = 0; tick(); });
                };
                const tick = () => {
                    try {
                        if (typeof document === 'undefined' || typeof window === 'undefined')
                            return;
                        const row = document.querySelector('tr[data-selected="true"][data-trajectory-row-key]');
                        const callId = trajectoryRowCallId(row);
                        const sessionId = currentSessionId();
                        if (!row || callId === undefined || sessionId === undefined) {
                            setBadge(null);
                            return;
                        }
                        const rect = row.getBoundingClientRect();
                        const clip = trajectoryRowClip(row);
                        if (clip !== null && (rect.top < clip.top - 0.5 || rect.bottom > clip.bottom + 0.5)) {
                            setBadge(null);
                            return;
                        }
                        const position = {
                            top: Math.max(4, rect.top + 4),
                            left: Math.max(8, Math.min(window.innerWidth - 132, rect.right - 122)),
                        };
                        const key = `${sessionId}|${callId}`;
                        const cached = cache.current.get(key);
                        const now = Date.now();
                        if (cached && cached.pending === true)
                            return;
                        if (cached && now - cached.at < 4000) {
                            setBadge(cached.entries.length === 0 ? null : { ...position, sessionId, callId, entries: cached.entries });
                            return;
                        }
                        cache.current.set(key, { at: now, pending: true, entries: [] });
                        api(`audit?session=${encodeURIComponent(sessionId)}&operation=${encodeURIComponent(callId)}&limit=20`)
                            .then((value) => {
                            const entries = value && Array.isArray(value.entries) ? value.entries : [];
                            cache.current.set(key, { at: Date.now(), pending: false, entries });
                            if (!disposed)
                                schedule();
                        })
                            .catch(() => {
                            cache.current.set(key, { at: Date.now(), pending: false, entries: [] });
                        });
                    }
                    catch (error) { noteClientError('client', error); }
                };
                let observer = null;
                try {
                    observer = new MutationObserver(schedule);
                    observer.observe(document.body, {
                        childList: true,
                        subtree: true,
                        attributes: true,
                        attributeFilter: ['data-selected'],
                    });
                }
                catch {
                    observer = null;
                }
                const onScroll = () => schedule();
                let onResize = onScroll;
                try {
                    window.addEventListener('scroll', onScroll, true);
                    window.addEventListener('resize', onResize);
                }
                catch (error) { noteClientError('client', error); }
                schedule();
                return () => {
                    disposed = true;
                    if (raf !== 0)
                        cancelFn(raf);
                    try {
                        observer?.disconnect();
                    }
                    catch (error) { noteClientError('client', error); }
                    try {
                        window.removeEventListener('scroll', onScroll, true);
                        window.removeEventListener('resize', onResize);
                    }
                    catch (error) { noteClientError('client', error); }
                };
            }, []);
            if (badge === null)
                return null;
            return h('button', {
                className: 'mem-traj-chip',
                style: { top: badge.top, left: badge.left },
                title: '这次工具调用有记忆审计记录；点击在记忆面板里查看',
                onClick: () => {
                    openMemoryAuditPanel({
                        sessionId: badge.sessionId,
                        callId: badge.callId,
                        ...(badge.entries[0]?.id ? { entryId: badge.entries[0].id } : {}),
                    });
                    setBadge(null);
                },
            }, h('span', { className: 'dot' }), `记忆 ${badge.entries.length}`);
        }
        function TrajectoryMemoryMarks() {
            const [marks, setMarks] = React.useState([]);
            const cacheRef = React.useRef(new Map());
            React.useEffect(() => {
                let disposed = false;
                let raf = 0;
                const rafFn = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : ((fn) => setTimeout(fn, 16));
                const cancelFn = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : ((id) => clearTimeout(id));
                const same = (a, b) => a.length === b.length && a.every((mark, index) => {
                    const other = b[index];
                    return other !== undefined
                        && mark.callId === other.callId
                        && Math.abs(mark.top - other.top) < 1
                        && Math.abs(mark.left - other.left) < 1
                        && mark.count === other.count;
                });
                const tick = () => {
                    try {
                        if (disposed || typeof document === 'undefined' || typeof window === 'undefined')
                            return;
                        const sessionId = currentSessionId();
                        if (sessionId === undefined) {
                            setMarks((prev) => prev.length === 0 ? prev : []);
                            return;
                        }
                        const rows = [...document.querySelectorAll('tr[data-trajectory-row-key]')];
                        if (rows.length === 0) {
                            setMarks((prev) => prev.length === 0 ? prev : []);
                            return;
                        }
                        const visible = new Map();
                        for (const row of rows) {
                            const callId = trajectoryRowCallId(row);
                            if (callId === undefined)
                                continue;
                            const rect = row.getBoundingClientRect();
                            if (rect.bottom < 0 || rect.top > window.innerHeight || rect.height <= 0)
                                continue;
                            const clip = trajectoryRowClip(row);
                            if (clip !== null && (rect.top < clip.top - 0.5 || rect.bottom > clip.bottom + 0.5))
                                continue;
                            visible.set(callId, rect);
                        }
                        if (visible.size === 0) {
                            setMarks((prev) => prev.length === 0 ? prev : []);
                            return;
                        }
                        const cached = cacheRef.current.get(sessionId);
                        const now = Date.now();
                        if (cached && cached.pending === true)
                            return;
                        if (!cached || now - cached.at > 3000) {
                            cacheRef.current.set(sessionId, { at: now, pending: true, byOp: new Map() });
                            api(`audit?session=${encodeURIComponent(sessionId)}&limit=200`)
                                .then((value) => {
                                const byOp = new Map();
                                const entries = value && Array.isArray(value.entries) ? value.entries : [];
                                for (const entry of entries) {
                                    const callId = auditEntryCallId(entry);
                                    if (callId !== undefined)
                                        byOp.set(callId, (byOp.get(callId) ?? 0) + 1);
                                }
                                cacheRef.current.set(sessionId, { at: Date.now(), pending: false, byOp });
                                if (!disposed)
                                    schedule();
                            })
                                .catch(() => {
                                cacheRef.current.set(sessionId, { at: Date.now(), pending: false, byOp: new Map() });
                            });
                            if (!cached)
                                return;
                        }
                        const byOp = cached && cached.byOp instanceof Map ? cached.byOp : null;
                        if (byOp === null)
                            return;
                        const next = [];
                        for (const [callId, rect] of visible) {
                            const count = byOp.get(callId);
                            if (count === undefined)
                                continue;
                            next.push({
                                callId,
                                count,
                                top: Math.max(2, rect.top + (rect.height - 16) / 2),
                                left: Math.max(2, rect.left + 22),
                                sessionId,
                            });
                        }
                        setMarks((prev) => same(prev, next) ? prev : next);
                    }
                    catch (error) { noteClientError('client', error); }
                };
                const schedule = () => {
                    if (disposed || raf !== 0)
                        return;
                    raf = rafFn(() => { raf = 0; tick(); });
                };
                let observer = null;
                try {
                    observer = new MutationObserver(schedule);
                    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-selected'] });
                }
                catch {
                    observer = null;
                }
                const onScroll = () => schedule();
                let timer = null;
                try {
                    window.addEventListener('scroll', onScroll, true);
                    window.addEventListener('resize', onScroll);
                    timer = setInterval(tick, 800);
                }
                catch (error) { noteClientError('client', error); }
                schedule();
                return () => {
                    disposed = true;
                    if (raf !== 0)
                        cancelFn(raf);
                    if (timer !== null)
                        clearInterval(timer);
                    try {
                        observer?.disconnect();
                    }
                    catch (error) { noteClientError('client', error); }
                    try {
                        window.removeEventListener('scroll', onScroll, true);
                        window.removeEventListener('resize', onScroll);
                    }
                    catch (error) { noteClientError('client', error); }
                };
            }, []);
            if (marks.length === 0)
                return null;
            return h(React.Fragment, null, marks.map((mark) => h('button', {
                key: `${mark.sessionId}:${mark.callId}`,
                className: 'mem-traj-mark',
                style: { top: mark.top, left: mark.left },
                title: `这次调用有 ${mark.count} 条记忆审计；点击在记忆面板里查看`,
                onClick: (event) => {
                    try {
                        event.stopPropagation();
                    }
                    catch (error) { noteClientError('client', error); }
                    openMemoryAuditPanel({ sessionId: mark.sessionId, callId: mark.callId });
                },
            }, h('svg', { width: 12, height: 12, viewBox: NAV_VIEW_BOX, fill: 'none', 'aria-hidden': 'true' }, h('rect', { ...NAV_FRAME, fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 }), h('path', { d: NAV_RING, fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' })))));
        }
        function TrajectoryDetailAudit() {
            const [layout, setLayout] = React.useState({
                visible: false, tabTop: 0, tabLeft: 0, tabWidth: 88, paneTop: 0, paneLeft: 0, paneWidth: 0, paneHeight: 0,
            });
            const [open, setOpen] = React.useState(false);
            const [callId, setCallId] = React.useState(undefined);
            const [sessionId, setSessionId] = React.useState(undefined);
            const [entries, setEntries] = React.useState([]);
            const [loading, setLoading] = React.useState(false);
            const [error, setError] = React.useState('');
            const layoutRef = React.useRef(layout);
            const openRef = React.useRef(false);
            const keyRef = React.useRef('');
            const cacheRef = React.useRef(new Map());
            const setOpenBoth = (value) => { openRef.current = value; setOpen(value); };
            const loadAudit = (sid, cid) => {
                const key = `${sid}|${cid}`;
                const cached = cacheRef.current.get(key);
                if (cached && cached.pending === true)
                    return;
                if (cached && Date.now() - cached.at < 4000) {
                    setEntries(cached.entries);
                    setLoading(false);
                    setError('');
                    return;
                }
                cacheRef.current.set(key, { at: Date.now(), pending: true, entries: [] });
                setLoading(true);
                setError('');
                api(`audit?session=${encodeURIComponent(sid)}&operation=${encodeURIComponent(cid)}&limit=50`)
                    .then((value) => {
                    const list = value && Array.isArray(value.entries) ? value.entries : [];
                    cacheRef.current.set(key, { at: Date.now(), pending: false, entries: list });
                    if (keyRef.current === key) {
                        setEntries(list);
                        setLoading(false);
                    }
                })
                    .catch((reason) => {
                    cacheRef.current.set(key, { at: Date.now(), pending: false, entries: [] });
                    if (keyRef.current === key) {
                        setEntries([]);
                        setLoading(false);
                        setError(String(reason?.message || reason));
                    }
                });
            };
            React.useEffect(() => {
                let disposed = false;
                let raf = 0;
                const rafFn = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : ((fn) => setTimeout(fn, 16));
                const cancelFn = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : ((id) => clearTimeout(id));
                const apply = (next) => {
                    const prev = layoutRef.current;
                    if (prev.visible === next.visible
                        && Math.abs(prev.tabTop - next.tabTop) < 1
                        && Math.abs(prev.tabLeft - next.tabLeft) < 1
                        && Math.abs(prev.paneTop - next.paneTop) < 1
                        && Math.abs(prev.paneLeft - next.paneLeft) < 1
                        && Math.abs(prev.paneWidth - next.paneWidth) < 1
                        && Math.abs(prev.paneHeight - next.paneHeight) < 1)
                        return;
                    layoutRef.current = next;
                    setLayout(next);
                };
                const hide = () => {
                    apply({ visible: false, tabTop: 0, tabLeft: 0, tabWidth: 88, paneTop: 0, paneLeft: 0, paneWidth: 0, paneHeight: 0 });
                    keyRef.current = '';
                };
                const tick = () => {
                    try {
                        if (disposed || typeof document === 'undefined' || typeof window === 'undefined')
                            return;
                        const details = document.querySelector('[class*="_details"]');
                        if (details === null) {
                            hide();
                            return;
                        }
                        const tabs = details.querySelector('[class*="_detailTabs"]');
                        const body = details.querySelector('[class*="_detailBody"]');
                        const row = document.querySelector('tr[data-selected="true"][data-trajectory-row-key]');
                        if (tabs === null || body === null || row === null) {
                            hide();
                            return;
                        }
                        const detailsRect = details.getBoundingClientRect();
                        const tabsRect = tabs.getBoundingClientRect();
                        if (detailsRect.width < 220 || detailsRect.height < 120 || tabsRect.height === 0) {
                            hide();
                            return;
                        }
                        const sid = currentSessionId();
                        if (sid === undefined) {
                            hide();
                            return;
                        }
                        if (tabs.style.paddingRight !== '96px')
                            tabs.style.paddingRight = '96px';
                        const cid = trajectoryRowCallId(row);
                        const key = `${sid}|${cid ?? ''}`;
                        if (key !== keyRef.current) {
                            keyRef.current = key;
                            setCallId(cid);
                            setSessionId(sid);
                            setOpenBoth(false);
                            if (cid === undefined) {
                                setEntries([]);
                                setLoading(false);
                                setError('');
                            }
                            else {
                                loadAudit(sid, cid);
                            }
                        }
                        const tabWidth = 88;
                        const tabTop = tabsRect.top + 4;
                        const tabLeft = Math.max(0, tabsRect.right - tabWidth - 4);
                        const paneTop = tabsRect.bottom;
                        const paneLeft = detailsRect.left;
                        const paneWidth = detailsRect.width;
                        const composerSeat = document.querySelector('[class*="_composerSeat"]');
                        const composerRect = composerSeat ? composerSeat.getBoundingClientRect() : null;
                        const paneBottom = composerRect !== null && composerRect.height > 0
                            ? Math.min(detailsRect.bottom, composerRect.top)
                            : detailsRect.bottom;
                        const paneHeight = Math.max(0, paneBottom - tabsRect.bottom);
                        apply({ visible: true, tabTop, tabLeft, tabWidth, paneTop, paneLeft, paneWidth, paneHeight });
                    }
                    catch (error) { noteClientError('client', error); }
                };
                const schedule = () => {
                    if (disposed || raf !== 0)
                        return;
                    raf = rafFn(() => { raf = 0; tick(); });
                };
                let observer = null;
                try {
                    observer = new MutationObserver(schedule);
                    observer.observe(document.body, {
                        childList: true,
                        subtree: true,
                        attributes: true,
                        attributeFilter: ['data-selected', 'class', 'style'],
                    });
                }
                catch {
                    observer = null;
                }
                const onScroll = () => schedule();
                let timer = null;
                try {
                    window.addEventListener('scroll', onScroll, true);
                    window.addEventListener('resize', onScroll);
                    timer = setInterval(tick, 700);
                }
                catch (error) { noteClientError('client', error); }
                const onDocClick = (event) => {
                    try {
                        const target = event.target;
                        if (!target || typeof target.closest !== 'function')
                            return;
                        if (target.closest('.mem-traj-audit-tab') || target.closest('.mem-traj-audit-pane'))
                            return;
                        if (target.closest('[class*="_detailTab"]'))
                            setOpenBoth(false);
                    }
                    catch (error) { noteClientError('client', error); }
                };
                try {
                    document.addEventListener('click', onDocClick, true);
                }
                catch (error) { noteClientError('client', error); }
                schedule();
                return () => {
                    disposed = true;
                    if (raf !== 0)
                        cancelFn(raf);
                    if (timer !== null)
                        clearInterval(timer);
                    try {
                        observer?.disconnect();
                    }
                    catch (error) { noteClientError('client', error); }
                    try {
                        window.removeEventListener('scroll', onScroll, true);
                        window.removeEventListener('resize', onScroll);
                        document.removeEventListener('click', onDocClick, true);
                    }
                    catch (error) { noteClientError('client', error); }
                };
            }, []);
            if (!layout.visible)
                return null;
            const toggle = () => setOpenBoth(!openRef.current);
            const close = () => setOpenBoth(false);
            const openInPanel = (entryId) => {
                openMemoryAuditPanel({
                    sessionId,
                    ...(callId !== undefined ? { callId } : {}),
                    ...(entryId !== undefined ? { entryId } : {}),
                });
            };
            const rowView = (entry) => {
                const ids = entry.selected && Array.isArray(entry.selected.contentIds) ? entry.selected.contentIds : [];
                const outcome = auditOutcomeMeta(entry.outcome);
                return h('button', {
                    key: entry.id,
                    className: 'mem-traj-audit-row',
                    title: `${fmtTime(entry.at)} · ${entry.trigger || entry.stage || ''}`,
                    onClick: () => openInPanel(entry.id),
                }, h('div', { className: 'mem-traj-audit-row-top' }, h('span', { className: 't' }, shortTime(entry.at)), h('span', { className: 'ch' }, `${auditChannelLabel(entry.channel)} · ${entry.kind || 'event'}`), h('span', { className: 'spacer' }), h('span', { className: `audit-pill ${outcome.tone}` }, outcome.label)), h('div', { className: 'mem-traj-audit-row-meta' }, `${entry.trigger || '—'}${entry.stage ? ` / ${entry.stage}` : ''}`
                    + (entry.delivery ? ` · ${auditDeliveryMeta(entry).label}` : '')
                    + (entry.candidates !== undefined ? ` · 候选 ${entry.candidates}` : '')
                    + (entry.selected && entry.selected.count !== undefined ? ` · 选中 ${entry.selected.count}` : '')), ids.length > 0
                    ? h('div', { className: 'mem-traj-audit-row-ids' }, ids.slice(0, 4).map((id) => h('span', { className: 'audit-id', key: id }, String(id).length > 14 ? `${String(id).slice(0, 10)}…` : String(id))), ids.length > 4 ? h('span', { className: 'audit-id-sub' }, `+${ids.length - 4}`) : null)
                    : null);
            };
            return h(React.Fragment, null, h('button', {
                className: 'mem-traj-audit-tab' + (open ? ' on' : ''),
                style: { top: layout.tabTop, left: layout.tabLeft, width: layout.tabWidth },
                title: callId === undefined ? '这条记录没有 callId 锚点，可打开本会话记忆审计' : `查看这次调用的记忆审计（${callId}）`,
                onClick: toggle,
            }, `记忆审计${entries.length > 0 ? ` ${entries.length}` : ''}`), open
                ? h('div', {
                    className: 'memp mem-traj-audit-pane',
                    style: {
                        top: layout.paneTop,
                        left: layout.paneLeft,
                        width: layout.paneWidth,
                        height: layout.paneHeight,
                    },
                }, h('div', { className: 'mem-traj-audit-pane-head' }, h('b', null, '记忆审计'), callId !== undefined ? h('span', { className: 'mono', title: callId }, callId.length > 20 ? `${callId.slice(0, 18)}…` : callId) : null, h('span', { className: 'spacer' }), h('button', { className: 'linkbtn', onClick: close }, '返回轨迹')), h('div', { className: 'mem-traj-audit-pane-body' }, loading
                    ? h('div', { className: 'mem-traj-audit-empty' }, '加载审计…')
                    : error
                        ? h('div', { className: 'mem-traj-audit-empty' }, `加载失败：${error}`)
                        : entries.length === 0
                            ? h('div', { className: 'mem-traj-audit-empty' }, callId === undefined
                                ? '这条轨迹记录没有 callId 锚点，无法精确过滤；可以打开本会话记忆审计，按轮次/步骤查找。'
                                : '这次调用没有记忆审计记录（可能发生在审计开启前，或已被容量策略淘汰）。')
                            : entries.map(rowView)), h('div', { className: 'mem-traj-audit-pane-foot' }, h('span', { className: 'muted' }, entries.length > 0 ? `${entries.length} 条` : ''), h('span', { className: 'spacer' }), h('button', { onClick: () => openInPanel(entries[0]?.id) }, '打开本会话记忆审计')))
                : null);
        }
        const inject = ['slots'];
        function MemoryPage({ openSession, sessionInfo } = {}) {
            return h('div', { className: 'mem-page' }, h('div', { className: 'mem-page-head' }, h('h2', null, '记忆系统')), h(MemoryPanel, { openSession, sessionInfo, audience: 'panel' }));
        }
        const NAV_ICON_NS = 'http://www.w3.org/2000/svg';
        const NAV_VIEW_BOX = '0 0 16 16';
        const NAV_RING = 'M7.35 6.87 A1.52 1.52 0 0 1 9.51 7.13 A1.96 1.96 0 0 1 9.09 9.89 A2.41 2.41 0 0 1 5.72 9.31 A2.85 2.85 0 0 1 6.46 5.34 A3.29 3.29 0 0 1 11.04 6.24 A3.74 3.74 0 0 1 9.98 11.43 A4.18 4.18 0 0 1 4.19 10.20';
        const NAV_FRAME = { x: 1.65, y: 1.65, width: 12.7, height: 12.7, rx: 3.8 };
        function NavLineIcon({ size = 16 } = {}) {
            return h('svg', { width: size, height: size, viewBox: NAV_VIEW_BOX, fill: 'none', 'aria-hidden': 'true' }, h('rect', { ...NAV_FRAME, fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 }), h('path', { d: NAV_RING, fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round' }));
        }
        function MemoryVisibilityButton({ sessionId } = {}) {
            const [open, setOpen] = React.useState(false);
            const [loading, setLoading] = React.useState(false);
            const [busy, setBusy] = React.useState(false);
            const [error, setError] = React.useState('');
            const [data, setData] = React.useState(null);
            const [level, setLevel] = React.useState('normal');
            const [entries, setEntries] = React.useState({});
            const [savedEntries, setSavedEntries] = React.useState({});
            const [pendingRevoke, setPendingRevoke] = React.useState({});
            const [perms, setPerms] = React.useState({});
            const [bound, setBound] = React.useState({});
            const [bindBusy, setBindBusy] = React.useState('');
            const [defaultBound, setDefaultBound] = React.useState({});
            const [catalog, setCatalog] = React.useState([]);
            const [search, setSearch] = React.useState('');
            const [anchor, setAnchor] = React.useState(null);
            const [grants, setGrants] = React.useState([]);
            const [grantBusy, setGrantBusy] = React.useState('');
            const [grantError, setGrantError] = React.useState('');
            const wrapRef = React.useRef(null);
            const popRef = React.useRef(null);
            React.useEffect(() => {
                if (!open)
                    return undefined;
                if (typeof document === 'undefined' || typeof document.addEventListener !== 'function')
                    return undefined;
                const inside = (node, target) => Boolean(node && typeof node.contains === 'function' && node.contains(target));
                const onDown = (event) => {
                    try {
                        const target = event ? event.target : null;
                        if (inside(wrapRef.current, target) || inside(popRef.current, target))
                            return;
                        setOpen(false);
                    }
                    catch (error) { noteClientError('client', error); }
                };
                const onKey = (event) => { if (event && event.key === 'Escape')
                    setOpen(false); };
                document.addEventListener('mousedown', onDown);
                document.addEventListener('keydown', onKey);
                return () => {
                    try {
                        document.removeEventListener('mousedown', onDown);
                        document.removeEventListener('keydown', onKey);
                    }
                    catch (error) { noteClientError('client', error); }
                };
            }, [open]);
            const applyPayload = (value) => {
                if (!value || typeof value !== 'object')
                    return;
                setData(value);
                const config = (value.override && typeof value.override === 'object' && !Array.isArray(value.override))
                    ? value.override
                    : (value.effective && typeof value.effective === 'object' && !Array.isArray(value.effective) ? value.effective : null);
                setLevel(config && (config.level === 'absolute' || config.level === 'none') ? config.level : 'normal');
                const selected = new Set();
                const selectedRules = config && Array.isArray(config.scopes) ? config.scopes : [];
                for (const rule of selectedRules) {
                    const scope = typeof rule === 'string' ? rule : rule && typeof rule.scope === 'string' ? rule.scope : '';
                    if (scope !== '')
                        selected.add(scope);
                }
                if (selected.size === 0 && Array.isArray(value.defaults)) {
                    for (const scope of value.defaults)
                        if (typeof scope === 'string' && scope !== '')
                            selected.add(scope);
                }
                const nextCatalog = [];
                const seen = new Set();
                for (const item of Array.isArray(value.scopes) ? value.scopes : []) {
                    if (!item || typeof item.scope !== 'string' || item.scope === '' || seen.has(item.scope))
                        continue;
                    seen.add(item.scope);
                    nextCatalog.push(item);
                }
                for (const scope of selected) {
                    if (seen.has(scope))
                        continue;
                    seen.add(scope);
                    nextCatalog.push({ scope, label: scopeDisplayName(scope), records: 0 });
                }
                if (selected.size === 0) {
                    for (const item of nextCatalog) {
                        if (item.scope === 'global' || item.scope.startsWith('session:') || item.scope.startsWith('project:')) {
                            selected.add(item.scope);
                        }
                    }
                }
                const nextEntries = {};
                for (const item of nextCatalog)
                    nextEntries[item.scope] = selected.has(item.scope);
                const ruleByScope = new Map();
                for (const rule of selectedRules) {
                    const scope = typeof rule === 'string' ? rule : rule && typeof rule.scope === 'string' ? rule.scope : '';
                    if (scope !== '' && !ruleByScope.has(scope))
                        ruleByScope.set(scope, rule);
                }
                const boundSet = new Set((Array.isArray(value.bindings) ? value.bindings : [])
                    .filter((scope) => typeof scope === 'string' && scope !== ''));
                const defaultSet = new Set((Array.isArray(value.defaultScopes)
                    ? value.defaultScopes
                    : (Array.isArray(value.defaults) ? value.defaults : []).filter((scope) => typeof scope === 'string'
                        && (scope === 'global' || scope.startsWith('session:') || scope.startsWith('project:'))))
                    .filter((scope) => typeof scope === 'string' && scope !== ''));
                const nextPerms = {};
                const nextBound = {};
                const nextDefaultBound = {};
                for (const item of nextCatalog) {
                    const rule = ruleByScope.get(item.scope);
                    nextPerms[item.scope] = {
                        read: rule ? rule.read !== false : item.read !== false,
                        write: rule ? rule.write !== false : item.write !== false,
                    };
                    nextBound[item.scope] = boundSet.has(item.scope);
                    nextDefaultBound[item.scope] = defaultSet.has(item.scope) || item.defaultBound === true;
                }
                setCatalog(nextCatalog);
                setEntries(nextEntries);
                setSavedEntries({ ...nextEntries });
                setPerms(nextPerms);
                setBound(nextBound);
                setDefaultBound(nextDefaultBound);
            };
            const load = () => {
                setLoading(true);
                setError('');
                api(`visibility?session=${encodeURIComponent(sessionId)}`)
                    .then(applyPayload)
                    .catch((e) => setError(String((e && e.message) || e)))
                    .finally(() => setLoading(false));
            };
            React.useEffect(() => {
                if (typeof sessionId !== 'string' || sessionId === '')
                    return;
                load();
            }, [sessionId]);
            const toggle = (event) => {
                if (open) {
                    setOpen(false);
                    return;
                }
                let nextAnchor = null;
                try {
                    const rect = event && event.currentTarget && event.currentTarget.getBoundingClientRect
                        ? event.currentTarget.getBoundingClientRect()
                        : null;
                    if (rect)
                        nextAnchor = { left: rect.left, top: rect.top };
                }
                catch {
                    nextAnchor = null;
                }
                setAnchor(nextAnchor);
                setSearch('');
                setOpen(true);
                load();
            };
            const loadGrants = () => {
                if (typeof sessionId !== 'string' || sessionId === '')
                    return;
                api(`grants?session=${encodeURIComponent(sessionId)}`)
                    .then((value) => {
                    setGrants(Array.isArray(value.grants) ? value.grants : []);
                    setGrantError('');
                })
                    .catch((e) => setGrantError(String((e && e.message) || e)));
            };
            React.useEffect(() => {
                if (typeof sessionId !== 'string' || sessionId === '')
                    return undefined;
                setGrants([]);
                loadGrants();
                if (typeof setInterval !== 'function')
                    return undefined;
                const timer = setInterval(() => {
                    if (typeof document !== 'undefined' && document.hidden)
                        return;
                    loadGrants();
                }, 3000);
                return () => clearInterval(timer);
            }, [sessionId]);
            React.useEffect(() => {
                if (open)
                    return;
                setPendingRevoke((prev) => (Object.keys(prev).length === 0 ? prev : {}));
                setGrantError((prev) => (prev === '' ? prev : ''));
                setEntries((prev) => {
                    const keys = Object.keys(prev);
                    const next = {};
                    let changed = false;
                    for (const scope of keys) {
                        next[scope] = Boolean(savedEntries[scope]);
                        if (next[scope] !== prev[scope])
                            changed = true;
                    }
                    return changed ? next : prev;
                });
            }, [open, savedEntries]);
            const revokeGrant = (grant) => {
                if (!grant || grant.inherited === true)
                    return Promise.resolve();
                const id = typeof grant.id === 'string' ? grant.id : '';
                if (id === '')
                    return Promise.resolve();
                const owner = typeof grant.ownerSession === 'string' && grant.ownerSession !== '' ? grant.ownerSession : sessionId;
                setGrantBusy(id);
                setGrantError('');
                return api('grants', { session: owner, id, view: sessionId })
                    .then((value) => setGrants(Array.isArray(value.grants) ? value.grants : []))
                    .catch((e) => setGrantError(String((e && e.message) || e)))
                    .finally(() => setGrantBusy(''));
            };
            const toggleScope = (scope) => {
                const grant = grantsByScope.get(scope);
                if (!grant) {
                    setEntries((prev) => ({ ...prev, [scope]: !prev[scope] }));
                    return;
                }
                if (grant.inherited === true) {
                    setEntries((prev) => ({ ...prev, [scope]: true }));
                    setGrantError('继承自父会话的授权需要到父会话撤销');
                    return;
                }
                const pending = Boolean(pendingRevoke[scope]);
                setPendingRevoke((prev) => {
                    const next = { ...prev };
                    if (pending)
                        delete next[scope];
                    else
                        next[scope] = true;
                    return next;
                });
                setEntries((prev) => ({ ...prev, [scope]: pending ? Boolean(savedEntries[scope]) : false }));
            };
            const togglePerm = (scope, key) => {
                setPerms((prev) => {
                    const current = prev[scope] ?? { read: true, write: true };
                    return { ...prev, [scope]: { ...current, [key]: !current[key] } };
                });
            };
            const toggleBound = (scope) => {
                if (typeof sessionId !== 'string' || sessionId === '')
                    return;
                if (bindBusy !== '')
                    return;
                if (defaultBound[scope] || String(scope).startsWith('session:'))
                    return;
                const previous = { ...bound };
                const nextBound = { ...bound, [scope]: !bound[scope] };
                const bindings = catalog
                    .filter((item) => nextBound[item.scope] && !defaultBound[item.scope] && !String(item.scope).startsWith('session:'))
                    .map((item) => item.scope);
                setBound(nextBound);
                setBindBusy(scope);
                setError('');
                api('bindings', { session: sessionId, bindings })
                    .then((value) => {
                    const saved = Array.isArray(value && value.bindings) ? value.bindings : bindings;
                    const confirmed = {};
                    for (const item of catalog) {
                        confirmed[item.scope] = defaultBound[item.scope] === true || saved.includes(item.scope);
                    }
                    setBound(confirmed);
                    setData((prev) => (prev && typeof prev === 'object' ? { ...prev, bindings: saved } : prev));
                })
                    .catch((e) => {
                    setBound(previous);
                    setError(String((e && e.message) || e));
                })
                    .finally(() => setBindBusy(''));
            };
            const selectAll = () => {
                setEntries((prev) => {
                    const next = { ...prev };
                    for (const key of Object.keys(next))
                        next[key] = true;
                    return next;
                });
                setPendingRevoke({});
            };
            const clearAll = () => {
                setEntries((prev) => {
                    const next = { ...prev };
                    for (const key of Object.keys(next))
                        next[key] = false;
                    return next;
                });
                const next = {};
                let inherited = 0;
                for (const grant of Array.isArray(grants) ? grants : []) {
                    if (!grant || typeof grant.scope !== 'string' || grant.scope === '')
                        continue;
                    if (grant.inherited === true) {
                        inherited += 1;
                        continue;
                    }
                    next[grant.scope] = true;
                }
                setPendingRevoke(next);
                if (inherited > 0)
                    setGrantError('继承自父会话的授权需要到父会话撤销');
            };
            const save = (config, revokeFirst) => {
                setBusy(true);
                setError('');
                const bindings = catalog
                    .filter((item) => bound[item.scope] && !defaultBound[item.scope] && !String(item.scope).startsWith('session:'))
                    .map((item) => item.scope);
                let chain = Promise.resolve();
                for (const grant of Array.isArray(revokeFirst) ? revokeFirst : []) {
                    chain = chain.then(() => revokeGrant(grant));
                }
                chain
                    .then(() => api('visibility', { session: sessionId, visibility: config, bindings }))
                    .then((value) => {
                    applyPayload(value);
                    setPendingRevoke({});
                    setOpen(false);
                })
                    .catch((e) => setError(String((e && e.message) || e)))
                    .finally(() => setBusy(false));
            };
            const saveDraft = () => {
                const scopes = catalog.filter((item) => entries[item.scope]).map((item) => ({
                    scope: item.scope,
                    read: perms[item.scope]?.read !== false,
                    write: perms[item.scope]?.write !== false,
                }));
                if (scopes.length === 0) {
                    setError('至少选择一个可见范围');
                    return;
                }
                const pendingGrants = Object.keys(pendingRevoke)
                    .filter((scope) => pendingRevoke[scope])
                    .map((scope) => grantsByScope.get(scope))
                    .filter(Boolean);
                save({ scopes, level }, pendingGrants);
            };
            if (typeof sessionId !== 'string' || sessionId === '')
                return null;
            const override = data && data.override && typeof data.override === 'object' && !Array.isArray(data.override)
                ? data.override
                : null;
            const hasOverride = override !== null;
            const effectiveConfig = override
                ?? (data && data.effective && typeof data.effective === 'object' && !Array.isArray(data.effective) ? data.effective : null);
            const selectedCount = catalog.filter((item) => entries[item.scope]).length;
            const needle = search.trim().toLowerCase();
            const grantList = Array.isArray(grants) ? grants : [];
            const grantsByScope = new Map();
            for (const grant of grantList) {
                if (!grant || typeof grant.scope !== 'string' || grant.scope === '')
                    continue;
                if (!grantsByScope.has(grant.scope))
                    grantsByScope.set(grant.scope, grant);
            }
            const isChecked = (scope) => Boolean(entries[scope])
                || (grantsByScope.has(scope) && !pendingRevoke[scope]);
            const savedChecked = (scope) => Boolean(savedEntries[scope]) || grantsByScope.has(scope);
            const currentSessionScope = (typeof sessionId === 'string' && sessionId !== '') ? `session:${sessionId}` : '';
            const displayName = (scope, label) => (currentSessionScope !== '' && scope === currentSessionScope)
                ? scopeDisplayName(scope, '当前会话')
                : (typeof label === 'string' && label !== '' ? label : scopeDisplayName(scope));
            const matches = (label, scope) => !needle
                || displayName(scope, label).toLowerCase().includes(needle) || String(scope).toLowerCase().includes(needle);
            const visibleScopes = catalog.filter((item) => matches(item.label || item.scope, item.scope));
            const catalogScopes = new Set(catalog.map((item) => item.scope));
            const orphanGrants = grantList.filter((grant) => grant && typeof grant.scope === 'string' && grant.scope !== ''
                && !catalogScopes.has(grant.scope) && matches(grant.label || grant.scope, grant.scope));
            const rows = [
                ...visibleScopes.map((item) => ({ scope: item.scope, name: displayName(item.scope, item.label), item })),
                ...orphanGrants.map((grant) => ({ scope: grant.scope, name: displayName(grant.scope, grant.label), grant })),
            ];
            rows.sort((a, b) => (Number(savedChecked(b.scope)) - Number(savedChecked(a.scope)))
                || a.name.localeCompare(b.name, 'zh-Hans-CN', { sensitivity: 'base', numeric: true })
                || a.scope.localeCompare(b.scope));
            const grantTag = (grant, scope) => {
                const pending = Boolean(pendingRevoke[scope]);
                return h('span', {
                    className: `mem-scope-ai${grant.inherited === true ? ' inherited' : ''}${pending ? ' pending' : ''}`,
                    title: pending
                        ? `Agent 申请的范围外授权（${grantPermissionText(grant.permissions)}）；点「保存」后撤销`
                        : (grant.inherited === true
                            ? `Agent 申请的范围外授权（${grantPermissionText(grant.permissions)}）· 继承自父会话，要到父会话撤销`
                            : `Agent 申请的范围外授权（${grantPermissionText(grant.permissions)}）；取消勾选后点「保存」即撤销`),
                }, pending ? 'AI·待撤销' : (grant.inherited === true ? 'AI·继承' : 'AI'));
            };
            let popStyle = {};
            if (anchor) {
                const width = 340;
                const margin = 8;
                const viewportW = (typeof window !== 'undefined' && Number(window.innerWidth)) || 1024;
                const viewportH = (typeof window !== 'undefined' && Number(window.innerHeight)) || 768;
                popStyle = {
                    left: Math.min(Math.max(margin, anchor.left), Math.max(margin, viewportW - width - margin)),
                    bottom: Math.max(margin, viewportH - anchor.top + 8),
                };
            }
            const levelMeta = [
                { value: 'absolute', label: '绝对限制', hint: '范围外查不到' },
                { value: 'normal', label: '普通限制', hint: '范围外需审批' },
                { value: 'none', label: '无限制', hint: '不限制读写' },
            ];
            const buttonLevel = effectiveConfig && (effectiveConfig.level === 'absolute' || effectiveConfig.level === 'none')
                ? effectiveConfig.level
                : 'normal';
            const buttonLevelLabel = (levelMeta.find((item) => item.value === buttonLevel) ?? levelMeta[1]).label;
            const sourceText = data && data.source === 'inherited'
                ? '继承自父会话'
                : hasOverride ? '本会话已设置' : '本会话使用默认';
            const effectiveScopeKeys = effectiveConfig && Array.isArray(effectiveConfig.scopes)
                ? effectiveConfig.scopes
                    .map((rule) => (typeof rule === 'string' ? rule : rule && typeof rule.scope === 'string' ? rule.scope : ''))
                    .filter((scope) => scope !== '')
                : (data && Array.isArray(data.defaults) ? data.defaults.filter((scope) => typeof scope === 'string') : []);
            const accessibleCount = new Set([
                ...effectiveScopeKeys,
                ...grantList.filter((grant) => grant && typeof grant.scope === 'string' && grant.scope !== '')
                    .map((grant) => grant.scope),
            ]).size;
            const orphanChecked = grantList.filter((grant) => grant && typeof grant.scope === 'string'
                && grant.scope !== '' && !catalogScopes.has(grant.scope) && !pendingRevoke[grant.scope]).length;
            const checkedCount = catalog.filter((item) => isChecked(item.scope)).length + orphanChecked;
            const scopeCountText = `${accessibleCount} 个作用域`;
            const portalTarget = typeof document !== 'undefined' && document !== null && document.body ? document.body : null;
            const popover = open ? h('div', { className: 'mem-scope-pop', ref: popRef, style: popStyle, role: 'dialog', 'aria-label': '记忆权限' }, h('div', { className: 'mem-scope-head' }, h('h4', null, '记忆权限'), h('span', { className: 'spacer' }), h('span', { className: 'mem-scope-count' }, `已选 ${checkedCount}`)), data && data.inherited
                ? h('div', { className: 'hint' }, '当前继承自父会话；保存后在本会话独立生效。')
                : null, h('div', { className: 'mem-scope-level', role: 'radiogroup', 'aria-label': '限制等级' }, levelMeta.map((item) => h('button', {
                key: item.value,
                type: 'button',
                role: 'radio',
                'aria-checked': level === item.value,
                className: `mem-scope-level-btn${level === item.value ? ' on' : ''}`,
                onClick: () => setLevel(item.value),
                title: item.hint,
            }, h('b', null, item.label), h('span', null, item.hint)))), level === 'none'
                ? h('div', { className: 'mem-scope-note' }, '无限制：范围选择会保存，但暂不参与读取限制。')
                : null, h('div', { className: 'mem-scope-search' }, h('input', {
                type: 'search',
                placeholder: '搜索作用域…',
                value: search,
                'aria-label': '搜索作用域',
                onChange: (event) => setSearch(event.target.value),
            }), h('button', { type: 'button', className: 'linkbtn', onClick: selectAll }, '全选'), h('button', { type: 'button', className: 'linkbtn', onClick: clearAll }, '取消全选')), h('div', { className: 'hint' }, '「绑定」点一下立即保存（工作区级）；勾选范围与可读 / 可写点「保存」后生效。'), loading && data === null
                ? h('div', { className: 'hint' }, '读取中…')
                : h('div', { className: 'mem-scope-list' }, rows.length === 0
                    ? h('div', { className: 'hint' }, needle ? '没有匹配的作用域。' : '还没有可选的范围。')
                    : rows.map((row) => {
                        const item = row.item;
                        const grant = item ? grantsByScope.get(row.scope) : row.grant;
                        const checked = isChecked(row.scope);
                        const aiOnly = Boolean(grant) && !entries[row.scope];
                        const toggleFromCard = (event) => {
                            const target = event && event.target;
                            if (target && typeof target.closest === 'function'
                                && target.closest('button,input,textarea,select,a,label'))
                                return;
                            toggleScope(row.scope);
                        };
                        const shownName = displayName(row.scope, item ? item.label : row.grant.label);
                        return h('div', {
                            className: `mem-scope-item${checked ? ' on' : ''}${aiOnly ? ' ai' : ''}`,
                            key: row.scope,
                            onClick: toggleFromCard,
                        }, h('div', { className: 'mem-scope-row' }, h('button', {
                            type: 'button',
                            role: 'checkbox',
                            'aria-checked': checked,
                            className: `mem-scope-check${checked ? ' on' : ''}${aiOnly ? ' ai' : ''}`,
                            onClick: () => toggleScope(row.scope),
                            'aria-label': checked ? '取消选择' : '选择',
                            title: grant
                                ? (grant.inherited === true
                                    ? 'AI 申请的授权（继承自父会话，要到父会话撤销）'
                                    : (pendingRevoke[row.scope] ? '已标记撤销，点「保存」生效' : '取消勾选后点「保存」撤销 AI 申请的这条授权'))
                                : null,
                        }, h('span', { className: 'box' }, checked ? h('svg', { width: 11, height: 11, viewBox: '0 0 12 12', 'aria-hidden': 'true' }, h('path', { d: 'M2 6.2 4.7 9 10 3.4', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' })) : null)), h('button', {
                            type: 'button',
                            className: 'mem-scope-label',
                            title: item ? scopeTitle(row.scope, shownName) : `${row.scope}（目录中已不可见）`,
                            onClick: () => toggleScope(row.scope),
                        }, shownName), grant ? grantTag(grant, row.scope) : null, h('span', { className: 'cnt' }, item ? `${item.records ?? 0}` : '目录中已不可见')), shownName === String(row.scope)
                            ? null
                            : h('div', { className: 'mem-scope-key', title: String(row.scope) }, String(row.scope)), item
                            ? h('div', { className: 'mem-scope-state-row' }, h('button', {
                                type: 'button',
                                className: `mem-scope-state bind${defaultBound[item.scope] || bound[item.scope] ? ' on' : ''}${defaultBound[item.scope] ? ' locked' : ''}`,
                                'aria-pressed': Boolean(defaultBound[item.scope] || bound[item.scope]),
                                'aria-busy': bindBusy === item.scope,
                                disabled: Boolean(defaultBound[item.scope]) || bindBusy !== '',
                                title: defaultBound[item.scope]
                                    ? '默认可见范围已包含（会话 + 项目 + global 默认绑定），无需再绑定'
                                    : (bound[item.scope]
                                        ? '已绑定到当前工作区（点一下立即解除绑定）：本工作区新会话的默认可见范围会包含它'
                                        : '绑定到当前工作区（点一下立即保存，不用再点「保存」）：本工作区新会话的默认可见范围会包含它'),
                                onClick: () => { if (!defaultBound[item.scope])
                                    toggleBound(item.scope); },
                            }, '绑定'), h('span', { className: 'mem-scope-sep', 'aria-hidden': 'true' }), h('button', {
                                type: 'button',
                                className: `mem-scope-state read${perms[item.scope]?.read !== false ? ' on' : ''}`,
                                'aria-pressed': perms[item.scope]?.read !== false,
                                disabled: !entries[item.scope],
                                title: entries[item.scope]
                                    ? (perms[item.scope]?.read !== false ? '可读：搜索 / 读取会命中该作用域' : '不可读：搜索 / 读取会跳过该作用域')
                                    : (grant ? '这条勾选来自 AI 授权，权限由审批决定；你自己勾选后可改' : '先勾选该作用域再调整可读 / 可写'),
                                onClick: () => togglePerm(item.scope, 'read'),
                            }, '可读'), h('button', {
                                type: 'button',
                                className: `mem-scope-state write${perms[item.scope]?.write !== false ? ' on' : ''}`,
                                'aria-pressed': perms[item.scope]?.write !== false,
                                disabled: !entries[item.scope],
                                title: entries[item.scope]
                                    ? (perms[item.scope]?.write !== false ? '可写：保存 / 删除会作用到该作用域' : '不可写：保存 / 删除会被拒绝并告知原因')
                                    : (grant ? '这条勾选来自 AI 授权，权限由审批决定；你自己勾选后可改' : '先勾选该作用域再调整可读 / 可写'),
                                onClick: () => togglePerm(item.scope, 'write'),
                            }, '可写'))
                            : null);
                    })), grantError ? h('div', { className: 'mem-scope-err' }, grantError) : null, error ? h('div', { className: 'mem-scope-err' }, error) : null, h('div', { className: 'mem-scope-foot' }, h('button', {
                type: 'button',
                className: 'mem-scope-reset',
                disabled: busy || !data || data.override === null,
                onClick: () => save(null),
            }, '恢复默认'), h('span', { className: 'spacer' }), h('button', {
                type: 'button',
                className: 'mem-scope-save',
                disabled: busy || selectedCount === 0,
                onClick: saveDraft,
            }, busy ? '保存中…' : '保存'))) : null;
            return h('span', { className: 'mem-scope-wrap', ref: wrapRef }, h('button', {
                type: 'button',
                className: `mem-scope-btn is-${buttonLevel}`,
                title: `${sourceText}记忆权限：${scopeCountText} · ${buttonLevelLabel}`,
                'aria-label': `${sourceText}记忆权限，${scopeCountText}，${buttonLevelLabel}`,
                'aria-expanded': open,
                onMouseDown: (event) => { try {
                    event.preventDefault();
                }
                catch (error) { noteClientError('client', error); } },
                onClick: toggle,
            }, h(NavLineIcon, { size: 14 }), data === null ? null : h('span', null, String(accessibleCount))), popover === null
                ? null
                : (createPortal !== null && portalTarget !== null ? createPortal(popover, portalTarget) : popover));
        }
        const APPROVAL_PRESENCE_POLL_MS = 1500;
        let approvalPresenceSync = null;
        function installApprovalPresence(ctx) {
            if (ctx === null || typeof ctx !== 'object' || typeof ctx.inject !== 'function')
                return;
            try {
                ctx.inject(['uiSession'], (scope) => {
                    const uiSession = scope.uiSession;
                    if (uiSession === null || typeof uiSession !== 'object'
                        || typeof uiSession.registerPendingInteraction !== 'function')
                        return;
                    const publish = uiSession.registerPendingInteraction(() => 0);
                    if (typeof publish !== 'function')
                        return;
                    const live = new Map();
                    let active = true;
                    const sync = async () => {
                        let value;
                        try {
                            value = await api('approvals?summary=1');
                        }
                        catch {
                            return;
                        }
                        if (!active)
                            return;
                        const list = value && Array.isArray(value.approvals) ? value.approvals : [];
                        const seen = new Set();
                        for (const item of list) {
                            if (item === null || typeof item !== 'object')
                                continue;
                            const id = typeof item.id === 'string' ? item.id : '';
                            const sessionId = typeof item.sessionId === 'string' ? item.sessionId : '';
                            if (id === '' || sessionId === '' || seen.has(id))
                                continue;
                            seen.add(id);
                            if (live.has(id))
                                continue;
                            try {
                                const remove = publish({
                                    sessionId,
                                    kind: 'approval',
                                    key: `memory-approval:${id}`,
                                    toolName: typeof item.tool === 'string' && item.tool !== '' ? item.tool : 'memory',
                                }, () => { });
                                if (typeof remove === 'function')
                                    live.set(id, remove);
                            }
                            catch (error) { noteClientError('client', error); }
                        }
                        for (const [id, remove] of [...live]) {
                            if (seen.has(id))
                                continue;
                            live.delete(id);
                            try {
                                remove();
                            }
                            catch (error) { noteClientError('client', error); }
                        }
                    };
                    approvalPresenceSync = () => { void sync(); };
                    void sync();
                    let timer;
                    if (typeof setInterval === 'function') {
                        timer = setInterval(() => {
                            if (typeof document !== 'undefined' && document.hidden)
                                return;
                            void sync();
                        }, APPROVAL_PRESENCE_POLL_MS);
                        if (timer && typeof timer.unref === 'function')
                            timer.unref();
                    }
                    const stop = () => {
                        if (!active)
                            return;
                        active = false;
                        if (timer !== undefined)
                            clearInterval(timer);
                        timer = undefined;
                        approvalPresenceSync = null;
                        for (const remove of live.values()) {
                            try {
                                remove();
                            }
                            catch (error) { noteClientError('client', error); }
                        }
                        live.clear();
                    };
                    try {
                        scope.effect(() => stop, 'dsh-memory: approval presence');
                    }
                    catch (error) { noteClientError('client', error); }
                });
            }
            catch (error) { noteClientError('client', error); }
        }
        function MemoryApprovalDock({ sessionId } = {}) {
            const [approvals, setApprovals] = React.useState([]);
            const [busy, setBusy] = React.useState('');
            const [error, setError] = React.useState('');
            const [picked, setPicked] = React.useState({});
            const [collapsed, setCollapsed] = React.useState({});
            const activeRef = React.useRef(true);
            const sessionRef = React.useRef(sessionId);
            sessionRef.current = sessionId;
            React.useEffect(() => {
                activeRef.current = true;
                return () => { activeRef.current = false; };
            }, []);
            const refresh = () => {
                const session = sessionRef.current;
                if (typeof session !== 'string' || session === '')
                    return;
                api(`approvals?session=${encodeURIComponent(session)}`)
                    .then((value) => {
                    if (!activeRef.current)
                        return;
                    const list = Array.isArray(value.approvals) ? value.approvals : [];
                    setApprovals(list.filter((item) => item && (item.sessionId === undefined || item.sessionId === '' || item.sessionId === session)));
                })
                    .catch(() => { });
            };
            React.useEffect(() => {
                setApprovals([]);
                setPicked({});
                setCollapsed({});
                setError('');
                setBusy('');
                if (typeof sessionId !== 'string' || sessionId === '')
                    return undefined;
                refresh();
                if (typeof setInterval !== 'function')
                    return undefined;
                const timer = setInterval(() => {
                    if (typeof document !== 'undefined' && document.hidden)
                        return;
                    refresh();
                }, 1500);
                return () => clearInterval(timer);
            }, [sessionId]);
            const pending = approvals.length > 0 ? approvals[0] : null;
            if (pending === null)
                return null;
            const action = pending.action === 'write' || pending.action === 'delete' ? pending.action : 'read';
            const grantMode = pending.mode === 'grant';
            const blockMode = pending.mode === 'block';
            const hookMode = pending.mode === 'hook';
            const actionLabel = hookMode ? '运行代码' : blockMode ? '屏蔽' : grantMode ? '访问' : action === 'write' ? '写入' : action === 'delete' ? '删除' : '读取';
            const actionHint = hookMode
                ? 'Agent 提交了一段脚本，批准后它会在 DSH 进程里运行（在沙箱内，无网络 / 文件访问）。请先逐行看清下面的代码和运行时机，再决定是否允许。代码改动后会再次征求你的同意。'
                : blockMode
                    ? 'Agent 想把下列记忆从检索、注入与作用域目录里藏起来（不删除、可随时解除）。按作用域屏蔽、工作区级屏蔽，或目标是硬性规则时都需要你确认。'
                    : grantMode
                        ? 'Agent 申请访问可见域外的作用域。勾选要授予的权限（默认只读）；授权仅在本会话有效，子 Agent 会继承。'
                        : action === 'write'
                            ? 'Agent 想把一条记忆写入可见域外的作用域。允许只对本次调用生效；拒绝则不写入。'
                            : action === 'delete'
                                ? 'Agent 想删除可见域外的记忆。允许只对本次调用生效；拒绝则不删除。'
                                : '以下记忆不在本会话的可见域内。勾选要允许的条目（默认全选）；允许只对本次调用生效，其余条目不会返回。';
            const items = Array.isArray(pending.items) ? pending.items : [];
            const description = typeof pending.description === 'string' ? pending.description.trim() : '';
            const allIds = items.map((item) => item.id);
            const defaultIds = grantMode
                ? items.filter((item) => item.grantPermission !== 'write').map((item) => item.id)
                : allIds;
            const selectable = grantMode ? allIds.length > 0 : blockMode ? allIds.length > 1 : action === 'read' && allIds.length > 1;
            const stored = Array.isArray(picked[pending.id]) ? picked[pending.id].filter((id) => allIds.includes(id)) : null;
            const selectedIds = stored === null ? defaultIds : stored;
            const selectedSet = new Set(selectedIds);
            const selectedCount = selectedIds.length;
            const toggle = (itemId) => {
                setPicked((prev) => {
                    const current = Array.isArray(prev[pending.id]) ? prev[pending.id].filter((id) => allIds.includes(id)) : [...defaultIds];
                    const next = current.includes(itemId) ? current.filter((id) => id !== itemId) : [...current, itemId];
                    return { ...prev, [pending.id]: next };
                });
            };
            const isCollapsed = collapsed[pending.id] === true;
            const toggleCollapse = () => setCollapsed((prev) => ({ ...prev, [pending.id]: !prev[pending.id] }));
            const selectAll = () => setPicked((prev) => ({ ...prev, [pending.id]: [...allIds] }));
            const clearAll = () => setPicked((prev) => ({ ...prev, [pending.id]: [] }));
            const answer = (outcome, ids) => {
                if (busy === pending.id)
                    return;
                setBusy(pending.id);
                setError('');
                const body = { id: pending.id, outcome };
                if (outcome === 'allowed-once' && selectable && Array.isArray(ids) && ids.length > 0 && ids.length < allIds.length) {
                    body.allowedIds = ids;
                }
                api('approvals', body)
                    .then(() => {
                    setApprovals((prev) => prev.filter((item) => item.id !== pending.id));
                    setPicked((prev) => {
                        const next = { ...prev };
                        delete next[pending.id];
                        return next;
                    });
                    if (approvalPresenceSync !== null)
                        approvalPresenceSync();
                })
                    .catch((e) => setError(String((e && e.message) || e)))
                    .finally(() => setBusy(''));
            };
            const allow = () => {
                if (selectable && selectedCount === 0)
                    return;
                answer('allowed-once', selectable ? allIds.filter((id) => selectedSet.has(id)) : undefined);
            };
            const keydown = (event) => {
                if (event.defaultPrevented || busy === pending.id)
                    return;
                const target = event.target;
                if (target && typeof target.closest === 'function') {
                    if (target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]') !== null)
                        return;
                    if (event.key === 'Enter' && target.closest('button, a[href], [role="button"]') !== null)
                        return;
                }
                if (event.key !== 'Enter' && event.key !== 'Escape')
                    return;
                if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)
                    return;
                event.preventDefault();
                event.stopPropagation();
                if (event.key === 'Escape') {
                    answer('rejected');
                    return;
                }
                allow();
            };
            const allowLabel = busy === pending.id
                ? '处理中…'
                : hookMode
                    ? '批准这段代码'
                    : blockMode
                        ? selectable && selectedCount !== allIds.length
                            ? `屏蔽选中的 ${selectedCount} 项`
                            : '确认屏蔽'
                        : grantMode && selectable && selectedCount !== allIds.length
                            ? `允许选中的 ${selectedCount} 项（本会话）`
                            : grantMode
                                ? '允许授权（本会话）'
                                : selectable && selectedCount !== allIds.length
                                    ? `允许选中的 ${selectedCount} 条`
                                    : '允许一次';
            return h('div', {
                className: 'mem-approval',
                'data-approval-id': pending.id,
                onKeyDown: keydown,
            }, h('div', { className: 'mem-approval-card', role: 'dialog', 'aria-label': hookMode ? '规则代码运行审批' : blockMode ? '记忆屏蔽审批' : grantMode ? '记忆访问授权审批' : `记忆${actionLabel}审批`, 'aria-busy': busy === pending.id }, h('div', { className: 'mem-approval-strip' }, h('span', { className: 'mem-approval-dot' }), h('span', null, busy === pending.id ? '处理中…' : '等待审批'), h('span', { className: 'mem-approval-tool' }, pending.tool || 'memory'), h('span', { className: 'spacer' }), selectable && isCollapsed ? h('span', { className: 'muted' }, `已选 ${selectedCount}/${allIds.length}`) : null, approvals.length > 1 ? h('span', { className: 'muted' }, `还有 ${approvals.length - 1} 个待审批`) : null, h('button', {
                type: 'button',
                className: 'mem-approval-toggle',
                'aria-expanded': !isCollapsed,
                'aria-label': isCollapsed ? '展开审批详情' : '折叠审批详情',
                title: isCollapsed ? '展开审批详情' : '折叠审批详情（折叠后仍可直接允许 / 拒绝）',
                onClick: toggleCollapse,
            }, isCollapsed ? '展开' : '折叠')), isCollapsed
                ? null
                : h('div', { className: 'mem-approval-body' }, h('div', { className: 'mem-approval-headline' }, hookMode
                    ? `工具 ${pending.tool || 'memory'} 提交了一段规则代码，需要你批准后才能运行`
                    : blockMode
                        ? `工具 ${pending.tool || 'memory'} 请求屏蔽这些记忆 / 作用域`
                        : grantMode
                            ? `工具 ${pending.tool || 'memory'} 申请访问可见域外的作用域`
                            : `工具 ${pending.tool || 'memory'} 请求${actionLabel}可见域外的记忆`), h('div', { className: 'mem-approval-hint' }, actionHint), h('div', { className: 'mem-approval-command' }, blockMode
                    ? `屏蔽目标：${pending.query || '（未提供）'}`
                    : grantMode
                        ? `申请理由：${pending.query || '（未提供）'}`
                        : `Agent 查询：${pending.query || '（未提供）'}`), description !== ''
                    ? h('div', { className: 'mem-approval-desc', title: description }, `Agent 说明：${description}`)
                    : null, selectable
                    ? h('div', { className: 'mem-approval-bulk' }, h('span', null, `已选 ${selectedCount} / ${allIds.length}`), h('span', { className: 'spacer' }), h('button', {
                        type: 'button',
                        disabled: busy === pending.id || selectedCount === allIds.length,
                        onClick: selectAll,
                    }, '全选'), h('button', {
                        type: 'button',
                        disabled: busy === pending.id || selectedCount === 0,
                        onClick: clearAll,
                    }, '取消全选'))
                    : null, h('div', { className: 'mem-approval-list' }, items.map((item) => {
                    const checked = !selectable || selectedSet.has(item.id);
                    return h('div', {
                        className: 'mem-approval-item'
                            + (selectable && !checked ? ' is-off' : '')
                            + (selectable ? ' is-clickable' : ''),
                        key: item.id,
                        ...(selectable
                            ? {
                                onClick: () => toggle(item.id),
                                title: checked ? '点击取消选择这条记忆' : '点击选择这条记忆',
                            }
                            : {}),
                    }, selectable
                        ? h('button', {
                            type: 'button',
                            className: 'mem-approval-check' + (checked ? ' on' : ''),
                            role: 'checkbox',
                            'aria-checked': checked,
                            'aria-label': blockMode ? `屏蔽这项 ${item.id}` : grantMode ? `允许这项权限 ${item.id}` : `允许这条记忆 ${item.id}`,
                            onClick: (event) => {
                                if (event && typeof event.stopPropagation === 'function')
                                    event.stopPropagation();
                                toggle(item.id);
                            },
                        }, h('span', { className: 'box' }, checked ? h('span', { className: 'tick' }, '✓') : null))
                        : null, h('div', { className: 'mem-approval-item-body' }, h('div', { className: 'mem-approval-row' }, !grantMode && action === 'read'
                        ? h('button', {
                            type: 'button',
                            className: 'mem-approval-id',
                            title: '在记忆面板中查看并展开这条记忆',
                            'aria-label': `在记忆面板中查看记忆 ${item.id}`,
                            onClick: (event) => {
                                if (event && typeof event.stopPropagation === 'function')
                                    event.stopPropagation();
                                openMemoryRecordPanel(item.id, item.scope, item);
                            },
                        }, String(item.id).length > 12 ? `${item.id.slice(0, 8)}…${item.id.slice(-4)}` : String(item.id))
                        : h('span', { className: 'mem-approval-id', title: item.id }, blockMode && item.kind === 'scope'
                            ? '整个作用域'
                            : grantMode
                                ? (item.grantPermission === 'write' ? '可写' : '只读')
                                : (String(item.id).length > 12 ? `${item.id.slice(0, 8)}…${item.id.slice(-4)}` : String(item.id))), hookMode
                        ? null
                        : h('span', { className: 'audit-pill mute', title: scopeTitle(item.scope, scopeLabel(item.scope)) }, scopeLabel(item.scope)), hookMode
                        ? h('span', { className: 'audit-pill mute' }, '规则代码')
                        : grantMode
                            ? h('span', { className: 'audit-pill mute' }, item.grantPermission === 'write' ? '写入 / 删除' : '只读访问')
                            : h('span', { className: 'audit-pill mute' }, item.kind ? kindMeta(item.kind).label : '未知'), blockMode
                        ? h('span', { className: 'audit-pill warn' }, '屏蔽')
                        : grantMode
                            ? h('span', { className: 'audit-pill warn' }, '本会话授权')
                            : hookMode
                                ? h('span', { className: 'audit-pill warn' }, '待批准 · 批准后运行')
                                : item.reason === 'kind'
                                    ? h('span', { className: 'audit-pill warn' }, '类型受限')
                                    : h('span', { className: 'audit-pill warn' }, '范围外')), hookMode
                        ? h('pre', { className: 'mem-approval-code' }, String(item.content || ''))
                        : h('div', { className: 'mem-approval-summary' }, blockMode
                            ? '确认后它将不再出现在检索、注入与作用域目录里；数据不删除，随时可以解除。'
                            : grantMode
                                ? (item.grantPermission === 'write' ? '允许新增、修改与删除该作用域的记录' : '允许查询与读取该作用域的正文')
                                : String(item.content || '').replace(/\s+/g, ' ').slice(0, 180))));
                }))), error ? h('div', { className: 'mem-approval-err' }, error) : null, h('div', { className: 'mem-approval-actionrow' }, h('button', {
                type: 'button',
                className: 'mem-approval-reject',
                disabled: busy === pending.id,
                onClick: () => answer('rejected'),
            }, '拒绝'), h('button', {
                type: 'button',
                className: 'mem-approval-allow',
                disabled: busy === pending.id || (selectable && selectedCount === 0),
                onClick: allow,
            }, allowLabel))));
        }
        function apply(ctx) {
            try {
                const styleEl = document.createElement('style');
                styleEl.textContent = CSS;
                document.head.appendChild(styleEl);
                const stopNavWatch = wrapSettingsNav();
                ctx.effect(() => () => { styleEl.remove(); stopNavWatch(); }, 'dsh-memory: styles + nav icon');
                installApprovalPresence(ctx);
                const slots = ctx.get('slots');
                if (slots === undefined)
                    return;
                clientCtx = ctx;
                const workspaceService = () => {
                    try {
                        return ctx.get('uiWorkspace');
                    }
                    catch {
                        return undefined;
                    }
                };
                const openSession = (id) => {
                    try {
                        const workspace = workspaceService();
                        if (workspace && typeof workspace.openSession === 'function') {
                            workspace.openSession(id);
                            return;
                        }
                        if (typeof window !== 'undefined')
                            window.location.hash = `#/s/${encodeURIComponent(id)}`;
                    }
                    catch (error) {
                        console.warn('[dsh-memory] 打开会话失败:', error?.message);
                    }
                };
                const sessionInfo = (id) => {
                    try {
                        const workspace = workspaceService();
                        const summary = workspace?.sessions?.list?.getSnapshot?.()?.byId?.[id];
                        if (summary !== undefined)
                            return summary;
                        const session = ctx.get('sessions')?.get?.(id);
                        if (session === undefined)
                            return undefined;
                        return session.summary ?? session;
                    }
                    catch {
                        return undefined;
                    }
                };
                slots.inject('settings.section', () => slots.register({ name: 'settings.section', id: 'memory', order: 24, label: NAV_LABEL }, () => React.createElement(MemoryPanel, {
                    openSession,
                    sessionInfo,
                    audience: 'panel',
                })));
                let sidebarDisposers = null;
                const syncSidebar = () => {
                    api('settings').then((settings) => {
                        const want = Boolean(settings && settings.sidebar && settings.sidebar.enabled);
                        if (want === (sidebarDisposers !== null))
                            return;
                        if (!want) {
                            for (const dispose of sidebarDisposers ?? []) {
                                try {
                                    if (typeof dispose === 'function')
                                        dispose();
                                }
                                catch (error) { noteClientError('client', error); }
                            }
                            sidebarDisposers = null;
                            return;
                        }
                        try {
                            sidebarDisposers = [
                                slots.inject('main', () => slots.register({ name: 'main', key: 'memory' }, () => React.createElement(MemoryPage, {
                                    openSession,
                                    sessionInfo,
                                }))),
                                slots.inject('sidebar.panellist', () => slots.register({ name: 'sidebar.panellist', id: 'memory', order: 20, label: () => NAV_LABEL }, () => React.createElement(NavLineIcon))),
                            ];
                        }
                        catch (error) {
                            sidebarDisposers = null;
                            console.warn('[dsh-memory] 侧栏入口注册失败:', error?.message);
                        }
                    }).catch(() => { });
                };
                syncSidebar();
                if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
                    window.addEventListener('dsh-memory:settings', syncSidebar);
                    ctx.effect(() => () => window.removeEventListener('dsh-memory:settings', syncSidebar), 'dsh-memory: sidebar entry');
                }
                try {
                    slots.inject('conversation.view', () => slots.register({
                        name: 'conversation.view',
                        id: 'memory',
                        order: 20,
                        label: () => '记忆',
                        inject: (sessionId) => ({ sessionId, sessionInfo }),
                    }, MemoryAuditView));
                }
                catch (error) {
                    console.warn('[dsh-memory] 记忆审计视图注册失败:', error?.message);
                }
                try {
                    slots.inject('conversation.input.right', () => slots.register({
                        name: 'conversation.input.right',
                        id: 'memory-visibility',
                        order: 30,
                        label: () => '记忆权限',
                    }, MemoryVisibilityButton));
                }
                catch (error) {
                    console.warn('[dsh-memory] 记忆可见范围按钮注册失败:', error?.message);
                }
                try {
                    slots.inject('shell.overlay', () => slots.register({
                        name: 'shell.overlay',
                        id: 'memory-audit-marks',
                        order: 59,
                    }, () => React.createElement(TrajectoryMemoryMarks)));
                }
                catch (error) {
                    console.warn('[dsh-memory] 轨迹行记忆标记注册失败:', error?.message);
                }
                try {
                    slots.inject('shell.overlay', () => slots.register({
                        name: 'shell.overlay',
                        id: 'memory-audit-badge',
                        order: 60,
                    }, () => React.createElement(TrajectoryMemoryBadge)));
                }
                catch (error) {
                    console.warn('[dsh-memory] 轨迹记忆徽标注册失败:', error?.message);
                }
                try {
                    slots.inject('shell.overlay', () => slots.register({
                        name: 'shell.overlay',
                        id: 'memory-audit-detail',
                        order: 61,
                    }, () => React.createElement(TrajectoryDetailAudit)));
                }
                catch (error) {
                    console.warn('[dsh-memory] 轨迹详情记忆页签注册失败:', error?.message);
                }
                try {
                    slots.inject('conversation.input.dock', () => slots.register({
                        name: 'conversation.input.dock',
                        id: 'memory-access-approval',
                        order: 40,
                    }, MemoryApprovalDock));
                }
                catch (error) {
                    console.warn('[dsh-memory] 记忆访问审批卡注册失败:', error?.message);
                }
            }
            catch (error) {
                console.error('[dsh-memory] client apply 失败(已吞掉):', error?.message);
            }
        }
        const NAV_LABEL = '记忆系统';
        const NAV_DOM = [
            { tag: 'rect', attrs: { ...NAV_FRAME, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.3' } },
            { tag: 'path', attrs: { d: NAV_RING, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'data-dsh-memory-logo': '1' } },
        ];
        function svgNode({ tag, attrs, children }) {
            const node = document.createElementNS(NAV_ICON_NS, tag);
            for (const [name, value] of Object.entries(attrs ?? {}))
                node.setAttribute(name, String(value));
            for (const child of children ?? [])
                node.appendChild(svgNode(child));
            return node;
        }
        function paintNavIcon(svg) {
            if (svg.querySelector('[data-dsh-memory-logo]') !== null)
                return;
            svg.setAttribute('viewBox', NAV_VIEW_BOX);
            svg.replaceChildren(...NAV_DOM.map(svgNode));
        }
        function wrapSettingsNav() {
            const mark = () => {
                try {
                    for (const cell of document.querySelectorAll('[class*="_navCell"]')) {
                        const label = (cell.textContent ?? '').trim();
                        if (label !== NAV_LABEL)
                            continue;
                        cell.classList?.add('dsh-memory-nav');
                        const icon = cell.querySelector('[class*="_navIcon"]');
                        if (icon)
                            paintNavIcon(icon);
                    }
                }
                catch (error) { noteClientError('client', error); }
            };
            mark();
            const observer = new MutationObserver(mark);
            observer.observe(document.body, { childList: true, subtree: true });
            return () => observer.disconnect();
        }
        exports.apply = apply;
        exports.inject = inject;
        function shouldPollInstall(phase, requested) {
            const running = phase !== 'idle' && phase !== 'done' && phase !== 'error';
            return running || (requested === true && phase === 'idle');
        }
        exports.__test = {
            RecordCard: RecordCard,
            MemoryPanel: MemoryPanel,
            MemoryTreeTab: MemoryTreeTab,
            AnalysisTab: AnalysisTab,
            NetworkGraph: NetworkGraph,
            ForceNetwork: ForceNetwork,
            SettingsTab: SettingsTab,
            AuditTab: AuditTab,
            MemoryVisibilityButton: MemoryVisibilityButton,
            MemoryApprovalDock: MemoryApprovalDock,
            installApprovalPresence: installApprovalPresence,
            approvalPresenceSync: () => approvalPresenceSync,
            openMemoryRecordPanel: openMemoryRecordPanel,
            requestRecordFocus: requestRecordFocus,
            takeRecordFocus: takeRecordFocus,
            buildMemoryTree: buildMemoryTree,
            kgStructuredLayout: kgStructuredLayout,
            clampTreeZoom: clampTreeZoom,
            TREE_ZOOM_MIN: TREE_ZOOM_MIN,
            TREE_ZOOM_MAX: TREE_ZOOM_MAX,
            sessionShortId: sessionShortId,
            scopeDisplayName: scopeDisplayName,
            scopeTypePrefix: scopeTypePrefix,
            scopeTitle: scopeTitle,
            scopeLabel: scopeLabel,
            KIND_META: KIND_META,
            CSS: CSS,
            shouldPollInstall: shouldPollInstall,
            NavLineIcon: NavLineIcon,
            NAV_DOM: NAV_DOM,
            paintNavIcon: paintNavIcon,
            MemoryAuditView: MemoryAuditView,
            SessionRecordsTab: SessionRecordsTab,
            TrajectoryMemoryBadge: TrajectoryMemoryBadge,
            TrajectoryMemoryMarks: TrajectoryMemoryMarks,
            TrajectoryDetailAudit: TrajectoryDetailAudit,
            auditEntryCallId: auditEntryCallId,
            trajectoryRowCallId: trajectoryRowCallId,
            requestAuditFocus: requestAuditFocus,
            takeAuditFocus: takeAuditFocus,
            conversationStoreFor: conversationStoreFor,
            setConversationView: setConversationView,
            setClientCtx: (value) => { clientCtx = value; },
        };
        return module.exports;
    },
});
