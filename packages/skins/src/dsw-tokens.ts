import type { AccentId, AetherPrismPrefs, ResolvedPaletteId, SkinId } from '@contracts/prefs'
import { ACCENT_SWATCHES, resolvePalette } from './tokens'

export type DswTokenValue = { light: string; dark: string }
export type DswTokenMap = Record<string, DswTokenValue>

export interface SkinSurfaceSet {
  readonly isDark: boolean; readonly sidebar: string; readonly bg: string; readonly surface: string; readonly surface2: string
  readonly glass: string; readonly glassEdge: string; readonly glassBg?: string; readonly shadow?: string
  readonly bubble: string; readonly bubbleHi: string; readonly code: string; readonly chip: string
  readonly fg: string; readonly muted: string; readonly subtle: string; readonly faint: string
  readonly border1: string; readonly border2: string; readonly border3: string; readonly border4: string; readonly menuBg: string
}

const STUDIO_DARK: SkinSurfaceSet = {
  isDark: true, sidebar: '#141312', bg: '#1b1a18', surface: '#23211e', surface2: '#2b2925',
  glass: 'rgba(34,32,29,0.94)', glassEdge: 'rgba(235,224,208,0.24)',
  bubble: '#2d2a25', bubbleHi: '#36322c', code: '#191816', chip: '#282622',
  fg: '#f2ede4', muted: '#aba396', subtle: '#827b70', faint: '#5e5951',
  border1: 'rgba(235,224,208,0.07)', border2: 'rgba(235,224,208,0.11)', border3: 'rgba(235,224,208,0.16)', border4: 'rgba(235,224,208,0.22)', menuBg: 'rgba(32,30,27,0.96)',
}
const STUDIO_LIGHT: SkinSurfaceSet = {
  isDark: false, sidebar: '#f0ebe0', bg: '#faf7f0', surface: '#fffdf9', surface2: '#f3eee3',
  glass: 'rgba(255,253,249,0.96)', glassEdge: 'rgba(58,45,32,0.22)', shadow: '0 12px 30px rgba(40,30,20,0.09)',
  bubble: '#efe9dc', bubbleHi: '#e6decb', code: '#f5f1e8', chip: '#f0ebe0',
  fg: '#26211c', muted: '#6b6053', subtle: '#8d8172', faint: '#aba091',
  border1: 'rgba(58,45,32,0.07)', border2: 'rgba(58,45,32,0.11)', border3: 'rgba(58,45,32,0.16)', border4: 'rgba(58,45,32,0.22)', menuBg: 'rgba(255,253,249,0.96)',
}
const TERM_DARK: SkinSurfaceSet = {
  isDark: true, sidebar: '#040706', bg: '#070b09', surface: '#0c1310', surface2: '#121d18',
  glass: 'rgba(11,17,15,0.95)', glassEdge: 'rgba(74,222,128,0.46)',
  bubble: '#0f1c16', bubbleHi: '#15271e', code: '#050907', chip: '#111d17',
  fg: '#d9f9e6', muted: '#7bb094', subtle: '#54826a', faint: '#395e4b',
  border1: 'rgba(74,222,128,0.14)', border2: 'rgba(74,222,128,0.22)', border3: 'rgba(74,222,128,0.34)', border4: 'rgba(74,222,128,0.46)', menuBg: 'rgba(9,15,12,0.96)',
}
const TERM_LIGHT: SkinSurfaceSet = {
  isDark: false, sidebar: '#e6ede9', bg: '#f3f7f4', surface: '#ffffff', surface2: '#eaf1ed',
  glass: 'rgba(255,255,255,0.96)', glassEdge: 'rgba(20,60,42,0.34)',
  bubble: '#e2eee7', bubbleHi: '#d4e6dc', code: '#ebf1ed', chip: '#e6efe9',
  fg: '#10241a', muted: '#466656', subtle: '#668576', faint: '#8ca699',
  border1: 'rgba(20,60,42,0.12)', border2: 'rgba(20,60,42,0.20)', border3: 'rgba(20,60,42,0.30)', border4: 'rgba(20,60,42,0.42)', menuBg: 'rgba(255,255,255,0.96)',
}

