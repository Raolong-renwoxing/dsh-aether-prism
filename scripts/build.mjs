#!/usr/bin/env node
/**
 * Dual-half build pipeline for dsh-aether-prism:
 *  1. Host half   -> lib/host/index.js (Node ESM Cordis plugin)
 *  2. Client half -> lib/client.js     (DSH 0.2.2-rc.5 lazy-CJS __ModuleLoader__ envelope)
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import esbuild from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const LIB_DIR = path.join(ROOT, 'lib')
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
const WATCH = process.argv.includes('--watch')

const aliases = {
  '@contracts': path.join(ROOT, 'packages/contracts/src'),
  '@skins': path.join(ROOT, 'packages/skins/src'),
  '@engine': path.join(ROOT, 'packages/engine/src'),
  '@host': path.join(ROOT, 'packages/host/src'),
  '@client': path.join(ROOT, 'packages/client/src'),
}

/** Resolve TS path aliases inside esbuild cleanly across Windows/POSIX. */
const aliasPlugin = {
  name: 'aether-alias',
  setup(build) {
    for (const [prefix, targetDir] of Object.entries(aliases)) {
      const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(`^${escaped}/(.+)$`)
      build.onResolve({ filter: re }, (args) => {
        const sub = args.path.slice(prefix.length + 1).replace(/\.js$/, '')
        for (const ext of ['.ts', '.tsx', '.js', '/index.ts']) {
          const candidate = path.join(targetDir, sub + ext)
          if (fs.existsSync(candidate)) return { path: candidate }
        }
        return { path: path.join(targetDir, sub + '.ts') }
      })
    }
  },
}

const clientBanner = `;(() => {
const __apMakeFactory = () => function(require) {
const module = { exports: {} };
const exports = module.exports;
`

const clientFooter = `
return module.exports;
};
if (typeof window !== 'undefined' && window.__ModuleLoader__ && typeof window.__ModuleLoader__.load === 'function') {
  window.__ModuleLoader__.load({ id: ${JSON.stringify(PKG.name)}, factory: __apMakeFactory() });
} else if (typeof window !== 'undefined') {
  window.__DSH_AETHER_PRISM_FACTORY__ = __apMakeFactory();
}
})();
`

const buildStamp = `${PKG.version}-${Date.now().toString(36)}`

async function buildAll() {
  fs.mkdirSync(path.join(LIB_DIR, 'host'), { recursive: true })

  const hostOptions = {
    entryPoints: [path.join(ROOT, 'packages/host/src/index.ts')],
    outfile: path.join(LIB_DIR, 'host/index.js'),
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    sourcemap: true,
    external: ['@deepseek-ai/*', 'node:*'],
    plugins: [aliasPlugin],
    define: {
      __BUILD_ID__: JSON.stringify(buildStamp),
      __PKG_VERSION__: JSON.stringify(PKG.version),
    },
  }

  const clientOptions = {
    entryPoints: [path.join(ROOT, 'packages/client/src/entry.ts')],
    outfile: path.join(LIB_DIR, 'client.js'),
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    target: 'chrome124',
    sourcemap: true,
    minify: !WATCH,
    loader: { '.svg': 'text' },
    banner: { js: clientBanner },
    footer: { js: clientFooter },
    plugins: [aliasPlugin],
    define: {
      __BUILD_ID__: JSON.stringify(buildStamp),
      __PKG_VERSION__: JSON.stringify(PKG.version),
    },
  }

  if (WATCH) {
    const [hCtx, cCtx] = await Promise.all([esbuild.context(hostOptions), esbuild.context(clientOptions)])
    await Promise.all([hCtx.watch(), cCtx.watch()])
    console.log(`[aether-prism] watching host + client (${buildStamp})...`)
    return
  }

  const t0 = performance.now()
  await Promise.all([esbuild.build(hostOptions), esbuild.build(clientOptions)])
  const hostSize = fs.statSync(hostOptions.outfile).size
  const clientSize = fs.statSync(clientOptions.outfile).size
  console.log(
    `[aether-prism] built in ${(performance.now() - t0).toFixed(0)}ms ` +
    `| host: ${(hostSize / 1024).toFixed(1)} KB | client: ${(clientSize / 1024).toFixed(1)} KB`
  )
}

buildAll().catch((err) => {
  console.error('[aether-prism] build failed:', err)
  process.exit(1)
})
