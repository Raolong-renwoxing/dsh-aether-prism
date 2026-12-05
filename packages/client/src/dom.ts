export function routeUrl(path: string): string {
  try {
    const base = new URL(document.baseURI)
    if (base.protocol === 'http:' || base.protocol === 'https:') {
      return `${base.pathname.replace(/\/+$/, '')}${path}`
    }
  } catch { /* ignore */ }
  return path
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs?: Record<string, string>,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
  if (text !== undefined) node.textContent = text
  return node
}

export function positionOverRect(
  el: HTMLElement,
  rect: DOMRect | null | undefined,
  opts: { maxW: number; gap?: number; maxHCap?: number; matchNarrow?: boolean; overflowY?: boolean },
): void {
  const pad = 12, vw = window.innerWidth, vh = window.innerHeight
  const maxAllowedW = Math.max(260, vw - pad * 2)
  let targetW: number, leftEdge: number, bottomOffset: number

  if (rect && rect.width > 120) {
    if (opts.matchNarrow && rect.width <= 480) {
      targetW = Math.min(rect.width, maxAllowedW)
      leftEdge = Math.max(pad, Math.min(vw - pad - targetW, rect.left))
    } else {
      const wCap = opts.matchNarrow ? opts.maxW : Math.min(opts.maxW, Math.max(rect.width + 16, 340))
      targetW = Math.min(wCap, maxAllowedW)
      leftEdge = Math.max(pad, Math.min(vw - pad - targetW, rect.left + (rect.width - targetW) * 0.5))
    }
    bottomOffset = Math.max(76, Math.min(vh - 200, vh - rect.top + (opts.gap ?? 12)))
  } else {
    targetW = Math.min(opts.maxW, maxAllowedW)
    leftEdge = Math.max(pad, (vw - targetW) * 0.5)
    bottomOffset = 96
  }

  el.style.width = `${Math.round(targetW)}px`
  el.style.left = `${Math.round(leftEdge)}px`
  el.style.bottom = `${Math.round(bottomOffset)}px`
  const availH = vh - bottomOffset - 16
  el.style.maxHeight = `${Math.max(200, opts.maxHCap ? Math.min(opts.maxHCap, availH) : availH)}px`
  if (opts.overflowY) el.style.overflowY = 'auto'
}
