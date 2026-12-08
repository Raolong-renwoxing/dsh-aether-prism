import { DSH_DOM } from '@contracts/dom'
import type { GlassAudioSynth } from '@engine/audio'
import type { ObservationBus } from '@engine/bus'
import { findComposerAnchors, isElementVisible } from '../composer-anchor'
import type { AetherClientStore } from '../store'

export interface PixelTrioHandle { cheer(): void; setOverclock(on: boolean): void; dispose(): void }
type PetId = 'deepy' | 'clawd' | 'agy'
type RectSpec = readonly [number, number, number, number, string]

const spriteSvg = (w: number, h: number, vw: number, vh: number, rects: readonly RectSpec[]) =>
  `<svg class="ap-pet-sprite" width="${w}" height="${h}" viewBox="0 0 ${vw} ${vh}" shape-rendering="crispEdges">${rects.map(([x, y, rw, rh, f]) => `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" fill="${f}"/>`).join('')}</svg>`

const DEEPY_SVG = spriteSvg(68, 44, 17, 11, [[6,0,1,1,'#7dd3fc'],[9,0,1,1,'#7dd3fc'],[7,1,2,1,'#bae6fd'],[7,2,1,1,'#38bdf8'],[4,3,8,1,'#60a5fa'],[2,4,11,2,'#3b82f6'],[1,5,12,3,'#2563eb'],[2,8,10,1,'#1d4ed8'],[4,4,3,1,'#93c5fd'],[2,7,7,2,'#bae6fd'],[3,9,5,1,'#7dd3fc'],[3,5,2,2,'#0f172a'],[3,5,1,1,'#ffffff'],[5,6,1,1,'#f9a8d4'],[7,8,2,2,'#1d4ed8'],[13,5,2,2,'#2563eb'],[14,3,2,2,'#38bdf8'],[15,6,2,2,'#1d4ed8']])
const CLAWD_SVG = spriteSvg(52, 44, 13, 11, [[3,1,7,1,'#eda186'],[2,2,9,6,'#d97757'],[0,4,2,2,'#d97757'],[11,4,2,2,'#d97757'],[1,3,1,1,'#eda186'],[11,3,1,1,'#eda186'],[2,7,9,1,'#b85a3a'],[4,4,1,2,'#181210'],[8,4,1,2,'#181210'],[3,6,1,1,'#fecaca'],[9,6,1,1,'#fecaca'],[3,8,1,2,'#b85a3a'],[5,8,1,2,'#b85a3a'],[7,8,1,2,'#b85a3a'],[9,8,1,2,'#b85a3a']])
const AGY_SVG = spriteSvg(52, 48, 13, 12, [[4,0,5,1,'#67e8f9'],[3,1,1,1,'#a78bfa'],[9,1,1,1,'#a78bfa'],[5,2,3,1,'#e0f2fe'],[3,3,7,1,'#a78bfa'],[2,4,9,4,'#7c3aed'],[3,4,7,1,'#c4b5fd'],[3,8,7,1,'#4f46e5'],[5,9,3,1,'#38bdf8'],[4,5,2,2,'#ecfeff'],[7,5,2,2,'#ecfeff'],[5,6,1,1,'#06b6d4'],[8,6,1,1,'#06b6d4'],[3,10,1,1,'#67e8f9'],[6,11,1,1,'#c4b5fd'],[9,10,1,1,'#67e8f9']])

