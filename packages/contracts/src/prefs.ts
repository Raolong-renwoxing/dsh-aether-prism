export type SkinId = 'prism' | 'studio' | 'terminal'
export type PaletteId = 'obsidian' | 'warm' | 'crystal' | 'alabaster' | 'auto'
export type ResolvedPaletteId = 'obsidian' | 'warm' | 'crystal' | 'alabaster'
export type AccentId = 'model' | 'cobalt' | 'iris' | 'amber' | 'emerald' | 'coral'
export type EffortStyleId = 'liquid' | 'nebula' | 'crystal'
export type HaloStyleId = 'comet' | 'dual' | 'aurora' | 'off'
export type PerfModeId = 'auto' | 'full' | 'lite'

export interface AetherPrismPrefs {
  skin: SkinId; palette: PaletteId; accent: AccentId; effortStyle: EffortStyleId; haloStyle: HaloStyleId; perfMode: PerfModeId
  autoSleep: boolean; soundEnabled: boolean; cursorOptics: boolean; cognitiveHorizon: boolean; photonConduit: boolean
  inkStreaming: boolean; codeStickyFold: boolean; codeFoldLines: number; turnRail: boolean; projectPartitions: boolean
  pixelPets: boolean; wallpaperEnabled: boolean; wallpaperPath: string; wallpaperOpacity: number
  wallpaperBlur: number; convOverlayOpacity: number; zenMode: boolean
}

export const DEFAULT_PREFS: Readonly<AetherPrismPrefs> = Object.freeze({
  skin: 'prism', palette: 'obsidian', accent: 'model', effortStyle: 'liquid', haloStyle: 'dual', perfMode: 'auto',
  autoSleep: true, soundEnabled: true, cursorOptics: true, cognitiveHorizon: true, photonConduit: true,
  inkStreaming: true, codeStickyFold: true, codeFoldLines: 48, turnRail: false, projectPartitions: true,
  pixelPets: true, wallpaperEnabled: false, wallpaperPath: '', wallpaperOpacity: 88, wallpaperBlur: 8,
  convOverlayOpacity: 72, zenMode: false,
})

const ENUMS = {
  skin: new Set(['prism', 'studio', 'terminal']),
  palette: new Set(['obsidian', 'warm', 'crystal', 'alabaster', 'auto']),
  accent: new Set(['model', 'cobalt', 'iris', 'amber', 'emerald', 'coral']),
  effortStyle: new Set(['liquid', 'nebula', 'crystal']),
  haloStyle: new Set(['comet', 'dual', 'aurora', 'off']),
  perfMode: new Set(['auto', 'full', 'lite']),
} as const
const RANGES: ReadonlyArray<readonly [keyof AetherPrismPrefs, number, number]> = [
  ['codeFoldLines', 12, 300], ['wallpaperOpacity', 10, 100], ['wallpaperBlur', 0, 32], ['convOverlayOpacity', 0, 100],
]
const BOOLS: ReadonlyArray<keyof AetherPrismPrefs> = [
  'autoSleep', 'soundEnabled', 'cursorOptics', 'cognitiveHorizon', 'photonConduit', 'inkStreaming',
  'codeStickyFold', 'turnRail', 'projectPartitions', 'pixelPets', 'wallpaperEnabled', 'zenMode',
]

export function sanitizePrefs(raw: unknown): AetherPrismPrefs {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const out: Record<string, unknown> = { ...DEFAULT_PREFS }
  for (const [k, set] of Object.entries(ENUMS)) if (typeof src[k] === 'string' && set.has(src[k] as string)) out[k] = src[k]
  for (const k of BOOLS) if (typeof src[k] === 'boolean') out[k] = src[k]
  for (const [k, min, max] of RANGES) { const v = src[k]; if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(min, Math.min(max, Math.round(v))) }
  if (typeof src.wallpaperPath === 'string') out.wallpaperPath = src.wallpaperPath.slice(0, 512)
  return out as unknown as AetherPrismPrefs
}
