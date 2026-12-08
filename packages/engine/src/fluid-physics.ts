import { EFFORT_TIERS } from '@contracts/telemetry'

export interface EffortFluidPalette { readonly top: string; readonly mid: string; readonly bot: string; readonly back: string; readonly glow: string }
export interface VialFluidPalette { readonly top: string; readonly mid: string; readonly bot: string; readonly meniscus: string; readonly back: string; readonly hex: string; readonly tag: string }
export interface CanvasSlot { el: HTMLElement; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null; w: number; h: number; dpr: number; visible: boolean; gradKey: string; grad: CanvasGradient | null }
export interface FluidEngineCallbacks { onPerfUpdate?: (sleeping: boolean, lastFrameMs: number) => void; onCausticUpdate?: (glow: string, fill: number) => void; onTierChange?: (tierIdx: number) => void }

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const clamp01 = (v: number): number => (Number.isFinite(v) ? (v < 0 ? 0 : v > 1 ? 1 : v) : 0)
const finiteOr = (v: number, fb = 0): number => (Number.isFinite(v) ? v : fb)

// 256-entry precomputed Effort Palette LUT -> O(1), 0 allocations per frame
const PALETTE_LUT: EffortFluidPalette[] = Array.from({ length: 256 }, (_, idx) => {
  const fill = idx / 255
  let i0 = 0, i1 = 0, t = 0
  if (fill >= EFFORT_TIERS[3].snap) i0 = i1 = 3
  else if (fill > EFFORT_TIERS[0].snap) {
    for (let i = 0; i < 3; i++) {
      if (fill <= EFFORT_TIERS[i + 1].snap) { i0 = i; i1 = i + 1; t = (fill - EFFORT_TIERS[i].snap) / (EFFORT_TIERS[i + 1].snap - EFFORT_TIERS[i].snap); break }
    }
  }
  const a = EFFORT_TIERS[i0], b = EFFORT_TIERS[i1]
  const c = (k: 'cTop' | 'cMid' | 'cBot', ch: number) => Math.round(lerp(a[k][ch], b[k][ch], t))
  const mid = `rgb(${c('cMid', 0)},${c('cMid', 1)},${c('cMid', 2)})`
  const tr = c('cTop', 0), tg = c('cTop', 1), tb = c('cTop', 2)
  return { top: `rgb(${tr},${tg},${tb})`, mid, bot: `rgb(${c('cBot', 0)},${c('cBot', 1)},${c('cBot', 2)})`, back: `rgba(${tr},${tg},${tb},0.42)`, glow: mid }
})

const VIAL_LOW: VialFluidPalette = Object.freeze({ top: '#7dd3fc', mid: '#2563eb', bot: '#1e3a8a', meniscus: '#e0f2fe', back: 'rgba(125,211,252,0.40)', hex: '#38bdf8', tag: '深海电离健康' })
const VIAL_MID: VialFluidPalette = Object.freeze({ top: '#fde68a', mid: '#f59e0b', bot: '#b45309', meniscus: '#fef3c7', back: 'rgba(253,230,138,0.38)', hex: '#f59e0b', tag: '充盈 · 留意窗口' })
const VIAL_HIGH: VialFluidPalette = Object.freeze({ top: '#fda4af', mid: '#f43f5e', bot: '#9f1239', meniscus: '#ffe4e6', back: 'rgba(253,164,175,0.38)', hex: '#fb7185', tag: '临界 · 建议压缩' })

export const sampleEffortPalette = (fill: number): EffortFluidPalette => PALETTE_LUT[fill <= 0 || fill !== fill ? 0 : fill >= 1 ? 255 : (fill * 255 + 0.5) | 0]
export const sampleVialPalette = (fill: number): VialFluidPalette => (fill >= 0.8 ? VIAL_HIGH : fill >= 0.62 ? VIAL_MID : VIAL_LOW)
export function fillToNearestTierIdx(fill: number): number {
  const f = clamp01(fill)
  let best = 0, bestDist = Infinity
  for (let i = 0; i < EFFORT_TIERS.length; i++) {
    const d = Math.abs(f - EFFORT_TIERS[i].snap)
    if (d < bestDist) { bestDist = d; best = i }
  }
  return best
}

