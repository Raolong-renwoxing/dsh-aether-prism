import { ATTRS } from '@contracts/package'
import type { ResolvedPaletteId, SkinId } from '@contracts/prefs'
import { FONT_MONO, SKIN_FONTS, SKIN_GEOM, SURFACE_MATRIX } from './dsw-tokens'
import { ACCENT_SWATCHES } from './tokens'

function hexToRgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
}

function buildTokenMatrixCss(R: string): string {
  const rules: string[] = []
  const skins: SkinId[] = ['prism', 'studio', 'terminal']
  const pals: ResolvedPaletteId[] = ['obsidian', 'warm', 'crystal', 'alabaster']
  for (const skin of skins) {
    const geom = SKIN_GEOM[skin]
    for (const pal of pals) {
      const s = SURFACE_MATRIX[skin][pal]
      const extra = `${s.glassBg ? `--ap-glass-bg:${s.glassBg};` : ''}${s.shadow ? `--ap-shadow:${s.shadow};` : ''}`
      rules.push(`${R}[${ATTRS.SKIN}="${skin}"][${ATTRS.PALETTE}="${pal}"]{--ap-bg:${s.bg};--ap-sidebar:${s.sidebar};--ap-surface:${s.surface};--ap-surface-2:${s.surface2};--ap-glass:${s.glass};--ap-border:${s.border2};--ap-border-strong:${s.border4};--ap-glass-edge:${s.glassEdge};--ap-fg:${s.fg};--ap-muted:${s.muted};--ap-radius:${geom.apR};--ap-radius-sm:${geom.apRSm};--ap-blur:${geom.blur};--ap-font-body:${SKIN_FONTS[skin]};${extra}}`)
    }
  }
  for (const [id, sw] of Object.entries(ACCENT_SWATCHES)) {
    rules.push(`${R}[${ATTRS.ACCENT}="${id}"]{--ap-accent:${sw.hex};--ap-accent-soft:${hexToRgba(sw.hex, 0.16)};--ap-accent-glow:${hexToRgba(sw.hex, 0.42)}}`)
  }
  return rules.join('\n')
}

