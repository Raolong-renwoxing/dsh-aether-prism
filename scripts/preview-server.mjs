#!/usr/bin/env node
/**
 * Local end-to-end preview server that runs BOTH:
 *  - The real compiled Host half (lib/host/index.js)
 *  - The real compiled Client bundle (lib/client.js) inside a simulated DSH DOM shell
 */
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PORT = Number(process.env.PORT || 4173)

const hostMod = await import(pathToFileURL(path.join(ROOT, 'lib/host/index.js')).href)

const registeredRoutes = []
const mockWebServer = {
  register(route) {
    registeredRoutes.push(route)
    return () => {
      const i = registeredRoutes.indexOf(route)
      if (i >= 0) registeredRoutes.splice(i, 1)
    }
  },
}

hostMod.apply({ webServer: mockWebServer, logger: console })

const SHELL_HTML = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>DSH Aether Prism — 真实插件双半联调预览</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { min-height: 100vh; display: flex; flex-direction: column; }
    .shell { display: flex; flex: 1; min-height: 100vh; }
    aside { width: 240px; border-right: 1px solid var(--ap-border, #222); padding: 16px; background: var(--ap-sidebar, #08090c); }
    main { flex: 1; display: flex; flex-direction: column; padding-bottom: 130px; }
    [data-slot="conversation.header"] { padding: 12px 20px; border-bottom: 1px solid var(--ap-border, #222); display: flex; justify-content: space-between; font-size: 13px; }
    .stream { flex: 1; max-width: 820px; width: 100%; margin: 20px auto; padding: 0 20px; display: grid; gap: 16px; }
    .card { padding: 16px; border-radius: var(--ap-radius, 14px); border: 1px solid var(--ap-border, #222); background: var(--ap-surface, #11141d); line-height: 1.6; font-size: 14px; }
    pre { margin-top: 10px; border-radius: 10px; overflow: auto; border: 1px solid var(--ap-border, #222); background: var(--ap-sidebar, #08090c); }
    pre code { display: block; padding: 12px; font-family: var(--ap-font-mono, monospace); font-size: 12px; }
    [data-slot="conversation.composer"] { max-width: 780px; width: calc(100% - 40px); margin: 0 auto 74px; border-radius: var(--ap-radius, 14px); background: var(--ap-surface, #11141d); padding: 14px; }
    textarea { width: 100%; background: transparent; border: none; outline: none; color: inherit; font: inherit; resize: none; }
  </style>
</head>
<body>
  <div class="shell" data-slot="root">
    <aside data-slot="sidebar" data-ap-sidebar="1">
      <div style="font-weight:700;margin-bottom:12px;">DSH Desktop 联调宿主</div>
      <div style="font-size:12px;color:var(--ap-muted,#8f99b2);display:grid;gap:8px;">
        <div>● 按 <code>Alt+Z</code> 收放侧栏聚焦</div>
        <div>● 按 <code>Alt+Shift+P</code> 打开外观工作室</div>
        <div>● 按 <code>Alt+↑/↓</code> 导轨切换轮次</div>
        <div>● 点击三只像素宠物触发「借点智力」</div>
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--ap-border,#222);display:grid;gap:6px;">
          <div style="font-weight:600;color:var(--ap-fg,#eee);">实时上下文切换测试</div>
          <button type="button" onclick="window.__SIM_SESSION__('全新空白对话', 0, 0, 0)">切换到新对话 (0%)</button>
          <button type="button" onclick="window.__SIM_SESSION__('架构重构会话', 28.5, 96.2, 168.4)">切换到中负载 (28.5%)</button>
          <button type="button" onclick="window.__SIM_SESSION__('超长调试会话', 84.0, 91.5, 118.2)">切换到高负载 (84%)</button>
        </div>
      </div>
    </aside>
    <main>
      <div data-slot="conversation.header">
        <strong>DSH Aether Prism · 真实编译产物联调</strong>
        <span style="font-family:monospace;color:var(--ap-muted,#8f99b2);">Host + Client Live</span>
      </div>
      <div class="stream" data-chat-flow="1">
        <div class="card" data-chat-flow-key="t1" data-ap-turn="1" data-ap-turn-title="DSH 原生双半架构验证">
          <strong>Turn #1 · 真实 Host + Client 联调</strong>
          <p style="margin-top:6px;">当前页面直接加载 <code>lib/client.js</code>（通过 <code>window.__ModuleLoader__.load</code>）并连接 <code>lib/host/index.js</code> 提供的真实 <code>/aether-prism/*</code> 路由，读取你本机 <code>~/.dsh/profiles/desktop/cordis.patch.yml</code> 的真实模型列表！</p>
        </div>
        <div class="card" data-chat-flow-key="t2" data-ap-turn="2" data-ap-turn-title="长代码块吸顶与折叠测试">
          <strong>Turn #2 · 长代码块吸顶与折叠测试（自动增强）</strong>
          <pre><code class="language-typescript">${Array.from({ length: 56 }, (_, i) => `const line${String(i + 1).padStart(2, '0')} = 'DSH Aether Prism Zero-GC Fluid Optics Engine';`).join('\n')}</code></pre>
        </div>
      </div>
      <div data-slot="conversation.composer">
        <textarea rows="2" placeholder="聚焦这里观察输入框四周走马灯光圈提速，按 Alt+Shift+P 打开外观工作室…"></textarea>
      </div>
      <div data-composer-dock="1">
        <span data-slot="conversation.composer.dock">
          <span id="sim-cache">缓存命中 94.2%</span>
          <span id="sim-tps">142.8 tok/s</span>
        </span>
        <span id="sim-ctx" style="--dsh-context-ratio: 0.34"><button aria-haspopup="dialog">34%</button></span>
      </div>
    </main>
  </div>
  <script>
    window.__SIM_SESSION__ = function(title, pct, cache, tps) {
      const hdr = document.querySelector('[data-slot="conversation.header"] strong');
      if (hdr) hdr.textContent = title;
      const ctx = document.getElementById('sim-ctx');
      if (ctx) {
        ctx.setAttribute('style', '--dsh-context-ratio: ' + (pct / 100));
        ctx.querySelector('button').textContent = pct + '%';
      }
      const cEl = document.getElementById('sim-cache');
      if (cEl) cEl.textContent = cache > 0 ? ('缓存命中 ' + cache + '%') : '新会话';
      const tEl = document.getElementById('sim-tps');
      if (tEl) tEl.textContent = tps > 0 ? (tps + ' tok/s') : '待机';
    };
    // Simulate DSH 0.2.2-rc.5 __ModuleLoader__ bootstrap
    window.__ModuleLoader__ = {
      load(entry) {
        const mod = entry.factory(() => ({}));
        if (typeof mod.apply === 'function') {
          window.__AP_DISPOSE__ = mod.apply({ effect() {} });
        }
      }
    };
  </script>
  <script src="/plugins/dsh-aether-prism/client.js"></script>
</body>
</html>`

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`)
  for (const r of registeredRoutes) {
    if ((r.kind === 'exact' && url.pathname === r.path) || (r.kind === 'prefix' && (url.pathname === r.path || url.pathname.startsWith(r.path + '/')))) {
      await r.handler(req, res)
      return
    }
  }
  if (url.pathname === '/plugins/dsh-aether-prism/client.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' })
    res.end(fs.readFileSync(path.join(ROOT, 'lib/client.js')))
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(SHELL_HTML)
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[aether-prism] live preview ready at http://127.0.0.1:${PORT}`)
})
