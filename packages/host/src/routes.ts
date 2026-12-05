import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { ROUTES } from '@contracts/routes'
import { clearSafeCacheDir, collectTelemetrySnapshot, discoverHostModels, invalidateHostCaches } from './discovery'
import { getDshHome, loadPartitionsFile, loadPrefsFile, savePartitionsFile, savePrefsFile, validateWallpaperPath } from './storage'

export interface DshWebServerLike {
  register(route: { kind: 'exact' | 'prefix'; path: string; handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void> }): () => void
}
export interface DshConnectionLike {
  requestRejection?(req: { headers: IncomingMessage['headers'] }): { status: number; message?: string } | undefined
}
class HttpError extends Error { constructor(readonly status: number, msg: string) { super(msg) } }

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.writableEnded) return
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(payload))
}

function readJsonBody(req: IncomingMessage, maxBytes = 64 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0, settled = false
    const done = (err: Error | null, val?: unknown) => { if (!settled) { settled = true; err ? reject(err) : resolve(val) } }
    req.on('data', (c: Buffer) => {
      if (settled) return
      if ((total += c.length) > maxBytes) { done(new HttpError(413, 'Payload too large')); req.destroy(); return }
      chunks.push(c)
    })
    req.on('end', () => {
      if (settled) return
      try { const txt = Buffer.concat(chunks).toString('utf8'); done(null, txt ? JSON.parse(txt) : {}) }
      catch { done(new HttpError(400, 'Invalid JSON body')) }
    })
    req.on('error', (err) => done(err))
  })
}

export function parseByteRange(header: string, size: number): { start: number; end: number } | 'invalid' | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!m || (!m[1] && !m[2])) return null
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] ? (m[2] ? Math.min(size - 1, Number(m[2])) : Math.min(size - 1, start + 1_048_575)) : size - 1
  if (!m[1] && (!Number.isFinite(Number(m[2])) || Number(m[2]) <= 0)) return 'invalid'
  return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start < size && end >= start ? { start, end } : 'invalid'
}

function streamWallpaper(req: IncomingMessage, res: ServerResponse, rawPath: string): void {
  const media = validateWallpaperPath(rawPath)
  if (!media) return sendJson(res, 404, { ok: false, error: 'Wallpaper not found or blocked by security policy' })
  const parsed = req.headers.range ? parseByteRange(req.headers.range, media.size) : null
  if (parsed === 'invalid') { res.writeHead(416, { 'Content-Range': `bytes */${media.size}` }); res.end(); return }
  const headers: Record<string, string> = {
    'Content-Type': media.mime, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=60',
    'Content-Length': String(parsed ? parsed.end - parsed.start + 1 : media.size),
  }
  if (parsed) headers['Content-Range'] = `bytes ${parsed.start}-${parsed.end}/${media.size}`
  res.writeHead(parsed ? 206 : 200, headers)
  const stream = parsed ? fs.createReadStream(media.realPath, parsed) : fs.createReadStream(media.realPath)
  res.on('close', () => { if (!stream.destroyed) stream.destroy() })
  stream.on('error', () => { if (!res.writableEnded) res.end() })
  stream.pipe(res)
}

