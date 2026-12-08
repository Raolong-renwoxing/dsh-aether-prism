import { ROUTES } from '@contracts/routes'
import { routeUrl } from '../dom'
import type { AetherClientStore } from '../store'

export interface WallpaperHandle { dispose(): void }

export function mountWallpaperLayer(store: AetherClientStore): WallpaperHandle {
  let root: HTMLDivElement | null = null, mediaEl: HTMLElement | null = null, maskEl: HTMLDivElement | null = null
  let videoEl: HTMLVideoElement | null = null, lastPath = ''

  function destroy() {
    if (videoEl) { videoEl.pause(); videoEl.removeAttribute('src'); videoEl.load(); videoEl = null }
    root?.remove(); root = mediaEl = maskEl = null; lastPath = ''
  }

  function sync() {
    const p = store.getPrefs(), mediaPath = p.wallpaperPath.trim()
    if (!p.wallpaperEnabled || !mediaPath) return destroy()
    if (!root || mediaPath !== lastPath) {
      destroy(); lastPath = mediaPath
      root = document.createElement('div'); root.className = 'ap-wallpaper-root'
      const url = `${routeUrl(ROUTES.WALLPAPER)}?path=${encodeURIComponent(mediaPath)}`
      if (/\.(mp4|webm)$/i.test(mediaPath)) {
        const vid = document.createElement('video')
        vid.className = 'ap-wallpaper-media'; vid.src = url; vid.autoplay = vid.loop = vid.muted = vid.playsInline = true
        videoEl = mediaEl = vid
      } else {
        const img = document.createElement('img')
        img.className = 'ap-wallpaper-media'; img.src = url; img.alt = ''
        mediaEl = img
      }
      maskEl = document.createElement('div'); maskEl.className = 'ap-wallpaper-mask'
      root.append(mediaEl, maskEl); document.body.prepend(root)
    }
    const lowPower = store.isLowPower()
    if (mediaEl) { mediaEl.style.opacity = String(p.wallpaperOpacity / 100); mediaEl.style.filter = !lowPower && p.wallpaperBlur > 0 ? `blur(${p.wallpaperBlur}px)` : '' }
    if (videoEl) {
      if (lowPower || document.hidden) videoEl.pause()
      else void videoEl.play().catch(() => {})
    }
    if (maskEl) maskEl.style.opacity = String(p.convOverlayOpacity / 100)
  }

  const onVis = () => { if (videoEl) { if (document.hidden || store.isLowPower()) videoEl.pause(); else void videoEl.play().catch(() => {}) } }
  const onBlur = () => { videoEl?.pause() }
  const onFocus = () => { if (!document.hidden && !store.isLowPower()) void videoEl?.play().catch(() => {}) }
  document.addEventListener('visibilitychange', onVis); window.addEventListener('blur', onBlur); window.addEventListener('focus', onFocus)
  const unsub = store.subscribe(sync); sync()
  return { dispose() { unsub(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('blur', onBlur); window.removeEventListener('focus', onFocus); destroy() } }
}