export function buildMasterStylesheet(): string {
  const R = `html[${ATTRS.ROOT}="1"]`
  const base = SURFACE_MATRIX.prism.obsidian
  return `
${R} {
  --ap-bg:${base.bg}; --ap-sidebar:${base.sidebar}; --ap-surface:${base.surface}; --ap-surface-2:${base.surface2};
  --ap-glass:${base.glass}; --ap-border:${base.border2}; --ap-border-strong:${base.border4}; --ap-glass-edge:${base.glassEdge};
  --ap-glass-bg:linear-gradient(180deg,rgba(255,255,255,0.10) 0%,rgba(255,255,255,0.02) 48%,rgba(0,0,0,0.28) 100%);
  --ap-fg:${base.fg}; --ap-muted:${base.muted}; --ap-accent:#38bdf8;
  --ap-accent-soft:rgba(56,189,248,0.16); --ap-accent-glow:rgba(56,189,248,0.40);
  --ap-radius:14px; --ap-radius-sm:9px; --ap-blur:16px;
  --ap-shadow:0 24px 56px rgba(0,0,0,0.58),inset 0 1px 0 rgba(255,255,255,0.08);
  --ap-font-body:${SKIN_FONTS.prism}; --ap-font-mono:${FONT_MONO};
  --ap-halo-c1:#a78bfa; --ap-halo-c2:#38bdf8; --ap-halo-c3:#fb7185;
}
${buildTokenMatrixCss(R)}

${R} body{background-color:var(--ap-bg);color:var(--ap-fg);font-family:var(--ap-font-body);transition:background-color 240ms cubic-bezier(.22,1,.36,1),color 200ms ease}
${R}[${ATTRS.SKIN}="prism"] [data-conversation-content],${R}[${ATTRS.SKIN}="terminal"] [data-conversation-content]{background-image:none!important;background-color:var(--ap-bg)!important}
${R}[${ATTRS.SKIN}="studio"] [data-conversation-content]{background-color:var(--ap-bg)!important;background-image:linear-gradient(to right,var(--ap-border) 1px,transparent 1px),linear-gradient(to bottom,var(--ap-border) 1px,transparent 1px)!important;background-size:28px 28px!important}

/* Shared Primitives & Layout Helpers */
.ap-glass{background:var(--ap-glass);backdrop-filter:blur(var(--ap-blur));-webkit-backdrop-filter:blur(var(--ap-blur));border:1px solid var(--ap-border-strong);border-radius:var(--ap-radius);box-shadow:var(--ap-shadow);color:var(--ap-fg);font-family:var(--ap-font-body)}
.ap-surface{background:var(--ap-surface);border:1px solid var(--ap-border);border-radius:var(--ap-radius);color:var(--ap-fg)}
.ap-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:5px 10px;border-radius:var(--ap-radius-sm);border:1px solid var(--ap-border);background:var(--ap-surface-2);color:var(--ap-fg);font-size:12px;font-family:var(--ap-font-body);cursor:pointer;user-select:none;transition:transform 180ms cubic-bezier(.22,1,.36,1),border-color 180ms ease,background 180ms ease,box-shadow 180ms ease}
.ap-btn:hover{border-color:var(--ap-accent);background:var(--ap-accent-soft);transform:translateY(-1px)}
.ap-btn.ap-active{border-color:var(--ap-accent);background:var(--ap-accent-soft);box-shadow:0 0 0 1px var(--ap-accent-soft),0 4px 14px var(--ap-accent-glow)}
.ap-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.ap-between{display:flex;justify-content:space-between;align-items:center;gap:8px}
.ap-stack{display:grid;gap:8px}
.ap-mono{font-family:var(--ap-font-mono)}
.ap-muted{color:var(--ap-muted)}
.ap-fill-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
.ap-dot{width:9px;height:9px;border-radius:999px;display:inline-block;flex-shrink:0}
.ap-pill-tag{font-family:var(--ap-font-mono);padding:1px 7px;border-radius:999px;font-weight:700}

/* Studio Modal */
.ap-studio-backdrop{display:none;position:fixed;inset:0;z-index:9996;align-items:center;justify-content:center;padding:16px;background:rgba(4,6,12,0.56);backdrop-filter:blur(7px)}
.ap-studio-panel{width:min(700px,calc(100vw - 24px));max-height:86vh;overflow-y:auto;padding:20px;font-size:12px}
.ap-studio-head{padding-bottom:12px;border-bottom:1px solid var(--ap-border);margin-bottom:14px}
.ap-studio-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}
.ap-studio-input{flex:1;min-width:160px;padding:6px 10px;border-radius:8px;border:1px solid var(--ap-border-strong);background:var(--ap-surface-2);color:var(--ap-fg);font-family:var(--ap-font-mono);font-size:12px}
.ap-studio-check{display:flex;justify-content:space-between;align-items:center;cursor:pointer}
.ap-studio-check input,.ap-studio-range input{accent-color:var(--ap-accent);cursor:pointer}

/* Ambient Aurora, Cursor Caustic, Conduit & Wallpaper */
.ap-ambient-aurora{position:fixed;inset:0;pointer-events:none;z-index:0;opacity:0.36;transition:background 600ms ease,opacity 360ms ease;background:radial-gradient(640px circle at 16% 14%,var(--ap-aurora-c1,rgba(56,189,248,0.16)),transparent 62%),radial-gradient(560px circle at 84% 80%,var(--ap-aurora-c2,rgba(167,139,250,0.18)),transparent 60%)}
.ap-cursor-caustic{position:fixed;width:320px;height:320px;border-radius:999px;pointer-events:none;z-index:1;transform:translate(-9999px,-9999px) translateZ(0);background:radial-gradient(circle,var(--ap-accent-soft) 0%,transparent 68%);opacity:0.65;will-change:transform}
.ap-conduit-canvas{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9990}
.ap-wallpaper-root{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden}
.ap-wallpaper-media{width:100%;height:100%;object-fit:cover;transform:scale(1.03)}
.ap-wallpaper-mask{position:absolute;inset:0;background:var(--ap-bg)}

/* Composer Chasing Marquee Prism Halo (GPU-Only) */
@keyframes apHaloSpin{0%{transform:translate(-50%,-50%) rotate(0deg)}100%{transform:translate(-50%,-50%) rotate(360deg)}}
.ap-halo-host{position:relative!important;overflow:visible!important;isolation:isolate;background-color:var(--ap-surface)!important;border-color:transparent!important}
.ap-halo-frame,.ap-halo-bloom-layer{--ap-halo-dur:5.2s;position:absolute;pointer-events:none;overflow:hidden;-webkit-mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#fff 0 0) content-box,linear-gradient(#fff 0 0);mask-composite:exclude}
.ap-halo-frame{inset:-1.5px;border-radius:inherit;z-index:6;padding:1.5px}
.ap-halo-bloom-layer{inset:-5px;border-radius:calc(var(--ap-radius) + 4px);z-index:5;padding:5px;filter:blur(7px);opacity:0.42;transition:opacity 260ms ease}
.ap-halo-host:focus-within .ap-halo-frame,.ap-halo-host:focus-within .ap-halo-bloom-layer{--ap-halo-dur:2.8s}
.ap-halo-host:focus-within .ap-halo-bloom-layer{opacity:0.62}
.ap-halo-host[${ATTRS.THINKING}="1"] .ap-halo-frame,.ap-halo-host[${ATTRS.THINKING}="1"] .ap-halo-bloom-layer{--ap-halo-dur:1.25s}
.ap-halo-host[${ATTRS.THINKING}="1"] .ap-halo-bloom-layer{opacity:0.85}
.ap-halo-spinner{position:absolute;left:50%;top:50%;width:145%;aspect-ratio:1/1;will-change:transform;animation:apHaloSpin var(--ap-halo-dur) linear infinite}
.ap-halo-host[${ATTRS.HALO}="comet"] .ap-halo-spinner{background:conic-gradient(from 0deg,transparent 0deg,transparent 210deg,var(--ap-halo-c2) 275deg,var(--ap-halo-c1) 334deg,rgba(255,255,255,0.96) 354deg,transparent 360deg)}
.ap-halo-host[${ATTRS.HALO}="dual"] .ap-halo-spinner{background:conic-gradient(from 0deg,transparent 0deg,var(--ap-halo-c1) 48deg,rgba(255,255,255,0.95) 66deg,transparent 92deg,transparent 180deg,var(--ap-halo-c2) 228deg,rgba(255,255,255,0.92) 246deg,transparent 272deg,transparent 360deg)}
.ap-halo-host[${ATTRS.HALO}="aurora"] .ap-halo-spinner{background:conic-gradient(from 0deg,var(--ap-halo-c1),var(--ap-halo-c2),#34d399,var(--ap-halo-c3),rgba(255,255,255,0.88),var(--ap-halo-c1))}
.ap-halo-host[${ATTRS.HALO}="off"] .ap-halo-frame,.ap-halo-host[${ATTRS.HALO}="off"] .ap-halo-bloom-layer{display:none}

/* Borosilicate Fluid Effort Jar, Nebula, Crystal & Context Test Tube */
.ap-hjar{position:relative;border-radius:999px;background:var(--ap-glass-bg);border:1.5px solid var(--ap-glass-edge);box-shadow:0 12px 28px -10px rgba(0,0,0,0.6),inset 0 2px 3px rgba(255,255,255,0.32),inset 0 -6px 12px rgba(0,0,0,0.30);overflow:hidden;cursor:ew-resize;user-select:none;touch-action:none;transform:translateZ(0);transition:transform 200ms cubic-bezier(.34,1.56,.64,1)}
.ap-hjar.ap-dragging{transform:scale(1.018) translateZ(0)}
.ap-hjar-optics{position:absolute;inset:0;z-index:3;pointer-events:none;border-radius:inherit;background:linear-gradient(180deg,rgba(255,255,255,0.44) 0%,rgba(255,255,255,0.14) 9%,rgba(255,255,255,0.02) 24%,transparent 40%,transparent 76%,rgba(255,255,255,0.14) 92%,rgba(255,255,255,0.26) 100%),linear-gradient(90deg,rgba(255,255,255,0.18) 0%,transparent 4%,transparent 96%,rgba(255,255,255,0.16) 100%)}
.ap-hjar-streak{position:absolute;top:5px;left:22px;right:22px;height:3px;border-radius:999px;background:linear-gradient(90deg,rgba(255,255,255,0.06),rgba(255,255,255,0.58) 25%,rgba(255,255,255,0.42) 75%,rgba(255,255,255,0.06));z-index:4;pointer-events:none}
.ap-nebula-track{position:relative;border-radius:999px;overflow:hidden;cursor:ew-resize;user-select:none;touch-action:none;background:linear-gradient(90deg,#1b1533 0%,#3a2284 40%,#7c3aed 76%,#a855f7 100%);border:1.5px solid rgba(196,181,253,0.40);box-shadow:inset 0 2px 8px rgba(0,0,0,0.48),0 0 20px rgba(139,92,246,0.42)}
.ap-nebula-orb{position:absolute;top:50%;transform:translate(-50%,-50%);border-radius:999px;pointer-events:none;z-index:4;background:radial-gradient(circle at 38% 35%,#fff 0%,#f5f3ff 45%,#c4b5fd 85%,#8b5cf6 100%);box-shadow:0 0 16px 3px rgba(255,255,255,0.92),0 0 28px 8px rgba(167,139,250,0.72);transition:left 180ms cubic-bezier(.22,1,.36,1)}
@keyframes apCrystalShimmer{0%{transform:translateX(-120%) skewX(-24deg)}100%{transform:translateX(260%) skewX(-24deg)}}
.ap-crystal-bar{position:relative;border-radius:999px;overflow:hidden;cursor:pointer;border:1.5px solid rgba(255,255,255,0.44);background:linear-gradient(112deg,rgba(255,255,255,0.16) 0%,rgba(190,210,235,0.48) 18%,rgba(30,38,52,0.82) 34%,rgba(255,255,255,0.88) 49%,rgba(110,130,160,0.45) 64%,rgba(255,255,255,0.92) 79%,rgba(45,55,72,0.80) 100%);box-shadow:inset 0 2px 4px rgba(255,255,255,0.72),inset 0 -4px 8px rgba(0,0,0,0.52)}
.ap-crystal-bar::after{content:"";position:absolute;top:0;bottom:0;width:32%;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.85),transparent);animation:apCrystalShimmer 3.4s cubic-bezier(.4,0,.2,1) infinite;pointer-events:none}
.ap-vtube{position:relative;border-radius:999px;overflow:hidden;background:linear-gradient(90deg,rgba(255,255,255,0.11) 0%,rgba(15,23,42,0.45) 35%,rgba(8,13,26,0.72) 72%,rgba(255,255,255,0.14) 100%);border:1.5px solid rgba(186,230,253,0.34);box-shadow:inset 3px 0 8px rgba(255,255,255,0.22),inset -3px 0 8px rgba(0,0,0,0.48),0 12px 28px rgba(0,0,0,0.48)}
.ap-vtube-optics{position:absolute;inset:0;z-index:3;pointer-events:none;border-radius:inherit;background:linear-gradient(90deg,rgba(255,255,255,0.36) 0%,rgba(255,255,255,0.16) 14%,transparent 34%,transparent 80%,rgba(255,255,255,0.24) 100%),linear-gradient(180deg,rgba(255,255,255,0.26) 0%,transparent 10%,transparent 90%,rgba(255,255,255,0.20) 100%)}
.ap-vtube-highlight{position:absolute;top:12px;bottom:12px;left:6px;width:4px;border-radius:999px;background:linear-gradient(180deg,rgba(255,255,255,0.65),rgba(255,255,255,0.18) 55%,rgba(255,255,255,0.45));z-index:4;pointer-events:none}
.ap-horizon-bar{position:absolute;left:0;right:0;top:100%;height:2px;overflow:hidden;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:25;opacity:0.72;transition:height 280ms cubic-bezier(.22,1,.36,1),opacity 240ms ease}
.ap-horizon-bar[data-active="1"]{height:22px;opacity:1}
.ap-horizon-lbl{position:relative;z-index:2;font-family:var(--ap-font-mono);font-size:11px;padding:1px 8px;border-radius:999px;background:var(--ap-glass);border:1px solid var(--ap-border);color:var(--ap-muted);opacity:0;transition:opacity 220ms ease}

/* Popovers & Responsive Containers */
@keyframes apSpringIn{0%{opacity:0;transform:translateY(10px) scale(0.97)}65%{opacity:1;transform:translateY(-2px) scale(1.006)}100%{opacity:1;transform:translateY(0) scale(1)}}
.ap-spring-in{animation:apSpringIn 260ms cubic-bezier(.22,1,.36,1) forwards}
.ap-popover{box-sizing:border-box;container-type:inline-size;display:none;position:fixed;bottom:168px;left:12px;z-index:9970;font-size:12px}
.ap-detents-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px}
.ap-detent-btn{flex-direction:column;align-items:flex-start;padding:8px 10px}
.ap-hero-jar-box{height:76px;width:100%}
.ap-hero-jar-hud{position:absolute;inset:0 20px;z-index:5;display:flex;align-items:center;justify-content:space-between;pointer-events:none}
.ap-hero-caustic{height:16px;margin:0 28px -12px;border-radius:999px;filter:blur(16px);opacity:0.52;transform-origin:left center;pointer-events:none}
.ap-vial-layout{display:flex;gap:16px;align-items:stretch}
.ap-vial-tube-card{width:128px;flex-shrink:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:12px;border-radius:12px;background:rgba(4,8,18,0.58);border:1px solid var(--ap-border)}
.ap-vial-tube-stage{display:flex;align-items:center;margin:10px 0}
.ap-hero-vtube-size{width:48px;height:184px}
.ap-tube-grads{margin-left:8px;height:168px;display:flex;flex-direction:column;justify-content:space-between;font-family:var(--ap-font-mono);color:var(--ap-muted)}
.ap-vial-card{padding:10px;border-radius:10px;background:var(--ap-surface-2);border:1px solid var(--ap-border)}
@container (max-width:480px){.ap-detents-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.ap-hud-sub{display:none}.ap-hero-jar-box{height:62px}.ap-hero-jar-hud{inset:0 14px}}
@container (max-width:430px){.ap-vial-layout{flex-direction:column;gap:12px}.ap-vial-tube-card{width:100%;box-sizing:border-box;padding:10px 12px}.ap-hero-vtube-size{width:42px;height:112px}.ap-tube-grads{height:100px}}

/* Model Picker */
.ap-brand-ic{width:16px;height:16px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;color:var(--ap-fg)}
.ap-brand-ic svg{width:15px;height:15px;display:block}
.ap-mp-shell,.ap-mp-shell *{box-sizing:border-box}
.ap-mp-shell{display:none;flex-direction:column;padding:0;overflow:hidden;user-select:none;font-size:13px;background:var(--ap-surface);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.ap-mp-sep{flex-shrink:0;height:1px;background:var(--ap-border)}
.ap-mp-search{flex-shrink:0;display:flex;align-items:center;gap:8px;padding:9px 12px}
.ap-mp-search svg{width:14px;height:14px;color:var(--ap-muted);flex-shrink:0}
.ap-mp-search input{flex:1;min-width:0;border:none;background:transparent;color:var(--ap-fg);font-size:12.5px;font-family:var(--ap-font-body);outline:none}
.ap-mp-search input::placeholder{color:var(--ap-muted)}
.ap-mp-kbd{font-family:var(--ap-font-mono);font-size:10px;color:var(--ap-muted);opacity:0.65;padding:1px 5px;border-radius:4px;border:1px solid var(--ap-border);flex-shrink:0}
.ap-mp-list{flex:1 1 auto;min-height:0;max-height:min(296px,calc(100vh - 180px));padding:5px 6px 6px;display:flex;flex-direction:column;gap:1px;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;-ms-overflow-style:none}
.ap-mp-list::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}
.ap-mp-row{width:100%;min-height:35px;padding:5px 8px;border-radius:8px;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;color:var(--ap-muted);transition:background 100ms ease,color 100ms ease}
.ap-mp-row:hover,.ap-mp-row.ap-kbd-hi{background:var(--ap-surface-2);color:var(--ap-fg)}
.ap-mp-row.ap-active,.ap-mp-row.ap-active .ap-mp-name{color:var(--ap-fg);font-weight:600}
.ap-mp-left{display:flex;align-items:center;gap:9px;min-width:0;flex:1}
.ap-mp-text{display:flex;align-items:baseline;gap:6px;min-width:0;flex:1}
.ap-mp-name{font-size:12.5px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ap-mp-sub{font-size:11.5px;color:var(--ap-muted);opacity:0.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex-shrink:1}
.ap-mp-badge{display:inline-flex;align-items:center;height:17px;padding:0 6px;border-radius:999px;background:var(--ap-surface-2);border:1px solid var(--ap-border);color:var(--ap-muted);font-size:10px;font-weight:500;flex-shrink:0}
.ap-mp-right{width:18px;display:inline-flex;align-items:center;justify-content:flex-end;flex-shrink:0;color:var(--ap-fg)}
.ap-mp-right svg{width:14px;height:14px;display:block}
@container (max-width:340px){.ap-mp-kbd{display:none}}

/* InputBar Adaptive Inline Dock & Native Left Control Harmonization */
[data-ap-replaced-model="1"]{display:none!important}
[data-ap-row="1"]{flex-wrap:nowrap!important;align-items:center!important;gap:8px!important}
[data-ap-trailing="1"],[data-ap-std="1"]{flex:1 1 auto!important;min-width:0!important;display:flex!important;align-items:center!important;justify-content:flex-end!important}
[data-ap-trailing="1"]{gap:8px!important;margin-left:0!important}
[data-ap-std="1"]{gap:5px!important}
.ap-dock-bar{display:inline-flex;flex-wrap:nowrap;align-items:center;gap:5px}
.ap-dock-inline{background:transparent!important;border:none!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;padding:0;flex:0 1 auto;min-width:0;max-width:100%;overflow:visible!important}
.ap-dock-inline .ap-btn{height:28px;padding:0 8px;border-radius:999px;font-size:11.5px;font-variant-numeric:tabular-nums;white-space:nowrap;flex-shrink:0;background:var(--ap-surface-2);border:1px solid var(--ap-border);box-shadow:none}
.ap-dock-inline .ap-btn:hover{transform:none;border-color:var(--ap-accent);background:var(--ap-accent-soft)}
.ap-model-chip{min-width:0!important;flex-shrink:1!important}
.ap-model-name{max-width:112px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.ap-effort-inline{width:110px;height:28px;flex-shrink:0;transition:width 180ms ease}
.ap-effort-hud{position:absolute;inset:0 9px;z-index:5;display:flex;align-items:center;justify-content:space-between;pointer-events:none;font-family:var(--ap-font-mono);font-size:10.5px;font-weight:700;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,0.78)}
@container (max-width:600px){.ap-model-name{max-width:68px}.ap-effort-inline{width:92px}}
@container (max-width:510px){.ap-model-name{display:none}.ap-effort-inline{width:86px}.ap-effort-hud{inset:0 7px;gap:4px}.ap-dock-inline .ap-btn{padding:0 6px}}
@container (max-width:445px){.ap-effort-name,.ap-vial-text,.ap-model-caret{display:none}.ap-effort-hud{justify-content:center;inset:0 4px}.ap-effort-inline{width:62px}.ap-cap-secondary{display:none!important}}
@container (max-width:350px){.ap-effort-inline{width:52px}.ap-dock-bar{gap:3px}[data-ap-row="1"]{gap:4px!important;padding:2px 6px 6px!important}[data-ap-trailing="1"]{gap:5px!important}[data-ap-std="1"]{gap:3px!important}[data-slot="conversation.input.permission"] button,[data-slot="conversation.input.plan"] button{padding:0 6px!important}}

[data-ap-row="1"]>div:first-child{display:flex!important;align-items:center!important;gap:6px!important}
[data-ap-row="1"]>div:first-child>button:first-of-type{width:28px!important;height:28px!important;border-radius:999px!important;background:var(--ap-surface-2)!important;border:1px solid var(--ap-border)!important;color:var(--ap-fg)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,0.08)!important;transition:transform 220ms cubic-bezier(.34,1.56,.64,1),border-color 180ms ease,background 180ms ease,box-shadow 180ms ease!important}
[data-ap-row="1"]>div:first-child>button:first-of-type:hover:not(:disabled){border-color:var(--ap-accent)!important;background:var(--ap-accent-soft)!important;box-shadow:0 0 12px var(--ap-accent-glow)!important;transform:rotate(90deg)!important}
[data-slot="conversation.input.permission"] button,[data-slot="conversation.input.plan"] button{height:28px!important;padding:0 10px!important;border-radius:999px!important;background:var(--ap-surface-2)!important;border:1px solid var(--ap-border)!important;color:var(--ap-muted)!important;font-size:11.5px!important;font-weight:500!important;transition:border-color 180ms ease,background 180ms ease,color 180ms ease!important}
[data-slot="conversation.input.permission"] button:hover:not(:disabled),[data-slot="conversation.input.plan"] button:hover:not(:disabled){border-color:var(--ap-accent)!important;background:var(--ap-accent-soft)!important;color:var(--ap-fg)!important}

${R} [data-composer-dock]{display:flex!important;flex-wrap:wrap!important;align-items:center!important;justify-content:center!important;gap:5px 8px!important;padding-top:7px!important;font-family:var(--ap-font-mono)!important;font-size:11px!important;font-variant-numeric:tabular-nums!important;letter-spacing:0.01em!important;opacity:0.72;transition:opacity 200ms ease!important}
${R} [data-composer-dock]:hover{opacity:1}
${R} [data-composer-dock] [data-slot="conversation.composer.dock"]{display:inline-flex!important;flex-wrap:wrap!important;justify-content:center!important;gap:5px 8px!important;max-width:100%!important}
${R} [data-composer-dock] [data-slot="conversation.composer.dock"]>*{padding:2px 9px!important;border-radius:999px!important;background:var(--ap-surface)!important;border:1px solid var(--ap-border)!important;color:var(--ap-muted)!important;max-width:100%!important}
${R} [data-composer-dock]>span[style*="--dsh-context-"],${R} [data-composer-dock]>span:has(>button[aria-haspopup="dialog"]){position:absolute!important;width:1px!important;height:1px!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important}

.ap-icon-capsule{display:inline-flex;align-items:center;height:28px;padding:2px;gap:1px;border-radius:999px;background:var(--ap-surface-2);border:1px solid var(--ap-border);flex-shrink:0}
.ap-icon-capsule .ap-cap-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:999px;border:none;background:transparent;color:var(--ap-muted);cursor:pointer;padding:0;transition:background 160ms ease,color 160ms ease}
.ap-icon-capsule .ap-cap-btn svg{width:13.5px;height:13.5px;display:block}
.ap-icon-capsule .ap-cap-btn:hover{background:var(--ap-accent-soft);color:var(--ap-fg)}
.ap-icon-capsule .ap-cap-btn.ap-active{background:var(--ap-accent-soft);color:var(--ap-accent)}
.ap-dock-inflow{width:100%;max-width:780px;margin:8px auto 2px;padding:5px 10px;border-radius:var(--ap-radius);justify-content:space-between;position:relative;z-index:20}
.ap-dock-floating{position:fixed;bottom:14px;right:18px;padding:5px 10px;border-radius:var(--ap-radius);z-index:9960;max-width:calc(100vw - 36px)}

/* Workbench: Code Toolbar & Turn Rail */
.ap-code-toolbar{position:sticky;top:0;z-index:6;display:flex;align-items:center;justify-content:space-between;padding:5px 10px;font-family:var(--ap-font-mono);font-size:12px;background:var(--ap-surface-2);border-bottom:1px solid var(--ap-border);color:var(--ap-muted)}
.ap-code-collapsed>code{display:none!important}
.ap-turn-rail{position:fixed;right:10px;top:50%;transform:translateY(-50%);z-index:9950;display:flex;flex-direction:column;align-items:center;gap:7px;padding:9px 5px;max-height:44vh;overflow-y:auto;scrollbar-width:none;border-radius:999px}
.ap-turn-rail::-webkit-scrollbar{display:none}
.ap-rail-dot{width:9px;height:9px;border-radius:999px;border:none;padding:0;cursor:pointer;background:var(--ap-border-strong);transition:height 200ms cubic-bezier(.22,1,.36,1),background 200ms ease}
.ap-rail-dot.ap-active{height:22px;background:var(--ap-accent);box-shadow:0 0 10px var(--ap-accent-glow)}
.ap-rail-tip{display:none;position:fixed;right:42px;top:50%;transform:translateY(-50%);max-width:240px;padding:6px 10px;font-size:12px;z-index:9952;pointer-events:none}

/* Desktop Pixel Pet Trio */
@keyframes apPetBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes apClawdIdle{0%,100%{transform:translateY(0) scaleY(1)}50%{transform:translateY(-2px) scaleY(1.03)}}
@keyframes apAgyFloat{0%,100%{transform:translateY(-6px)}50%{transform:translateY(-13px)}}
@keyframes apPetHop{0%{transform:translateY(0) scale(1)}40%{transform:translateY(-16px) scale(1.09)}75%{transform:translateY(1px) scale(0.95)}100%{transform:translateY(0) scale(1)}}
@keyframes apPetSpin{0%{transform:translateY(-6px) rotate(0deg) scale(1)}45%{transform:translateY(-22px) rotate(180deg) scale(1.14)}100%{transform:translateY(-6px) rotate(360deg) scale(1)}}
@keyframes apRainbowSpin{0%{filter:hue-rotate(0deg)}100%{filter:hue-rotate(360deg)}}
@keyframes apOrbArc{0%{opacity:0;transform:translate(var(--ox0),var(--oy0)) scale(0.5)}20%{opacity:1;transform:translate(calc((var(--ox0) + var(--ox1)) * 0.5),calc(var(--oy0) - 36px)) scale(1.15)}85%{opacity:1;transform:translate(var(--ox1),var(--oy1)) scale(1)}100%{opacity:0;transform:translate(var(--ox1),calc(var(--oy1) - 10px)) scale(1.35)}}
.ap-pet-stage{position:relative;display:flex;align-items:flex-end;justify-content:flex-end;gap:12px;padding:2px 14px 0;min-height:52px;transition:min-height 300ms cubic-bezier(.22,1,.36,1)}
.ap-pet-inflow{width:100%;max-width:var(--dsh-composer-card-max-width,780px);margin:0 auto -2px;position:relative;z-index:22;container-type:inline-size}
.ap-pet-floating{position:fixed;right:22px;bottom:66px;z-index:9955}
.ap-pet-stage.ap-stacked{min-height:118px}
.ap-pet-actions{position:absolute;left:8px;bottom:6px;display:inline-flex;align-items:center;gap:5px;opacity:0;transform:translateY(4px);pointer-events:none;z-index:26;transition:opacity 200ms ease,transform 220ms cubic-bezier(.22,1,.36,1)}
.ap-pet-stage:hover .ap-pet-actions,.ap-pet-stage.ap-stacked .ap-pet-actions{opacity:1;transform:translateY(0);pointer-events:auto}
.ap-pet-actions .ap-btn{height:24px;padding:0 9px;border-radius:999px;font-size:11px;background:var(--ap-glass);backdrop-filter:blur(8px)}
.ap-pet-name{font-family:var(--ap-font-mono);font-size:10px;line-height:1;margin-top:1px;color:var(--ap-muted);opacity:0;transition:opacity 180ms ease}
.ap-pet-unit:hover .ap-pet-name{opacity:0.9}
.ap-pet-unit{position:relative;display:flex;flex-direction:column;align-items:center;background:transparent;border:none;padding:0;cursor:pointer;user-select:none;transition:transform 380ms cubic-bezier(.34,1.56,.64,1)}
.ap-pet-sprite{display:block;image-rendering:pixelated}
.ap-pet-deepy .ap-pet-sprite{animation:apPetBob 2.4s ease-in-out infinite}
.ap-pet-clawd .ap-pet-sprite{animation:apClawdIdle 1.9s ease-in-out infinite}
.ap-pet-agy .ap-pet-sprite{animation:apAgyFloat 2.6s ease-in-out infinite}
.ap-pet-unit.ap-hop .ap-pet-sprite{animation:apPetHop 440ms cubic-bezier(.22,1,.36,1)!important}
.ap-pet-unit.ap-spin .ap-pet-sprite{animation:apPetSpin 560ms cubic-bezier(.22,1,.36,1)!important}
.ap-pet-overclock svg{filter:drop-shadow(0 0 10px rgba(251,113,133,0.85)) drop-shadow(0 0 18px rgba(167,139,250,0.7));animation:apRainbowSpin 3s linear infinite}
.ap-pet-stage.ap-stacked .ap-pet-deepy{transform:translate(0,0);z-index:1}
.ap-pet-stage.ap-stacked .ap-pet-clawd{transform:translate(-76px,-36px);z-index:2}
.ap-pet-stage.ap-stacked .ap-pet-agy{transform:translate(-140px,-74px);z-index:3}
@container (max-width:400px){.ap-pet-stage{gap:4px;padding:2px 6px 0;min-height:44px}.ap-pet-unit{transform:scale(0.8);transform-origin:bottom right}.ap-pet-stage.ap-stacked .ap-pet-deepy{transform:scale(0.8) translate(0,0)}.ap-pet-stage.ap-stacked .ap-pet-clawd{transform:scale(0.8) translate(-66px,-36px)}.ap-pet-stage.ap-stacked .ap-pet-agy{transform:scale(0.8) translate(-122px,-74px)}}
.ap-pet-bubble{position:absolute;bottom:calc(100% + 6px);left:50%;transform:translateX(-50%) translateY(4px) scale(0.92);white-space:nowrap;max-width:250px;overflow:hidden;text-overflow:ellipsis;padding:4px 10px;border-radius:10px;font-size:12px;color:var(--ap-fg);background:var(--ap-glass);backdrop-filter:blur(10px);border:1px solid var(--ap-border-strong);box-shadow:0 8px 22px rgba(0,0,0,0.42);pointer-events:none;opacity:0;z-index:9980;transition:opacity 180ms ease,transform 220ms cubic-bezier(.34,1.56,.64,1)}
.ap-pet-bubble.ap-show{opacity:1;transform:translateX(-50%) translateY(0) scale(1)}
.ap-pet-agy .ap-pet-bubble{left:auto;right:0;transform:translateY(4px) scale(0.92)}
.ap-pet-agy .ap-pet-bubble.ap-show{transform:translateY(0) scale(1)}
.ap-brain-orb{position:absolute;z-index:9992;pointer-events:none;font-size:12px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgba(167,139,250,0.92);color:#fff;box-shadow:0 0 16px rgba(167,139,250,0.9);animation:apOrbArc 680ms cubic-bezier(.22,1,.36,1) forwards}

/* CSS.highlights 5-Level Water-Ink Streaming Reveal */
::highlight(ap-ink-1){color:color-mix(in srgb,var(--ap-fg) 22%,transparent)}
::highlight(ap-ink-2){color:color-mix(in srgb,var(--ap-fg) 44%,transparent)}
::highlight(ap-ink-3){color:color-mix(in srgb,var(--ap-fg) 66%,transparent)}
::highlight(ap-ink-4){color:color-mix(in srgb,var(--ap-fg) 84%,transparent)}
::highlight(ap-ink-5){color:var(--ap-fg)}

/* Ultra-Light SVG Vector Marquee Halo (No-GPU / Lite Mode: 0 blur, 0 mask, ~18-22fps, auto-pause on blur) */
@keyframes apDash0{from{stroke-dashoffset:0}to{stroke-dashoffset:-100}}
@keyframes apDash12{from{stroke-dashoffset:-12.5}to{stroke-dashoffset:-112.5}}
@keyframes apDash14{from{stroke-dashoffset:-14}to{stroke-dashoffset:-114}}
@keyframes apDash22{from{stroke-dashoffset:-22.5}to{stroke-dashoffset:-122.5}}
@keyframes apDash25{from{stroke-dashoffset:-25}to{stroke-dashoffset:-125}}
@keyframes apDash50{from{stroke-dashoffset:-50}to{stroke-dashoffset:-150}}
@keyframes apDash75{from{stroke-dashoffset:-75}to{stroke-dashoffset:-175}}
.ap-halo-lite-svg{position:absolute;inset:-1.5px;width:calc(100% + 3px);height:calc(100% + 3px);pointer-events:none;z-index:6;overflow:visible;contain:strict}
.ap-halo-lite-svg rect{fill:none;stroke-width:1.8;stroke-linecap:round;display:none}
.ap-halo-lite-svg .ap-hl-base{display:block;stroke:var(--ap-border-strong);stroke-width:1;opacity:0.72}
.ap-halo-host[${ATTRS.HALO}="off"] .ap-halo-lite-svg{display:none!important}
.ap-halo-host[${ATTRS.HALO}="comet"] .ap-hl-c{display:block}
.ap-halo-host[${ATTRS.HALO}="dual"] .ap-hl-d{display:block}
.ap-halo-host[${ATTRS.HALO}="aurora"] .ap-hl-a{display:block}
.ap-halo-lite-svg .ap-hl-c1{stroke:var(--ap-halo-c2);stroke-dasharray:26 74;opacity:0.78;animation:apDash0 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-c2{stroke:var(--ap-halo-c1);stroke-dasharray:12 88;animation:apDash14 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-c3{stroke:rgba(255,255,255,0.92);stroke-dasharray:3.5 96.5;animation:apDash22 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-d1{stroke:var(--ap-halo-c1);stroke-dasharray:16 84;animation:apDash0 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-d2{stroke:var(--ap-halo-c2);stroke-dasharray:16 84;animation:apDash50 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-d3{stroke:rgba(255,255,255,0.9);stroke-dasharray:3.5 46.5;animation:apDash12 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-a1{stroke:var(--ap-halo-c1);stroke-dasharray:26 74;animation:apDash0 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-a2{stroke:var(--ap-halo-c2);stroke-dasharray:26 74;animation:apDash25 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-a3{stroke:#34d399;stroke-dasharray:26 74;animation:apDash50 5.4s steps(96,end) infinite}
.ap-halo-lite-svg .ap-hl-a4{stroke:var(--ap-halo-c3);stroke-dasharray:26 74;animation:apDash75 5.4s steps(96,end) infinite}
.ap-halo-host:focus-within .ap-halo-lite-svg rect:not(.ap-hl-base){animation-duration:2.9s;animation-timing-function:steps(58,end)}
.ap-halo-host[${ATTRS.THINKING}="1"] .ap-halo-lite-svg rect:not(.ap-hl-base){animation-duration:1.4s;animation-timing-function:steps(32,end)}
${R}[${ATTRS.PAUSED}="1"] .ap-halo-lite-svg rect,${R}[${ATTRS.PAUSED}="1"] .ap-halo-spinner{animation-play-state:paused!important}

/* Low-Power / No-GPU Software-Rendering Profile */
${R}[${ATTRS.PERF}="lite"] .ap-glass,${R}[${ATTRS.PERF}="lite"] .ap-mp-shell,${R}[${ATTRS.PERF}="lite"] .ap-studio-backdrop,${R}[${ATTRS.PERF}="lite"] .ap-pet-actions .ap-btn,${R}[${ATTRS.PERF}="lite"] .ap-pet-bubble{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
${R}[${ATTRS.PERF}="lite"] .ap-glass{background:var(--ap-surface)!important;box-shadow:0 8px 24px rgba(0,0,0,0.34)!important}
${R}[${ATTRS.PERF}="lite"] .ap-studio-backdrop{background:rgba(4,6,12,0.72)!important}
${R}[${ATTRS.PERF}="lite"] .ap-ambient-aurora,${R}[${ATTRS.PERF}="lite"] .ap-cursor-caustic,${R}[${ATTRS.PERF}="lite"] .ap-hero-caustic,${R}[${ATTRS.PERF}="lite"] .ap-conduit-canvas,${R}[${ATTRS.PERF}="lite"] .ap-halo-frame,${R}[${ATTRS.PERF}="lite"] .ap-halo-bloom-layer{display:none!important;will-change:auto!important}
${R}[${ATTRS.PERF}="lite"] .ap-halo-host[${ATTRS.HALO}="off"]{border-color:var(--ap-border-strong)!important}
${R}[${ATTRS.PERF}="lite"] .ap-halo-spinner,${R}[${ATTRS.PERF}="lite"] .ap-spring-in,${R}[${ATTRS.PERF}="lite"] .ap-crystal-bar::after,${R}[${ATTRS.PERF}="lite"] .ap-pet-sprite,${R}[${ATTRS.PERF}="lite"] .ap-pet-overclock svg{animation:none!important;will-change:auto!important}
${R}[${ATTRS.PERF}="lite"] .ap-pet-overclock svg,${R}[${ATTRS.PERF}="lite"] .ap-wallpaper-media{filter:none!important}
${R}[${ATTRS.PERF}="lite"] .ap-hjar,${R}[${ATTRS.PERF}="lite"] .ap-nebula-orb,${R}[${ATTRS.PERF}="lite"] .ap-btn,${R}[${ATTRS.PERF}="lite"] .ap-horizon-bar{transition:none!important}
`
}