export function registerHostRoutes(webServer: DshWebServerLike, connection?: DshConnectionLike): () => void {
  const sseClients = new Map<ServerResponse, string | undefined>()
  let watchers: fs.FSWatcher[] = []
  let broadcastTimer: ReturnType<typeof setTimeout> | null = null
  let pingTimer: ReturnType<typeof setInterval> | null = null

  const stopWatchers = () => {
    if (broadcastTimer) { clearTimeout(broadcastTimer); broadcastTimer = null }
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null }
    for (const w of watchers) try { w.close() } catch { /* ignore */ }
    watchers = []
  }

  const pushSse = (res: ServerResponse, event: string, data: unknown) => {
    if (!res.writableEnded) try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`) } catch { /* ignore */ }
  }

  const scheduleBroadcast = (includeModels: boolean) => {
    if (broadcastTimer) clearTimeout(broadcastTimer)
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null
      if (!sseClients.size) return
      invalidateHostCaches()
      const modelsPayload = includeModels ? discoverHostModels() : null
      for (const [client, sid] of sseClients) {
        pushSse(client, 'telemetry', { telemetry: collectTelemetrySnapshot(false, sid) })
        if (modelsPayload) pushSse(client, 'models', modelsPayload)
      }
    }, 220)
  }

  const ensureWatchers = () => {
    if (watchers.length || !sseClients.size) return
    const home = getDshHome()
    for (const [dir, isModels] of [[path.join(home, 'sessions'), false], [path.join(home, 'profiles', 'desktop'), true]] as const) {
      try {
        if (fs.existsSync(dir)) watchers.push(fs.watch(dir, () => scheduleBroadcast(isModels)))
      } catch { /* optional */ }
    }
    pingTimer = setInterval(() => {
      for (const client of sseClients.keys()) if (!client.writableEnded) try { client.write(': ping\n\n') } catch { /* ignore */ }
    }, 25_000)
  }

  const handleSse = (req: IncomingMessage, res: ServerResponse, sid?: string) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive' })
    sseClients.set(res, sid)
    ensureWatchers()
    pushSse(res, 'telemetry', { telemetry: collectTelemetrySnapshot(false, sid) })
    const drop = () => { sseClients.delete(res); if (!sseClients.size) stopWatchers() }
    req.on('close', drop); res.on('close', drop)
  }

  const unreg = webServer.register({
    kind: 'prefix',
    path: ROUTES.BASE,
    handler: async (req, res) => {
      try {
        const rej = connection?.requestRejection?.({ headers: req.headers })
        if (rej) return sendJson(res, rej.status || 403, { ok: false, error: rej.message || 'Forbidden' })
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        const key = `${(req.method || 'GET').toUpperCase()} ${url.pathname}`
        const sid = url.searchParams.get('sessionId') || undefined
        if (key === `GET ${ROUTES.HEALTH}`) return sendJson(res, 200, { ok: true, plugin: 'dsh-aether-prism', ts: Date.now() })
        if (key === `GET ${ROUTES.PREFS}`) return sendJson(res, 200, { ok: true, prefs: loadPrefsFile() })
        if (key === `POST ${ROUTES.PREFS}`) return sendJson(res, 200, { ok: true, prefs: savePrefsFile(await readJsonBody(req)) })
        if (key === `GET ${ROUTES.MODELS}`) return sendJson(res, 200, { ok: true, ...discoverHostModels() })
        if (key === `GET ${ROUTES.TELEMETRY}`) return sendJson(res, 200, { ok: true, telemetry: collectTelemetrySnapshot(false, sid) })
        if (key === `GET ${ROUTES.EVENTS}`) return handleSse(req, res, sid)
        if (key === `GET ${ROUTES.PARTITIONS}`) return sendJson(res, 200, { ok: true, store: loadPartitionsFile() })
        if (key === `POST ${ROUTES.PARTITIONS}`) return sendJson(res, 200, { ok: true, store: savePartitionsFile(await readJsonBody(req)) })
        if (key === `POST ${ROUTES.CACHE_CLEAR}`) return sendJson(res, 200, { ok: true, ...clearSafeCacheDir() })
        if (key === `GET ${ROUTES.WALLPAPER}`) return streamWallpaper(req, res, url.searchParams.get('path') || loadPrefsFile().wallpaperPath)
        sendJson(res, 404, { ok: false, error: 'Route not found' })
      } catch (err) {
        sendJson(res, err instanceof HttpError ? err.status : 500, { ok: false, error: err instanceof Error ? err.message : 'Internal error' })
      }
    },
  })

  return () => {
    unreg()
    stopWatchers()
    for (const c of sseClients.keys()) if (!c.writableEnded) try { c.end() } catch { /* ignore */ }
    sseClients.clear()
  }
}
