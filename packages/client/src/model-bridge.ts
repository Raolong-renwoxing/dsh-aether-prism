import { inferModelMeta, type DiscoveredModel } from '@contracts/telemetry'

export interface DshModelSelection { readonly provider: string; readonly model: string; readonly reasoningEffort?: string }
interface DshDirSnap {
  readonly current: DshModelSelection | null
  readonly groups: ReadonlyArray<{ readonly id: string; readonly name: string; readonly models: ReadonlyArray<{ readonly id: string; readonly name: string; readonly reasoning?: { readonly defaultEffort?: string; readonly efforts?: ReadonlyArray<{ readonly id: string }> } }> }>
}
interface DshDirLike { readonly store: { getSnapshot(): DshDirSnap; subscribe(fn: () => void): () => void }; load(): Promise<DshDirSnap>; select(s: DshModelSelection): Promise<{ ok: boolean }> }
interface DshSessionLike { readonly id: string; readonly displayTitle?: string; readonly retainedBy?: Readonly<Record<string, number>>; readonly updatedAt?: number }
interface DshSessionsLike { readonly list: { getSnapshot(): { readonly byId: Readonly<Record<string, DshSessionLike>> }; subscribe(fn: () => void): () => void }; subagentAddress?(id: string): unknown }

export interface DshModelBridge {
  selectModel(selection: DshModelSelection): Promise<boolean>
  getCurrentSelection(): DshModelSelection | null
  getLiveCatalogModels(): DiscoveredModel[] | null
  getActiveSessionId(): string | null
  refreshActiveSession(): boolean
  subscribe(fn: () => void): () => void
  dispose(): void
}

export function createDshModelBridge(ctx?: { inject?: (services: string[], cb: (scope: { get?(name: string): unknown }) => void) => void }): DshModelBridge {
  let sessionsSvc: DshSessionsLike | null = null
  let modelDirsSvc: { directoryFor(id: string): DshDirLike } | null = null
  let activeSessionId: string | null = null, activeDir: DshDirLike | null = null
  let unsubList: (() => void) | null = null, unsubDir: (() => void) | null = null, disposed = false
  const listeners = new Set<() => void>()
  const notify = () => { if (!disposed) for (const fn of listeners) try { fn() } catch { /* ignore */ } }

  function resolveActiveSessionId(): string | null {
    if (!sessionsSvc) return null
    try {
      const all = Object.values(sessionsSvc.list.getSnapshot().byId)
      if (!all.length) return null
      const top = all.filter((s) => { try { return sessionsSvc?.subagentAddress?.(s.id) === undefined } catch { return true } })
      const retained = top.filter((s) => s.retainedBy && Object.values(s.retainedBy).some((c) => typeof c === 'number' && c > 0))
      const cands = retained.length ? retained : top
      if (cands.length === 1) return cands[0].id
      if (typeof document !== 'undefined') {
        const hdr = (document.querySelector('[data-slot="conversation.header"]')?.textContent || '').trim()
        const hit = (hdr && cands.find((s) => s.displayTitle && hdr.includes(s.displayTitle))) || cands.find((s) => window.location.href.includes(s.id))
        if (hit) return hit.id
      }
      return cands.reduce((best, s) => ((s.updatedAt ?? 0) > (best.updatedAt ?? 0) ? s : best), cands[0])?.id ?? null
    } catch { return null }
  }

  function bindActiveDirectory(shouldNotify = true) {
    if (disposed || !sessionsSvc || !modelDirsSvc) return
    const nextId = resolveActiveSessionId()
    if (!nextId || (nextId === activeSessionId && activeDir)) return
    unsubDir?.(); unsubDir = null; activeSessionId = nextId
    try {
      const dir = modelDirsSvc.directoryFor(nextId)
      activeDir = dir; unsubDir = dir.store.subscribe(notify)
      void dir.load().then(() => { if (!disposed && activeSessionId === nextId) notify() }).catch(() => {})
      if (shouldNotify) notify()
    } catch { activeDir = null; activeSessionId = null }
  }

  if (typeof ctx?.inject === 'function') {
    try {
      ctx.inject(['modelDirectories', 'sessions'], (scope) => {
        if (disposed) return
        try {
          modelDirsSvc = (scope.get?.('modelDirectories') ?? null) as typeof modelDirsSvc
          sessionsSvc = (scope.get?.('sessions') ?? null) as DshSessionsLike | null
          if (sessionsSvc?.list?.subscribe) unsubList = sessionsSvc.list.subscribe(() => bindActiveDirectory(true))
          bindActiveDirectory(true)
        } catch { /* preview */ }
      })
    } catch { /* ignore */ }
  }

  return {
    async selectModel(selection) {
      bindActiveDirectory(false)
      if (!activeDir) return false
      try {
        const snap = activeDir.store.getSnapshot()
        let provider = selection.provider, matched: DshDirSnap['groups'][number]['models'][number] | null = null
        for (const grp of snap.groups) {
          const found = grp.models.find((m) => m.id === selection.model && (grp.id === provider || !provider)) ?? grp.models.find((m) => m.id === selection.model)
          if (found) { provider = grp.id; matched = found; break }
        }
        let effort = selection.reasoningEffort
        if (matched?.reasoning) {
          const allowed = matched.reasoning.efforts?.map((e) => e.id) ?? []
          if (effort && allowed.length && !allowed.includes(effort)) effort = matched.reasoning.defaultEffort ?? allowed[allowed.length - 1]
          else if (!effort) effort = matched.reasoning.defaultEffort
        }
        const payload: DshModelSelection = effort !== undefined ? { provider, model: selection.model, reasoningEffort: effort } : { provider, model: selection.model }
        return Boolean((await activeDir.select(payload))?.ok)
      } catch { return false }
    },
    getCurrentSelection() { bindActiveDirectory(false); try { return activeDir?.store.getSnapshot().current ?? null } catch { return null } },
    getLiveCatalogModels() {
      bindActiveDirectory(false)
      try {
        const groups = activeDir?.store.getSnapshot().groups
        if (!groups?.length) return null
        const out: DiscoveredModel[] = []
        for (const grp of groups) {
          for (const m of grp.models) {
            const meta = inferModelMeta(m.id, m.name), efforts = m.reasoning?.efforts?.map((e) => e.id) ?? []
            out.push({
              provider: grp.id, providerDisplay: grp.name, id: m.id, name: m.name, symbol: meta.symbol, family: meta.family,
              contextWindow: 1_000_000, maxTokens: 64_000,
              efforts: efforts.length ? efforts : ['low', 'high', 'max'], isRouter: meta.isRouter, accent: meta.accent,
            })
          }
        }
        return out.length ? out : null
      } catch { return null }
    },
    getActiveSessionId() { return activeSessionId },
    refreshActiveSession() {
      const prev = activeSessionId
      bindActiveDirectory(true)
      return activeSessionId !== prev
    },
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn) } },
    dispose() { disposed = true; unsubDir?.(); unsubList?.(); unsubDir = unsubList = null; activeDir = null; activeSessionId = null; listeners.clear() },
  }
}
