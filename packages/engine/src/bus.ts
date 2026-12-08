export type MutationHandler = (records: MutationRecord[]) => void
export type FrameWriteTask = () => void
export interface ObservationBus {
  onMutation(handler: MutationHandler): () => void
  onResize(el: Element, handler: (entry: ResizeObserverEntry) => void): () => void
  scheduleWrite(key: string, task: FrameWriteTask): void
  dispose(): void
}

export function createObservationBus(root: Node | null = typeof document !== 'undefined' ? document.body : null): ObservationBus {
  const muts = new Set<MutationHandler>()
  const resizes = new WeakMap<Element, Set<(e: ResizeObserverEntry) => void>>()
  const writes = new Map<string, FrameWriteTask>()
  let raf = 0, timer: ReturnType<typeof setTimeout> | null = null, disposed = false

  const mo = typeof MutationObserver !== 'undefined'
    ? new MutationObserver((recs) => { if (!disposed) for (const h of muts) try { h(recs) } catch (e) { console.error('[aether-prism] bus mutation:', e) } })
    : null
  if (mo && root) mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-streaming', 'data-state', 'data-slot', 'data-chat-flow-key', 'hidden'] })

  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver((entries) => {
        if (disposed) return
        for (const entry of entries) for (const fn of resizes.get(entry.target) ?? []) try { fn(entry) } catch (e) { console.error('[aether-prism] bus resize:', e) }
      })
    : null

  const flush = () => {
    raf = 0; timer = null
    if (disposed || !writes.size) return
    const tasks = [...writes.values()]
    writes.clear()
    for (const t of tasks) try { t() } catch (e) { console.error('[aether-prism] frame write:', e) }
  }

  return {
    onMutation(h) { muts.add(h); return () => { muts.delete(h) } },
    onResize(el, h) {
      let set = resizes.get(el)
      if (!set) { resizes.set(el, (set = new Set())); ro?.observe(el) }
      set.add(h)
      return () => { const cur = resizes.get(el); if (!cur) return; cur.delete(h); if (!cur.size) { resizes.delete(el); ro?.unobserve(el) } }
    },
    scheduleWrite(key, task) {
      if (disposed) return
      writes.set(key, task)
      if (!raf && !timer) {
        if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(flush)
        else timer = setTimeout(flush, 0)
      }
    },
    dispose() {
      disposed = true; muts.clear(); writes.clear()
      if (raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
      if (timer) clearTimeout(timer)
      raf = 0; timer = null; mo?.disconnect(); ro?.disconnect()
    },
  }
}
