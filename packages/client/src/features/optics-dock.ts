import { DSH_DOM } from '@contracts/dom'
import { ATTRS } from '@contracts/package'
import { EFFORT_TIERS } from '@contracts/telemetry'
import type { GlassAudioSynth } from '@engine/audio'
import type { ObservationBus } from '@engine/bus'
import { fillToNearestTierIdx, sampleVialPalette, type FluidOpticsEngine } from '@engine/fluid-physics'
import { matchBrandVisual } from '@skins/brand-icons'
import { findComposerAnchors, findVisibleElement, isElementVisible } from '../composer-anchor'
import { h, positionOverRect } from '../dom'
import type { AetherClientStore } from '../store'
import { mountModelPicker, parseChannelLabel } from './model-picker'

export interface LiveHostContextSample {
  readonly ratio: number | null
  readonly usedTokens: number | null
  readonly contextWindow: number | null
  readonly cachePct: number | null
  readonly tps: number | null
}

function parseTokenQty(numStr: string, unit?: string): number {
  const n = Number(numStr.replace(/,/g, ''))
  if (!Number.isFinite(n) || n < 0) return Number.NaN
  const u = (unit || '').toLowerCase()
  return u === 'm' ? n * 1_000_000 : u === 'k' ? n * 1_000 : n
}

/** Resilient multi-format parser for DSH native [data-composer-dock] ContextMeter & telemetry strip. */
export function parseLiveHostContext(strip: {
  textContent?: string | null
  querySelector?: (sel: string) => Element | null
} | null): LiveHostContextSample | null {
  if (!strip) return null
  const text = (strip.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 480)
  let ratio: number | null = null
  let usedTokens: number | null = null
  let contextWindow: number | null = null

  const meterEl = strip.querySelector?.('span[style*="--dsh-context-"], span:has(> button[aria-haspopup="dialog"]), button[aria-haspopup="dialog"]') ?? null
  const styleAttr = meterEl?.getAttribute?.('style') || ''
  const cssVarMatch = /--dsh-context-(?:ratio|percent|pct|progress|fill|usage|used)\s*:\s*([\d.]+)(%?)/i.exec(styleAttr)
  if (cssVarMatch) {
    const val = Number(cssVarMatch[1])
    if (Number.isFinite(val) && val >= 0) {
      ratio = cssVarMatch[2] === '%' || val > 1 ? Math.min(1, val / 100) : Math.min(1, val)
    }
  }

  const meterHint = [
    meterEl?.getAttribute?.('aria-label') || '',
    meterEl?.getAttribute?.('title') || '',
    meterEl?.textContent || '',
  ].join(' ')

  const nowAttr = meterEl?.getAttribute?.('aria-valuenow')
  const maxAttr = meterEl?.getAttribute?.('aria-valuemax')
  if (ratio === null && nowAttr !== null) {
    const nowV = Number(nowAttr), maxV = maxAttr ? Number(maxAttr) : 100
    if (Number.isFinite(nowV) && nowV >= 0 && Number.isFinite(maxV) && maxV > 0) ratio = Math.min(1, nowV / maxV)
  }

  const tokPair = /(\d[\d,]*(?:\.\d+)?)\s*([kKmM])?\s*\/\s*(\d[\d,]*(?:\.\d+)?)\s*([kKmM])/.exec(`${meterHint} ${text}`)
  if (tokPair) {
    const u = parseTokenQty(tokPair[1], tokPair[2]), c = parseTokenQty(tokPair[3], tokPair[4])
    if (Number.isFinite(u) && Number.isFinite(c) && c > 0) {
      usedTokens = Math.round(u)
      contextWindow = Math.round(c)
      if (ratio === null) ratio = Math.min(1, u / c)
    }
  }

  const cacheMatch = /(?:缓存命中|cache(?:\s*hit)?)\s*:?\s*(\d+(?:\.\d+)?)%/i.exec(text)
  const cachePct = cacheMatch ? Number(cacheMatch[1]) : null
  const tpsMatch = /(\d+(?:\.\d+)?)\s*(?:tok\/s|t\/s|tokens?\/s)/i.exec(text)
  const tps = tpsMatch ? Number(tpsMatch[1]) : null

  if (ratio === null) {
    const meterPct = /(\d+(?:\.\d+)?)%/.exec(meterHint)
    if (meterPct) {
      const v = Number(meterPct[1])
      if (Number.isFinite(v) && v >= 0 && v <= 100) ratio = v / 100
    }
  }
  if (ratio === null) {
    // Strip cache-hit percentage first so any remaining % belongs to context usage (works for 0% too!)
    const stripped = text.replace(/(?:缓存命中|cache(?:\s*hit)?)\s*:?\s*\d+(?:\.\d+)?%/gi, '')
    const pctMatch = /(\d+(?:\.\d+)?)%/.exec(stripped)
    if (pctMatch) {
      const v = Number(pctMatch[1])
      if (Number.isFinite(v) && v >= 0 && v <= 100) ratio = v / 100
    }
  }

  if (ratio === null && usedTokens === null && cachePct === null && tps === null) return null
  return { ratio, usedTokens, contextWindow, cachePct, tps }
}

/** Locate the [data-composer-dock] belonging to the currently active visible conversation (safe under multi-tab keep-alive). */
export function findActiveComposerDock(composer: HTMLElement | null): HTMLElement | null {
  if (typeof document === 'undefined') return null
  let cur: HTMLElement | null = composer
  for (let depth = 0; cur && depth < 6; depth++, cur = cur.parentElement) {
    const found = cur.querySelector<HTMLElement>('[data-composer-dock]')
    if (found && isElementVisible(found)) return found
    if (cur.hasAttribute('data-conversation-content')) break
  }
  return findVisibleElement('[data-composer-dock]')
}

/** True when the active conversation currently has zero rendered messages (empty chat flow or welcome screen). */
export function isActiveConversationEmpty(composer: HTMLElement | null): boolean {
  if (typeof document === 'undefined') return false
  const scope = composer?.closest<HTMLElement>('[data-conversation-content], main') ?? document
  return scope.querySelector(`${DSH_DOM.FLOW_BLOCK}, ${DSH_DOM.CHAT_NODE}, [data-message-bubble], [data-ap-turn]`) === null
}

export interface OpticsDockHandle {
  selectTier(idx: number, withSound?: boolean): void
  setContextRatio(ratio: number, sloshImpulse?: number): void
  setFocusActive(on: boolean): void
  triggerSymphony(onAfter?: () => void): void
  togglePopover(which: 'vial' | 'effort' | 'periodic' | 'none'): void
  getAnchorRects(): { effort: DOMRect | null; vial: DOMRect | null; horizon: DOMRect | null }
  dispose(): void
}

const ICONS = {
  expand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
  focus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><line x1="9" y1="4" x2="9" y2="20"/></svg>`,
  sliders: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2.2" fill="var(--ap-surface-2)"/><circle cx="15" cy="17" r="2.2" fill="var(--ap-surface-2)"/></svg>`,
} as const

const AURORA_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['rgba(56,189,248,0.18)', 'rgba(2,132,199,0.16)'],
  ['rgba(52,211,153,0.18)', 'rgba(56,189,248,0.15)'],
  ['rgba(167,139,250,0.22)', 'rgba(56,189,248,0.16)'],
  ['rgba(251,113,133,0.24)', 'rgba(245,158,11,0.18)'],
]

