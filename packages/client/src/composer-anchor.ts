import { DSH_DOM } from '@contracts/dom'

export interface ComposerAnchors {
  haloCard: HTMLElement
  stackAnchor: HTMLElement
  modelSlot: HTMLElement | null
  standardControls: HTMLElement | null
  trailing: HTMLElement | null
  toolbarRow: HTMLElement | null
}

export function isElementVisible(el: HTMLElement | null): el is HTMLElement {
  if (!el || !el.isConnected) return false
  if (typeof el.closest === 'function' && el.closest('[hidden]')) return false
  if (typeof getComputedStyle === 'function') {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return false
  }
  const maybeCheck = (el as HTMLElement & { checkVisibility?: (opts?: { checkVisibilityCSS?: boolean }) => boolean }).checkVisibility
  if (typeof maybeCheck === 'function') {
    try {
      if (!maybeCheck.call(el, { checkVisibilityCSS: true })) return false
    } catch { /* fallback below */ }
  }
  if (el.offsetParent !== null) return true
  const r = el.getBoundingClientRect()
  return r.width > 0 || r.height > 0
}

export function findVisibleElement(selector: string, root: ParentNode = document): HTMLElement | null {
  if (typeof document === 'undefined' || !root) return null
  for (const el of root.querySelectorAll<HTMLElement>(selector)) {
    if (isElementVisible(el)) return el
  }
  return null
}

export function findComposerAnchors(): ComposerAnchors | null {
  if (typeof document === 'undefined') return null
  for (const modelSlot of document.querySelectorAll<HTMLElement>(DSH_DOM.INPUT_MODEL)) {
    const standardControls = modelSlot.parentElement
    const trailing = standardControls?.parentElement ?? null
    const toolbarRow = trailing?.parentElement ?? null
    const card = toolbarRow?.parentElement ?? null
    if (
      standardControls && trailing && toolbarRow && card && card !== document.body &&
      isElementVisible(card) && isElementVisible(standardControls)
    ) {
      return { haloCard: card, stackAnchor: card, modelSlot, standardControls, trailing, toolbarRow }
    }
  }
  const fallback = findVisibleElement(`${DSH_DOM.COMPOSER_BAR}, ${DSH_DOM.COMPOSER}`)
  if (!fallback) return null
  return { haloCard: fallback, stackAnchor: fallback, modelSlot: null, standardControls: null, trailing: null, toolbarRow: null }
}
