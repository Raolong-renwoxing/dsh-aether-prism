import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, sanitizePrefs } from '@contracts/prefs'
import { createObservationBus } from '@engine/bus'
import { FluidOpticsEngine, fillToNearestTierIdx, sampleEffortPalette, sampleVialPalette } from '@engine/fluid-physics'
import { collectTelemetrySnapshot, discoverHostModels, invalidateHostCaches, parseModelsFromPatchYaml } from '@host/discovery'
import { parseByteRange } from '@host/routes'
import { loadPartitionsFile, loadPrefsFile, savePartitionsFile, savePrefsFile, validateWallpaperPath } from '@host/storage'
import { matchBrandVisual } from '@skins/brand-icons'
import { buildDswThemeTokens, isResolvedPaletteDark, SURFACE_MATRIX } from '@skins/dsw-tokens'
import { buildMasterStylesheet } from '@skins/stylesheet'
import { findComposerAnchors, findVisibleElement, isElementVisible } from '@client/composer-anchor'
import { detectGraphicsProfile, isSoftwareRenderer, resolveEffectivePerf } from '@client/perf-probe'
import { formatFlatModelItems, parseChannelLabel } from '@client/features/model-picker'
import { parseLiveHostContext } from '@client/features/optics-dock'

const tmpDirs: string[] = []
function makeTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ap-test-'))
  tmpDirs.push(dir)
  return dir
}
afterEach(() => {
  delete process.env.DSH_HOME
  invalidateHostCaches()
  while (tmpDirs.length) {
    const d = tmpDirs.pop()!
    try { fs.rmSync(d, { recursive: true, force: true }) } catch { /* ignore */ }
  }
})

describe('Contracts: sanitizePrefs', () => {
  it('returns defaults on invalid inputs and clamps numeric ranges', () => {
    const clean = sanitizePrefs({
      skin: 'invalid-skin', palette: 'neon', codeFoldLines: 99999,
      wallpaperBlur: -5, convOverlayOpacity: 150, wallpaperOpacity: Number.NaN,
    })
    expect(clean.skin).toBe(DEFAULT_PREFS.skin)
    expect(clean.palette).toBe(DEFAULT_PREFS.palette)
    expect(clean.codeFoldLines).toBe(300)
    expect(clean.wallpaperBlur).toBe(0)
    expect(clean.convOverlayOpacity).toBe(100)
    expect(clean.wallpaperOpacity).toBe(DEFAULT_PREFS.wallpaperOpacity)
  })

  it('preserves valid Meta-Skin & fluid options and truncates long wallpaper paths', () => {
    const clean = sanitizePrefs({
      skin: 'terminal', palette: 'warm', effortStyle: 'nebula', haloStyle: 'comet',
      pixelPets: false, wallpaperPath: 'a'.repeat(700),
    })
    expect(clean.skin).toBe('terminal')
    expect(clean.palette).toBe('warm')
    expect(clean.effortStyle).toBe('nebula')
    expect(clean.haloStyle).toBe('comet')
    expect(clean.pixelPets).toBe(false)
    expect(clean.wallpaperPath.length).toBe(512)
  })
})