const POP_VIAL_HTML = `<div class="ap-vial-layout"><div class="ap-vial-tube-card"><div class="ap-between ap-mono" style="width:100%"><span id="ap-tube-cap" class="ap-muted">1M</span><span id="ap-tube-pct" style="font-weight:700;color:#38bdf8">34.0%</span></div><div class="ap-vial-tube-stage"><div id="ap-hero-vtube" class="ap-vtube ap-hero-vtube-size"><canvas id="ap-hero-vtube-cv" class="ap-fill-cv"></canvas><div class="ap-vtube-optics"></div><div class="ap-vtube-highlight"></div></div><div id="ap-tube-grads" class="ap-tube-grads"><span>- 750k</span><span>- 500k</span><span>- 250k</span></div></div><span class="ap-pill-tag" style="background:rgba(56,189,248,0.12);border:1px solid rgba(56,189,248,0.32);color:#7dd3fc">IONIZED</span></div><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:10px;justify-content:space-between"><div class="ap-vial-card"><div class="ap-between"><span class="ap-muted">真实模型采样验真</span><div class="ap-row"><span class="ap-pill-tag" style="background:rgba(34,197,94,0.16);color:#4ade80;border:1px solid rgba(34,197,94,0.38)">VERIFIED</span><button data-ap-close="1" class="ap-btn" type="button" style="padding:2px 6px">✕</button></div></div><div id="ap-vial-route" class="ap-mono" style="font-weight:700;margin-top:5px;word-break:break-all">DeepSeek</div><div id="ap-vial-rates" class="ap-between ap-mono ap-muted" style="flex-wrap:wrap;gap:4px 8px;margin-top:4px"><span>TTFT 0.32s</span><span>TPS 142.8/s</span><span style="color:#34d399">Cache 94.2%</span></div></div><div><div class="ap-between" style="margin-bottom:5px"><strong style="color:#7dd3fc">深海电离光谱</strong><span id="ap-vial-used" class="ap-mono">340.0k / 1000k · 34.0%</span></div><div class="ap-stack ap-mono" style="gap:3px"><div class="ap-between"><span>● 系统规则 System</span><span id="ap-sl-sys">51.0k</span></div><div class="ap-between"><span>● 对话轮次 Conversation</span><span id="ap-sl-conv">193.8k</span></div><div class="ap-between"><span>● 工具与子代理 Tools</span><span id="ap-sl-tools">95.2k</span></div></div></div><div id="ap-vial-pools" class="ap-stack" style="gap:6px;padding-top:8px;border-top:1px solid var(--ap-border)"></div><div class="ap-between" style="padding-top:8px;border-top:1px solid var(--ap-border)"><span class="ap-muted">本地轨迹缓存 <strong id="ap-cache-mb" class="ap-mono" style="color:var(--ap-fg)">0 MB</strong></span><button id="ap-clean-cache" class="ap-btn" type="button">🗑 清理缓存</button></div></div></div>`

const POP_EFFORT_HTML = `<div class="ap-between" style="align-items:flex-start;margin-bottom:12px"><div style="min-width:0"><div style="font-weight:700;font-size:14px">⚡ 横向磁吸液态算力罐 · 宏观调谐舱</div><div class="ap-muted" style="margin-top:2px">左右拖拽注水或放水，松手磁吸落位；支持滚轮微调与三态光学切换</div></div><button data-ap-close="1" class="ap-btn" type="button" style="padding:3px 8px;flex-shrink:0">✕</button></div><div class="ap-between" style="flex-wrap:wrap;margin-bottom:12px"><div class="ap-row"><button data-ap-eff-mode="liquid" class="ap-btn" type="button">🧪 磁吸液态罐</button><button data-ap-eff-mode="nebula" class="ap-btn" type="button">✨ 星云粒子轨</button><button data-ap-eff-mode="crystal" class="ap-btn" type="button">💎 Auto 水晶</button></div><div class="ap-row ap-mono ap-muted" style="gap:8px"><span>延迟 <strong id="ap-m-lat" style="color:var(--ap-fg)">~5.8s</strong></span><span>思维 <strong id="ap-m-tok" style="color:var(--ap-fg)">16k</strong></span><span>算力 <strong id="ap-m-cost" style="color:var(--ap-fg)">6x</strong></span></div></div><div id="ap-hero-eff-liquid" style="position:relative;padding:4px 0 8px"><div id="ap-hero-caustic" class="ap-hero-caustic"></div><div id="ap-hero-jar" class="ap-hjar ap-hero-jar-box"><canvas id="ap-hero-jar-cv" class="ap-fill-cv"></canvas><div class="ap-hjar-optics"></div><div class="ap-hjar-streak"></div><div class="ap-hero-jar-hud"><div style="min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:10px;text-shadow:0 2px 10px rgba(0,0,0,0.65)"><strong id="ap-hud-name" style="font-size:16px;color:#fff">High 深度</strong><span id="ap-hud-sub" class="ap-hud-sub" style="margin-left:10px;color:rgba(255,255,255,0.88)">多步推演与自我纠错</span></div><span id="ap-hud-pct" class="ap-mono" style="flex-shrink:0;font-weight:700;font-size:14px;padding:3px 10px;border-radius:999px;background:rgba(10,12,18,0.68);border:1px solid rgba(255,255,255,0.28);color:#fff">74%</span></div></div></div><div id="ap-hero-eff-nebula" style="display:none;padding:10px 0"><div id="ap-hero-neb" class="ap-nebula-track" style="width:100%;height:44px"><canvas id="ap-hero-neb-cv" class="ap-fill-cv"></canvas><div id="ap-hero-neb-orb" class="ap-nebula-orb" style="width:30px;height:30px;left:74%"></div></div></div><div id="ap-hero-eff-crystal" style="display:none;padding:10px 0"><div class="ap-crystal-bar" style="width:100%;height:44px;display:flex;align-items:center;justify-content:flex-end;padding:0 16px"><span class="ap-pill-tag" style="position:relative;z-index:2;padding:2px 10px;background:rgba(15,23,42,0.72);color:#fff;border:1px solid rgba(255,255,255,0.35)">🔒 AUTO CRYSTAL</span></div></div><div id="ap-detents" class="ap-detents-grid"></div>`

