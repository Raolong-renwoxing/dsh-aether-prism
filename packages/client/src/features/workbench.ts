import { DSH_DOM } from '@contracts/dom'
import type { ObservationBus } from '@engine/bus'
import { h } from '../dom'
import type { AetherClientStore } from '../store'

export interface WorkbenchHandle { jumpRelative(delta: number): void; dispose(): void }

function countLines(text: string): number {
  let count = 1, pos = -1
  while ((pos = text.indexOf('\n', pos + 1)) !== -1) count++
  return count
}

export function mountWorkbenchEnhancer(store: AetherClientStore, bus: ObservationBus): WorkbenchHandle {
  const railEl = h('div', { id: 'ap-turn-rail', class: 'ap-turn-rail ap-glass', style: 'display:none' })
  const tooltip = h('div', { class: 'ap-glass ap-rail-tip' })
  document.body.append(railEl, tooltip)

  let turnNodes: HTMLElement[] = [], activeIdx = 0, lastTurnSig = ''
  const copyTimers = new Set<ReturnType<typeof setTimeout>>()

  function enhanceCodeBlocks() {
    const prefs = store.getPrefs()
    if (!prefs.codeStickyFold) return
    for (const pre of document.querySelectorAll<HTMLElement>(DSH_DOM.CODE_BLOCK)) {
      if (pre.dataset.apCodeEnhanced === '1' || pre.closest(DSH_DOM.STREAMING)) continue
      const code = pre.querySelector('code'); if (!code) continue
      const lines = countLines(code.textContent || '')
      pre.dataset.apCodeEnhanced = '1'
      const bar = h('div', { class: 'ap-code-toolbar' }), right = h('div', { class: 'ap-row' })
      const langClass = Array.from(code.classList).find((c) => c.startsWith('language-'))
      if (lines >= prefs.codeFoldLines) {
        const foldBtn = h('button', { type: 'button', class: 'ap-btn', style: 'padding:2px 7px' }, '折叠')
        foldBtn.onclick = () => { foldBtn.textContent = pre.classList.toggle('ap-code-collapsed') ? `展开 (${lines} 行)` : '折叠' }
        right.appendChild(foldBtn)
      }
      const copyBtn = h('button', { type: 'button', class: 'ap-btn', style: 'padding:2px 7px' }, '复制')
      copyBtn.onclick = () => {
        void navigator.clipboard?.writeText(code.textContent || '').catch(() => {})
        copyBtn.textContent = '已复制 ✓'
        const t = setTimeout(() => { copyTimers.delete(t); copyBtn.textContent = '复制' }, 1200)
        copyTimers.add(t)
      }
      right.appendChild(copyBtn)
      bar.append(h('span', undefined, `${langClass ? langClass.slice(9) : 'code'} · ${lines} 行`), right)
      pre.prepend(bar)
    }
  }

  function rebuildTurnRail() {
    if (!store.getPrefs().turnRail || document.querySelector('[data-conversation-content]')) { railEl.style.display = 'none'; lastTurnSig = ''; return }
    const found = Array.from(document.querySelectorAll<HTMLElement>('[data-message-bubble]'))
    turnNodes = (found.length ? found : Array.from(document.querySelectorAll<HTMLElement>('[data-ap-turn]'))).slice(-24)
    if (turnNodes.length < 2) { railEl.style.display = 'none'; lastTurnSig = ''; return }
    activeIdx = Math.min(activeIdx, turnNodes.length - 1)
    const sig = `${turnNodes.map((n) => n.dataset.chatFlowKey || n.dataset.apTurn || n.dataset.apTurnTitle || '').join('|')}:${turnNodes.length}`
    railEl.style.display = 'flex'
    if (sig === lastTurnSig) return
    lastTurnSig = sig
    const frag = document.createDocumentFragment()
    turnNodes.forEach((node, i) => {
      const dot = h('button', { type: 'button', class: `ap-rail-dot${i === activeIdx ? ' ap-active' : ''}` })
      const preview = (node.dataset.apTurnTitle || node.textContent || `Turn #${i + 1}`).trim().slice(0, 48)
      dot.onmouseenter = () => { tooltip.textContent = `#${i + 1} · ${preview}`; tooltip.style.display = 'block' }
      dot.onmouseleave = () => { tooltip.style.display = 'none' }
      dot.onclick = () => jumpTo(i)
      frag.appendChild(dot)
    })
    railEl.textContent = ''; railEl.appendChild(frag)
  }

  function jumpTo(idx: number) {
    if (!turnNodes.length) return
    activeIdx = Math.max(0, Math.min(turnNodes.length - 1, idx))
    turnNodes[activeIdx]?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    railEl.querySelectorAll('.ap-rail-dot').forEach((d, i) => d.classList.toggle('ap-active', i === activeIdx))
  }

  const scan = () => bus.scheduleWrite('ap:workbench', () => { enhanceCodeBlocks(); rebuildTurnRail() })
  const unsubBus = bus.onMutation(scan), unsubStore = store.subscribe(scan)
  scan()

  return {
    jumpRelative(delta) { jumpTo(activeIdx + delta) },
    dispose() {
      unsubBus(); unsubStore(); for (const t of copyTimers) clearTimeout(t); copyTimers.clear()
      railEl.remove(); tooltip.remove()
      document.querySelectorAll('.ap-code-toolbar').forEach((n) => n.remove())
      document.querySelectorAll('[data-ap-code-enhanced]').forEach((n) => { n.removeAttribute('data-ap-code-enhanced'); n.classList.remove('ap-code-collapsed') })
    },
  }
}