const ALPHA_BUCKETS = [0.28, 0.52, 0.76, 0.96] as const
const HORIZON_CFG = [[9.2, 0.018, 1.4, 2.2], [6.8, 0.027, -1.9, 1.5], [4.2, 0.039, 2.6, 1.1]] as const

function cachedGrad(slot: CanvasSlot, key: string, x0: number, y0: number, x1: number, y1: number, stops: readonly [number, string][]): CanvasGradient {
  if (slot.gradKey === key && slot.grad) return slot.grad
  const g = slot.ctx!.createLinearGradient(x0, y0, x1, y1)
  for (const [o, c] of stops) g.addColorStop(o, c)
  slot.grad = g; slot.gradKey = key
  return g
}

export class FluidOpticsEngine {
  private _tierIdx = 2
  private _lowPower = false
  get tierIdx(): number { return this._tierIdx }
  set tierIdx(v: number) {
    const next = Number.isFinite(v) ? Math.max(0, Math.min(3, Math.round(v))) : this._tierIdx
    if (next !== this._tierIdx) { this._tierIdx = next; this.callbacks.onTierChange?.(next) }
  }
  get lowPower(): boolean { return this._lowPower }
  set lowPower(v: boolean) {
    const next = Boolean(v)
    if (next === this._lowPower) return
    this._lowPower = next
    if (next && this.conduitDirty) {
      this.conduitDirty = false
      const c = this.slots.get('conduit')
      if (c) { c.visible = false; c.canvas.style.display = 'none'; this.releaseCanvasSlot(c) }
    }
    this.syncAllCanvases()
  }

  eFill = EFFORT_TIERS[2].snap; eTarget = EFFORT_TIERS[2].snap; eVel = 0; eSlosh = 0; eSloshVel = 0
  vFill = 0.34; vTarget = 0.34; vVel = 0; vSlosh = 0; vSloshVel = 0
  horizonEnergy = 0; horizonTarget = 0; phase = 0
  dragging = false; autoSleep = true; sleeping = false; lastFrameMs = 0.11

  private rafId = 0; private idleFrames = 0; private frameCount = 0; private lastStepTs = 0; private lastDrawTs = 0
  private conduitDirty = false; private horizonStaticKey = ''; private disposed = false

  // Cache-local interleaved TypedArrays (AoS: 1 cache line per particle, zero GC)
  private readonly BUBBLES = 22
  private readonly hB = new Float32Array(22 * 4) // [x, y, r, vx]
  private readonly IONS = 26
  private readonly vI = new Float32Array(26 * 4) // [x, y, r, vy]
  private readonly STARS = 34
  private readonly st = new Float32Array(34 * 4) // [x, y, r, ph]
  private readonly PHOTONS = 28
  private readonly ph = new Float32Array(28 * 8) // [t, speed, sx, sy, cx, cy, ex, ey]
  private readonly phMeta = new Uint8Array(28 * 2) // [active, kind]
  private readonly wavePts = new Float32Array(256)

  private readonly slots = new Map<string, CanvasSlot>()
  private callbacks: FluidEngineCallbacks
  private readonly onVisibility: () => void
  private readonly boundStep = () => this.step()

