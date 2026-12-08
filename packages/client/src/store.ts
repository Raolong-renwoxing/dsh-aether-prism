import { ATTRS, PACKAGE_NAME, STYLE_IDS } from '@contracts/package'
import { DEFAULT_PREFS, sanitizePrefs, type AetherPrismPrefs } from '@contracts/prefs'
import { ROUTES } from '@contracts/routes'
import { DEFAULT_PARTITIONS, FALLBACK_MODELS, type DiscoveredModel, type PartitionStore, type TelemetrySnapshot } from '@contracts/telemetry'
import { buildDswThemeTokens, isResolvedPaletteDark, type DswTokenMap } from '@skins/dsw-tokens'
import { buildMasterStylesheet } from '@skins/stylesheet'
import { resolvePalette } from '@skins/tokens'
import { routeUrl } from './dom'
import { createDshModelBridge } from './model-bridge'
import { detectGraphicsProfile, resolveEffectivePerf, type GraphicsProfile } from './perf-probe'

const LOCAL_CACHE_KEY = 'dsh-aether-prism:prefs:v1'
export type StoreListener = (prefs: AetherPrismPrefs) => void
export interface DshThemeServiceLike { overrideTokens?(id: string, tokens: DswTokenMap): () => void }
export interface DshClientStoreContext { theme?: DshThemeServiceLike; get?(name: string): unknown; inject?(services: string[], cb: (scope: DshClientStoreContext) => void): void }
export interface AetherClientStore {
  getPrefs(): AetherPrismPrefs; updatePrefs(patch: Partial<AetherPrismPrefs>): void; subscribe(fn: StoreListener): () => void
  getModels(): DiscoveredModel[]; getActiveModel(): DiscoveredModel | null; getActiveSessionId(): string | null
  syncActiveSession(): boolean
  setActiveModel(modelId: string, syncToHost?: boolean): void; setActiveReasoningEffort(effort: string): void
  isLightPalette(): boolean; isLowPower(): boolean; getGraphicsProfile(): GraphicsProfile; getTelemetry(): TelemetrySnapshot | null
  refreshRemote(): Promise<void>; clearHostCache(): Promise<{ freedMb: number }>
  loadPartitions(): Promise<PartitionStore>; savePartitions(store: PartitionStore): Promise<PartitionStore>
  dispose(): void
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, init)
    return res.ok ? (await res.json() as T) : null
  } catch { return null }
}