export function mountPixelTrio(store: AetherClientStore, audio: GlassAudioSynth, bus: ObservationBus): PixelTrioHandle {
  let stage: HTMLDivElement | null = null, lastAnchor: HTMLElement | null = null, overclock = false, stacked = false
  let navTimer: ReturnType<typeof setTimeout> | null = null
  const idx: Record<PetId, number> = { deepy: 0, clawd: 0, agy: 0 }
  const bubbleTimers: Partial<Record<PetId, ReturnType<typeof setTimeout>>> = {}
  const activeTimers = new Set<ReturnType<typeof setTimeout>>()

  const after = (fn: () => void, ms: number) => {
    const id = setTimeout(() => { activeTimers.delete(id); if (stage) fn() }, ms)
    activeTimers.add(id)
  }
  const say = (who: PetId, text: string, ms = 3200) => {
    const b = stage?.querySelector<HTMLElement>(`#ap-b-${who}`); if (!b) return
    b.textContent = text; b.classList.add('ap-show')
    if (bubbleTimers[who]) clearTimeout(bubbleTimers[who])
    bubbleTimers[who] = setTimeout(() => b.classList.remove('ap-show'), ms)
  }
  const bounce = (who: PetId, cls: 'ap-hop' | 'ap-spin' = 'ap-hop') => {
    const u = stage?.querySelector<HTMLElement>(`#ap-p-${who}`); if (!u) return
    u.classList.remove('ap-hop', 'ap-spin'); void u.offsetWidth; u.classList.add(cls)
    after(() => u.classList.remove(cls), 580)
  }
  const throwOrb = (from: PetId, to: PetId, label = '🧠 +IQ') => {
    if (!stage) return
    const a = stage.querySelector(`#ap-p-${from}`)?.getBoundingClientRect(), b = stage.querySelector(`#ap-p-${to}`)?.getBoundingClientRect(), sr = stage.getBoundingClientRect()
    if (!a || !b) return
    const orb = document.createElement('span'); orb.className = 'ap-brain-orb'; orb.textContent = label
    orb.style.cssText = `left:0;top:0;--ox0:${Math.round(a.left + a.width * 0.5 - sr.left - 24)}px;--oy0:${Math.round(a.top + 8 - sr.top)}px;--ox1:${Math.round(b.left + b.width * 0.5 - sr.left - 24)}px;--oy1:${Math.round(b.top + 6 - sr.top)}px`
    stage.appendChild(orb); after(() => orb.remove(), 720)
  }

  function anchorStage() {
    if (!stage) return
    if (
      lastAnchor &&
      isElementVisible(lastAnchor) &&
      stage.parentElement === lastAnchor.parentElement &&
      stage.nextElementSibling === lastAnchor
    ) {
      stage.style.display = ''
      return
    }
    const anchors = findComposerAnchors()
    if (anchors?.stackAnchor.parentElement) {
      lastAnchor = anchors.stackAnchor
      stage.classList.remove('ap-pet-floating')
      stage.classList.add('ap-pet-inflow')
      stage.style.display = ''
      lastAnchor.insertAdjacentElement('beforebegin', stage)
    } else {
      lastAnchor = null
      stage.style.display = 'none'
      stage.classList.remove('ap-pet-floating', 'ap-pet-inflow')
      for (const b of stage.querySelectorAll('.ap-pet-bubble.ap-show')) b.classList.remove('ap-show')
      if (stage.isConnected) stage.remove()
    }
  }

  const SCENES: Record<PetId, Array<() => void>> = {
    deepy: [
      () => say('deepy', '1M 上下文全塞我肚子里，小意思 🐋'),
      () => { say('deepy', 'Clawd 别偷瞄我草稿纸，自己推演！'); after(() => { bounce('clawd'); say('clawd', '我就借点智力嘛，小气鲸 🥺') }, 520) },
      () => say('deepy', 'Cache 命中 94%，省的电够吃十顿磷虾 🍤'),
      () => { say('deepy', '来，分你俩每人 4k Thinking Token 💦'); throwOrb('deepy', 'clawd', '🧠 +4K'); after(() => throwOrb('deepy', 'agy', '🧠 +4K'), 160); after(() => { bounce('clawd'); bounce('agy', 'ap-spin') }, 520) },
    ],
    clawd: [
      () => { say('clawd', 'Deepy 兄弟借点智力！我快想冒烟了 🧠'); after(() => { bounce('deepy'); say('deepy', '拿去！4k 思维链，写完记得还 💦'); throwOrb('deepy', 'clawd', '🧠 +IQ'); audio.play(2, 'snap') }, 520); after(() => { bounce('clawd'); say('clawd', '悟了！这就输出极度优雅的代码 ✨') }, 1180) },
      () => { say('clawd', 'Agy 别飞那么高，把 Bug 发射上天！'); after(() => { bounce('agy', 'ap-spin'); say('agy', '反重力已开启，Bug 已入轨 🛸'); audio.play(3, 'detent') }, 540) },
      () => say('clawd', '先别急着写代码，让我写份优雅的 Plan ☕'),
    ],
    agy: [
      () => { say('agy', '借我点智力！我要开 8 个 Subagent 群殴需求 🚀'); after(() => { bounce('deepy'); bounce('clawd'); throwOrb('deepy', 'agy', '⚡ +算力'); throwOrb('clawd', 'agy', '🧡 +优雅'); say('deepy', '又开 Swarm？算力罐要干了！'); say('clawd', '给你加一层审美 Buff 🧡'); audio.play(2, 'snap') }, 520) },
      () => say('agy', '重力已关闭，刚在走马灯光圈上冲了浪 🏄'),
      () => say('agy', '检测到人类点击，切换 300Hz 帅气悬浮 ✦'),
    ],
  }

  function buildStage() {
    if (stage) return anchorStage()
    stage = document.createElement('div')
    stage.id = 'ap-pixel-trio-stage'; stage.className = 'ap-pet-stage ap-pet-inflow'; stage.style.display = 'none'
    stage.innerHTML = `<div class="ap-pet-actions"><button id="ap-btn-iq" class="ap-btn" type="button" title="触发三宠借点智力名场面">🧠 借智力</button><button id="ap-btn-stack" class="ap-btn" type="button" title="三宠叠叠乐">🥞 叠叠乐</button></div><button id="ap-p-deepy" class="ap-pet-unit ap-pet-deepy ${overclock ? 'ap-pet-overclock' : ''}" type="button" title="Deepy · DeepSeek 像素蓝鲸"><span id="ap-b-deepy" class="ap-pet-bubble"></span>${DEEPY_SVG}<span class="ap-pet-name">Deepy</span></button><button id="ap-p-clawd" class="ap-pet-unit ap-pet-clawd" type="button" title="Clawd · Claude 暖橙小宝"><span id="ap-b-clawd" class="ap-pet-bubble"></span>${CLAWD_SVG}<span class="ap-pet-name">Clawd</span></button><button id="ap-p-agy" class="ap-pet-unit ap-pet-agy" type="button" title="Agy · Antigravity 零重力星灵"><span id="ap-b-agy" class="ap-pet-bubble"></span>${AGY_SVG}<span class="ap-pet-name">Agy</span></button>`

    stage.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('button')
      if (!btn || !stage) return
      if (btn.id === 'ap-p-deepy') { bounce('deepy'); audio.play(0, 'detent'); SCENES.deepy[idx.deepy++ % SCENES.deepy.length]() }
      else if (btn.id === 'ap-p-clawd') { bounce('clawd'); audio.play(1, 'detent'); SCENES.clawd[idx.clawd++ % SCENES.clawd.length]() }
      else if (btn.id === 'ap-p-agy') { bounce('agy', 'ap-spin'); audio.play(3, 'detent'); SCENES.agy[idx.agy++ % SCENES.agy.length]() }
      else if (btn.id === 'ap-btn-iq') {
        bounce('clawd'); say('clawd', 'Deepy 救命，借点智力！🧠'); audio.play(1, 'detent')
        after(() => { bounce('deepy'); say('deepy', '给你灌满！Agy 你要不要？💦'); throwOrb('deepy', 'clawd', '🧠 +8K'); audio.play(2, 'detent') }, 480)
        after(() => { bounce('agy', 'ap-spin'); say('agy', '我全都要！三核共振起飞 ✦🚀'); throwOrb('clawd', 'agy', '✨ MAX'); audio.play(3, 'snap') }, 1050)
      } else if (btn.id === 'ap-btn-stack') {
        stacked = !stacked; stage.classList.toggle('ap-stacked', stacked); btn.textContent = stacked ? '💨 散开' : '🥞 叠叠乐'
        audio.play(stacked ? 3 : 0, 'snap')
        if (stacked) { say('deepy', '好重！谁也别乱抖 🐋'); after(() => say('clawd', '叠罗汉算力 ×3！站稳了 🧡'), 260); after(() => say('agy', '我在顶层零重力，其实没重量 ✦'), 520) }
        else { bounce('deepy'); bounce('clawd'); bounce('agy', 'ap-spin'); say('deepy', '呼~ 解放背脊！', 2000) }
      }
    })
    anchorStage()
  }

  function destroyStage() {
    if (navTimer) { clearTimeout(navTimer); navTimer = null }
    for (const id of activeTimers) clearTimeout(id); activeTimers.clear()
    for (const k of Object.keys(bubbleTimers) as PetId[]) { clearTimeout(bubbleTimers[k]); delete bubbleTimers[k] }
    stage?.remove(); stage = null; lastAnchor = null; stacked = false
  }

  const scheduleAnchor = () => { if (stage) bus.scheduleWrite('ap:pet-anchor', anchorStage) }
  const onSidebarClick = (e: MouseEvent) => {
    if (!stage) return
    const t = e.target as HTMLElement | null
    if (!t?.closest(DSH_DOM.SIDEBAR)) return
    scheduleAnchor()
    if (navTimer) clearTimeout(navTimer)
    navTimer = setTimeout(() => { navTimer = null; anchorStage() }, 120)
  }
  const sync = () => { if (store.getPrefs().pixelPets) buildStage(); else destroyStage() }
  const unsubBus = bus.onMutation(scheduleAnchor)
  const unsub = store.subscribe(sync)
  document.addEventListener('click', onSidebarClick, true)
  window.addEventListener('popstate', scheduleAnchor)
  window.addEventListener('hashchange', scheduleAnchor)
  sync()

  return {
    cheer() { if (!stage || !stage.isConnected) return; bounce('deepy'); after(() => bounce('clawd'), 90); after(() => bounce('agy', 'ap-spin'), 170); say('deepy', '满血推演启动！💦', 2200) },
    setOverclock(on) { overclock = on; stage?.querySelector('#ap-p-deepy')?.classList.toggle('ap-pet-overclock', on) },
    dispose() {
      document.removeEventListener('click', onSidebarClick, true)
      window.removeEventListener('popstate', scheduleAnchor)
      window.removeEventListener('hashchange', scheduleAnchor)
      unsubBus(); unsub(); destroyStage()
    },
  }
}
