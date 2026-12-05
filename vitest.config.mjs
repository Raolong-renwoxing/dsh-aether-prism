import { defineConfig } from 'vitest/config'
import fs from 'node:fs'
import path from 'node:path'

/** Load .svg imports as raw text strings identically to esbuild's text loader. */
const rawSvgPlugin = {
  name: 'raw-svg-text',
  enforce: 'pre',
  load(id) {
    const clean = id.split('?')[0]
    if (!clean.endsWith('.svg')) return null
    const raw = fs.readFileSync(clean, 'utf8')
    return `export default ${JSON.stringify(raw)}`
  },
}

export default defineConfig({
  plugins: [rawSvgPlugin],
  resolve: {
    alias: {
      '@contracts': path.resolve(__dirname, 'packages/contracts/src'),
      '@skins': path.resolve(__dirname, 'packages/skins/src'),
      '@engine': path.resolve(__dirname, 'packages/engine/src'),
      '@host': path.resolve(__dirname, 'packages/host/src'),
      '@client': path.resolve(__dirname, 'packages/client/src'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