  constructor(callbacks: FluidEngineCallbacks = {}) {
    this.callbacks = callbacks
    for (let i = 0; i < this.BUBBLES; i++) {
      const o = i * 4
      this.hB[o] = Math.random(); this.hB[o + 1] = 0.14 + Math.random() * 0.72
      this.hB[o + 2] = 1.2 + Math.random() * 2.4; this.hB[o + 3] = 0.0022 + Math.random() * 0.0055
    }
    for (let i = 0; i < this.IONS; i++) {
      const o = i * 4
      this.vI[o] = 0.12 + Math.random() * 0.76; this.vI[o + 1] = Math.random()
      this.vI[o + 2] = 0.9 + Math.random() * 1.9; this.vI[o + 3] = 0.002 + Math.random() * 0.0045
    }
    for (let i = 0; i < this.STARS; i++) {
      const o = i * 4
      this.st[o] = Math.random(); this.st[o + 1] = 0.16 + Math.random() * 0.68
      this.st[o + 2] = 0.8 + Math.random() * 1.6; this.st[o + 3] = Math.random() * Math.PI * 2
    }
    this.onVisibility = () => {
      if (typeof document === 'undefined') return
      if (document.hidden && this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = 0; this.lastStepTs = 0 }
      else if (!document.hidden && (!this.autoSleep || !this.sleeping)) this.wake()
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibility)
  }

  setCallbacks(callbacks: FluidEngineCallbacks): void { this.callbacks = callbacks }

  registerCanvas(key: string, el: HTMLElement, canvas: HTMLCanvasElement, visible = true): void {
    const slot: CanvasSlot = { el, canvas, ctx: canvas.getContext('2d', { alpha: true }), w: 0, h: 0, dpr: 1, visible, gradKey: '', grad: null }
    this.slots.set(key, slot)
    if (visible) this.syncCanvas(slot)
    else this.releaseCanvasSlot(slot)
  }

  setSlotVisible(key: string, visible: boolean): void {
    const slot = this.slots.get(key)
    if (!slot) return
    slot.visible = visible
    if (visible) { this.syncCanvas(slot); this.horizonStaticKey = ''; this.wake() }
    else this.releaseCanvasSlot(slot)
  }

  unregisterCanvas(key: string): void {
    const slot = this.slots.get(key)
    if (slot) this.releaseCanvasSlot(slot)
    this.slots.delete(key)
  }

  syncAllCanvases(): void {
    for (const slot of this.slots.values()) if (slot.visible) this.syncCanvas(slot)
    this.horizonStaticKey = ''
    this.wake()
  }

  private releaseCanvasSlot(slot: CanvasSlot): void {
    slot.w = 0; slot.h = 0; slot.gradKey = ''; slot.grad = null
    if (slot.canvas.width !== 0) slot.canvas.width = 0
    if (slot.canvas.height !== 0) slot.canvas.height = 0
  }

  private syncCanvas(slot: CanvasSlot): void {
    if (!slot.ctx) return
    const dpr = this._lowPower ? 1 : Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2)
    const w = slot.el.clientWidth, h = slot.el.clientHeight
    if (w > 0 && h > 0 && (w !== slot.w || h !== slot.h || dpr !== slot.dpr)) {
      slot.w = w; slot.h = h; slot.dpr = dpr; slot.gradKey = ''; slot.grad = null
      slot.canvas.width = Math.round(w * dpr); slot.canvas.height = Math.round(h * dpr)
      slot.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
  }