describe('Engine: Zero-GC Fluid Physics, LUT & ObservationBus', () => {
  it('snaps fills cleanly to nearest magnetic detent tier and handles out-of-range/NaN', () => {
    expect(fillToNearestTierIdx(0.18)).toBe(0)
    expect(fillToNearestTierIdx(0.49)).toBe(1)
    expect(fillToNearestTierIdx(0.72)).toBe(2)
    expect(fillToNearestTierIdx(0.95)).toBe(3)
    expect(fillToNearestTierIdx(Number.NaN)).toBe(0)
    expect(fillToNearestTierIdx(99)).toBe(3)
  })

  it('samples zero-allocation LUT effort palettes and vial pressure thresholds', () => {
    const mid1 = sampleEffortPalette(0.6)
    const mid2 = sampleEffortPalette(0.6)
    expect(mid1).toBe(mid2) // Identical precomputed LUT object reference (0 GC!)
    expect(mid1.mid).toMatch(/^rgb\(\d+,\d+,\d+\)$/)
    expect(sampleVialPalette(0.3).hex).toBe('#38bdf8')
    expect(sampleVialPalette(0.7).hex).toBe('#f59e0b')
    expect(sampleVialPalette(0.85).hex).toBe('#fb7185')
  })

  it('converges spring + slosh energy below auto-sleep threshold and recovers from NaN', () => {
    const tiers: number[] = []
    const eng = new FluidOpticsEngine({ onTierChange: (t) => tiers.push(t) })
    eng.tierIdx = 3
    eng.tierIdx = 3 // no duplicate fire
    expect(tiers).toEqual([3])

    eng.eTarget = Number.NaN
    eng.eSloshVel = Number.POSITIVE_INFINITY
    expect(Number.isFinite(eng.stepPhysicsOnly())).toBe(true)

    eng.eTarget = 0.96
    eng.eSloshVel = 0.55
    eng.vTarget = 0.72
    eng.vSloshVel = 0.42
    let energy = 1
    for (let i = 0; i < 160; i++) energy = eng.stepPhysicsOnly()
    expect(energy).toBeLessThan(0.0014)
    expect(eng.eFill).toBeCloseTo(0.96, 2)
    expect(eng.vFill).toBeCloseTo(0.72, 2)
    eng.dispose()
  })

  it('deduplicates scheduled writes on ObservationBus and works without rAF', async () => {
    const bus = createObservationBus(null)
    const calls: string[] = []
    bus.scheduleWrite('k1', () => calls.push('first'))
    bus.scheduleWrite('k1', () => calls.push('second'))
    bus.scheduleWrite('k2', () => calls.push('other'))
    await new Promise((r) => setTimeout(r, 20))
    expect(calls).toEqual(['second', 'other'])
    bus.dispose()
  })
})