export function createClientStore(ctx?: DshClientStoreContext): AetherClientStore {
  let prefs: AetherPrismPrefs = { ...DEFAULT_PREFS }
  try { const c = localStorage.getItem(LOCAL_CACHE_KEY); if (c) prefs = sanitizePrefs(JSON.parse(c)) } catch { /* ignore */ }

  let models: DiscoveredModel[] = [...FALLBACK_MODELS], activeModelId = models[0].id
  let telemetry: TelemetrySnapshot | null = null, localPrefsVersion = 0, disposed = false
  let saveTimer: ReturnType<typeof setTimeout> | null = null, styleEl: HTMLStyleElement | null = null
  let themeService: DshThemeServiceLike | null = null, disposeThemeTokens: (() => void) | null = null, lastThemeSig = ''
  const appliedInlineVars = new Set<string>(), listeners = new Set<StoreListener>()
  let graphicsProfile: GraphicsProfile = detectGraphicsProfile()
  const origDarkAttr = typeof document !== 'undefined' && document.body ? document.body.getAttribute('data-ds-dark-theme') : null
  try { themeService = (ctx?.get?.('theme') ?? ctx?.theme ?? null) as DshThemeServiceLike | null } catch { /* optional */ }

  if (typeof document !== 'undefined') {
    styleEl = document.getElementById(STYLE_IDS.CORE) as HTMLStyleElement | null
    if (!styleEl) {
      styleEl = document.createElement('style'); styleEl.id = STYLE_IDS.CORE
      styleEl.textContent = buildMasterStylesheet(); document.head.appendChild(styleEl)
    }
  }

  function applyRootAttributes(forceTheme = false) {
    if (typeof document === 'undefined' || disposed) return
    const root = document.documentElement, resolvedPal = resolvePalette(prefs.palette)
    const active = models.find((m) => m.id === activeModelId) ?? models[0]
    const effectiveAccent = prefs.accent === 'model' ? (active?.accent ?? 'cobalt') : prefs.accent
    root.setAttribute(ATTRS.ROOT, '1'); root.setAttribute(ATTRS.SKIN, prefs.skin)
    root.setAttribute(ATTRS.PALETTE, resolvedPal); root.setAttribute(ATTRS.ACCENT, effectiveAccent)
    root.setAttribute(ATTRS.ZEN, prefs.zenMode ? '1' : '0')
    root.setAttribute(ATTRS.PERF, resolveEffectivePerf(prefs.perfMode, graphicsProfile))
    syncPausedAttr()

    const sig = `${prefs.skin}:${resolvedPal}:${effectiveAccent}`
    if (!forceTheme && sig === lastThemeSig) return
    lastThemeSig = sig
    const tokenMap = buildDswThemeTokens(prefs, effectiveAccent)
    if (disposeThemeTokens) { try { disposeThemeTokens() } catch { /* ignore */ }; disposeThemeTokens = null }
    if (typeof themeService?.overrideTokens === 'function') {
      try { disposeThemeTokens = themeService.overrideTokens(PACKAGE_NAME, tokenMap) } catch { /* fallback */ }
    }
    if (document.body) {
      const dark = isResolvedPaletteDark(prefs)
      for (const [k, v] of Object.entries(tokenMap)) { document.body.style.setProperty(k, dark ? v.dark : v.light, 'important'); appliedInlineVars.add(k) }
      if (dark) document.body.setAttribute('data-ds-dark-theme', 'true')
      else document.body.removeAttribute('data-ds-dark-theme')
    }
  }

  if (!themeService && typeof ctx?.inject === 'function') {
    try { ctx.inject(['theme'], (scope) => { if (!disposed) { themeService = (scope.theme ?? scope.get?.('theme') ?? null) as DshThemeServiceLike | null; applyRootAttributes(true) } }) } catch { /* ignore */ }
  }

  const notify = () => {
    if (disposed) return
    applyRootAttributes()
    for (const fn of listeners) try { fn(prefs) } catch (err) { console.error('[aether-prism] store listener:', err) }
  }

  const persistPrefs = () => {
    try { localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(prefs)) } catch { /* ignore */ }
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      if (!disposed) void fetch(routeUrl(ROUTES.PREFS), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prefs) }).catch(() => {})
    }, 180)
  }

  const syncRouterEffort = (isRouter: boolean, persist: boolean) => {
    const nextStyle = isRouter ? (prefs.effortStyle !== 'crystal' ? 'crystal' : null) : (prefs.effortStyle === 'crystal' ? 'liquid' : null)
    if (!nextStyle) return
    prefs = sanitizePrefs({ ...prefs, effortStyle: nextStyle })
    if (persist) persistPrefs()
  }

  function syncPausedAttr() {
    if (typeof document === 'undefined' || disposed) return
    const lite = resolveEffectivePerf(prefs.perfMode, graphicsProfile) === 'lite'
    const paused = document.hidden || (lite && typeof document.hasFocus === 'function' && !document.hasFocus())
    if (paused) document.documentElement.setAttribute(ATTRS.PAUSED, '1')
    else document.documentElement.removeAttribute(ATTRS.PAUSED)
  }

  applyRootAttributes(true)
  const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: light)') : null
  const onSystemThemeChange = () => { if (prefs.palette === 'auto') applyRootAttributes(true) }
  mq?.addEventListener?.('change', onSystemThemeChange)

  const rmMq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
  const onReducedMotionChange = () => {
    graphicsProfile = detectGraphicsProfile()
    if (prefs.perfMode === 'auto') notify()
  }
  rmMq?.addEventListener?.('change', onReducedMotionChange)
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', syncPausedAttr)
  if (typeof window !== 'undefined') { window.addEventListener('blur', syncPausedAttr); window.addEventListener('focus', syncPausedAttr) }

  const modelBridge = createDshModelBridge(ctx)
  let lastSessionId: string | null = null
  let sse: EventSource | null = null
  let sseSid: string | null | undefined = undefined

  function connectSse(sid: string | null) {
    if (disposed || typeof EventSource === 'undefined') return
    if (sse && sseSid === sid) return
    sse?.close(); sse = null; sseSid = sid
    try {
      const qs = sid ? `?sessionId=${encodeURIComponent(sid)}` : ''
      const es = new EventSource(routeUrl(`${ROUTES.EVENTS}${qs}`))
      es.addEventListener('telemetry', (ev) => {
        if (disposed) return
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { telemetry?: TelemetrySnapshot }
          if (data.telemetry) { telemetry = data.telemetry; notify() }
        } catch { /* ignore */ }
      })
      es.addEventListener('models', (ev) => {
        if (disposed) return
        try {
          const data = JSON.parse((ev as MessageEvent).data) as { models?: DiscoveredModel[]; defaultModel?: string }
          if (Array.isArray(data.models) && data.models.length) {
            models = data.models
            if (data.defaultModel && !models.some((m) => m.id === activeModelId)) activeModelId = data.defaultModel
            notify()
          }
        } catch { /* ignore */ }
      })
      es.onerror = () => { /* EventSource auto-reconnects; stays quiet in offline mode */ }
      sse = es
    } catch { /* EventSource unsupported */ }
  }

  async function refreshSessionTelemetry(sid: string | null) {
    const qs = sid ? `?sessionId=${encodeURIComponent(sid)}` : ''
    const tData = await fetchJson<{ telemetry?: TelemetrySnapshot }>(routeUrl(`${ROUTES.TELEMETRY}${qs}`))
    if (!disposed && tData?.telemetry) { telemetry = tData.telemetry; notify() }
  }

  const unsubBridge = modelBridge.subscribe(() => {
    const live = modelBridge.getLiveCatalogModels()
    if (live?.length) {
      const byId = new Map(models.map((m) => [m.id, m]))
      models = live.map((lm) => { const p = byId.get(lm.id); return p ? { ...lm, contextWindow: p.contextWindow, maxTokens: p.maxTokens } : lm })
    }
    const cur = modelBridge.getCurrentSelection()
    if (cur?.model) {
      const hit = models.find((m) => m.id === cur.model && m.provider === cur.provider) ?? models.find((m) => m.id === cur.model)
      if (hit && hit.id !== activeModelId) { activeModelId = hit.id; syncRouterEffort(hit.isRouter, false) }
    }
    const sid = modelBridge.getActiveSessionId()
    if (sid !== lastSessionId) {
      lastSessionId = sid
      telemetry = null
      connectSse(sid)
      void refreshSessionTelemetry(sid)
    }
    notify()
  })
  connectSse(null)

  return {
    getPrefs: () => prefs,
    updatePrefs(patch) { localPrefsVersion++; prefs = sanitizePrefs({ ...prefs, ...patch }); notify(); persistPrefs() },
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn) } },
    getModels: () => models,
    getActiveModel: () => models.find((m) => m.id === activeModelId) ?? models[0] ?? null,
    getActiveSessionId: () => modelBridge.getActiveSessionId(),
    syncActiveSession: () => modelBridge.refreshActiveSession(),
    isLightPalette: () => !isResolvedPaletteDark(prefs),
    isLowPower: () => resolveEffectivePerf(prefs.perfMode, graphicsProfile) === 'lite',
    getGraphicsProfile: () => graphicsProfile,
    setActiveModel(modelId, syncToHost = true) {
      const found = models.find((m) => m.id === modelId); if (!found) return
      activeModelId = found.id; syncRouterEffort(found.isRouter, true)
      if (syncToHost) void modelBridge.selectModel({ provider: found.provider, model: found.id })
      notify()
    },
    setActiveReasoningEffort(effort) {
      const a = models.find((m) => m.id === activeModelId)
      if (a) void modelBridge.selectModel({ provider: a.provider, model: a.id, reasoningEffort: effort })
    },
    getTelemetry: () => telemetry,
    async refreshRemote() {
      const startVer = localPrefsVersion
      const sid = modelBridge.getActiveSessionId()
      const tUrl = routeUrl(sid ? `${ROUTES.TELEMETRY}?sessionId=${encodeURIComponent(sid)}` : ROUTES.TELEMETRY)
      const [pData, mData, tData] = await Promise.all([
        fetchJson<{ prefs?: unknown }>(routeUrl(ROUTES.PREFS)),
        fetchJson<{ models?: DiscoveredModel[]; defaultModel?: string }>(routeUrl(ROUTES.MODELS)),
        fetchJson<{ telemetry?: TelemetrySnapshot }>(tUrl),
      ])
      if (disposed) return
      if (pData?.prefs && localPrefsVersion === startVer) {
        prefs = sanitizePrefs(pData.prefs)
        try { localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(prefs)) } catch { /* ignore */ }
      }
      if (Array.isArray(mData?.models) && mData.models.length) {
        models = mData.models
        if (mData.defaultModel && models.some((m) => m.id === mData.defaultModel)) activeModelId = mData.defaultModel
      }
      if (tData?.telemetry) telemetry = tData.telemetry
      notify()
    },
    async clearHostCache() { return (await fetchJson<{ freedMb: number }>(routeUrl(ROUTES.CACHE_CLEAR), { method: 'POST' })) ?? { freedMb: 0 } },
    async loadPartitions() { return (await fetchJson<{ store?: PartitionStore }>(routeUrl(ROUTES.PARTITIONS)))?.store ?? structuredClone(DEFAULT_PARTITIONS) },
    async savePartitions(s) {
      return (await fetchJson<{ store?: PartitionStore }>(routeUrl(ROUTES.PARTITIONS), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) }))?.store ?? s
    },
    dispose() {
      disposed = true; if (saveTimer) clearTimeout(saveTimer)
      sse?.close(); sse = null
      unsubBridge(); modelBridge.dispose(); mq?.removeEventListener?.('change', onSystemThemeChange); rmMq?.removeEventListener?.('change', onReducedMotionChange); listeners.clear()
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', syncPausedAttr)
      if (typeof window !== 'undefined') { window.removeEventListener('blur', syncPausedAttr); window.removeEventListener('focus', syncPausedAttr) }
      if (disposeThemeTokens) { try { disposeThemeTokens() } catch { /* ignore */ }; disposeThemeTokens = null }
      if (typeof document !== 'undefined') {
        if (document.body) {
          for (const k of appliedInlineVars) document.body.style.removeProperty(k)
          if (origDarkAttr !== null) document.body.setAttribute('data-ds-dark-theme', origDarkAttr)
          else document.body.removeAttribute('data-ds-dark-theme')
        }
        styleEl?.remove()
        for (const a of [ATTRS.ROOT, ATTRS.SKIN, ATTRS.PALETTE, ATTRS.ACCENT, ATTRS.ZEN, ATTRS.PERF, ATTRS.PAUSED]) document.documentElement.removeAttribute(a)
      }
    },
  }
}
