#!/usr/bin/env node
/**
 * Capturas del README a partir del chat de ejemplo (#/demo), con Chrome sin
 * ventana y un perfil temporal (no toca los chats del navegador normal).
 *
 * Uso: con la web en marcha (npm run dev o npm run preview),
 *   node scripts/demo/screenshots.mjs http://localhost:5173
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = (process.argv[2] ?? 'http://localhost:5173').replace(/\/$/, '')
// Cualquier Chrome o Chromium vale; CHROME=/ruta para elegir otro.
const CHROME = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  join(homedir(), 'Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
].find((p) => p && existsSync(p))
const OUT = new URL('../../docs/screenshots/', import.meta.url).pathname
const PORT = 9333

/** `scroll`: píxeles hacia arriba desde el final de la conversación, o 'top' para el principio. */
const SHOTS = [
  { name: 'android', lang: 'en', layout: 'mobile', skin: 'android', dark: false, w: 412, h: 892, scroll: 'top' },
  { name: 'iphone', lang: 'en', layout: 'mobile', skin: 'ios', dark: true, w: 393, h: 852, scroll: 1100 },
  { name: 'web', lang: 'en', layout: 'web', skin: 'android', dark: false, w: 1280, h: 800, scroll: 0 },
  { name: 'android-es', lang: 'es', layout: 'mobile', skin: 'android', dark: false, w: 412, h: 892, scroll: 'top' },
  { name: 'iphone-es', lang: 'es', layout: 'mobile', skin: 'ios', dark: true, w: 393, h: 852, scroll: 1100 },
  { name: 'web-es', lang: 'es', layout: 'web', skin: 'android', dark: false, w: 1280, h: 800, scroll: 0 },
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((ok, ko) => {
    ws.onopen = ok
    ws.onerror = ko
  })
  let id = 0
  const pending = new Map()
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    const p = pending.get(msg.id)
    if (!p) return
    pending.delete(msg.id)
    if (msg.error) p.ko(new Error(`${msg.error.message}`))
    else p.ok(msg.result)
  }
  const send = (method, params = {}) =>
    new Promise((ok, ko) => {
      pending.set(++id, { ok, ko })
      ws.send(JSON.stringify({ id, method, params }))
    })
  return { send, close: () => ws.close() }
}

async function main() {
  if (!CHROME) throw new Error('No encuentro Chrome: pásalo con CHROME=/ruta/al/ejecutable')
  mkdirSync(OUT, { recursive: true })
  const profile = mkdtempSync(join(tmpdir(), 'pyroxenes-shots-'))
  const chrome = spawn(
    CHROME,
    ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'],
    { stdio: 'ignore' },
  )
  try {
    let pages
    for (let i = 0; i < 50 && !pages; i++) {
      await sleep(200)
      pages = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json(), () => null)
    }
    const page = pages.find((p) => p.type === 'page')
    const { send, close } = await cdp(page.webSocketDebuggerUrl)
    const evaluate = async (expression) =>
      (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value

    let lang = ''
    for (const [i, s] of SHOTS.entries()) {
      // Cada idioma, con la base de datos vacía: en la lista sólo sale su chat.
      if (s.lang !== lang) {
        await send('Storage.clearDataForOrigin', { origin: BASE, storageTypes: 'indexeddb,local_storage' })
        lang = s.lang
      }
      await send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: 2, mobile: s.layout === 'mobile' })
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: s.dark ? 'dark' : 'light' }] })
      await send('Page.navigate', { url: `${BASE}/` })
      await sleep(800)
      const prefs = { mobileSkin: s.skin, layout: s.layout, lang: s.lang, theme: 'system', fontSize: 'medium' }
      await evaluate(`localStorage.setItem('recreacion-prefs', ${JSON.stringify(JSON.stringify(prefs))})`)
      // Carga completa (no sólo cambio de #) para que lea las preferencias nuevas.
      await send('Page.navigate', { url: `${BASE}/?shot=${i}#/demo` })
      for (let i = 0; i < 60; i++) {
        await sleep(250)
        if (await evaluate(`location.hash.startsWith('#/c/') && !!document.querySelector('.chat-body [data-virtuoso-scroller]')`)) break
      }
      await sleep(1500)
      if (s.scroll) {
        // La conversación se queda pegada al final hasta que el usuario la toca: simulamos la rueda.
        await evaluate(`(() => {
          document.querySelector('.chat-body').dispatchEvent(new WheelEvent('wheel', { bubbles: true }))
          const el = document.querySelector('.chat-body [data-virtuoso-scroller]')
          el.scrollTop = ${s.scroll === 'top' ? 0 : `el.scrollHeight - el.clientHeight - ${s.scroll}`}
        })()`)
        await sleep(1500)
      }
      const { data } = await send('Page.captureScreenshot', { format: 'png' })
      writeFileSync(join(OUT, `${s.name}.png`), Buffer.from(data, 'base64'))
      console.log(`${s.name}.png`)
    }
    close()
  } finally {
    chrome.kill()
    await sleep(300)
    rmSync(profile, { recursive: true, force: true })
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
