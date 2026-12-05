import type { AccentId, PaletteId, ResolvedPaletteId, SkinId } from '@contracts/prefs'

export interface SkinMeta { readonly id: SkinId; readonly name: string; readonly badge: string; readonly desc: string }
export interface PaletteMeta { readonly id: ResolvedPaletteId; readonly name: string; readonly isDark: boolean; readonly sidebarHex: string; readonly canvasHex: string }

export const SKINS: readonly SkinMeta[] = Object.freeze([
  { id: 'prism', name: '光学棱镜 Prism', badge: '◆', desc: '烟熏玻璃切面 · 极光余晖 · 精磨高光' },
  { id: 'studio', name: '纸感编辑室 Studio', badge: '¶', desc: '静谧衬线排版 · 克制微光 · 极致长文阅读' },
  { id: 'terminal', name: '极简终端 Terminal', badge: '>_', desc: '硬朗磷光栅格 · 零模糊等宽 · 极客工程美学' },
])

export const PALETTES: readonly PaletteMeta[] = Object.freeze([
  { id: 'obsidian', name: '深空黑曜', isDark: true, sidebarHex: '#06080c', canvasHex: '#090b10' },
  { id: 'warm', name: '暖炭玄岩', isDark: true, sidebarHex: '#0d0c0b', canvasHex: '#12110f' },
  { id: 'crystal', name: '白昼冷晶', isDark: false, sidebarHex: '#e3ebf6', canvasHex: '#eef3fa' },
  { id: 'alabaster', name: '暖白画册', isDark: false, sidebarHex: '#eae4d8', canvasHex: '#f5f2ea' },
])

export const ACCENT_SWATCHES: Readonly<Record<Exclude<AccentId, 'model'>, { name: string; hex: string }>> = Object.freeze({
  cobalt: { name: '钴蓝', hex: '#38bdf8' },
  iris: { name: '鸢尾紫', hex: '#a78bfa' },
  amber: { name: '琥珀金', hex: '#f59e0b' },
  emerald: { name: '翡翠绿', hex: '#34d399' },
  coral: { name: '暖陶橙', hex: '#fb7185' },
})

export function resolvePalette(palette: PaletteId): ResolvedPaletteId {
  if (palette !== 'auto') return palette
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'crystal' : 'obsidian'
  }
  return 'obsidian'
}
