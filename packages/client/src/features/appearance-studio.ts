import type { AccentId, AetherPrismPrefs, EffortStyleId, HaloStyleId, PaletteId, PerfModeId, SkinId } from '@contracts/prefs'
import { ACCENT_SWATCHES, PALETTES, SKINS } from '@skins/tokens'
import { h } from '../dom'
import { formatGraphicsProfileLabel } from '../perf-probe'
import type { AetherClientStore } from '../store'

export interface AppearanceStudioHandle { open(): void; close(): void; toggle(): void; dispose(): void }

const PERF_MODES: ReadonlyArray<readonly [PerfModeId, string]> = [['auto', '⚡ 自动适配'], ['lite', '🪶 无GPU省电'], ['full', '✨ 全效渲染']]
const EFFORT_MODES: ReadonlyArray<readonly [EffortStyleId, string]> = [['liquid', '🧪 磁吸液态罐'], ['nebula', '✨ 星云粒子轨'], ['crystal', '💎 切工水晶']]
const HALO_MODES: ReadonlyArray<readonly [HaloStyleId, string]> = [['comet', '☄️ 单弧彗星'], ['dual', '⚡ 双极追光'], ['aurora', '🌈 全周棱镜环'], ['off', '关闭']]
const TOGGLES: ReadonlyArray<readonly [keyof AetherPrismPrefs, string]> = [
  ['autoSleep', '静止自动 0% CPU 休眠'], ['soundEnabled', '液滴玻璃磁吸音效'], ['cursorOptics', '光标引力折射光晕'],
  ['cognitiveHorizon', '顶部神经光谱地平线'], ['photonConduit', '发送能量粒子连携管道'], ['inkStreaming', '五级水墨流式吐字 (CSS.highlights)'],
  ['codeStickyFold', '代码块吸顶与长代码折叠'], ['turnRail', '右侧会话轮次导轨 (Alt+↑/↓)'], ['pixelPets', '桌面像素三宠 (Deepy / Clawd / Agy)'],
  ['wallpaperEnabled', '本地动静态壁纸 (默认 0 B)'],
]

