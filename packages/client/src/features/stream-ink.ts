import { DSH_DOM } from '@contracts/dom'
import type { ObservationBus } from '@engine/bus'
import type { AetherClientStore } from '../store'

interface InkRangeEntry { range: Range; bornAt: number }
const BUCKET_NAMES = ['ap-ink-1', 'ap-ink-2', 'ap-ink-3', 'ap-ink-4', 'ap-ink-5'] as const
const REVEAL_MS = 340
export interface StreamInkHandle { dispose(): void }

export function mountStreamInk(store: AetherClientStore, bus: ObservationBus): StreamInkHandle {
  const cssHighlights = typeof CSS !== 'undefined' && 'highlights' in CSS ? (CSS as unknown as { highlights: Map<string, Set<Range>> }).highlights : null
  const HighlightCtor = typeof globalThis !== 'undefined' && 'Highlight' in globalThis ? (globalThis as unknown as { Highlight: new (...ranges: Range[]) => Set<Range> }).Highlight : null
  if (!cssHighlights || !HighlightCtor) return { dispose() {} }

  const buckets = BUCKET_NAMES.map(() => new HighlightCtor())
  const revealedLen = new WeakMap<Text, number>()
  let active: InkRangeEntry[] = [], rafId = 0, disposed = false

  const clearHighlights = () => { for (let i = 0; i < BUCKET_NAMES.length; i++) { buckets[i].clear(); cssHighlights.delete(BUCKET_NAMES[i]) } }

  function tick() {
    rafId = 0
    if (disposed) return
    if (!store.getPrefs().inkStreaming || store.isLowPower() || !active.length) { active = []; clearHighlights(); return }
    const now = performance.now()
    for (const b of buckets) b.clear()
    let w = 0
    for (let i = 0; i < active.length; i++) {
      const e = active[i], age = now - e.bornAt
      if (age >= REVEAL_MS || !e.range.startContainer.isConnected) continue
      buckets[Math.min(4, Math.max(0, ((age / REVEAL_MS) * 5) | 0))].add(e.range)
      active[w++] = e
    }
    active.length = w
    for (let i = 0; i < BUCKET_NAMES.length; i++) {
      if (buckets[i].size) cssHighlights!.set(BUCKET_NAMES[i], buckets[i])
      else cssHighlights!.delete(BUCKET_NAMES[i])
    }
    if (active.length) rafId = requestAnimationFrame(tick)
  }

  function scan() {
    if (disposed || !store.getPrefs().inkStreaming || store.isLowPower()) return
    const containers = document.querySelectorAll<HTMLElement>(DSH_DOM.STREAMING)
    if (!containers.length) return
    const now = performance.now()
    let added = false
    for (const c of containers) {
      const walker = document.createTreeWalker(c, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        const len = node.data.length, prev = revealedLen.get(node) ?? 0
        if (len > prev) {
          revealedLen.set(node, len)
          if (node.data.slice(prev).trim()) {
            try { const r = document.createRange(); r.setStart(node, prev); r.setEnd(node, len); active.push({ range: r, bornAt: now }); added = true } catch { /* detached */ }
          }
        } else if (len < prev) revealedLen.set(node, len)
      }
    }
    if (active.length > 90) active = active.slice(-90)
    if (added && !rafId) rafId = requestAnimationFrame(tick)
  }

  const unsubBus = bus.onMutation((records) => {
    if (!store.getPrefs().inkStreaming || store.isLowPower()) return
    for (const r of records) {
      const el = r.target instanceof Element ? r.target : r.target.parentElement
      if (r.attributeName === 'data-streaming' || el?.closest(DSH_DOM.STREAMING)) { bus.scheduleWrite('ap:stream-ink', scan); return }
    }
  })
  const unsubStore = store.subscribe((p) => { if (!p.inkStreaming || store.isLowPower()) { active = []; clearHighlights() } })
  return { dispose() { disposed = true; unsubBus(); unsubStore(); if (rafId) cancelAnimationFrame(rafId); active = []; clearHighlights() } }
}
