import { chromium } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'

const label = (process.argv[2] || 'latest').replace(/[^a-z0-9-]/gi, '')
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const results = []
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'no-preference' })
  await page.addInitScript(() => {
    window.renderWork = { background: 0, ball: 0, logo: 0, other: 0 }
    for (const context of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!context) continue
      for (const method of ['drawArrays', 'drawElements']) {
        const original = context.prototype[method]
        if (!original) continue
        context.prototype[method] = function (...args) {
          const name = this.canvas.classList.contains('darkveil-canvas') ? 'background' : this.canvas.closest('.brand-mark') ? 'logo' : this.canvas.parentElement?.classList.contains('crystalized-ball') ? 'ball' : 'other'
          window.renderWork[name]++
          return original.apply(this, args)
        }
      }
    }
  })
  const session = await page.context().newCDPSession(page)
  await session.send('Performance.enable')
  for (const path of ['/chat', '/files']) {
    await page.goto('http://127.0.0.1:3000' + path)
    await page.locator('.workspace-main').waitFor()
    if (path === '/chat') await page.locator('.crystal-orb .crystalized-ball[data-rendered=true]').waitFor({ timeout: 15000 })
    for (const interaction of ['idle', 'pointer']) {
      const before = (await session.send('Performance.getMetrics')).metrics
      const sample = await page.evaluate(async interaction => {
        const frames = [], tasks = []
        let styleWrites = 0
        const drawStart = { ...window.renderWork }
        const mutations = new MutationObserver(records => {
          styleWrites += records.filter(record => record.target.classList?.contains('magic-bento-surface') || record.target.classList?.contains('magic-bento-fx')).length
        })
        mutations.observe(document.querySelector('.workspace-shell'), { attributes: true, subtree: true, attributeFilter: ['style'] })
        const observer = new PerformanceObserver(list => tasks.push(...list.getEntries().map(entry => entry.duration)))
        observer.observe({ type: 'longtask', buffered: false })
        const started = performance.now()
        await new Promise(resolve => {
          let previous = started
          const tick = now => {
            frames.push(now - previous); previous = now
            if (interaction === 'pointer') {
              const x = 300 + ((now - started) * .3) % (innerWidth - 340)
              window.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: innerHeight * .55, pointerType: 'mouse' }))
            }
            if (now - started < 2500) requestAnimationFrame(tick)
            else resolve()
          }
          requestAnimationFrame(tick)
        })
        mutations.disconnect(); observer.disconnect()
        frames.shift(); frames.sort((a, b) => a - b)
        return {
          durationMs: Math.round(performance.now() - started),
          p95FrameMs: +frames[Math.floor(frames.length * .95)].toFixed(1),
          longTasks: tasks.length,
          styleWrites,
          draws: Object.fromEntries(Object.entries(window.renderWork).map(([key, value]) => [key, value - drawStart[key]])),
          canvasPixels: [...document.querySelectorAll('canvas')].map(canvas => ({ name: canvas.className || (canvas.closest('.brand-mark') ? 'logo' : 'ball'), pixels: canvas.width * canvas.height })),
        }
      }, interaction)
      const after = (await session.send('Performance.getMetrics')).metrics
      for (const name of ['TaskDuration', 'ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration']) sample[name + 'Ms'] = Math.round(((after.find(metric => metric.name === name)?.value || 0) - (before.find(metric => metric.name === name)?.value || 0)) * 1000)
      results.push({ path, interaction, ...sample })
    }
  }
  mkdirSync('artifacts/performance', { recursive: true })
  writeFileSync(`artifacts/performance/${label}.json`, JSON.stringify(results, null, 2))
  console.log(JSON.stringify(results, null, 2))
} finally { await browser.close() }
