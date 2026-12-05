#!/usr/bin/env node
/**
 * Safely link/unlink dsh-aether-prism into ~/.dsh/profiles/<profile> (default: desktop).
 * Creates a timestamped backup of package.json before modifying, and creates a directory junction
 * inside node_modules so DSH loads the plugin immediately without breaking existing plugins.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PKG_NAME = 'dsh-aether-prism'
const UNLINK = process.argv.includes('--unlink')
const profileArg = process.argv.find((a) => a.startsWith('--profile='))
const PROFILE = profileArg ? profileArg.slice('--profile='.length) : 'desktop'

const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
const profileDir = path.join(dshHome, 'profiles', PROFILE)
const pkgPath = path.join(profileDir, 'package.json')
const linkDest = path.join(profileDir, 'node_modules', PKG_NAME)

if (!fs.existsSync(pkgPath)) {
  console.error(`[aether-prism] DSH profile not found: ${pkgPath}`)
  process.exit(1)
}

const raw = fs.readFileSync(pkgPath, 'utf8')
const pkg = JSON.parse(raw)
pkg.dependencies = pkg.dependencies || {}
pkg.dsh = pkg.dsh || {}
pkg.dsh.profile = pkg.dsh.profile || {}
pkg.dsh.profile.bundles = Array.isArray(pkg.dsh.profile.bundles) ? pkg.dsh.profile.bundles : []

const backupPath = `${pkgPath}.bak-aether-${Date.now()}`
fs.writeFileSync(backupPath, raw, 'utf8')

if (UNLINK) {
  delete pkg.dependencies[PKG_NAME]
  pkg.dsh.profile.bundles = pkg.dsh.profile.bundles.filter((b) => b !== PKG_NAME)
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8')
  if (fs.existsSync(linkDest)) {
    fs.rmSync(linkDest, { recursive: true, force: true })
  }
  console.log(`[aether-prism] unlinked from profile "${PROFILE}" (backup: ${path.basename(backupPath)})`)
  process.exit(0)
}

const normalizedRoot = ROOT.replace(/\\/g, '/')
pkg.dependencies[PKG_NAME] = `link:${normalizedRoot}`
if (!pkg.dsh.profile.bundles.includes(PKG_NAME)) {
  pkg.dsh.profile.bundles.push(PKG_NAME)
}
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8')

fs.mkdirSync(path.dirname(linkDest), { recursive: true })
if (fs.existsSync(linkDest)) {
  fs.rmSync(linkDest, { recursive: true, force: true })
}
fs.symlinkSync(ROOT, linkDest, process.platform === 'win32' ? 'junction' : 'dir')

console.log(`[aether-prism] linked into profile "${PROFILE}" -> ${linkDest}`)
console.log(`[aether-prism] backup saved at: ${backupPath}`)
