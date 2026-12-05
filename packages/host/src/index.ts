import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PACKAGE_NAME } from '@contracts/package'
import { registerHostRoutes, type DshConnectionLike, type DshWebServerLike } from './routes'

export const name = PACKAGE_NAME

interface DshHostContextLike {
  webServer?: DshWebServerLike
  connection?: DshConnectionLike
  clientModules?: { rebuilt?(id: string): string | undefined }
  inject?(services: string[], callback: (scope: DshHostContextLike) => void): void
  effect?(callback: () => (() => void) | void): void
  logger?: { info?(...args: unknown[]): void; warn?(...args: unknown[]): void }
}

export function apply(ctx: DshHostContextLike): void {
  const mountRoutes = (scope: DshHostContextLike) => {
    if (!scope.webServer || typeof scope.webServer.register !== 'function') return
    try {
      const disposeRoute = registerHostRoutes(scope.webServer, scope.connection)
      scope.effect?.(() => disposeRoute)
      ctx.logger?.info?.('[dsh-aether-prism] host routes mounted at /aether-prism')
    } catch (err) {
      ctx.logger?.warn?.('[dsh-aether-prism] failed to mount host routes:', err)
    }
  }

  const mountAutoHmr = (scope: DshHostContextLike) => {
    const cm = scope.clientModules
    if (!cm || typeof cm.rebuilt !== 'function') return
    try {
      const clientBundlePath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'client.js')
      if (!fs.existsSync(clientBundlePath)) return
      let debounce: ReturnType<typeof setTimeout> | null = null
      const watcher = fs.watch(path.dirname(clientBundlePath), (_ev, filename) => {
        if (filename && filename !== 'client.js') return
        if (debounce) clearTimeout(debounce)
        debounce = setTimeout(() => { try { cm.rebuilt?.(PACKAGE_NAME) } catch { /* ignore */ } }, 120)
      })
      scope.effect?.(() => () => { if (debounce) clearTimeout(debounce); watcher.close() })
    } catch { /* optional dev HMR */ }
  }

  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], mountRoutes)
    ctx.inject(['clientModules'], mountAutoHmr)
  } else {
    mountRoutes(ctx)
    mountAutoHmr(ctx)
  }
}