export function mountAppearanceStudio(store: AetherClientStore): AppearanceStudioHandle {
  const backdrop = h('div', { id: 'ap-appearance-studio', class: 'ap-studio-backdrop' })
  const panel = h('div', { class: 'ap-glass ap-spring-in ap-studio-panel' })
  backdrop.appendChild(panel); document.body.appendChild(backdrop)

  let built = false, opened = false
  let wpInput: HTMLInputElement | null = null, ovLbl: HTMLElement | null = null, blLbl: HTMLElement | null = null
  let ovInp: HTMLInputElement | null = null, blInp: HTMLInputElement | null = null, perfHintEl: HTMLElement | null = null

  const mkGroup = (title: string, attr: string, items: ReadonlyArray<readonly [string, string]>) => {
    const box = h('div'), row = h('div', { class: 'ap-row' })
    box.appendChild(h('div', { class: 'ap-muted', style: 'margin-bottom:5px' }, title))
    for (const [id, lbl] of items) row.appendChild(h('button', { [attr]: id, class: 'ap-btn', type: 'button' }, lbl))
    box.appendChild(row); return box
  }

  function buildOnce() {
    if (built) return
    built = true
    const head = h('div', { class: 'ap-between ap-studio-head' }), titleBox = h('div')
    titleBox.append(h('div', { style: 'font-size:15px;font-weight:700' }, '✨ DSH Aether Prism · 外观与流体光学工作室'), h('div', { class: 'ap-muted', style: 'margin-top:2px' }, '原生 Cordis 双半插件 · 单飞热生效 (<10ms) · 快捷键 Alt+Shift+P'))
    head.append(titleBox, h('button', { id: 'ap-st-close', class: 'ap-btn', type: 'button' }, '完成'))

    const col1 = h('div', { class: 'ap-surface ap-stack', style: 'padding:12px' })
    col1.appendChild(h('div', { style: 'font-weight:700' }, '1. 多流派皮肤引擎 (Meta-Skin)'))
    const skinWrap = h('div', { class: 'ap-stack', style: 'gap:6px' })
    for (const s of SKINS) {
      const b = h('button', { 'data-st-skin': s.id, class: 'ap-btn', type: 'button', style: 'justify-content:space-between;padding:8px 10px;text-align:left' })
      const left = h('span'); left.append(h('strong', undefined, s.name), document.createElement('br'), h('span', { class: 'ap-muted', style: 'font-size:11px' }, s.desc))
      b.append(left, h('span', { class: 'ap-mono' }, s.badge)); skinWrap.appendChild(b)
    }
    const palWrap = h('div', { class: 'ap-row' })
    for (const pal of PALETTES) {
      const b = h('button', { 'data-st-pal': pal.id, class: 'ap-btn', type: 'button' })
      b.append(h('i', { class: 'ap-dot', style: `background:${pal.canvasHex};border:1px solid var(--ap-border-strong)` }), document.createTextNode(pal.name))
      palWrap.appendChild(b)
    }
    palWrap.appendChild(h('button', { 'data-st-pal': 'auto', class: 'ap-btn', type: 'button' }, '🌓 跟随系统'))
    const accWrap = h('div', { class: 'ap-row' })
    accWrap.appendChild(h('button', { 'data-st-acc': 'model', class: 'ap-btn', type: 'button' }, '跟随模型'))
    for (const [id, sw] of Object.entries(ACCENT_SWATCHES)) {
      const b = h('button', { 'data-st-acc': id, class: 'ap-btn', type: 'button' })
      b.append(h('i', { class: 'ap-dot', style: `background:${sw.hex}` }), document.createTextNode(sw.name)); accWrap.appendChild(b)
    }
    col1.append(skinWrap, h('div', { style: 'font-weight:700;margin-top:4px' }, '配色方案'), palWrap, h('div', { style: 'font-weight:700;margin-top:4px' }, '工业强调色'), accWrap)

    const col2 = h('div', { class: 'ap-surface ap-stack', style: 'padding:12px' })
    perfHintEl = h('div', { class: 'ap-muted ap-mono', style: 'font-size:11px;margin-top:-4px' })
    col2.append(
      h('div', { style: 'font-weight:700' }, '2. 渲染性能 & 流体光学'),
      mkGroup('渲染性能模式（无GPU环境自动降载）', 'data-st-perf', PERF_MODES),
      perfHintEl,
      mkGroup('推理轨道视觉风格', 'data-st-eff', EFFORT_MODES),
      mkGroup('输入框四周走马灯光圈', 'data-st-halo', HALO_MODES),
    )
    const boolWrap = h('div', { class: 'ap-stack', style: 'gap:6px;padding-top:6px;border-top:1px solid var(--ap-border)' })
    for (const [key, label] of TOGGLES) { const r = h('label', { class: 'ap-studio-check' }); r.append(h('span', undefined, label), h('input', { 'data-st-bool': key, type: 'checkbox' })); boolWrap.appendChild(r) }
    col2.appendChild(boolWrap)

    const grid = h('div', { class: 'ap-studio-grid' }); grid.append(col1, col2)
    const wpCard = h('div', { class: 'ap-surface ap-stack', style: 'padding:12px;margin-top:12px' })
    wpCard.appendChild(h('div', { style: 'font-weight:700' }, '3. 本地壁纸护眼参数（仅本机只读白名单加载 · 失焦自动 0fps 暂停）'))
    const wpRow = h('div', { class: 'ap-row', style: 'gap:8px' })
    wpInput = h('input', { id: 'ap-wp-path', class: 'ap-studio-input', type: 'text', placeholder: '输入本机图片或 MP4/WebM 绝对路径，如 D:\\Wallpapers\\nebula.mp4' })
    wpRow.append(wpInput, h('button', { id: 'ap-wp-apply', class: 'ap-btn', type: 'button' }, '应用路径'))
    const mkR = (key: string, max: string) => { const w = h('label', { class: 'ap-stack ap-studio-range', style: 'gap:4px' }), l = h('span', { class: 'ap-muted' }), i = h('input', { 'data-st-range': key, type: 'range', min: '0', max }); w.append(l, i); return { w, l, i } }
    const rOv = mkR('convOverlayOpacity', '96'), rBl = mkR('wallpaperBlur', '28')
    ovLbl = rOv.l; ovInp = rOv.i; blLbl = rBl.l; blInp = rBl.i
    const rGrid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px' }); rGrid.append(rOv.w, rBl.w)
    wpCard.append(wpRow, rGrid); panel.append(head, grid, wpCard)

    panel.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLElement>('button')
      if (!btn) return
      if (btn.id === 'ap-st-close') return close()
      if (btn.id === 'ap-wp-apply') { const v = wpInput?.value.trim() ?? ''; store.updatePrefs({ wallpaperPath: v, wallpaperEnabled: Boolean(v) }); return }
      const d = btn.dataset
      if (d.stSkin) store.updatePrefs({ skin: d.stSkin as SkinId })
      else if (d.stPal) store.updatePrefs({ palette: d.stPal as PaletteId })
      else if (d.stAcc) store.updatePrefs({ accent: d.stAcc as AccentId })
      else if (d.stEff) store.updatePrefs({ effortStyle: d.stEff as EffortStyleId })
      else if (d.stHalo) store.updatePrefs({ haloStyle: d.stHalo as HaloStyleId })
      else if (d.stPerf) store.updatePrefs({ perfMode: d.stPerf as PerfModeId })
    })
    panel.addEventListener('change', (e) => { const i = e.target as HTMLInputElement | null; if (i?.dataset.stBool) store.updatePrefs({ [i.dataset.stBool]: i.checked }) })
    panel.addEventListener('input', (e) => { const i = e.target as HTMLInputElement | null; if (i?.dataset.stRange) store.updatePrefs({ [i.dataset.stRange]: Number(i.value) }) })
  }

  function syncUI() {
    if (!built) return
    const p = store.getPrefs()
    const mark = (attr: string, key: keyof DOMStringMap, val: string) => panel.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((b) => b.classList.toggle('ap-active', b.dataset[key] === val))
    mark('data-st-skin', 'stSkin', p.skin); mark('data-st-pal', 'stPal', p.palette); mark('data-st-acc', 'stAcc', p.accent)
    mark('data-st-eff', 'stEff', p.effortStyle); mark('data-st-halo', 'stHalo', p.haloStyle); mark('data-st-perf', 'stPerf', p.perfMode)
    if (perfHintEl) {
      const prof = store.getGraphicsProfile()
      const eff = store.isLowPower() ? '省电降载中（0模糊 / 1x画布 / 轻量矢量走马灯）' : '全效渲染中'
      perfHintEl.textContent = `环境检测：${formatGraphicsProfileLabel(prof)} · ${eff}`
    }
    panel.querySelectorAll<HTMLInputElement>('[data-st-bool]').forEach((i) => { i.checked = Boolean(p[i.dataset.stBool as keyof AetherPrismPrefs]) })
    if (wpInput && document.activeElement !== wpInput) wpInput.value = p.wallpaperPath
    if (ovLbl) ovLbl.textContent = `对话页护眼蒙版 (${p.convOverlayOpacity}%)`
    if (ovInp && document.activeElement !== ovInp) ovInp.value = String(p.convOverlayOpacity)
    if (blLbl) blLbl.textContent = `壁纸高斯模糊 (${p.wallpaperBlur}px)`
    if (blInp && document.activeElement !== blInp) blInp.value = String(p.wallpaperBlur)
  }

  const open = () => { opened = true; buildOnce(); syncUI(); backdrop.style.display = 'flex' }
  const close = () => { opened = false; backdrop.style.display = 'none' }
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close() })
  const unsub = store.subscribe(() => { if (opened) syncUI() })
  return { open, close, toggle: () => (opened ? close() : open()), dispose() { unsub(); backdrop.remove() } }
}