  launchPhotons(fromRect: DOMRect, vialRect: DOMRect | null, horizonRect: DOMRect | null): void {
    if (this._lowPower) return
    const conduit = this.slots.get('conduit')
    if (conduit) {
      conduit.visible = true
      conduit.canvas.style.display = 'block'
      this.syncCanvas(conduit)
    }
    const sx = fromRect.left + fromRect.width * 0.5, sy = fromRect.top + fromRect.height * 0.5
    const vx = vialRect ? vialRect.left + vialRect.width * 0.4 : sx - 180
    const vy = vialRect ? vialRect.top + vialRect.height * 0.5 : sy
    const hLeft = horizonRect ? horizonRect.left : 80
    const hWidth = horizonRect ? horizonRect.width : (typeof window !== 'undefined' ? window.innerWidth - 160 : 600)
    const hY = horizonRect ? horizonRect.top + horizonRect.height * 0.5 : 46
    for (let i = 0; i < this.PHOTONS; i++) {
      const o = i * 8, m = i * 2, isVial = i % 3 === 0 ? 1 : 0
      this.phMeta[m] = 1; this.phMeta[m + 1] = isVial
      this.ph[o] = -i * 0.032; this.ph[o + 1] = 0.019 + Math.random() * 0.014
      this.ph[o + 2] = sx + (Math.random() - 0.5) * 40; this.ph[o + 3] = sy
      this.ph[o + 4] = isVial ? (sx + vx) * 0.5 : sx + (Math.random() - 0.5) * 260
      this.ph[o + 5] = isVial ? sy - 72 - Math.random() * 48 : (sy + hY) * 0.5
      this.ph[o + 6] = isVial ? vx : hLeft + hWidth * (0.12 + Math.random() * 0.76)
      this.ph[o + 7] = isVial ? vy : hY
    }
    this.conduitDirty = true
    this.wake()
  }

  wake(): void {
    if (this.disposed) return
    this.idleFrames = 0; this.sleeping = false
    if (!this.rafId && typeof requestAnimationFrame === 'function' && (typeof document === 'undefined' || !document.hidden)) {
      this.lastStepTs = 0
      this.rafId = requestAnimationFrame(this.boundStep)
    }
  }

  stepPhysicsOnly(dtScale = 1): number {
    const dt = Number.isFinite(dtScale) ? Math.max(0.25, Math.min(2.5, dtScale)) : 1
    this.eTarget = clamp01(this.eTarget); this.vTarget = clamp01(this.vTarget)
    this.eFill = finiteOr(this.eFill, this.eTarget); this.vFill = finiteOr(this.vFill, this.vTarget)
    this.eVel = finiteOr(this.eVel); this.eSlosh = finiteOr(this.eSlosh); this.eSloshVel = finiteOr(this.eSloshVel)
    this.vVel = finiteOr(this.vVel); this.vSlosh = finiteOr(this.vSlosh); this.vSloshVel = finiteOr(this.vSloshVel)

    const stiff = this.dragging ? 0.36 : 0.16, damp = this.dragging ? 0.62 : 0.76
    this.eVel = (this.eVel + (this.eTarget - this.eFill) * stiff * dt) * Math.pow(damp, dt)
    this.eFill += this.eVel * dt
    this.eSloshVel = (this.eSloshVel - this.eSlosh * 0.16 * dt) * Math.pow(0.87, dt)
    this.eSlosh += this.eSloshVel * dt

    this.vVel = (this.vVel + (this.vTarget - this.vFill) * 0.18 * dt) * Math.pow(0.78, dt)
    this.vFill += this.vVel * dt
    this.vSloshVel = (this.vSloshVel - this.vSlosh * 0.16 * dt) * Math.pow(0.88, dt)
    this.vSlosh += this.vSloshVel * dt

    this.horizonEnergy += (this.horizonTarget - this.horizonEnergy) * Math.min(1, 0.1 * dt)
    if (Math.abs(this.horizonEnergy - this.horizonTarget) < 0.004) this.horizonEnergy = this.horizonTarget

    const speed = (1 + this._tierIdx * 0.42 + this.horizonEnergy * 1.1 + Math.min(3, (Math.abs(this.eVel) + Math.abs(this.vVel)) * 30)) * dt
    this.phase += 0.044 * speed

    for (let i = 0; i < this.BUBBLES; i++) {
      const o = i * 4
      if ((this.hB[o] += this.hB[o + 3] * speed) > 0.98) { this.hB[o] = 0.02; this.hB[o + 1] = 0.14 + Math.random() * 0.72 }
    }
    const ionSpd = (0.8 + this.vFill * 0.6) * dt
    for (let i = 0; i < this.IONS; i++) {
      const o = i * 4
      if ((this.vI[o + 1] -= this.vI[o + 3] * ionSpd) < 0) { this.vI[o + 1] = 1; this.vI[o] = 0.12 + Math.random() * 0.76 }
    }

    return Math.abs(this.eTarget - this.eFill) + Math.abs(this.eVel) + Math.abs(this.eSlosh) + Math.abs(this.eSloshVel) +
      Math.abs(this.vTarget - this.vFill) + Math.abs(this.vVel) + Math.abs(this.vSlosh) + Math.abs(this.vSloshVel) + this.horizonEnergy
  }

