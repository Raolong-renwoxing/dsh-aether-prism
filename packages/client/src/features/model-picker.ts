import type { DiscoveredModel } from '@contracts/telemetry'
import type { GlassAudioSynth } from '@engine/audio'
import { matchBrandVisual, type BrandVisual } from '@skins/brand-icons'
import { h, positionOverRect } from '../dom'

export interface FlatModelItem {
  readonly key: string; readonly id: string; readonly provider: string; readonly displayName: string
  readonly channelLabel: string; readonly badge: string | null; readonly visual: BrandVisual
  readonly model: DiscoveredModel; readonly searchKey: string
}
export interface ModelPickerHandle {
  readonly popoverEl: HTMLElement; isOpen(): boolean; open(anchorRect?: DOMRect | null): void
  close(): void; positionOver(anchorRect?: DOMRect | null): void
  sync(models: DiscoveredModel[], activeModelId: string | null): void; dispose(): void
}

const IC_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
const IC_SEARCH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>`
const KNOWN_PREFIXES: Record<string, string> = { deepseek: 'DeepSeek', openai: 'OpenAI', anthropic: 'Anthropic', openrouter: 'OpenRouter', google: 'Google', moonshot: 'Moonshot', zhipu: 'Zhipu' }

function formatPrefix(prefix: string): string {
  const low = prefix.toLowerCase()
  if (KNOWN_PREFIXES[low]) return KNOWN_PREFIXES[low]
  return prefix.split(/[-_]+/).filter(Boolean).map((p) => (p.length <= 2 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1))).join(' ')
}

export function parseChannelLabel(model: DiscoveredModel): string {
  const rawRoute = (model.name.split('·')[1] || '').trim()
  if (rawRoute) {
    if (/^routing\s*group$/i.test(rawRoute)) return '自动路由'
    return model.id.toLowerCase().includes('-sg') && !/sg/i.test(rawRoute) ? `${rawRoute} (SG)` : rawRoute
  }
  if (model.id.startsWith('auto/') || model.id.startsWith('group/')) return '自动路由'
  if (model.id.includes('/')) return formatPrefix(model.id.split('/')[0])
  return model.providerDisplay || model.provider || ''
}

export function formatFlatModelItems(models: readonly DiscoveredModel[]): FlatModelItem[] {
  return models.map((m, idx) => {
    const isSmartSplit = m.isRouter || m.id.includes('smart-split')
    const basePart = m.name.split('·')[0].trim() || m.id
    const displayName = isSmartSplit ? 'Smart-Split 智能分流'
      : basePart.replace(/\s*\((Max|SG)\)/gi, '').replace(/^Deepseek/i, 'DeepSeek').replace(/^DeepSeek V4\.1 Flash$/i, 'DeepSeek-V4.1-Flash')
    const channelLabel = parseChannelLabel(m), visual = matchBrandVisual(m.id, m.name, m.provider)
    const badge = isSmartSplit ? '路由' : (m.id.toLowerCase().includes('-max') || /\(max\)/i.test(m.name)) ? 'Max' : (/free/i.test(`${m.name} ${m.id}`) ? '免费' : null)
    return { key: `${m.provider}::${m.id}::${idx}`, id: m.id, provider: m.provider, displayName, channelLabel, badge, visual, model: m, searchKey: `${displayName} ${channelLabel} ${m.id} ${badge ?? ''}`.toLowerCase() }
  })
}

export function mountModelPicker(opts: { audio: GlassAudioSynth; onSelectModel: (model: DiscoveredModel) => void; onClose?: () => void }): ModelPickerHandle {
  const { audio, onSelectModel, onClose } = opts
  let items: FlatModelItem[] = [], visible: FlatModelItem[] = [], activeId = '', searchText = '', kbdIdx = 0, opened = false
  let lastAnchorRect: DOMRect | null = null

  const popoverEl = h('div', { class: 'ap-glass ap-popover ap-mp-shell ap-spring-in' })
  popoverEl.innerHTML = `<div class="ap-mp-search">${IC_SEARCH}<input id="ap-mp-search-inp" placeholder="搜索模型或渠道…" autocomplete="off"/><span class="ap-mp-kbd">↑↓ ↵</span></div><div class="ap-mp-sep"></div><div class="ap-mp-list" id="ap-mp-list"></div>`
  document.body.appendChild(popoverEl)

  const searchInp = popoverEl.querySelector('#ap-mp-search-inp') as HTMLInputElement
  const listEl = popoverEl.querySelector('#ap-mp-list') as HTMLElement
  const close = () => { opened = false; popoverEl.style.display = 'none' }
  const selectItem = (item: FlatModelItem) => { activeId = item.id; audio.play(1, 'snap'); onSelectModel(item.model); close(); onClose?.() }

  function moveKbd(nextIdx: number) {
    if (!visible.length) return
    ;(listEl.children[kbdIdx] as HTMLElement | undefined)?.classList.remove('ap-kbd-hi')
    kbdIdx = Math.max(0, Math.min(visible.length - 1, nextIdx))
    const next = listEl.children[kbdIdx] as HTMLElement | undefined
    next?.classList.add('ap-kbd-hi'); next?.scrollIntoView({ block: 'nearest' })
  }

  function renderList(scrollActive = false) {
    const q = searchText.trim().toLowerCase()
    visible = q ? items.filter((it) => it.searchKey.includes(q)) : items
    kbdIdx = Math.min(kbdIdx, Math.max(0, visible.length - 1))
    listEl.textContent = ''
    if (!visible.length) { listEl.appendChild(h('div', { class: 'ap-muted', style: 'padding:18px 10px;text-align:center;font-size:12px' }, '未找到匹配的模型或渠道')); return }
    const frag = document.createDocumentFragment()
    let activeNode: HTMLElement | null = null
    for (let i = 0; i < visible.length; i++) {
      const item = visible[i], isSel = item.id === activeId
      const row = h('div', { class: `ap-mp-row${isSel ? ' ap-active' : ''}${q && i === kbdIdx ? ' ap-kbd-hi' : ''}`, 'data-idx': String(i) })
      const left = h('span', { class: 'ap-mp-left' }), ic = h('span', { class: 'ap-brand-ic' }), txt = h('span', { class: 'ap-mp-text' })
      ic.innerHTML = item.visual.svg
      txt.appendChild(h('span', { class: 'ap-mp-name' }, item.displayName))
      if (item.channelLabel) txt.appendChild(h('span', { class: 'ap-mp-sub' }, item.channelLabel))
      left.append(ic, txt)
      if (item.badge) left.appendChild(h('span', { class: 'ap-mp-badge' }, item.badge))
      const right = h('span', { class: 'ap-mp-right' }); if (isSel) right.innerHTML = IC_CHECK
      row.append(left, right); if (isSel) activeNode = row; frag.appendChild(row)
    }
    listEl.appendChild(frag)
    if (scrollActive && activeNode) activeNode.scrollIntoView({ block: 'nearest' })
  }

  listEl.addEventListener('click', (e) => {
    const idx = Number((e.target as HTMLElement | null)?.closest<HTMLElement>('.ap-mp-row')?.dataset.idx ?? -1)
    if (idx >= 0 && visible[idx]) selectItem(visible[idx])
  })
  searchInp.addEventListener('input', () => { searchText = searchInp.value; kbdIdx = 0; renderList(false) })
  searchInp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveKbd(kbdIdx + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveKbd(kbdIdx - 1) }
    else if (e.key === 'Enter' && visible[kbdIdx]) { e.preventDefault(); selectItem(visible[kbdIdx]) }
    else if (e.key === 'Escape') { close(); onClose?.() }
  })

  const positionOver = (anchorRect?: DOMRect | null) => {
    if (anchorRect) lastAnchorRect = anchorRect
    positionOverRect(popoverEl, anchorRect ?? lastAnchorRect, { maxW: 368, gap: 10, maxHCap: 352, matchNarrow: true })
  }

  return {
    popoverEl, isOpen: () => opened, close, positionOver,
    open(anchorRect) {
      if (anchorRect) lastAnchorRect = anchorRect
      opened = true; searchText = ''; searchInp.value = ''; kbdIdx = 0
      popoverEl.style.display = 'flex'; positionOver(anchorRect); renderList(true)
      requestAnimationFrame(() => searchInp.focus())
    },
    sync(models, activeModelId) {
      items = formatFlatModelItems(models)
      if (activeModelId) activeId = activeModelId; else if (!activeId && items[0]) activeId = items[0].id
      if (opened) renderList(false)
    },
    dispose() { popoverEl.remove() },
  }
}