export const SURFACE_MATRIX: Record<SkinId, Record<ResolvedPaletteId, SkinSurfaceSet>> = {
  prism: {
    obsidian: {
      isDark: true, sidebar: '#07090e', bg: '#0b0d14', surface: '#121520', surface2: '#191e2d',
      glass: 'rgba(14,17,25,0.86)', glassEdge: 'rgba(255,255,255,0.26)',
      bubble: '#171d2e', bubbleHi: '#1e263d', code: '#0d1018', chip: '#181d2a',
      fg: '#eff3fb', muted: '#9aa4bc', subtle: '#6e7891', faint: '#50596f',
      border1: 'rgba(255,255,255,0.06)', border2: 'rgba(255,255,255,0.09)', border3: 'rgba(255,255,255,0.14)', border4: 'rgba(255,255,255,0.20)', menuBg: 'rgba(15,18,28,0.94)',
    },
    warm: {
      isDark: true, sidebar: '#0d0c0b', bg: '#131210', surface: '#1b1916', surface2: '#24211d',
      glass: 'rgba(24,22,19,0.86)', glassEdge: 'rgba(255,238,214,0.24)',
      bubble: '#25211c', bubbleHi: '#2e2923', code: '#151412', chip: '#24211c',
      fg: '#f5efe6', muted: '#b0a597', subtle: '#857b6e', faint: '#61594f',
      border1: 'rgba(255,238,214,0.06)', border2: 'rgba(255,238,214,0.09)', border3: 'rgba(255,238,214,0.14)', border4: 'rgba(255,238,214,0.20)', menuBg: 'rgba(24,22,19,0.94)',
    },
    crystal: {
      isDark: false, sidebar: '#e5edf7', bg: '#f2f6fc', surface: '#ffffff', surface2: '#eaf0f9',
      glass: 'rgba(255,255,255,0.88)', glassEdge: 'rgba(15,28,52,0.22)',
      glassBg: 'linear-gradient(180deg,rgba(255,255,255,0.88),rgba(226,232,240,0.45))',
      shadow: '0 20px 44px rgba(15,28,52,0.13),inset 0 1px 0 rgba(255,255,255,0.92)',
      bubble: '#e4eefb', bubbleHi: '#d8e6f8', code: '#edf2f9', chip: '#e8eff8',
      fg: '#101828', muted: '#505e78', subtle: '#73829c', faint: '#98a4b8',
      border1: 'rgba(15,28,52,0.06)', border2: 'rgba(15,28,52,0.10)', border3: 'rgba(15,28,52,0.16)', border4: 'rgba(15,28,52,0.22)', menuBg: 'rgba(255,255,255,0.94)',
    },
    alabaster: {
      isDark: false, sidebar: '#ece6da', bg: '#f6f3ec', surface: '#fcfaf4', surface2: '#efeae0',
      glass: 'rgba(252,250,244,0.90)', glassEdge: 'rgba(48,38,24,0.22)',
      glassBg: 'linear-gradient(180deg,rgba(255,253,248,0.92),rgba(235,229,216,0.48))',
      shadow: '0 18px 40px rgba(48,38,24,0.11)',
      bubble: '#ece5d7', bubbleHi: '#e3dac8', code: '#f1ede4', chip: '#ece6db',
      fg: '#1f1b16', muted: '#695f52', subtle: '#8a7e6f', faint: '#a89c8d',
      border1: 'rgba(48,38,24,0.06)', border2: 'rgba(48,38,24,0.10)', border3: 'rgba(48,38,24,0.16)', border4: 'rgba(48,38,24,0.22)', menuBg: 'rgba(252,250,244,0.95)',
    },
  },
  studio: { obsidian: STUDIO_DARK, warm: STUDIO_DARK, crystal: STUDIO_LIGHT, alabaster: STUDIO_LIGHT },
  terminal: { obsidian: TERM_DARK, warm: TERM_DARK, crystal: TERM_LIGHT, alabaster: TERM_LIGHT },
}

export const FONT_MONO = "'JetBrains Mono', 'SF Mono', 'Fira Code', Consolas, Menlo, 'Microsoft YaHei', monospace"
export const SKIN_FONTS: Record<SkinId, string> = {
  prism: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  studio: "Georgia, 'Noto Serif SC', 'Songti SC', 'PingFang SC', serif",
  terminal: "'JetBrains Mono', 'SF Mono', Consolas, 'PingFang SC', 'Microsoft YaHei', monospace",
}
export const SKIN_GEOM: Record<SkinId, { r: readonly [string, string, string, string, string]; apR: string; apRSm: string; blur: string }> = {
  prism: { r: ['5px', '9px', '12px', '15px', '18px'], apR: '14px', apRSm: '9px', blur: '16px' },
  studio: { r: ['5px', '7px', '9px', '11px', '14px'], apR: '10px', apRSm: '7px', blur: '6px' },
  terminal: { r: ['2px', '2px', '3px', '4px', '5px'], apR: '4px', apRSm: '3px', blur: '2px' },
}