export function mountOpticsDock(opts: {
  store: AetherClientStore
  bus: ObservationBus
  fluid: FluidOpticsEngine
  audio: GlassAudioSynth
  onOpenSettings: () => void
  onToggleFocus: () => void
  onTriggerSymphonyHook?: () => void
  onTierChange?: (tierIdx: number) => void
}): OpticsDockHandle {
  const { store, bus, fluid, audio, onOpenSettings, onToggleFocus } = opts

  const auroraEl = h('div', { class: 'ap-ambient-aurora', 'aria-hidden': 'true' })
  const cursorCausticEl = h('div', { class: 'ap-cursor-caustic', 'aria-hidden': 'true' })
  const conduitCanvas = h('canvas', { class: 'ap-conduit-canvas', 'aria-hidden': 'true', style: 'display:none' })
  document.body.append(auroraEl, cursorCausticEl, conduitCanvas)
  fluid.registerCanvas('conduit', document.documentElement, conduitCanvas, false)

  const horizonBar = h('div', { class: 'ap-horizon-bar' })
  const horizonCanvas = h('canvas', { class: 'ap-fill-cv' })
  const horizonLabel = h('span', { class: 'ap-horizon-lbl' }, 'COGNITIVE HORIZON · RESONANCE')
  horizonBar.append(horizonCanvas, horizonLabel)

  const dockWrap = h('div', { id: 'ap-optics-dock', class: 'ap-dock-bar ap-dock-inline', style: 'display:none' })
  const dockLeft = h('div', { class: 'ap-row', style: 'flex-wrap:nowrap;flex-shrink:0' })
  const dockRight = h('div', { class: 'ap-row', style: 'flex-wrap:nowrap;flex-shrink:0' })

  const vialBtn = h('button', { class: 'ap-btn', type: 'button', title: '展开深海电离上下文试管与遥测舱', style: 'gap:5px;padding:0 8px 0 6px' })
  const miniVTubeWrap = h('span', { class: 'ap-vtube', style: 'width:10px;height:18px;display:inline-block;flex-shrink:0' })
  const miniVTubeCanvas = h('canvas', { class: 'ap-fill-cv' })
  miniVTubeWrap.append(miniVTubeCanvas, h('span', { class: 'ap-vtube-optics' }))
  const vialBtnLabel = h('span', { class: 'ap-vial-text ap-mono', style: 'font-weight:700' }, '34%')
  vialBtn.append(miniVTubeWrap, vialBtnLabel)

  const modelBtn = h('button', { class: 'ap-btn ap-model-chip', type: 'button', title: '切换模型与渠道', style: 'gap:6px;padding:0 8px 0 7px' })
  const modelIcon = h('span', { class: 'ap-brand-ic' }); modelIcon.innerHTML = matchBrandVisual('deepseek').svg
  const modelName = h('span', { class: 'ap-model-name' }, 'DeepSeek-V4.1-Flash')
  modelBtn.append(modelIcon, modelName, h('span', { class: 'ap-model-caret ap-muted', style: 'font-size:10px;flex-shrink:0' }, '▾'))

  const miniJar = h('div', { class: 'ap-hjar ap-effort-inline', title: '左右拖拽或滚轮滚动调节推理强度（双击展开宏观大罐）' })
  const miniJarCanvas = h('canvas', { class: 'ap-fill-cv' })
  const miniJarName = h('span', { class: 'ap-effort-name' }, '深度'), miniJarPct = h('span', undefined, '74%')
  const miniJarHud = h('div', { class: 'ap-effort-hud' }); miniJarHud.append(miniJarName, miniJarPct)
  miniJar.append(miniJarCanvas, h('div', { class: 'ap-hjar-optics' }), miniJarHud)

  const miniNeb = h('div', { class: 'ap-nebula-track ap-effort-inline', style: 'display:none', title: '拖拽调节星云粒子推理轨道（双击展开宏观舱）' })
  const miniNebCanvas = h('canvas', { class: 'ap-fill-cv' })
  const miniNebOrb = h('div', { class: 'ap-nebula-orb', style: 'width:16px;height:16px;left:74%' })
  const miniNebName = h('span', { class: 'ap-effort-name' }, '深度'), miniNebStars = h('span', undefined, '✦✦✦')
  const miniNebHud = h('div', { class: 'ap-effort-hud' }); miniNebHud.append(miniNebName, miniNebStars)
  miniNeb.append(miniNebCanvas, miniNebOrb, miniNebHud)

  const miniCrystal = h('div', { class: 'ap-crystal-bar ap-effort-inline', style: 'display:none;align-items:center;justify-content:space-between;padding:0 9px', title: 'Smart-Split Auto 切工水晶模式' })
  miniCrystal.innerHTML = `<span class="ap-effort-name ap-mono" style="position:relative;z-index:2;font-size:10.5px;font-weight:800;color:#0f172a;text-shadow:0 1px 2px rgba(255,255,255,0.85)">AUTO</span><span class="ap-mono" style="position:relative;z-index:2;font-size:10px;font-weight:600;padding:1px 5px;border-radius:999px;background:rgba(15,23,42,0.72);color:#fff">🔒</span>`

  const mkCap = (cls: string, title: string, svg: string) => { const b = h('button', { class: cls, type: 'button', title }); b.innerHTML = svg; return b }
  const expandEffortBtn = mkCap('ap-cap-btn ap-cap-secondary', '展开宏观磁吸液态算力调谐舱', ICONS.expand)
  const focusBtn = mkCap('ap-cap-btn ap-cap-secondary', '聚焦模式：收放左侧栏 (Alt+Z)', ICONS.focus)
  const studioBtn = mkCap('ap-cap-btn', '外观与流体光学工作室 (Alt+Shift+P)', ICONS.sliders)
  const iconCapsule = h('div', { class: 'ap-icon-capsule' }); iconCapsule.append(expandEffortBtn, focusBtn, studioBtn)

  const perfPill = h('span', { class: 'ap-mono ap-muted', style: 'display:none;align-items:center;gap:5px;font-size:11px;padding:0 4px' })
  const perfDot = h('i', { class: 'ap-dot', style: 'width:7px;height:7px;background:#34d399' })
  const perfText = h('span', undefined, '0% CPU')
  perfPill.append(perfDot, perfText)

  dockLeft.append(vialBtn, modelBtn, miniJar, miniNeb, miniCrystal)
  dockRight.append(iconCapsule, perfPill)
  dockWrap.append(dockLeft, dockRight)

  const popVial = h('div', { class: 'ap-glass ap-popover ap-spring-in', style: 'width:min(540px,calc(100vw - 24px));padding:16px' })
  popVial.innerHTML = POP_VIAL_HTML
  const popEffort = h('div', { class: 'ap-glass ap-popover ap-spring-in', style: 'width:min(620px,calc(100vw - 24px));padding:18px' })
  popEffort.innerHTML = POP_EFFORT_HTML
  document.body.append(popVial, popEffort)

  const qv = <T extends HTMLElement>(s: string) => popVial.querySelector<T>(s)!
  const qe = <T extends HTMLElement>(s: string) => popEffort.querySelector<T>(s)!
  const heroJarEl = qe('#ap-hero-jar'), heroNebEl = qe('#ap-hero-neb'), heroVTubeEl = qv('#ap-hero-vtube')
  const causticFloor = qe('#ap-hero-caustic'), hudName = qe('#ap-hud-name'), hudSub = qe('#ap-hud-sub'), hudPct = qe('#ap-hud-pct'), heroOrb = qe('#ap-hero-neb-orb')
  const mLat = qe('#ap-m-lat'), mTok = qe('#ap-m-tok'), mCost = qe('#ap-m-cost')
  const hLiq = qe('#ap-hero-eff-liquid'), hNeb = qe('#ap-hero-eff-nebula'), hCry = qe('#ap-hero-eff-crystal')
  const capEl = qv('#ap-tube-cap'), pctEl = qv('#ap-tube-pct'), usedEl = qv('#ap-vial-used'), routeEl = qv('#ap-vial-route')
  const ratesEl = qv('#ap-vial-rates'), gradsEl = qv('#ap-tube-grads'), sysEl = qv('#ap-sl-sys'), convEl = qv('#ap-sl-conv'), toolsEl = qv('#ap-sl-tools')
  const cacheEl = qv('#ap-cache-mb'), poolsEl = qv('#ap-vial-pools')

  const detentGrid = qe('#ap-detents')
  const detentBtns = EFFORT_TIERS.map((t) => {
    const b = h('button', { type: 'button', class: 'ap-btn ap-detent-btn' })
    const top = h('div', { class: 'ap-between', style: 'width:100%;font-weight:700' })
    top.append(h('span', undefined, t.name), h('i', { class: 'ap-dot', style: `width:8px;height:8px;background:${t.hex}` }))
    b.append(top, h('span', { class: 'ap-mono ap-muted', style: 'font-size:11px' }, `${Math.round(t.snap * 100)}% · ${t.cost}`))
    b.onclick = () => selectTier(t.idx, true)
    detentGrid.appendChild(b)
    return b
  })

  const modelPicker = mountModelPicker({
    audio,
    onSelectModel: (m) => { store.setActiveModel(m.id, true); fluid.vSloshVel += 0.24; fluid.wake() },
    onClose: () => { if (openPop === 'periodic') openPop = 'none' },
  })

  fluid.registerCanvas('miniJar', miniJar, miniJarCanvas, false)
  fluid.registerCanvas('miniNeb', miniNeb, miniNebCanvas, false)
  fluid.registerCanvas('miniVTube', miniVTubeWrap, miniVTubeCanvas, false)
  fluid.registerCanvas('heroJar', heroJarEl, qe<HTMLCanvasElement>('#ap-hero-jar-cv'), false)
  fluid.registerCanvas('heroNeb', heroNebEl, qe<HTMLCanvasElement>('#ap-hero-neb-cv'), false)
  fluid.registerCanvas('heroVTube', heroVTubeEl, qv<HTMLCanvasElement>('#ap-hero-vtube-cv'), false)
  fluid.registerCanvas('horizon', horizonBar, horizonCanvas, false)

  const unsubResizes = [document.documentElement, horizonBar, miniJar, miniNeb].map((el) => bus.onResize(el, () => fluid.syncAllCanvases()))

  let openPop: 'vial' | 'effort' | 'periodic' | 'none' = 'none'
  let dockAnchored = false, horizonAnchored = false
  let boundComposer: HTMLElement | null = null, unsubComposerResize: (() => void) | null = null
  let replacedModelSlot: HTMLElement | null = null, boundToolbarRow: HTMLElement | null = null
  let boundTrailing: HTMLElement | null = null, boundStd: HTMLElement | null = null
  let haloFrameEl: HTMLElement | null = null, haloBloomEl: HTMLElement | null = null
  let haloLiteEl: SVGSVGElement | null = null, haloLiteRects: SVGRectElement[] = [], lastHaloGeom = ''
  let symphonyTimer: ReturnType<typeof setTimeout> | null = null
  let lastSendFireAt = 0, ptrRaf = 0, ptrX = 0, ptrY = 0, pointerBound = false
  let dockObserver: MutationObserver | null = null, observedDockStrip: HTMLElement | null = null
  let scrapeRaf = 0, postSwitchTimer: ReturnType<typeof setTimeout> | null = null, postSwitchTimer2: ReturnType<typeof setTimeout> | null = null
  let lastSessionKey = '', lastModelId = '', lastModelCap = 0, hadLiveDomContext = false

  const ctxState: {
    source: 'default' | 'empty' | 'host' | 'dom' | 'manual'
    ratio: number
    usedTokens: number | null
    contextWindow: number | null
    cachePct: number | null
    tps: number | null
  } = { source: 'default', ratio: fluid.vTarget, usedTokens: null, contextWindow: null, cachePct: null, tps: null }

  function resetContextToEmpty() {
    ctxState.source = 'empty'
    ctxState.ratio = 0
    ctxState.usedTokens = 0
    ctxState.contextWindow = null
    ctxState.cachePct = null
    ctxState.tps = null
  }

  function syncCanvasVisibility() {
    const p = store.getPrefs()
    fluid.setSlotVisible('miniVTube', dockAnchored)
    fluid.setSlotVisible('miniJar', dockAnchored && p.effortStyle === 'liquid')
    fluid.setSlotVisible('miniNeb', dockAnchored && p.effortStyle === 'nebula')
    fluid.setSlotVisible('heroJar', dockAnchored && openPop === 'effort' && p.effortStyle === 'liquid')
    fluid.setSlotVisible('heroNeb', dockAnchored && openPop === 'effort' && p.effortStyle === 'nebula')
    fluid.setSlotVisible('heroVTube', dockAnchored && openPop === 'vial')
    fluid.setSlotVisible('horizon', horizonAnchored && p.cognitiveHorizon)
  }

  function applyFluidVialTarget(nextRatio: number, impulse = 0) {
    const clamped = Number.isFinite(nextRatio) ? Math.max(0, Math.min(0.99, nextRatio)) : 0
    const delta = clamped - fluid.vTarget
    if (Math.abs(delta) > 0.002) {
      fluid.vTarget = clamped
      fluid.vSloshVel += impulse || Math.max(-0.45, Math.min(0.45, delta * 1.4 + (delta >= 0 ? 0.08 : -0.08)))
      fluid.wake()
    }
  }

  function scrapeLiveHostTelemetry(force = false) {
    const strip = findActiveComposerDock(boundComposer)
    if (strip !== observedDockStrip) {
      dockObserver?.disconnect(); dockObserver = null; observedDockStrip = strip
      if (strip && typeof MutationObserver !== 'undefined') {
        dockObserver = new MutationObserver(() => scheduleContextScrape())
        dockObserver.observe(strip, {
          childList: true, subtree: true, characterData: true, attributes: true,
          attributeFilter: ['style', 'title', 'aria-label', 'aria-valuenow', 'aria-valuemax'],
        })
      }
      if (strip && ctxState.source === 'manual') ctxState.source = 'default'
    }
    const sample = parseLiveHostContext(strip)
    const emptyChat = isActiveConversationEmpty(boundComposer)

    if (!sample || sample.ratio === null) {
      let changed = force
      if (sample?.cachePct !== undefined && sample.cachePct !== null && sample.cachePct !== ctxState.cachePct) { ctxState.cachePct = sample.cachePct; changed = true }
      if (sample?.tps !== undefined && sample.tps !== null && sample.tps !== ctxState.tps) { ctxState.tps = sample.tps; changed = true }
      // If active chat is empty OR DSH previously rendered a live ContextMeter that just disappeared (new session!), reset to 0% immediately!
      if (ctxState.source !== 'manual' && (emptyChat || hadLiveDomContext)) {
        if (ctxState.source !== 'empty' || ctxState.ratio !== 0 || ctxState.usedTokens !== 0) {
          resetContextToEmpty()
          if (sample?.cachePct !== undefined) ctxState.cachePct = sample.cachePct
          if (sample?.tps !== undefined) ctxState.tps = sample.tps
          changed = true
        }
      }
      if (changed) syncTelemetryDOM()
      return
    }

    hadLiveDomContext = true
    let changed = force
    if (sample.cachePct !== ctxState.cachePct) { ctxState.cachePct = sample.cachePct; changed = true }
    if (sample.tps !== ctxState.tps) { ctxState.tps = sample.tps; changed = true }
    if (sample.contextWindow !== null && sample.contextWindow !== ctxState.contextWindow) { ctxState.contextWindow = sample.contextWindow; changed = true }
    if (sample.usedTokens !== null && sample.usedTokens !== ctxState.usedTokens) { ctxState.usedTokens = sample.usedTokens; changed = true }
    if (ctxState.source !== 'manual') {
      const cap = sample.contextWindow ?? store.getActiveModel()?.contextWindow ?? store.getTelemetry()?.contextWindow ?? 1_000_000
      if (sample.usedTokens === null) ctxState.usedTokens = Math.round(cap * sample.ratio)
      if (ctxState.source !== 'dom' || Math.abs(ctxState.ratio - sample.ratio) > 0.001) {
        ctxState.source = 'dom'
        ctxState.ratio = sample.ratio
        changed = true
      }
    }
    if (changed) syncTelemetryDOM()
  }

  function scheduleContextScrape() {
    if (scrapeRaf) return
    if (typeof requestAnimationFrame === 'function') {
      scrapeRaf = requestAnimationFrame(() => { scrapeRaf = 0; scrapeLiveHostTelemetry() })
    } else {
      scrapeLiveHostTelemetry()
    }
  }

  function computeSessionKey(): string {
    const hdrText = (document.querySelector(DSH_DOM.CONVERSATION_HEADER)?.textContent || '').trim().slice(0, 120)
    const sid = store.getActiveSessionId() || ''
    const urlPart = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}${window.location.hash}` : ''
    const emptyFlag = isActiveConversationEmpty(boundComposer) ? '0' : '1'
    return `${sid}::${urlPart}::${hdrText}::${emptyFlag}`
  }

  function handlePossibleSessionSwitch(forceReset = false) {
    const nextKey = computeSessionKey()
    if (!forceReset && nextKey === lastSessionKey) return
    const hadPrev = lastSessionKey !== ''
    lastSessionKey = nextKey
    store.syncActiveSession()
    if (hadPrev || forceReset || isActiveConversationEmpty(boundComposer)) {
      resetContextToEmpty()
    }
    scrapeLiveHostTelemetry(true)
    if (postSwitchTimer) clearTimeout(postSwitchTimer)
    if (postSwitchTimer2) clearTimeout(postSwitchTimer2)
    postSwitchTimer = setTimeout(() => { postSwitchTimer = null; scrapeLiveHostTelemetry(true) }, 70)
    postSwitchTimer2 = setTimeout(() => { postSwitchTimer2 = null; scrapeLiveHostTelemetry(true) }, 240)
  }

  function createLiteHaloSvg(): { svg: SVGSVGElement; rects: SVGRectElement[] } {
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('class', 'ap-halo-lite-svg')
    svg.setAttribute('aria-hidden', 'true')
    const classes = [
      'ap-hl-base',
      'ap-hl-c ap-hl-c1', 'ap-hl-c ap-hl-c2', 'ap-hl-c ap-hl-c3',
      'ap-hl-d ap-hl-d1', 'ap-hl-d ap-hl-d2', 'ap-hl-d ap-hl-d3',
      'ap-hl-a ap-hl-a1', 'ap-hl-a ap-hl-a2', 'ap-hl-a ap-hl-a3', 'ap-hl-a ap-hl-a4',
    ]
    const rects = classes.map((cls) => {
      const r = document.createElementNS(ns, 'rect')
      r.setAttribute('class', cls)
      r.setAttribute('pathLength', '100')
      svg.appendChild(r)
      return r
    })
    return { svg, rects }
  }

  function syncLiteHaloGeometry() {
    if (!haloLiteEl || !boundComposer) return
    const bw = Math.round(boundComposer.offsetWidth)
    const bh = Math.round(boundComposer.offsetHeight)
    if (bw <= 4 || bh <= 4) return
    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(boundComposer) : null
    const rawR = cs ? parseFloat(cs.borderTopLeftRadius) : 14
    const rx = Math.max(0, Math.min(Math.min(bw, bh) * 0.5, Number.isFinite(rawR) ? Math.round(rawR) : 14))
    const w = bw + 3, h2 = bh + 3
    const sig = `${w}:${h2}:${rx}`
    if (sig === lastHaloGeom) return
    lastHaloGeom = sig
    haloLiteEl.setAttribute('viewBox', `0 0 ${w} ${h2}`)
    const rw = String(w - 2), rh = String(h2 - 2), rr = String(rx)
    for (const r of haloLiteRects) {
      r.setAttribute('x', '1'); r.setAttribute('y', '1')
      r.setAttribute('width', rw); r.setAttribute('height', rh)
      r.setAttribute('rx', rr); r.setAttribute('ry', rr)
    }
  }

  function removeHaloNodes() {
    haloFrameEl?.remove(); haloBloomEl?.remove(); haloLiteEl?.remove()
    haloFrameEl = null; haloBloomEl = null; haloLiteEl = null; haloLiteRects = []; lastHaloGeom = ''
  }

  function syncComposerHaloNodes() {
    if (!boundComposer) return
    if (store.isLowPower()) {
      if (haloFrameEl || haloBloomEl) { haloFrameEl?.remove(); haloBloomEl?.remove(); haloFrameEl = null; haloBloomEl = null }
      if (!haloLiteEl || haloLiteEl.parentElement !== boundComposer) {
        const created = createLiteHaloSvg()
        haloLiteEl = created.svg; haloLiteRects = created.rects; lastHaloGeom = ''
        boundComposer.prepend(haloLiteEl)
      }
      syncLiteHaloGeometry()
    } else {
      if (haloLiteEl) { haloLiteEl.remove(); haloLiteEl = null; haloLiteRects = []; lastHaloGeom = '' }
      if (!haloFrameEl || !haloBloomEl || haloFrameEl.parentElement !== boundComposer) {
        haloFrameEl?.remove(); haloBloomEl?.remove()
        haloBloomEl = h('div', { class: 'ap-halo-bloom-layer', 'aria-hidden': 'true' }); haloBloomEl.appendChild(h('div', { class: 'ap-halo-spinner' }))
        haloFrameEl = h('div', { class: 'ap-halo-frame', 'aria-hidden': 'true' }); haloFrameEl.appendChild(h('div', { class: 'ap-halo-spinner' }))
        boundComposer.prepend(haloBloomEl, haloFrameEl)
      }
    }
  }

  function detachBoundComposer() {
    if (boundComposer) {
      unsubComposerResize?.(); unsubComposerResize = null
      boundComposer.classList.remove('ap-halo-host')
      boundComposer.removeAttribute(ATTRS.HALO)
      boundComposer.removeAttribute(ATTRS.THINKING)
      removeHaloNodes()
      boundComposer = null
    }
    boundToolbarRow?.removeAttribute('data-ap-row'); boundToolbarRow = null
    boundTrailing?.removeAttribute('data-ap-trailing'); boundTrailing = null
    boundStd?.removeAttribute('data-ap-std'); boundStd = null
    replacedModelSlot?.removeAttribute('data-ap-replaced-model'); replacedModelSlot = null
    dockObserver?.disconnect(); dockObserver = null; observedDockStrip = null
  }

  function bindHostAnchors() {
    const prefs = store.getPrefs()
    const prevDockAnchored = dockAnchored
    const prevHorizonAnchored = horizonAnchored

    const header = prefs.cognitiveHorizon ? findVisibleElement(DSH_DOM.CONVERSATION_HEADER) : null
    if (header) {
      if (horizonBar.parentElement !== header) {
        if (getComputedStyle(header).position === 'static') header.style.position = 'relative'
        horizonBar.style.cssText = 'position:absolute;top:100%;left:0;right:0'
        header.appendChild(horizonBar); fluid.syncAllCanvases()
      }
      horizonBar.style.display = 'flex'
      horizonAnchored = true
    } else {
      horizonBar.style.display = 'none'
      if (horizonBar.isConnected) horizonBar.remove()
      horizonAnchored = false
    }

    const anchors = findComposerAnchors()
    if (anchors?.stackAnchor.parentElement) {
      const { haloCard, stackAnchor, modelSlot, standardControls, trailing, toolbarRow } = anchors
      const tag = (el: HTMLElement | null, prev: HTMLElement | null, attr: string) => {
        if (el !== prev) {
          prev?.removeAttribute(attr)
          if (el) el.setAttribute(attr, '1')
          return el
        }
        return prev
      }
      boundToolbarRow = tag(toolbarRow, boundToolbarRow, 'data-ap-row')
      boundTrailing = tag(trailing, boundTrailing, 'data-ap-trailing')
      boundStd = tag(standardControls, boundStd, 'data-ap-std')

      if (modelSlot && standardControls) {
        replacedModelSlot = tag(modelSlot, replacedModelSlot, 'data-ap-replaced-model')
        const nativeText = (modelSlot.textContent || '').trim()
        if (nativeText) {
          const hit = store.getModels().find((m) => nativeText.includes(m.name) || nativeText.includes(m.id))
          if (hit && store.getActiveModel()?.id !== hit.id) store.setActiveModel(hit.id, false)
        }
        if (dockWrap.parentElement !== standardControls || dockWrap.nextElementSibling !== modelSlot) {
          dockWrap.classList.remove('ap-dock-floating', 'ap-dock-inflow', 'ap-glass')
          dockWrap.classList.add('ap-dock-inline')
          standardControls.insertBefore(dockWrap, modelSlot); fluid.syncAllCanvases()
        }
      } else {
        replacedModelSlot = tag(null, replacedModelSlot, 'data-ap-replaced-model')
        if (dockWrap.parentElement !== stackAnchor.parentElement || dockWrap.previousElementSibling !== stackAnchor) {
          dockWrap.classList.remove('ap-dock-floating', 'ap-dock-inline')
          dockWrap.classList.add('ap-dock-inflow', 'ap-glass')
          stackAnchor.insertAdjacentElement('afterend', dockWrap); fluid.syncAllCanvases()
        }
      }
      dockWrap.style.display = ''
      dockAnchored = true

      let composerSwapped = false
      if (haloCard !== boundComposer) {
        if (boundComposer) {
          composerSwapped = true
          unsubComposerResize?.(); unsubComposerResize = null
          boundComposer.classList.remove('ap-halo-host')
          boundComposer.removeAttribute(ATTRS.HALO); boundComposer.removeAttribute(ATTRS.THINKING)
          removeHaloNodes()
        }
        boundComposer = haloCard; boundComposer.classList.add('ap-halo-host')
        unsubComposerResize = bus.onResize(boundComposer, () => { repositionOpenPopover(); syncLiteHaloGeometry() })
      }
      syncComposerHaloNodes()
      boundComposer.setAttribute(ATTRS.HALO, prefs.haloStyle)
      handlePossibleSessionSwitch(composerSwapped || !prevDockAnchored)
      scheduleContextScrape()
    } else {
      dockAnchored = false
      dockWrap.style.display = 'none'
      dockWrap.classList.remove('ap-dock-floating', 'ap-dock-inflow', 'ap-dock-inline', 'ap-glass')
      if (dockWrap.isConnected) dockWrap.remove()
      if (openPop !== 'none') togglePopover('none')
      detachBoundComposer()
    }

    if (dockAnchored !== prevDockAnchored || horizonAnchored !== prevHorizonAnchored) {
      syncCanvasVisibility()
      if (dockAnchored || horizonAnchored) requestAnimationFrame(() => fluid.syncAllCanvases())
    }
  }

  function syncEffortDOM() {
    const tier = EFFORT_TIERS[fluid.tierIdx]
    const pct = Math.round(Math.max(5, Math.min(100, fluid.eTarget * 100))), pctStr = `${pct}%`
    miniJarName.textContent = tier.short; miniJarPct.textContent = pctStr
    miniNebName.textContent = tier.short; miniNebStars.textContent = '✦'.repeat(fluid.tierIdx + 1)
    miniNebOrb.style.left = `${Math.max(10, Math.min(90, pct))}%`
    hudName.textContent = tier.name; hudSub.textContent = tier.sub; hudPct.textContent = pctStr
    heroOrb.style.left = `${Math.max(7, Math.min(93, pct))}%`
    mLat.textContent = tier.latency; mTok.textContent = tier.tokens; mCost.textContent = tier.cost
    document.documentElement.style.setProperty('--ap-halo-c1', tier.hex)
    document.documentElement.style.setProperty('--ap-halo-c2', tier.pairHex)
    const [a1, a2] = AURORA_PAIRS[fluid.tierIdx] ?? AURORA_PAIRS[2]
    auroraEl.style.setProperty('--ap-aurora-c1', a1); auroraEl.style.setProperty('--ap-aurora-c2', a2)
    for (let i = 0; i < detentBtns.length; i++) {
      const on = i === fluid.tierIdx
      detentBtns[i].style.borderColor = on ? EFFORT_TIERS[i].hex : 'var(--ap-border)'
      detentBtns[i].style.background = on ? `${EFFORT_TIERS[i].hex}22` : 'var(--ap-surface-2)'
    }
  }

  function selectTier(idx: number, withSound = true) {
    const clamped = Math.max(0, Math.min(3, idx)), prev = fluid.eTarget, changed = clamped !== fluid.tierIdx
    fluid.tierIdx = clamped; fluid.eTarget = EFFORT_TIERS[clamped].snap
    const delta = fluid.eTarget - prev
    fluid.eSloshVel += Math.max(-0.65, Math.min(0.65, delta * 2.2 + (delta >= 0 ? 0.16 : -0.16)))
    if (withSound) audio.play(clamped, changed ? 'detent' : 'snap')
    const m = store.getActiveModel()
    if (withSound && m && !m.isRouter && m.efforts.length) {
      const clean = m.efforts.map((e) => e.replace(/^"|"$/g, '')), nonOff = clean.filter((e) => e !== 'off')
      const list = nonOff.length ? nonOff : clean
      const mapped = list[Math.min(list.length - 1, Math.round((clamped / 3) * (list.length - 1)))]
      if (mapped) store.setActiveReasoningEffort(mapped)
    }
    syncEffortDOM(); fluid.wake()
  }

  function syncTelemetryDOM() {
    const model = store.getActiveModel(), tele = store.getTelemetry()
    if (model && model.id !== lastModelId) {
      lastModelId = model.id
      ctxState.contextWindow = null
    }
    const cap = ctxState.contextWindow ?? model?.contextWindow ?? tele?.contextWindow ?? 1_000_000
    // Recalculate ratio immediately when user switches between models with different context windows (e.g. 1M <-> 500K)
    if (lastModelCap > 0 && lastModelCap !== cap && ctxState.usedTokens !== null && ctxState.source !== 'manual') {
      ctxState.ratio = Math.max(0, Math.min(0.99, ctxState.usedTokens / cap))
    }
    lastModelCap = cap

    if (tele && tele.contextWindow > 0 && !isActiveConversationEmpty(boundComposer) && (ctxState.source === 'default' || ctxState.source === 'host')) {
      ctxState.source = 'host'
      ctxState.usedTokens = tele.usedTokens
      ctxState.ratio = Math.max(0, Math.min(0.99, tele.usedTokens / cap))
    }
    applyFluidVialTarget(ctxState.ratio)

    const ratio = ctxState.ratio
    const pct = Math.round(ratio * 1000) / 10
    const usedTokens = ctxState.usedTokens ?? Math.round(cap * ratio)
    const usedK = (usedTokens / 1000).toFixed(1)
    const pal = sampleVialPalette(ratio)
    vialBtnLabel.textContent = `${Math.round(pct)}%`
    if (model) {
      modelIcon.innerHTML = matchBrandVisual(model.id, model.name, model.provider).svg
      const cleanName = model.isRouter ? 'Smart-Split' : model.name.split('·')[0].trim().replace(/\s*\((Max|SG)\)/gi, '').replace(/^Deepseek/i, 'DeepSeek')
      modelName.textContent = cleanName; modelBtn.title = `${cleanName} · ${parseChannelLabel(model)}`
    }
    capEl.textContent = cap >= 1_000_000 ? `${Math.round(cap / 1_000_000)}M` : `${Math.round(cap / 1000)}K`
    pctEl.textContent = `${pct.toFixed(1)}%`; pctEl.style.color = pal.hex
    usedEl.textContent = `${usedK}k / ${Math.round(cap / 1000)}k · ${pct.toFixed(1)}%`
    routeEl.textContent = model ? `${model.family} → ${model.id}` : (tele?.activeModelRoute ?? 'DeepSeek')
    const k = Math.round(cap / 1000)
    gradsEl.textContent = ''
    gradsEl.append(h('span', undefined, `- ${Math.round(k * 0.75)}k`), h('span', undefined, `- ${Math.round(k * 0.5)}k`), h('span', undefined, `- ${Math.round(k * 0.25)}k`))
    const u = Number(usedK)
    sysEl.textContent = `${(u * 0.15).toFixed(1)}k`; convEl.textContent = `${(u * 0.57).toFixed(1)}k`; toolsEl.textContent = `${(u * 0.28).toFixed(1)}k`
    const ttftText = `TTFT ${tele ? tele.ttftSec : 0.32}s`
    const tpsText = `TPS ${ctxState.tps ?? tele?.tps ?? 142.8}/s`
    const cacheText = `Cache ${ctxState.cachePct ?? tele?.cacheHitPct ?? 94.2}%`
    ratesEl.textContent = ''
    ratesEl.append(h('span', undefined, ttftText), h('span', undefined, tpsText), h('span', { style: 'color:#34d399' }, cacheText))
    if (tele) {
      cacheEl.textContent = `${tele.cacheSizeMb} MB`
      poolsEl.textContent = ''
      const frag = document.createDocumentFragment()
      for (const p of tele.pools) {
        const row = h('div'), hdr = h('div', { class: 'ap-between ap-mono', style: 'margin-bottom:3px' })
        hdr.append(h('span', undefined, `${p.icon} ${p.name}`), h('span', undefined, `${p.remainPct}% · ${p.resetLabel}`))
        const track = h('div', { style: 'height:5px;border-radius:999px;overflow:hidden;background:var(--ap-surface-2)' })
        const bar = h('div', { style: `width:${Math.max(0, Math.min(100, p.remainPct))}%;height:100%;border-radius:999px` })
        bar.style.background = `linear-gradient(90deg,${p.gradient[0]},${p.gradient[1]})`
        track.appendChild(bar); row.append(hdr, track); frag.appendChild(row)
      }
      poolsEl.appendChild(frag)
    }
  }

  function bindDrag(target: HTMLElement) {
    let rect: DOMRect | null = null, pid: number | null = null
    const move = (clientX: number) => {
      if (!rect || rect.width <= 0) return
      const raw = (clientX - rect.left) / rect.width
      const clamped = Math.max(0.08, Math.min(0.99, raw < 0.14 ? 0.14 - (0.14 - raw) * 0.25 : raw > 0.96 ? 0.96 + (raw - 0.96) * 0.18 : raw))
      fluid.eSloshVel += Math.max(-0.42, Math.min(0.42, (clamped - fluid.eTarget) * 3.8))
      fluid.eTarget = clamped
      const near = fillToNearestTierIdx(clamped)
      if (near !== fluid.tierIdx) { fluid.tierIdx = near; audio.play(near, 'detent') }
      syncEffortDOM(); fluid.wake()
    }
    target.addEventListener('pointerdown', (e) => {
      rect = target.getBoundingClientRect(); if (rect.width <= 0) return
      fluid.dragging = true; pid = e.pointerId; target.classList.add('ap-dragging')
      try { target.setPointerCapture(e.pointerId) } catch { /* synthetic */ }
      move(e.clientX)
    })
    target.addEventListener('pointermove', (e) => { if (fluid.dragging) move(e.clientX) })
    const end = () => {
      if (!fluid.dragging) return
      fluid.dragging = false; rect = null; target.classList.remove('ap-dragging')
      if (pid !== null) { try { target.releasePointerCapture(pid) } catch { /* ignore */ }; pid = null }
      selectTier(fillToNearestTierIdx(fluid.eTarget), true)
    }
    target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end)
    target.addEventListener('wheel', (e) => { e.preventDefault(); selectTier(fluid.tierIdx + (e.deltaY < 0 || e.deltaX > 0 ? 1 : -1), true) }, { passive: false })
  }
  for (const el of [miniJar, miniNeb, heroJarEl, heroNebEl]) bindDrag(el)

  function repositionOpenPopover() {
    const rect = boundComposer?.getBoundingClientRect() ?? null
    if (openPop === 'vial') positionOverRect(popVial, rect, { maxW: 540, overflowY: true })
    else if (openPop === 'effort') positionOverRect(popEffort, rect, { maxW: 620, overflowY: true })
    else if (openPop === 'periodic') modelPicker.positionOver(rect)
  }

  function togglePopover(which: 'vial' | 'effort' | 'periodic' | 'none') {
    if (!dockAnchored && which !== 'none') which = 'none'
    const next = which === openPop ? 'none' : which
    openPop = next
    popVial.style.display = next === 'vial' ? 'block' : 'none'
    popEffort.style.display = next === 'effort' ? 'block' : 'none'
    if (next === 'periodic') modelPicker.open(boundComposer?.getBoundingClientRect() ?? null)
    else modelPicker.close()
    if (next === 'vial') { repositionOpenPopover(); scrapeLiveHostTelemetry(true); fluid.vSloshVel += 0.24; void store.refreshRemote() }
    if (next === 'effort') { repositionOpenPopover(); fluid.eSloshVel += 0.26 }
    syncCanvasVisibility()
    if (next !== 'none' && next !== 'periodic') requestAnimationFrame(() => fluid.syncAllCanvases())
  }

  const onWindowResize = () => { repositionOpenPopover(); fluid.syncAllCanvases() }
  const onOutsidePointerDown = (e: PointerEvent) => {
    if (openPop === 'none') return
    const t = e.target as Node | null
    if (!t || popVial.contains(t) || popEffort.contains(t) || modelPicker.popoverEl.contains(t) || dockWrap.contains(t)) return
    togglePopover('none')
  }
  window.addEventListener('resize', onWindowResize, { passive: true })
  document.addEventListener('pointerdown', onOutsidePointerDown, true)

  miniJar.ondblclick = miniNeb.ondblclick = () => togglePopover('effort')
  vialBtn.onclick = () => togglePopover('vial')
  modelBtn.onclick = () => togglePopover('periodic')
  expandEffortBtn.onclick = miniCrystal.onclick = () => togglePopover('effort')
  focusBtn.onclick = onToggleFocus
  studioBtn.onclick = onOpenSettings
  for (const pop of [popVial, popEffort]) pop.querySelectorAll<HTMLElement>('[data-ap-close]').forEach((b) => { b.onclick = () => togglePopover('none') })
  popEffort.querySelectorAll<HTMLElement>('[data-ap-eff-mode]').forEach((b) => {
    b.onclick = () => { store.updatePrefs({ effortStyle: b.dataset.apEffMode as 'liquid' | 'nebula' | 'crystal' }); fluid.eSloshVel += 0.24; audio.play(fluid.tierIdx, 'detent') }
  })
  qv('#ap-clean-cache').onclick = async () => { await store.clearHostCache(); cacheEl.textContent = '0 MB ✓'; audio.play(1, 'snap') }

  function getAnchorRects() {
    const eff = store.getPrefs().effortStyle
    return {
      effort: (eff === 'liquid' ? miniJar : eff === 'nebula' ? miniNeb : miniCrystal).getBoundingClientRect(),
      vial: vialBtn.getBoundingClientRect(),
      horizon: horizonBar.isConnected ? horizonBar.getBoundingClientRect() : null,
    }
  }

  function triggerSymphony(onAfter?: () => void) {
    const prefs = store.getPrefs()
    fluid.eSloshVel += 0.44
    if (ctxState.source !== 'dom') {
      ctxState.ratio = Math.min(0.95, ctxState.ratio + 0.035)
      if (ctxState.usedTokens !== null) {
        const cap = ctxState.contextWindow ?? store.getActiveModel()?.contextWindow ?? 1_000_000
        ctxState.usedTokens = Math.round(cap * ctxState.ratio)
      }
    }
    applyFluidVialTarget(ctxState.ratio, 0.36)
    if (prefs.cognitiveHorizon) {
      fluid.horizonTarget = 1; horizonBar.setAttribute('data-active', '1'); horizonLabel.style.opacity = '1'
      requestAnimationFrame(() => fluid.syncAllCanvases())
    }
    boundComposer?.setAttribute(ATTRS.THINKING, '1'); audio.play(fluid.tierIdx, 'detent')
    if (!store.isLowPower() && prefs.photonConduit) { const r = getAnchorRects(); if (r.effort) fluid.launchPhotons(r.effort, r.vial, r.horizon) }
    opts.onTriggerSymphonyHook?.(); syncTelemetryDOM(); fluid.wake()
    if (symphonyTimer) clearTimeout(symphonyTimer)
    symphonyTimer = setTimeout(() => {
      symphonyTimer = null; fluid.horizonTarget = 0; horizonBar.removeAttribute('data-active'); horizonLabel.style.opacity = '0'
      boundComposer?.setAttribute(ATTRS.THINKING, '0'); audio.play(fluid.tierIdx, 'snap'); onAfter?.()
    }, 2600)
  }

  const fireSendIfFresh = () => { const now = performance.now(); if (now - lastSendFireAt >= 350) { lastSendFireAt = now; triggerSymphony() } }
  const onComposerClick = (e: MouseEvent) => {
    if (!boundComposer || !boundTrailing) return
    const t = e.target as HTMLElement | null, btn = t && boundComposer.contains(t) ? t.closest('button') : null
    if (btn && !btn.disabled && !dockWrap.contains(btn) && boundTrailing.contains(btn) && btn === boundTrailing.querySelector('button:last-of-type')) fireSendIfFresh()
  }
  const onComposerKeyDown = (e: KeyboardEvent) => {
    if (!boundComposer || e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
    const t = e.target as HTMLElement | null
    if (!t || !boundComposer.contains(t) || (!t.matches('textarea, [contenteditable="true"]') && !t.closest('[contenteditable="true"]'))) return
    if ((t instanceof HTMLTextAreaElement ? t.value : (t.textContent || '')).trim()) fireSendIfFresh()
  }
  const onPointerMove = (e: PointerEvent) => {
    if (store.isLowPower() || !store.getPrefs().cursorOptics) return
    ptrX = e.clientX; ptrY = e.clientY
    if (!ptrRaf) ptrRaf = requestAnimationFrame(() => { ptrRaf = 0; cursorCausticEl.style.transform = `translate3d(${ptrX - 160}px,${ptrY - 160}px,0)` })
  }
  const setPointerOpticsActive = (on: boolean) => {
    if (on === pointerBound) return
    pointerBound = on
    if (on) window.addEventListener('pointermove', onPointerMove, { passive: true })
    else {
      window.removeEventListener('pointermove', onPointerMove)
      if (ptrRaf) { cancelAnimationFrame(ptrRaf); ptrRaf = 0 }
    }
  }
  const onNavSwitch = () => {
    bus.scheduleWrite('ap:anchors', () => bindHostAnchors())
    if (dockAnchored) handlePossibleSessionSwitch(false)
  }
  const onSidebarClick = (e: MouseEvent) => {
    const t = e.target as HTMLElement | null
    if (!t?.closest(DSH_DOM.SIDEBAR)) return
    requestAnimationFrame(() => { bindHostAnchors(); if (dockAnchored) handlePossibleSessionSwitch(false) })
    if (postSwitchTimer) clearTimeout(postSwitchTimer)
    postSwitchTimer = setTimeout(() => { postSwitchTimer = null; bindHostAnchors(); if (dockAnchored) handlePossibleSessionSwitch(false) }, 120)
  }
  document.addEventListener('click', onComposerClick, true)
  document.addEventListener('click', onSidebarClick, true)
  document.addEventListener('keydown', onComposerKeyDown, true)
  window.addEventListener('popstate', onNavSwitch)
  window.addEventListener('hashchange', onNavSwitch)

  const unsubBus = bus.onMutation(() => {
    bus.scheduleWrite('ap:anchors', () => {
      bindHostAnchors()
      const streaming = dockAnchored && Boolean(findVisibleElement(`${DSH_DOM.STREAMING}, ${DSH_DOM.RUNNING_ROW}`))
      if (streaming && store.getPrefs().cognitiveHorizon && horizonAnchored) {
        fluid.horizonTarget = 1; horizonBar.setAttribute('data-active', '1'); horizonLabel.style.opacity = '1'
        boundComposer?.setAttribute(ATTRS.THINKING, '1'); fluid.wake()
      } else if (!symphonyTimer) {
        fluid.horizonTarget = 0; horizonBar.removeAttribute('data-active'); horizonLabel.style.opacity = '0'
        boundComposer?.setAttribute(ATTRS.THINKING, '0')
      }
    })
  })

  function applyPrefs() {
    const p = store.getPrefs()
    const lowPower = store.isLowPower()
    fluid.lowPower = lowPower
    fluid.autoSleep = lowPower || p.autoSleep
    audio.setEnabled(p.soundEnabled)
    auroraEl.style.display = lowPower ? 'none' : ''
    const wantCursor = !lowPower && p.cursorOptics
    cursorCausticEl.style.display = wantCursor ? 'block' : 'none'
    setPointerOpticsActive(wantCursor)
    miniJar.style.display = p.effortStyle === 'liquid' ? 'block' : 'none'
    miniNeb.style.display = p.effortStyle === 'nebula' ? 'block' : 'none'
    miniCrystal.style.display = p.effortStyle === 'crystal' ? 'flex' : 'none'
    hLiq.style.display = p.effortStyle === 'liquid' ? 'block' : 'none'
    hNeb.style.display = p.effortStyle === 'nebula' ? 'block' : 'none'
    hCry.style.display = p.effortStyle === 'crystal' ? 'block' : 'none'
    popEffort.querySelectorAll<HTMLElement>('[data-ap-eff-mode]').forEach((b) => b.classList.toggle('ap-active', b.dataset.apEffMode === p.effortStyle))
    bindHostAnchors(); if (dockAnchored) handlePossibleSessionSwitch(); syncCanvasVisibility(); syncEffortDOM(); syncTelemetryDOM()
    modelPicker.sync(store.getModels(), store.getActiveModel()?.id ?? null)
    requestAnimationFrame(() => fluid.syncAllCanvases())
  }

  fluid.setCallbacks({
    onPerfUpdate: (sleeping, ms) => { perfDot.style.background = sleeping ? '#64748b' : '#34d399'; perfText.textContent = sleeping ? '0% CPU' : `${ms.toFixed(2)}ms` },
    onCausticUpdate: (glow, fill) => { causticFloor.style.backgroundColor = glow; causticFloor.style.transform = `scaleX(${Math.max(0.14, Math.min(1, fill)).toFixed(3)}) translateZ(0)` },
    onTierChange: opts.onTierChange,
  })
  const unsubStore = store.subscribe(applyPrefs)
  applyPrefs()

  return {
    selectTier,
    setContextRatio(ratio, sloshImpulse = -0.45) {
      ctxState.source = 'manual'
      ctxState.ratio = Math.max(0, Math.min(0.99, ratio))
      ctxState.usedTokens = null
      applyFluidVialTarget(ctxState.ratio, sloshImpulse)
      syncTelemetryDOM()
      fluid.wake()
    },
    setFocusActive(on) { focusBtn.classList.toggle('ap-active', on) },
    triggerSymphony, togglePopover, getAnchorRects,
    dispose() {
      if (symphonyTimer) { clearTimeout(symphonyTimer); symphonyTimer = null }
      if (postSwitchTimer) { clearTimeout(postSwitchTimer); postSwitchTimer = null }
      if (postSwitchTimer2) { clearTimeout(postSwitchTimer2); postSwitchTimer2 = null }
      if (scrapeRaf) { cancelAnimationFrame(scrapeRaf); scrapeRaf = 0 }
      if (ptrRaf) { cancelAnimationFrame(ptrRaf); ptrRaf = 0 }
      dockObserver?.disconnect(); dockObserver = null; observedDockStrip = null
      document.removeEventListener('click', onComposerClick, true); document.removeEventListener('click', onSidebarClick, true); document.removeEventListener('keydown', onComposerKeyDown, true)
      document.removeEventListener('pointerdown', onOutsidePointerDown, true); setPointerOpticsActive(false); window.removeEventListener('resize', onWindowResize)
      window.removeEventListener('popstate', onNavSwitch); window.removeEventListener('hashchange', onNavSwitch)
      unsubBus(); unsubStore(); unsubComposerResize?.(); for (const u of unsubResizes) u()
      for (const k of ['conduit', 'miniJar', 'miniNeb', 'miniVTube', 'heroJar', 'heroNeb', 'heroVTube', 'horizon']) fluid.unregisterCanvas(k)
      fluid.setCallbacks({})
      boundToolbarRow?.removeAttribute('data-ap-row'); boundTrailing?.removeAttribute('data-ap-trailing')
      boundStd?.removeAttribute('data-ap-std'); replacedModelSlot?.removeAttribute('data-ap-replaced-model')
      if (boundComposer) { boundComposer.classList.remove('ap-halo-host'); boundComposer.removeAttribute(ATTRS.HALO); boundComposer.removeAttribute(ATTRS.THINKING) }
      removeHaloNodes(); horizonBar.remove(); dockWrap.remove()
      popVial.remove(); popEffort.remove(); modelPicker.dispose(); auroraEl.remove(); cursorCausticEl.remove(); conduitCanvas.remove()
    },
  }
}
