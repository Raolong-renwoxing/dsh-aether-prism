import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { STORAGE_DIR_NAME } from '@contracts/package'
import { DEFAULT_PREFS, sanitizePrefs, type AetherPrismPrefs } from '@contracts/prefs'
import { DEFAULT_PARTITIONS, type PartitionStore } from '@contracts/telemetry'

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm',
}
const WIN_DEVICE_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i
let tmpSeq = 0
let prefsCache: { file: string; mtimeMs: number; size: number; value: AetherPrismPrefs } | null = null

export const getDshHome = (): string => (process.env.DSH_HOME?.trim() ? path.resolve(process.env.DSH_HOME) : path.join(os.homedir(), '.dsh'))
export function getPluginStorageDir(): string { const dir = path.join(getDshHome(), STORAGE_DIR_NAME); fs.mkdirSync(dir, { recursive: true }); return dir }

export function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
    fs.renameSync(tmp, filePath)
  } catch (err) {
    try { fs.rmSync(tmp, { force: true }) } catch { /* ignore */ }
    throw err
  }
}

export function loadPrefsFile(): AetherPrismPrefs {
  const file = path.join(getPluginStorageDir(), 'prefs.json')
  try {
    const st = fs.statSync(file)
    if (prefsCache?.file === file && prefsCache.mtimeMs === st.mtimeMs && prefsCache.size === st.size) return { ...prefsCache.value }
    const clean = sanitizePrefs(JSON.parse(fs.readFileSync(file, 'utf8')))
    prefsCache = { file, mtimeMs: st.mtimeMs, size: st.size, value: clean }
    return { ...clean }
  } catch { return { ...DEFAULT_PREFS } }
}

export function savePrefsFile(raw: unknown): AetherPrismPrefs {
  const clean = sanitizePrefs(raw), file = path.join(getPluginStorageDir(), 'prefs.json')
  writeJsonAtomic(file, clean)
  try { const st = fs.statSync(file); prefsCache = { file, mtimeMs: st.mtimeMs, size: st.size, value: clean } } catch { prefsCache = null }
  return { ...clean }
}

function sanitizePartitions(raw: unknown): PartitionStore {
  const list = raw && typeof raw === 'object' && Array.isArray((raw as Partial<PartitionStore>).partitions)
    ? (raw as Partial<PartitionStore>).partitions! : DEFAULT_PARTITIONS.partitions
  return {
    version: 1,
    partitions: list.slice(0, 64).map((p, idx) => ({
      id: typeof p?.id === 'string' && p.id ? p.id.slice(0, 64) : `part-${idx}`,
      name: typeof p?.name === 'string' && p.name ? p.name.slice(0, 80) : `分区 ${idx + 1}`,
      collapsed: Boolean(p?.collapsed),
      projectKeys: Array.isArray(p?.projectKeys) ? p.projectKeys.filter((k): k is string => typeof k === 'string').slice(0, 200) : [],
    })),
  }
}

export function loadPartitionsFile(): PartitionStore {
  const file = path.join(getPluginStorageDir(), 'partitions.json')
  try { return fs.existsSync(file) ? sanitizePartitions(JSON.parse(fs.readFileSync(file, 'utf8'))) : structuredClone(DEFAULT_PARTITIONS) }
  catch { return structuredClone(DEFAULT_PARTITIONS) }
}

export function savePartitionsFile(raw: unknown): PartitionStore {
  const clean = sanitizePartitions(raw)
  writeJsonAtomic(path.join(getPluginStorageDir(), 'partitions.json'), clean)
  return clean
}

export interface ValidatedMedia { realPath: string; mime: string; size: number }

export function validateWallpaperPath(rawPath: string): ValidatedMedia | null {
  if (!rawPath || typeof rawPath !== 'string') return null
  const trimmed = rawPath.trim()
  if (!trimmed || trimmed.startsWith('\\\\') || trimmed.startsWith('//') || /[\0\r\n]/.test(trimmed) || WIN_DEVICE_RE.test(path.basename(trimmed))) return null
  if (!MIME_MAP[path.extname(trimmed).toLowerCase()]) return null
  try {
    const real = fs.realpathSync(trimmed)
    if (real.startsWith('\\\\') || real.startsWith('//')) return null
    const mime = MIME_MAP[path.extname(real).toLowerCase()]
    if (!mime) return null
    const stat = fs.statSync(real)
    return stat.isFile() && stat.size > 0 && stat.size <= 314_572_800 ? { realPath: real, mime, size: stat.size } : null
  } catch { return null }
}
