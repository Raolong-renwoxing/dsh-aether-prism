import type { PerfModeId } from '@contracts/prefs'

export type GraphicsDetectReason = 'hardware-gpu' | 'software-gpu' | 'no-webgl' | 'reduced-motion' | 'low-cpu'

export interface GraphicsProfile {
  readonly lowPower: boolean
  readonly reason: GraphicsDetectReason
  readonly renderer: string
}

const SOFTWARE_RENDERER_RE = /swiftshader|llvmpipe|softpipe|lavapipe|software|microsoft basic render|vmware|virtualbox|svga3d|parallels|mesa\s+offscreen|gdi generic|angle.*warp/i

export function isSoftwareRenderer(renderer: string): boolean {
  return Boolean(renderer) && SOFTWARE_RENDERER_RE.test(renderer)
}

interface ProbeWebGLContext {
  readonly RENDERER: number
  getParameter(pname: number): unknown
  getExtension(name: string): { UNMASKED_RENDERER_WEBGL?: number; loseContext?: () => void } | null
}

export interface GraphicsProbeEnv {
  readonly reducedMotion?: boolean
  readonly hardwareConcurrency?: number
  readonly createCanvas?: () => {
    width: number
    height: number
    getContext(id: string, attrs?: Record<string, unknown>): ProbeWebGLContext | null
  }
}

function readRenderer(gl: ProbeWebGLContext): string {
  try {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    if (dbg && typeof dbg.UNMASKED_RENDERER_WEBGL === 'number') {
      const unmasked = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      if (typeof unmasked === 'string' && unmasked.trim()) return unmasked.trim()
    }
    const fallback = gl.getParameter(gl.RENDERER)
    return typeof fallback === 'string' ? fallback.trim() : ''
  } catch {
    return ''
  }
}

function releaseGl(gl: ProbeWebGLContext | null): void {
  if (!gl) return
  try { gl.getExtension('WEBGL_lose_context')?.loseContext?.() } catch { /* ignore */ }
}

/**
 * One-shot, zero-leak hardware / software GPU detector for Electron & Chromium webviews.
 * Immediately calls WEBGL_lose_context and shrinks the 1x1 probe canvas to 0x0.
 */
export function detectGraphicsProfile(env?: GraphicsProbeEnv): GraphicsProfile {
  const reducedMotion = env?.reducedMotion ?? (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  )
  if (reducedMotion) return { lowPower: true, reason: 'reduced-motion', renderer: '' }

  const makeCanvas = env?.createCanvas ?? (
    typeof document !== 'undefined'
      ? () => document.createElement('canvas') as unknown as ReturnType<NonNullable<GraphicsProbeEnv['createCanvas']>>
      : null
  )

  let renderer = ''
  if (makeCanvas) {
    let canvas: ReturnType<NonNullable<GraphicsProbeEnv['createCanvas']>> | null = null
    let gl: ProbeWebGLContext | null = null
    try {
      canvas = makeCanvas()
      canvas.width = 1
      canvas.height = 1
      gl = canvas.getContext('webgl', { failIfMajorPerformanceCaveat: true, antialias: false, depth: false, stencil: false })
        ?? canvas.getContext('experimental-webgl', { failIfMajorPerformanceCaveat: true })
      if (!gl) {
        // Distinguish "software rasterizer (SwiftShader / llvmpipe / WARP)" from "WebGL completely unavailable"
        const softGl = canvas.getContext('webgl', { antialias: false, depth: false, stencil: false })
          ?? canvas.getContext('experimental-webgl')
        if (softGl) {
          renderer = readRenderer(softGl)
          releaseGl(softGl)
          return { lowPower: true, reason: 'software-gpu', renderer }
        }
        return { lowPower: true, reason: 'no-webgl', renderer: '' }
      }
      renderer = readRenderer(gl)
      if (isSoftwareRenderer(renderer)) {
        return { lowPower: true, reason: 'software-gpu', renderer }
      }
    } catch {
      return { lowPower: true, reason: 'no-webgl', renderer: '' }
    } finally {
      releaseGl(gl)
      if (canvas) { canvas.width = 0; canvas.height = 0 }
    }
  }

  const cores = env?.hardwareConcurrency ?? (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 0)
  if (typeof cores === 'number' && cores > 0 && cores <= 2) {
    return { lowPower: true, reason: 'low-cpu', renderer }
  }

  return { lowPower: false, reason: 'hardware-gpu', renderer }
}

export function resolveEffectivePerf(pref: PerfModeId, profile: GraphicsProfile): 'full' | 'lite' {
  if (pref === 'lite') return 'lite'
  if (pref === 'full') return 'full'
  return profile.lowPower ? 'lite' : 'full'
}

export function formatGraphicsProfileLabel(profile: GraphicsProfile): string {
  if (profile.reason === 'software-gpu') return '无GPU / 软件渲染'
  if (profile.reason === 'no-webgl') return '无GPU / WebGL不可用'
  if (profile.reason === 'reduced-motion') return '系统减弱动态效果'
  if (profile.reason === 'low-cpu') return '低核数节能环境'
  return '硬件加速 GPU'
}
