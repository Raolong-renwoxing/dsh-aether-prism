import { DSH_DOM } from '@contracts/dom'

export interface ComposerAnchors {
  haloCard: HTMLElement
  stackAnchor: HTMLElement
  modelSlot: HTMLElement | null
  standardControls: HTMLElement | null
  trailing: HTMLElement | null
  toolbarRow: HTMLElement | null
}

export function findComposerAnchors(): ComposerAnchors | null {
  const modelSlot = document.querySelector<HTMLElement>(DSH_DOM.INPUT_MODEL)
  if (modelSlot) {
    const standardControls = modelSlot.parentElement
    const trailing = standardControls?.parentElement ?? null
    const toolbarRow = trailing?.parentElement ?? null
    const card = toolbarRow?.parentElement ?? null
    if (standardControls && trailing && toolbarRow && card && card !== document.body) {
      return { haloCard: card, stackAnchor: card, modelSlot, standardControls, trailing, toolbarRow }
    }
  }
  const fallback = document.querySelector<HTMLElement>(`${DSH_DOM.COMPOSER_BAR}, ${DSH_DOM.COMPOSER}`)
  if (!fallback) return null
  return { haloCard: fallback, stackAnchor: fallback, modelSlot: null, standardControls: null, trailing: null, toolbarRow: null }
}