  private getSlot(key: string): CanvasSlot | null {
    const s = this.slots.get(key)
    return s && s.visible && s.ctx && s.w > 0 && s.h > 0 ? s : null
  }

  private renderVisible(ePal: EffortFluidPalette, vPal: VialFluidPalette, eSlosh: number, vSlosh: number, hE: number): void {
    const hj = this.getSlot('heroJar'); if (hj) { this.drawHorizontal(hj, this.eFill, eSlosh, ePal, false); this.callbacks.onCausticUpdate?.(ePal.glow, this.eFill) }
    const mj = this.getSlot('miniJar'); if (mj) this.drawHorizontal(mj, this.eFill, eSlosh, ePal, true)
    const hv = this.getSlot('heroVTube'); if (hv) this.drawVerticalTube(hv, this.vFill, vSlosh, vPal, false)
    const mv = this.getSlot('miniVTube'); if (mv) this.drawVerticalTube(mv, this.vFill, vSlosh, vPal, true)
    const hn = this.getSlot('heroNeb'); if (hn) this.drawNebula(hn, this.eFill)
    const mn = this.getSlot('miniNeb'); if (mn) this.drawNebula(mn, this.eFill)
    const hz = this.getSlot('horizon'); if (hz) this.drawHorizon(hz, hE, ePal)
  }

  private step(): void {
    if (this.disposed) return
    const t0 = performance.now()
    if (this._lowPower && this.lastDrawTs > 0 && t0 - this.lastDrawTs < 48) {
      this.rafId = requestAnimationFrame(this.boundStep)
      return
    }
    this.lastDrawTs = t0
    const dtScale = this.lastStepTs > 0 ? (t0 - this.lastStepTs) / 16.6667 : 1
    this.lastStepTs = t0
    const baseEnergy = this.stepPhysicsOnly(dtScale)
    const ePal = sampleEffortPalette(this.eFill), vPal = sampleVialPalette(this.vFill)
    this.renderVisible(ePal, vPal, this.eSlosh, this.vSlosh, this.horizonEnergy)

    let photonsAlive = 0
    if (this.conduitDirty) {
      const c = this.getSlot('conduit')
      if (c) photonsAlive = this.drawConduit(c, ePal, dtScale)
      else this.conduitDirty = false
      if (!this.conduitDirty) {
        const slot = this.slots.get('conduit')
        if (slot) { slot.visible = false; slot.canvas.style.display = 'none'; this.releaseCanvasSlot(slot) }
      }
    }
    this.lastFrameMs = this.lastFrameMs * 0.85 + (performance.now() - t0) * 0.15
    this.frameCount++

    const sleepEnabled = this.autoSleep || this._lowPower
    const sleepLimit = this._lowPower ? 6 : 22
    if (sleepEnabled && !this.dragging && baseEnergy + photonsAlive < 0.0014) {
      if (++this.idleFrames > sleepLimit) {
        this.eFill = this.eTarget; this.vFill = this.vTarget
        this.eVel = this.eSlosh = this.eSloshVel = this.vVel = this.vSlosh = this.vSloshVel = 0
        this.renderVisible(sampleEffortPalette(this.eFill), sampleVialPalette(this.vFill), 0, 0, 0)
        this.sleeping = true; this.rafId = 0; this.lastDrawTs = 0
        this.callbacks.onPerfUpdate?.(true, this.lastFrameMs)
        return
      }
    } else this.idleFrames = 0

    if (this.frameCount % 15 === 0) this.callbacks.onPerfUpdate?.(false, this.lastFrameMs)
    this.rafId = requestAnimationFrame(this.boundStep)
  }