export function buildDswThemeTokens(prefs: AetherPrismPrefs, activeModelAccent?: Exclude<AccentId, 'model'>): DswTokenMap {
  const s = SURFACE_MATRIX[prefs.skin][resolvePalette(prefs.palette)]
  const acc = ACCENT_SWATCHES[prefs.accent === 'model' ? (activeModelAccent ?? 'cobalt') : prefs.accent].hex
  const [rXs, rSm, rMd, rLg, rPanel] = SKIN_GEOM[prefs.skin].r
  const raw: Record<string, string> = {
    '--dsw-font-family-text-default': SKIN_FONTS[prefs.skin], '--dsw-font-family-code-default': FONT_MONO,
    '--dsw-radius-xs': rXs, '--dsw-radius-sm': rSm, '--dsw-radius-md': rMd, '--dsw-radius-lg': rLg, '--dsw-radius-xl': rPanel, '--dsw-radius-panel': rPanel,
    '--dsw-alias-bg-base': s.bg, '--dsw-alias-bg-layer-1': s.bg, '--dsw-alias-bg-layer-2': s.surface, '--dsw-alias-bg-layer-3': s.surface2,
    '--dsw-alias-bg-overlay': s.surface2, '--dsw-alias-bg-module-platform': s.surface2, '--dsw-alias-bg-multi-select': s.surface2, '--dsw-alias-bg-document-preview': s.code,
    '--dsw-specific-sidebar-fill': s.sidebar, '--dsw-specific-sidebar-nav-item-active': s.surface2, '--dsw-specific-sidebar-nav-item-active-accent': s.bubble,
    '--dsw-specific-input-major': s.surface, '--dsw-specific-selector': s.surface2, '--dsw-specific-tip': s.surface2, '--dsw-specific-bubble': s.bubble, '--dsw-specific-bubble-highlight': s.bubbleHi,
    '--dsw-menu-surface-fill': s.menuBg, '--dsw-specific-menu': s.menuBg, '--dsw-alias-menu-group-header-fill': s.menuBg,
    '--dsw-alias-card-fill': s.surface, '--dsw-alias-card-fill-hover': s.surface2, '--dsw-alias-hovercard-bg': s.surface,
    '--dsw-alias-border-l1': s.border1, '--dsw-alias-border-l2': s.border2, '--dsw-alias-border-l2-darkmode-thin': s.border2, '--dsw-alias-border-l3': s.border3, '--dsw-alias-border-l4': s.border4,
    '--dsw-alias-border-selected': acc, '--dsw-elevation-stroke-color': s.border2,
    '--dsw-alias-label-primary': s.fg, '--dsw-alias-label-primary-dimmed': s.muted, '--dsw-alias-label-primary-bluish': s.muted, '--dsw-alias-label-secondary': s.muted,
    '--dsw-alias-label-tertiary': s.subtle, '--dsw-alias-label-caption': s.faint, '--dsw-alias-label-dimmed': s.faint,
    '--dsw-alias-hovercard-label-primary': s.fg, '--dsw-alias-hovercard-label-secondary': s.muted, '--dsw-alias-hovercard-label-tertiary': s.subtle, '--dsw-alias-link': acc, '--dsw-alias-menu-icon': s.muted,
    '--dsw-alias-brand-primary': acc, '--dsw-alias-brand-text': acc, '--dsw-alias-button-primary-fill': acc, '--dsw-alias-button-primary-hover': acc,
    '--dsw-alias-button-elevated-fill': s.surface2, '--dsw-alias-button-floating-fill': s.surface2, '--dsw-alias-button-floating-hover': s.bubble, '--dsw-alias-button-contrast-fill': s.fg,
    '--dsw-alias-label-primary-inverted': s.bg, '--dsw-alias-state-business-primary': acc, '--dsw-alias-trajectory-accent': acc,
    '--dsw-alias-markdown-code-block': s.code, '--dsw-alias-markdown-code-block-banner': s.surface2, '--dsw-alias-markdown-inline-code': s.chip, '--dsw-alias-markdown-tag': s.chip, '--dsw-alias-markdown-citation': s.code,
    '--dsw-alias-interactive-bg-hover': s.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)', '--dsw-alias-interactive-bg-active': s.isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.09)', '--dsw-alias-interactive-bg-hover-solid': s.surface2,
    '--dsw-alias-scrollbar-bg-l1': s.border3, '--dsw-alias-scrollbar-bg-l2': s.border4, '--dsw-alias-scrollbar-hover-l1': s.border4, '--dsw-alias-scrollbar-hover-l2': s.muted,
    '--dsw-linear-gradient-think': `linear-gradient(180deg, ${s.bg} 20%, rgba(0,0,0,0) 100%)`, '--dsw-linear-think-select': `linear-gradient(180deg, ${s.surface2} 20%, rgba(0,0,0,0) 100%)`,
  }
  const out: DswTokenMap = {}
  for (const [k, v] of Object.entries(raw)) out[k] = { light: v, dark: v }
  return out
}

export const isResolvedPaletteDark = (prefs: AetherPrismPrefs): boolean => SURFACE_MATRIX[prefs.skin][resolvePalette(prefs.palette)].isDark
