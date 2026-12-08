import { PACKAGE_NAME } from '@contracts/package'
import { createGlassAudioSynth } from '@engine/audio'
import { createObservationBus } from '@engine/bus'
import { FluidOpticsEngine } from '@engine/fluid-physics'
import { mountAppearanceStudio } from './features/appearance-studio'
import { mountOpticsDock } from './features/optics-dock'
import { mountPixelTrio } from './features/pixel-trio'
import { mountStreamInk } from './features/stream-ink'
import { mountWallpaperLayer } from './features/wallpaper'
import { mountWorkbenchEnhancer } from './features/workbench'
import { createClientStore, type DshClientStoreContext } from './store'

export const name = PACKAGE_NAME
export const inject: string[] = ['theme']

interface DshLayoutServiceLike { toggleSidebar?(): void }
interface DshClientContextLike extends DshClientStoreContext { effect?(cb: () => (() => void) | void): void }

export function apply(ctx?: DshClientContextLike): () => void {
  let disposed = false
  const store = createClientStore(ctx)
  const bus = createObservationBus(document.body)
  const audio = createGlassAudioSynth(store.getPrefs().soundEnabled)
  const fluid = new FluidOpticsEngine()
  fluid.lowPower = store.isLowPower()
  fluid.autoSleep = store.isLowPower() || store.getPrefs().autoSleep

  // Strictly obtain layout service via ctx.get / ctx.inject (never read uninjected proxy properties)
  let layoutService: DshLayoutServiceLike | null = null
  try { layoutService = (ctx?.get?.('layout') ?? null) as DshLayoutServiceLike | null } catch { /* not ready */ }
  if (!layoutService && typeof ctx?.inject === 'function') {
    try {
      ctx.inject(['layout'], (scope) => {
        if (disposed) return
        try { layoutService = (scope.get?.('layout') ?? null) as DshLayoutServiceLike | null } catch { /* ignore */ }
      })
    } catch { /* ignore */ }
  }

  let focusActive = false
  const studio = mountAppearanceStudio(store)
  const pixelTrio = mountPixelTrio(store, audio, bus)
  const streamInk = mountStreamInk(store, bus)
  const workbench = mountWorkbenchEnhancer(store, bus)
  const wallpaper = mountWallpaperLayer(store)

  const toggleFocusSidebar = () => {
    focusActive = !focusActive
    dock.setFocusActive(focusActive)
    if (typeof layoutService?.toggleSidebar === 'function') {
      layoutService.toggleSidebar()
      audio.play(1, 'detent')
      return
    }
    const sb = document.querySelector<HTMLElement>('aside[data-ap-sidebar]')
    if (sb) sb.style.display = sb.style.display === 'none' ? '' : 'none'
  }

  const dock = mountOpticsDock({
    store, bus, fluid, audio,
    onOpenSettings: () => studio.toggle(),
    onToggleFocus: toggleFocusSidebar,
    onTriggerSymphonyHook: () => pixelTrio.cheer(),
    onTierChange: (tierIdx) => pixelTrio.setOverclock(tierIdx === 3),
  })
  pixelTrio.setOverclock(fluid.tierIdx === 3)

  const onKeyDown = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase()
    if (e.altKey && !e.shiftKey && !e.ctrlKey && key === 'z') { e.preventDefault(); toggleFocusSidebar() }
    else if (e.altKey && e.shiftKey && key === 'p') { e.preventDefault(); studio.toggle() }
    else if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); workbench.jumpRelative(-1) }
    else if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); workbench.jumpRelative(1) }
    else if (e.key === 'Escape') { dock.togglePopover('none'); studio.close() }
  }
  window.addEventListener('keydown', onKeyDown)
  void store.refreshRemote()

  const teardown = () => {
    disposed = true
    window.removeEventListener('keydown', onKeyDown)
    dock.dispose(); wallpaper.dispose(); workbench.dispose(); streamInk.dispose()
    pixelTrio.dispose(); studio.dispose(); fluid.dispose(); audio.dispose(); bus.dispose(); store.dispose()
  }
  ctx?.effect?.(() => teardown)
  return teardown
}