  private drawHorizontal(slot: CanvasSlot, fill: number, slosh: number, pal: EffortFluidPalette, isMini: boolean): void {
    const ctx = slot.ctx!, { w, h } = slot
    ctx.clearRect(0, 0, w, h)
    const edgeX = Math.max(6, Math.min(w - 2, w * fill))
    if (this._lowPower) {
      ctx.fillStyle = cachedGrad(slot, `h:${h}:${pal.mid}`, 0, 0, 0, h, [[0, pal.top], [0.45, pal.mid], [1, pal.bot]])
      ctx.fillRect(0, 0, edgeX, h)
      ctx.fillStyle = 'rgba(255,255,255,0.75)'
      ctx.fillRect(Math.max(0, edgeX - 1.5), 0, 1.5, h)
      return
    }
    const amp = (isMini ? 2.1 : 4.8) + this._tierIdx * (isMini ? 0.6 : 1.4) + Math.min(isMini ? 5 : 13, Math.abs(slosh) * (isMini ? 10 : 25))
    const tilt = slosh * (isMini ? 10 : 26), stepY = isMini ? 3 : 4

    ctx.beginPath(); ctx.moveTo(0, 0)
    for (let y = 0; y <= h; y += stepY) ctx.lineTo(edgeX + 3 - (y / h - 0.5) * tilt * 0.8 + Math.sin(y * (isMini ? 0.16 : 0.085) - this.phase * 1.15) * (amp * 0.72), y)
    ctx.lineTo(0, h); ctx.closePath(); ctx.fillStyle = pal.back; ctx.fill()

    ctx.beginPath(); ctx.moveTo(0, 0)
    let pts = 0
    for (let y = 0; y <= h; y += stepY) {
      const x = edgeX + (y / h - 0.5) * tilt + Math.sin(y * (isMini ? 0.15 : 0.078) + this.phase) * amp
      if (pts < 256) this.wavePts[pts++] = x
      ctx.lineTo(x, y)
    }
    ctx.lineTo(0, h); ctx.closePath()
    ctx.fillStyle = cachedGrad(slot, `h:${h}:${pal.mid}`, 0, 0, 0, h, [[0, pal.top], [0.45, pal.mid], [1, pal.bot]])
    ctx.fill()

    ctx.beginPath()
    for (let i = 0; i < pts; i++) { if (i === 0) ctx.moveTo(this.wavePts[0], 0); else ctx.lineTo(this.wavePts[i], i * stepY) }
    ctx.strokeStyle = 'rgba(255,255,255,0.82)'; ctx.lineWidth = isMini ? 1.3 : 2.1; ctx.stroke()

    const count = isMini ? 6 : 8 + this._tierIdx * 4, maxBx = Math.max(8, edgeX - (isMini ? 5 : 12))
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const o = i * 4, r = isMini ? this.hB[o + 2] * 0.55 : this.hB[o + 2]
      const cx = this.hB[o] * maxBx, cy = this.hB[o + 1] * h
      ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, Math.PI * 2)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.48)'; ctx.fill()
  }

  private drawVerticalTube(slot: CanvasSlot, fill: number, slosh: number, pal: VialFluidPalette, isMini: boolean): void {
    const ctx = slot.ctx!, { w, h } = slot
    ctx.clearRect(0, 0, w, h)
    if (fill <= 0.004) {
      ctx.beginPath(); ctx.moveTo(0, h - 1); ctx.lineTo(w, h - 1)
      ctx.strokeStyle = pal.back; ctx.lineWidth = 1.5; ctx.stroke()
      return
    }
    const surfaceY = Math.max(4, Math.min(h - 3, h * (1 - fill)))
    if (this._lowPower) {
      ctx.fillStyle = cachedGrad(slot, `v:${Math.round(surfaceY)}:${h}:${pal.mid}`, 0, surfaceY, 0, h, [[0, pal.top], [0.32, pal.mid], [1, pal.bot]])
      ctx.fillRect(0, surfaceY, w, h - surfaceY)
      ctx.fillStyle = pal.meniscus
      ctx.fillRect(0, surfaceY, w, isMini ? 1.5 : 2.5)
      return
    }
    const amp = (isMini ? 1.2 : 2.6) + Math.min(isMini ? 3 : 8, Math.abs(slosh) * (isMini ? 6 : 16))
    const tilt = slosh * (isMini ? 4 : 10), stepX = isMini ? 2 : 3

    ctx.beginPath(); ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += stepX) ctx.lineTo(x, surfaceY - 1.5 - (x / w - 0.5) * tilt + Math.sin(x * (isMini ? 0.25 : 0.12) - this.phase * 1.1) * (amp * 0.7))
    ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = pal.back; ctx.fill()

    ctx.beginPath(); ctx.moveTo(0, h)
    for (let x = 0; x <= w; x += stepX) ctx.lineTo(x, surfaceY + (x / w - 0.5) * tilt + Math.sin(x * (isMini ? 0.28 : 0.13) + this.phase) * amp)
    ctx.lineTo(w, h); ctx.closePath()
    ctx.fillStyle = cachedGrad(slot, `v:${Math.round(surfaceY)}:${h}:${pal.mid}`, 0, surfaceY, 0, h, [[0, pal.top], [0.32, pal.mid], [1, pal.bot]])
    ctx.fill()

    ctx.beginPath()
    if (!isMini) { ctx.ellipse(w * 0.5, surfaceY + 1, w * 0.44, 3.2, tilt * 0.015, 0, Math.PI * 2); ctx.fillStyle = 'rgba(224,242,254,0.78)'; ctx.fill() }
    else { ctx.moveTo(0, surfaceY); ctx.lineTo(w, surfaceY); ctx.strokeStyle = pal.meniscus; ctx.lineWidth = 1.4; ctx.stroke() }

    const count = isMini ? 5 : this.IONS, spanY = Math.max(4, h - surfaceY - 8)
    ctx.fillStyle = '#e0f2fe'
    for (let b = 0; b < 4; b++) {
      ctx.beginPath(); let any = false
      for (let i = 0; i < count; i++) {
        if (((Math.abs(Math.sin(this.phase * 0.8 + i)) * 3.99) | 0) !== b) continue
        const o = i * 4, px = this.vI[o] * w, py = surfaceY + 5 + this.vI[o + 1] * spanY, r = isMini ? 0.75 : this.vI[o + 2]
        ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, Math.PI * 2); any = true
      }
      if (any) { ctx.globalAlpha = ALPHA_BUCKETS[b]; ctx.fill() }
    }
    ctx.globalAlpha = 1
  }

  private drawNebula(slot: CanvasSlot, fill: number): void {
    const ctx = slot.ctx!, { w, h } = slot
    ctx.clearRect(0, 0, w, h)
    const activeW = Math.max(1, w * fill)
    ctx.fillStyle = cachedGrad(slot, `n:${Math.round(activeW)}`, 0, 0, activeW, 0, [[0, 'rgba(99,102,241,0.35)'], [0.65, 'rgba(139,92,246,0.85)'], [1, 'rgba(216,180,254,0.95)']])
    ctx.fillRect(0, 0, activeW, h)
    if (this._lowPower) return
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? '#ffffff' : '#c4b5fd'
      for (let b = 0; b < 4; b++) {
        ctx.beginPath(); let any = false
        for (let i = 0; i < this.STARS; i++) {
          const o = i * 4, x = this.st[o] * w
          if ((x <= activeW + 6) !== (pass === 0)) continue
          if (((Math.abs(Math.sin(this.phase * 0.9 + this.st[o + 3])) * 3.99) | 0) !== b) continue
          const y = this.st[o + 1] * h, r = this.st[o + 2]
          ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); any = true
        }
        if (any) { ctx.globalAlpha = pass === 0 ? ALPHA_BUCKETS[b] : ALPHA_BUCKETS[b] * 0.3; ctx.fill() }
      }
    }
    ctx.globalAlpha = 1
  }

  private drawHorizon(slot: CanvasSlot, energy: number, ePal: EffortFluidPalette): void {
    const ctx = slot.ctx!, { w, h } = slot, midY = h * 0.5
    if (this._lowPower || energy < 0.015) {
      const sKey = `${w}:${h}:${this._lowPower && energy >= 0.015 ? ePal.mid : ePal.back}`
      if (this.horizonStaticKey === sKey) return
      this.horizonStaticKey = sKey
      ctx.clearRect(0, 0, w, h)
      ctx.strokeStyle = cachedGrad(slot, `hz:${sKey}`, 0, 0, w, 0, [[0, 'transparent'], [0.5, this._lowPower && energy >= 0.015 ? ePal.mid : ePal.back], [1, 'transparent']])
      ctx.lineWidth = this._lowPower && energy >= 0.015 ? 2 : 1; ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(w, midY); ctx.stroke()
      return
    }
    this.horizonStaticKey = ''; ctx.clearRect(0, 0, w, h)
    const freqBoost = 1 + this._tierIdx * 0.55, colors = [ePal.mid, '#38bdf8', 'rgba(255,255,255,0.88)']
    for (let wi = 0; wi < 3; wi++) {
      const [amp0, freq0, spd, lw] = HORIZON_CFG[wi]
      const amp = amp0 * energy, freq = freq0 * freqBoost, ph = this.phase * spd
      ctx.beginPath()
      for (let x = 0; x <= w; x += 4) {
        const y = midY + Math.sin(x * freq + ph) * amp * Math.sin((x / w) * Math.PI)
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = colors[wi]; ctx.lineWidth = lw; ctx.stroke()
    }
  }

  private drawConduit(slot: CanvasSlot, ePal: EffortFluidPalette, dtScale: number): number {
    const ctx = slot.ctx!, { w, h } = slot
    ctx.clearRect(0, 0, w, h)
    let alive = 0
    for (let i = 0; i < this.PHOTONS; i++) {
      const m = i * 2
      if (!this.phMeta[m]) continue
      const o = i * 8, t = (this.ph[o] += this.ph[o + 1] * dtScale)
      if (t < 0) { alive++; continue }
      if (t >= 1) { this.phMeta[m] = 0; if (this.phMeta[m + 1]) this.vSloshVel += 0.07; continue }
      alive++
      const inv = 1 - t, isVial = this.phMeta[m + 1] === 1
      const x = inv * inv * this.ph[o + 2] + 2 * inv * t * this.ph[o + 4] + t * t * this.ph[o + 6]
      const y = inv * inv * this.ph[o + 3] + 2 * inv * t * this.ph[o + 5] + t * t * this.ph[o + 7]
      const alpha = Math.sin(t * Math.PI), r = (isVial ? 2.8 : 2.2) + alpha * 1.6
      ctx.globalAlpha = alpha
      ctx.fillStyle = isVial ? '#7dd3fc' : ePal.top
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill()
    }
    ctx.globalAlpha = 1
    if (alive === 0) this.conduitDirty = false
    return alive
  }

  dispose(): void {
    this.disposed = true
    if (this.rafId && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(this.rafId); this.rafId = 0 }
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility)
    for (const slot of this.slots.values()) this.releaseCanvasSlot(slot)
    this.callbacks = {}; this.slots.clear()
  }
}