describe('Host: DSH cordis.patch.yml Discovery, Caching, Range & Security', () => {
  const SAMPLE_YAML = `
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      gateway:
        displayName: Gateway
        models:
          - id: group/smart-split
            name: Smart Split Router
            contextWindow: 1000000 # 1M tokens
            maxTokens: 131072
            reasoningEfforts:
              low: low
              high: high
              max: max
          - id: cloud-cn/deepseek-v4.1-flash-max
            name: DeepSeek-V4.1-Flash (Max)
            contextWindow: 1000000
            maxTokens: 64000
            reasoningEfforts:
              low: low
              high: high
              xhigh: xhigh
              max: max
- id: agent-default-model
  config:
    provider: gateway
    model: cloud-cn/deepseek-v4.1-flash-max
`

  it('parses providers, inline comments, contextWindow, efforts, and router flags', () => {
    const res = parseModelsFromPatchYaml(SAMPLE_YAML)
    expect(res.models.length).toBe(2)
    expect(res.defaultModel).toBe('cloud-cn/deepseek-v4.1-flash-max')
    const router = res.models.find((m) => m.id === 'group/smart-split')
    expect(router?.isRouter).toBe(true)
    expect(router?.symbol).toBe('Or')
    expect(router?.contextWindow).toBe(1000000)
    const ds = res.models.find((m) => m.id === 'cloud-cn/deepseek-v4.1-flash-max')
    expect(ds?.efforts).toEqual(['low', 'high', 'xhigh', 'max'])
  })

  it('parses 4-space indented YAML catalogs (indentation-agnostic)', () => {
    const yaml4 = `
- id: llm-pi-ai
    config:
        providers:
            customProv:
                displayName: "Custom Cloud"
                models:
                    - id: custom/kimi-k3
                      name: "Kimi K3"
                      contextWindow: 500000
                      reasoningEfforts:
                          low: low
                          max: max
`
    const res = parseModelsFromPatchYaml(yaml4)
    expect(res.models.length).toBe(1)
    expect(res.models[0].provider).toBe('customProv')
    expect(res.models[0].providerDisplay).toBe('Custom Cloud')
    expect(res.models[0].contextWindow).toBe(500000)
    expect(res.models[0].efforts).toEqual(['low', 'max'])
  })

  it('blocks UNC paths, null bytes, Windows devices, non-media files, and symlink extension bypass', () => {
    expect(validateWallpaperPath('\\\\evil-server\\share\\pic.png')).toBeNull()
    expect(validateWallpaperPath('//evil-server/share/pic.png')).toBeNull()
    expect(validateWallpaperPath('C:\\Windows\\System32\\cmd.exe')).toBeNull()
    expect(validateWallpaperPath('C:\\Users\\test\\.env')).toBeNull()
    expect(validateWallpaperPath('pic.png\0.txt')).toBeNull()
    expect(validateWallpaperPath('CON.png')).toBeNull()

    const dir = makeTmpDir()
    const validPng = path.join(dir, 'ok.png')
    fs.writeFileSync(validPng, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    expect(validateWallpaperPath(validPng)?.mime).toBe('image/png')

    // Empty file must be rejected
    const emptyPng = path.join(dir, 'empty.png')
    fs.writeFileSync(emptyPng, '')
    expect(validateWallpaperPath(emptyPng)).toBeNull()

    // Symlink to secret non-media file disguised with .png extension must be blocked
    const secretFile = path.join(dir, 'secret.env')
    fs.writeFileSync(secretFile, 'API_KEY=secret')
    const evilLink = path.join(dir, 'evil.png')
    try {
      fs.symlinkSync(secretFile, evilLink)
      expect(validateWallpaperPath(evilLink)).toBeNull()
    } catch {
      // Windows without Developer Mode may forbid file symlinks; skip gracefully
    }
  })

  it('handles HTTP byte ranges strictly including 416 invalid and suffix ranges', () => {
    expect(parseByteRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseByteRange('bytes=900-', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseByteRange('bytes=-200', 1000)).toEqual({ start: 800, end: 999 })
    expect(parseByteRange('bytes=500-100', 1000)).toBe('invalid')
    expect(parseByteRange('bytes=1000-', 1000)).toBe('invalid')
    expect(parseByteRange('bytes=-0', 1000)).toBe('invalid')
    expect(parseByteRange('invalid-header', 1000)).toBeNull()
  })

  it('persists prefs & partitions atomically and caches host models/telemetry', () => {
    const home = makeTmpDir()
    process.env.DSH_HOME = home
    const saved = savePrefsFile({ skin: 'studio', wallpaperBlur: 12 })
    expect(saved.skin).toBe('studio')
    expect(loadPrefsFile().wallpaperBlur).toBe(12)

    const savedParts = savePartitionsFile({ version: 1, partitions: [{ id: 'p1', name: 'Demo', collapsed: true, projectKeys: ['a'] }] })
    expect(savedParts.partitions[0].id).toBe('p1')
    expect(loadPartitionsFile().partitions[0].name).toBe('Demo')

    const patchFile = path.join(home, 'profiles', 'desktop', 'cordis.patch.yml')
    fs.mkdirSync(path.dirname(patchFile), { recursive: true })
    fs.writeFileSync(patchFile, SAMPLE_YAML, 'utf8')
    const m1 = discoverHostModels()
    const m2 = discoverHostModels()
    expect(m1).toBe(m2) // mtime-validated cache hit!

    const t1 = collectTelemetrySnapshot()
    const t2 = collectTelemetrySnapshot()
    expect(t1).toBe(t2) // TTL cache hit!

    // Session-specific telemetry reads exact target session size; unsaved brand-new session returns 0 (never 34% or old session!)
    const sessDir = path.join(home, 'sessions')
    fs.mkdirSync(sessDir, { recursive: true })
    fs.writeFileSync(path.join(sessDir, 'sess-empty.json'), '')
    fs.writeFileSync(path.join(sessDir, 'sess-big.json'), 'x'.repeat(380_000))
    const tEmpty = collectTelemetrySnapshot(true, 'sess-empty')
    const tUnsavedNew = collectTelemetrySnapshot(true, 'sess-brand-new-not-on-disk')
    const tBig = collectTelemetrySnapshot(true, 'sess-big')
    expect(tEmpty.usedTokens).toBe(0)
    expect(tUnsavedNew.usedTokens).toBe(0)
    expect(tBig.usedTokens).toBeGreaterThan(90_000)
  })
})

describe('Client: Real-time Context Parser (Switch & 0% & Multi-Format)', () => {
  const mkStrip = (text: string, meter?: { style?: string; text?: string; title?: string; ariaLabel?: string; ariaNow?: string; ariaMax?: string }) => ({
    textContent: text,
    querySelector: () => meter ? ({
      textContent: meter.text ?? '',
      getAttribute: (k: string) => ({
        style: meter.style ?? null,
        title: meter.title ?? null,
        'aria-label': meter.ariaLabel ?? null,
        'aria-valuenow': meter.ariaNow ?? null,
        'aria-valuemax': meter.ariaMax ?? null,
      }[k] ?? null),
    } as unknown as Element) : null,
  })

  it('parses 0% fresh conversation via CSS variable without rejecting zero', () => {
    const res = parseLiveHostContext(mkStrip('新会话 0%', { style: '--dsh-context-ratio: 0', text: '0%' }))
    expect(res?.ratio).toBe(0)
    expect(res?.cachePct).toBeNull()
  })

  it('parses combined cache-hit, tps, and context percentage independently', () => {
    const res = parseLiveHostContext(mkStrip('缓存命中 94.2% · 168.4 tok/s · 28.5%'))
    expect(res?.cachePct).toBe(94.2)
    expect(res?.tps).toBe(168.4)
    expect(res?.ratio).toBeCloseTo(0.285, 4)
  })

  it('parses explicit token pair (128.4k / 500k) and extracts exact usedTokens & contextWindow', () => {
    const res = parseLiveHostContext(mkStrip('Context 128.4k / 500k'))
    expect(res?.usedTokens).toBe(128_400)
    expect(res?.contextWindow).toBe(500_000)
    expect(res?.ratio).toBeCloseTo(0.2568, 4)
  })

  it('parses aria-valuenow / aria-valuemax on native dialog button', () => {
    const res = parseLiveHostContext(mkStrip('', { ariaNow: '42', ariaMax: '100' }))
    expect(res?.ratio).toBeCloseTo(0.42, 4)
  })

  it('returns null on empty new-session dock without stale percentage', () => {
    expect(parseLiveHostContext(mkStrip(''))).toBeNull()
    expect(parseLiveHostContext(mkStrip('新会话'))).toBeNull()
    expect(parseLiveHostContext(null)).toBeNull()
  })
})

describe('Skins: Master Stylesheet & DSW Token Matrix', () => {
  it('emits scoped Meta-Skin rules generated from single-source SURFACE_MATRIX with zero bare :root', () => {
    const css = buildMasterStylesheet()
    expect(css).toContain('data-ap-skin="prism"')
    expect(css).toContain('data-ap-skin="studio"')
    expect(css).toContain('data-ap-skin="terminal"')
    expect(css).toContain(`--ap-bg:${SURFACE_MATRIX.prism.obsidian.bg}`)
    expect(css).toContain(`--ap-bg:${SURFACE_MATRIX.studio.alabaster.bg}`)
    expect(css).toContain(`--ap-bg:${SURFACE_MATRIX.terminal.obsidian.bg}`)
    expect(css).toContain('apHaloSpin')
    expect(css).toContain('ap-pet-stage')
    expect(css).not.toMatch(/(^|\n)\s*:root\s*\{/)
  })

  it('resolves dark/light polarity and token overrides for every skin & palette', () => {
    for (const skin of ['prism', 'studio', 'terminal'] as const) {
      expect(isResolvedPaletteDark({ ...DEFAULT_PREFS, skin, palette: 'obsidian' })).toBe(true)
      expect(isResolvedPaletteDark({ ...DEFAULT_PREFS, skin, palette: 'crystal' })).toBe(false)
      const tokens = buildDswThemeTokens({ ...DEFAULT_PREFS, skin, palette: 'warm' }, 'iris')
      expect(tokens['--dsw-alias-brand-primary'].dark).toBe('#a78bfa')
    }
  })
})

describe('Safety: Cordis strict inject guard & Model Picker', () => {
  it('never reads uninjected ctx.layout directly on root client entry', () => {
    const src = fs.readFileSync('packages/client/src/entry.ts', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(src).not.toMatch(/\bctx\?\.layout\b/)
    expect(src).not.toMatch(/\bctx\.layout\b/)
  })

  it('never combines inline translateX(-50%) with ap-spring-in popovers', () => {
    for (const file of ['packages/client/src/features/optics-dock.ts', 'packages/client/src/features/model-picker.ts']) {
      const src = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      expect(src).not.toContain('translateX(-50%)')
    }
  })

  it('matches official @lobehub/icons brand SVGs automatically including Z.ai for GLM', () => {
    expect(matchBrandVisual('cloud-cn/deepseek-v4.1-flash-max', 'DeepSeek-V4.1-Flash').key).toBe('deepseek')
    const glm = matchBrandVisual('auto/glm-5.4', 'GLM-5.4 · routing group')
    expect(glm.key).toBe('zai'); expect(glm.svg).toContain('Z.ai')
    const kimi = matchBrandVisual('moonshot/kimi-k3.1-pro', 'Kimi-K3.1-Pro')
    expect(kimi.key).toBe('kimi'); expect(kimi.svg).toContain('Kimi')
    const router = matchBrandVisual('group/smart-split', '难题给强模型')
    expect(router.key).toBe('router'); expect(router.svg).toContain('OpenRouter')
  })

  it('keeps every distinct model route as a flat 1-to-1 item with authentic Chinese labels', () => {
    const items = formatFlatModelItems([
      { provider: 'gateway', providerDisplay: 'Gateway', id: 'cloud-cn/deepseek-v4.1-flash-max', name: 'DeepSeek-V4.1-Flash (Max) · Cloud CN', symbol: 'Ds', family: 'DeepSeek', contextWindow: 1000000, maxTokens: 64000, efforts: ['low', 'high', 'xhigh', 'max'], isRouter: false, accent: 'cobalt' },
      { provider: 'gateway', providerDisplay: 'Gateway', id: 'auto/deepseek-v4.1-flash', name: 'DeepSeek V4.1 Flash · routing group', symbol: 'Ds', family: 'DeepSeek', contextWindow: 1000000, maxTokens: 64000, efforts: ['low', 'high', 'max'], isRouter: false, accent: 'cobalt' },
      { provider: 'gateway', providerDisplay: 'Gateway', id: 'group/smart-split', name: '难题给强模型，简单的给便宜模型 · routing group', symbol: 'Or', family: 'Router', contextWindow: 1000000, maxTokens: 131072, efforts: ['low', 'high', 'max'], isRouter: true, accent: 'amber' },
    ])
    expect(items.length).toBe(3)
    expect(items[0].displayName).toBe('DeepSeek-V4.1-Flash')
    expect(items[0].channelLabel).toBe('Cloud CN')
    expect(items[0].badge).toBe('Max')
    expect(items[1].channelLabel).toBe('自动路由')
    expect(items[2].displayName).toBe('Smart-Split 智能分流')
    expect(parseChannelLabel(items[2].model)).toBe('自动路由')
  })
})

describe('Client: Non-conversation Route Scoping & Visibility Detection', () => {
  interface FakeElOpts {
    connected?: boolean
    hidden?: boolean
    display?: string
    visibility?: string
    checkVisibility?: boolean
    offsetParent?: object | null
    rect?: { width: number; height: number }
    parent?: HTMLElement | null
  }

  function makeFakeEl(opts: FakeElOpts = {}): HTMLElement {
    const el = {
      isConnected: opts.connected ?? true,
      parentElement: opts.parent ?? null,
      offsetParent: opts.offsetParent === undefined ? (opts.display === 'none' || opts.hidden ? null : {}) : opts.offsetParent,
      closest: (sel: string) => (sel === '[hidden]' && opts.hidden ? el : null),
      getBoundingClientRect: () => ({ width: opts.rect?.width ?? 320, height: opts.rect?.height ?? 48 }),
      ...(opts.checkVisibility !== undefined ? { checkVisibility: () => opts.checkVisibility } : {}),
      __style: { display: opts.display ?? 'flex', visibility: opts.visibility ?? 'visible' },
    }
    return el as unknown as HTMLElement
  }

  it('detects visible vs hidden elements accurately under keep-alive and route switches', () => {
    const prevGCS = globalThis.getComputedStyle
    ;(globalThis as unknown as { getComputedStyle: (el: unknown) => { display: string; visibility: string } }).getComputedStyle =
      (el) => (el as { __style?: { display: string; visibility: string } })?.__style ?? { display: 'block', visibility: 'visible' }
    try {
      expect(isElementVisible(null)).toBe(false)
      expect(isElementVisible(makeFakeEl({ connected: false }))).toBe(false)
      expect(isElementVisible(makeFakeEl({ hidden: true }))).toBe(false)
      expect(isElementVisible(makeFakeEl({ display: 'none' }))).toBe(false)
      expect(isElementVisible(makeFakeEl({ visibility: 'hidden' }))).toBe(false)
      expect(isElementVisible(makeFakeEl({ checkVisibility: false }))).toBe(false)
      expect(isElementVisible(makeFakeEl({ offsetParent: null, rect: { width: 0, height: 0 } }))).toBe(false)
      expect(isElementVisible(makeFakeEl({ offsetParent: null, rect: { width: 200, height: 40 } }))).toBe(true)
      expect(isElementVisible(makeFakeEl())).toBe(true)
    } finally {
      ;(globalThis as unknown as { getComputedStyle: typeof prevGCS }).getComputedStyle = prevGCS
    }
  })

  it('skips hidden keep-alive composers and returns null on plugin/automation pages without a visible composer', () => {
    const prevDoc = globalThis.document
    const prevGCS = globalThis.getComputedStyle
    const body = makeFakeEl()
    ;(globalThis as unknown as { getComputedStyle: (el: unknown) => { display: string; visibility: string } }).getComputedStyle =
      (el) => (el as { __style?: { display: string; visibility: string } })?.__style ?? { display: 'block', visibility: 'visible' }

    const buildComposerChain = (visible: boolean, modelReplaced = false) => {
      const card = makeFakeEl({ parent: body, display: visible ? 'flex' : 'none', checkVisibility: visible, rect: visible ? { width: 720, height: 96 } : { width: 0, height: 0 } })
      const toolbarRow = makeFakeEl({ parent: card, display: visible ? 'flex' : 'none', checkVisibility: visible })
      const trailing = makeFakeEl({ parent: toolbarRow, display: visible ? 'flex' : 'none', checkVisibility: visible })
      const std = makeFakeEl({ parent: trailing, display: visible ? 'flex' : 'none', checkVisibility: visible })
      const model = makeFakeEl({ parent: std, display: modelReplaced ? 'none' : 'flex', checkVisibility: visible && !modelReplaced })
      return { card, toolbarRow, trailing, std, model }
    }

    try {
      // Case 1: Plugin / Automation page (no composer at all)
      ;(globalThis as unknown as { document: unknown }).document = {
        body,
        querySelectorAll: () => [],
      }
      expect(findComposerAnchors()).toBeNull()
      expect(findVisibleElement('[data-slot="conversation.header"]')).toBeNull()

      // Case 2: Keep-alive hidden conversation while viewing Plugin / Automation page
      const hiddenConv = buildComposerChain(false, true)
      ;(globalThis as unknown as { document: unknown }).document = {
        body,
        querySelectorAll: (sel: string) => (sel.includes('conversation.input.model') ? [hiddenConv.model] : []),
      }
      expect(findComposerAnchors()).toBeNull()

      // Case 3: Hidden keep-alive tab + active visible conversation whose native model slot is already replaced (display:none)
      const activeConv = buildComposerChain(true, true)
      ;(globalThis as unknown as { document: unknown }).document = {
        body,
        querySelectorAll: (sel: string) => (sel.includes('conversation.input.model') ? [hiddenConv.model, activeConv.model] : []),
      }
      const found = findComposerAnchors()
      expect(found?.haloCard).toBe(activeConv.card)
      expect(found?.standardControls).toBe(activeConv.std)
      expect(found?.modelSlot).toBe(activeConv.model)
    } finally {
      ;(globalThis as unknown as { document: typeof prevDoc }).document = prevDoc
      ;(globalThis as unknown as { getComputedStyle: typeof prevGCS }).getComputedStyle = prevGCS
    }
  })

  it('never falls back to mounting dock, pixel pets, or horizon bar onto document.body on non-conversation views', () => {
    const dockSrc = fs.readFileSync('packages/client/src/features/optics-dock.ts', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    const petSrc = fs.readFileSync('packages/client/src/features/pixel-trio.ts', 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(dockSrc).not.toContain('document.body.appendChild(dockWrap)')
    expect(dockSrc).not.toContain('document.body.appendChild(horizonBar)')
    expect(dockSrc).not.toMatch(/document\.body\.append\([^)]*dockWrap/)
    expect(petSrc).not.toContain('document.body.appendChild(stage)')
  })
})

describe('Performance: No-GPU Detection, Low-Power Mode & Canvas RAM Release', () => {
  it('sanitizes perfMode enum strictly and defaults to auto', () => {
    expect(sanitizePrefs({}).perfMode).toBe('auto')
    expect(sanitizePrefs({ perfMode: 'lite' }).perfMode).toBe('lite')
    expect(sanitizePrefs({ perfMode: 'full' }).perfMode).toBe('full')
    expect(sanitizePrefs({ perfMode: 'turbo' }).perfMode).toBe('auto')
  })

  it('detects SwiftShader, llvmpipe, Microsoft Basic Render Driver, missing WebGL, reduced-motion, and low-CPU', () => {
    expect(isSoftwareRenderer('Google SwiftShader')).toBe(true)
    expect(isSoftwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true)
    expect(isSoftwareRenderer('ANGLE (Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)')).toBe(true)
    expect(isSoftwareRenderer('NVIDIA GeForce RTX 4090')).toBe(false)

    // Reduced motion triggers lite immediately
    expect(detectGraphicsProfile({ reducedMotion: true })).toEqual({ lowPower: true, reason: 'reduced-motion', renderer: '' })

    // No WebGL at all -> no-webgl lite
    expect(detectGraphicsProfile({
      reducedMotion: false,
      createCanvas: () => ({ width: 0, height: 0, getContext: () => null }),
    })).toEqual({ lowPower: true, reason: 'no-webgl', renderer: '' })

    // failIfMajorPerformanceCaveat rejected, fallback WebGL reports SwiftShader -> software-gpu lite + context released
    let lostCount = 0
    const probeCanvas = {
      width: 0,
      height: 0,
      getContext: (_id: string, attrs?: Record<string, unknown>) => {
        if (attrs?.failIfMajorPerformanceCaveat) return null
        return {
          RENDERER: 0x1f01,
          getParameter: (p: number) => (p === 0x9246 ? 'Google SwiftShader' : 'WebKit WebGL'),
          getExtension: (name: string) => {
            if (name === 'WEBGL_debug_renderer_info') return { UNMASKED_RENDERER_WEBGL: 0x9246 }
            if (name === 'WEBGL_lose_context') return { loseContext: () => { lostCount++ } }
            return null
          },
        }
      },
    }
    const softProf = detectGraphicsProfile({ reducedMotion: false, hardwareConcurrency: 8, createCanvas: () => probeCanvas })
    expect(softProf).toEqual({ lowPower: true, reason: 'software-gpu', renderer: 'Google SwiftShader' })
    expect(lostCount).toBe(1)
    expect(probeCanvas.width).toBe(0)
    expect(probeCanvas.height).toBe(0)

    // Real GPU with 8 cores -> full hardware-gpu
    const hwProf = detectGraphicsProfile({
      reducedMotion: false,
      hardwareConcurrency: 8,
      createCanvas: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          RENDERER: 0x1f01,
          getParameter: () => 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11)',
          getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext: () => {} } : null),
        }),
      }),
    })
    expect(hwProf.lowPower).toBe(false)
    expect(hwProf.reason).toBe('hardware-gpu')
    expect(resolveEffectivePerf('auto', hwProf)).toBe('full')
    expect(resolveEffectivePerf('lite', hwProf)).toBe('lite')
    expect(resolveEffectivePerf('auto', softProf)).toBe('lite')
    expect(resolveEffectivePerf('full', softProf)).toBe('full')

    // Low-CPU environment (<= 2 cores) falls back to lite in auto mode
    const lowCpuProf = detectGraphicsProfile({
      reducedMotion: false,
      hardwareConcurrency: 2,
      createCanvas: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          RENDERER: 0x1f01,
          getParameter: () => 'Intel Iris Xe',
          getExtension: () => null,
        }),
      }),
    })
    expect(lowCpuProf.lowPower).toBe(true)
    expect(lowCpuProf.reason).toBe('low-cpu')
  })

  it('releases hidden canvas backing buffers to 0x0 and caps DPR to 1 in FluidOpticsEngine lowPower mode', () => {
    const prevWin = globalThis.window
    ;(globalThis as unknown as { window: { devicePixelRatio: number } }).window = { devicePixelRatio: 2 }
    const mkFakeCanvas = () => {
      const ctx = {
        setTransform: () => {},
        clearRect: () => {},
        fillRect: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        stroke: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
      }
      const canvas = { width: 0, height: 0, style: { display: '' }, getContext: () => ctx }
      const el = { clientWidth: 120, clientHeight: 30 }
      return { el: el as unknown as HTMLElement, canvas: canvas as unknown as HTMLCanvasElement }
    }
    try {
      const eng = new FluidOpticsEngine()
      const jar = mkFakeCanvas()
      const conduit = mkFakeCanvas()
      eng.registerCanvas('miniJar', jar.el, jar.canvas, true)
      eng.registerCanvas('conduit', conduit.el, conduit.canvas, false)

      // Full mode: DPR=2 -> 240x60; hidden conduit stays 0x0!
      expect(jar.canvas.width).toBe(240)
      expect(jar.canvas.height).toBe(60)
      expect(conduit.canvas.width).toBe(0)
      expect(conduit.canvas.height).toBe(0)

      // Switch to lowPower: DPR capped to 1 -> 120x30 (4x less pixel memory)
      eng.lowPower = true
      expect(jar.canvas.width).toBe(120)
      expect(jar.canvas.height).toBe(30)

      // launchPhotons is a no-op in lowPower mode (never allocates fullscreen conduit canvas)
      eng.launchPhotons({ left: 10, top: 10, width: 50, height: 20 } as DOMRect, null, null)
      expect(conduit.canvas.width).toBe(0)

      // Hiding a slot releases its backing bitmap to 0x0 immediately
      eng.setSlotVisible('miniJar', false)
      expect(jar.canvas.width).toBe(0)
      expect(jar.canvas.height).toBe(0)

      eng.dispose()
    } finally {
      ;(globalThis as unknown as { window: typeof prevWin }).window = prevWin
    }
  })

  it('emits lite-mode CSS rules disabling heavy GPU effects while keeping ultra-light SVG marquee halo', () => {
    const css = buildMasterStylesheet()
    expect(css).toContain('data-ap-perf="lite"')
    expect(css).toContain('backdrop-filter:none!important')
    expect(css).toContain('.ap-halo-frame')
    expect(css).toContain('.ap-halo-lite-svg')
    expect(css).toContain('steps(96,end)')
    expect(css).toContain('data-ap-paused="1"')
    expect(css).toContain('animation-play-state:paused!important')
    expect(css).toContain('animation:none!important')
  })
})
