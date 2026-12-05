export interface GlassAudioSynth {
  play(tierIdx: number, kind?: 'detent' | 'snap'): void
  playGear(kind?: 'detent' | 'micro', velocity?: number): void
  setEnabled(enabled: boolean): void
  dispose(): void
}

const TIER_FREQS = [420, 560, 720, 940] as const

export function createGlassAudioSynth(initialEnabled: boolean): GlassAudioSynth {
  let enabled = initialEnabled, ctx: AudioContext | null = null, noiseBuf: AudioBuffer | null = null

  function ensure(): AudioContext | null {
    if (!enabled || typeof window === 'undefined') return null
    if (!ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      ctx = new Ctor()
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    if (!noiseBuf) {
      const len = Math.max(64, Math.floor(ctx.sampleRate * 0.018))
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = noiseBuf.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25))
    }
    return ctx
  }

  function tone(audio: AudioContext, type: OscillatorType, f0: number, f1: number, fDur: number, gain0: number, gDur: number) {
    const now = audio.currentTime, osc = audio.createOscillator(), g = audio.createGain()
    osc.type = type; osc.frequency.setValueAtTime(f0, now); osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + fDur)
    g.gain.setValueAtTime(gain0, now); g.gain.exponentialRampToValueAtTime(0.0001, now + gDur)
    osc.connect(g); g.connect(audio.destination); osc.start(now); osc.stop(now + gDur + 0.005)
  }

  return {
    setEnabled(next) { enabled = next },
    play(tierIdx, kind = 'detent') {
      try {
        const audio = ensure(); if (!audio) return
        const base = TIER_FREQS[Number.isFinite(tierIdx) ? Math.max(0, Math.min(3, Math.round(tierIdx))) : 1]
        if (kind === 'detent') tone(audio, 'sine', base * 0.78, base * 1.25, 0.045, 0.065, 0.06)
        else tone(audio, 'triangle', base, base * 0.62, 0.048, 0.06, 0.055)
      } catch { /* autoplay/headless */ }
    },
    playGear(kind = 'detent', velocity = 1) {
      try {
        const audio = ensure(); if (!audio || !noiseBuf) return
        const now = audio.currentTime, v = Number.isFinite(velocity) ? Math.max(0.6, Math.min(1.6, Math.abs(velocity))) : 1
        const src = audio.createBufferSource(), bp = audio.createBiquadFilter(), ng = audio.createGain()
        src.buffer = noiseBuf; bp.type = 'bandpass'
        bp.frequency.setValueAtTime(kind === 'detent' ? 3100 * (0.9 + v * 0.14) : 4600, now)
        bp.Q.setValueAtTime(kind === 'detent' ? 5.2 : 8.5, now)
        ng.gain.setValueAtTime(kind === 'detent' ? 0.22 * v : 0.08, now)
        ng.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'detent' ? 0.017 : 0.009))
        src.connect(bp); bp.connect(ng); ng.connect(audio.destination); src.start(now)
        if (kind === 'detent') tone(audio, 'triangle', 195 * (0.94 + v * 0.08), 68, 0.028, 0.11 * v, 0.032)
      } catch { /* headless */ }
    },
    dispose() { noiseBuf = null; if (ctx) { void ctx.close().catch(() => {}); ctx = null } },
  }
}
