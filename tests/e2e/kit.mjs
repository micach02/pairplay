// Shared e2e kit: builds the real app, serves it, launches Chrome and answers Supabase
// calls from the real SQL engine (see fakeBackend.mjs).
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'
import { API, ANON, startBackend, serveDist } from './fakeBackend.mjs'

const root = path.resolve(import.meta.dirname, '../..')
export const OUT = path.join(root, 'tests/e2e/screenshots')
export const PORT = 4173
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p))

export async function createKit({ skipBuild = false } = {}) {
  if (!CHROME) throw new Error('No Chrome/Edge found. Set CHROME_PATH.')
  fs.mkdirSync(OUT, { recursive: true })
  const results = []
  const ok = (name) => { results.push(['PASS', name]); console.log('  ✓', name) }
  const fail = (name, e) => { results.push(['FAIL', name, e]); console.error('  ✗', name, '\n    ', e?.message || e) }

  if (!skipBuild) {
    console.log('Building app for e2e…')
    execSync('npx vite build --outDir dist-e2e --emptyOutDir', { cwd: root, stdio: 'pipe', env: { ...process.env, VITE_SUPABASE_URL: API, VITE_SUPABASE_ANON_KEY: ANON, VITE_SITE_URL: `http://127.0.0.1:${PORT}` } })
  }
  const backend = await startBackend()
  const server = await serveDist(path.join(root, 'dist-e2e'), PORT)
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--disable-gpu'] })

  /** One "device": an isolated browser context (own storage) signed in as `u`. */
  async function openDevice(u, { mobile = false, name } = {}) {
    const ctx = await browser.createBrowserContext()
    const page = await ctx.newPage()
    await page.setViewport(mobile ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 860 })
    if (u) await page.evaluateOnNewDocument((session) => localStorage.setItem('sb-127-auth-token', JSON.stringify(session)), u.session)
    await page.setRequestInterception(true)
    page.on('request', async (req) => {
      if (req.url().startsWith(API)) {
        try { return req.respond(await backend.handle(req)) } catch (e) { return req.respond({ status: 500, body: String(e) }) }
      }
      return req.continue()
    })
    const errors = []
    page.on('pageerror', (e) => { errors.push(e); fail(`[${name}] uncaught page error`, e) })
    page.on('console', (m) => {
      if (m.type() === 'error' && !/WebSocket|ERR_CONNECTION|realtime|Failed to load resource/i.test(m.text())) console.log(`    [${name} console.error]`, m.text().slice(0, 200))
    })
    return { page, ctx, name, u, errors }
  }

  async function wait(page, text, timeout = 20000) {
    try {
      await page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t.toLowerCase()), { timeout }, text)
    } catch {
      const seen = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 400))
      throw new Error(`waiting for "${text}" but the page shows: ${seen}`)
    }
  }
  async function click(page, label, { exact = false } = {}) {
    const handle = await page.waitForFunction(
      (l, ex) => [...document.querySelectorAll('button, a, [role=radio], [role=button]')].find((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true' && (ex ? b.innerText.trim().toLowerCase() === l.toLowerCase() : b.innerText.toLowerCase().includes(l.toLowerCase()))),
      { timeout: 15000 }, label, exact,
    )
    await handle.asElement().click()
  }
  async function pickOption(page, i) {
    await page.waitForFunction((n) => document.querySelectorAll('[role=radio]').length > n, { timeout: 15000 }, i)
    await page.$$eval('[role=radio]', (els, n) => els[n].click(), i)
  }
  const shot = async (d, name) => { await new Promise((r) => setTimeout(r, 1200)); return d.page.screenshot({ path: path.join(OUT, `${name}.png`) }) }
  async function scenario(name, fn) {
    try { await fn(); ok(name) } catch (e) { fail(name, e) }
  }
  async function finish() {
    await browser.close()
    server.close()
    const failed = results.filter((r) => r[0] === 'FAIL')
    console.log(`
${results.length - failed.length}/${results.length} e2e scenarios passed. Screenshots: ${OUT}`)
    if (backend.log.errors.length) console.log('server-side RPC rejections seen (many are expected negative tests):', [...new Set(backend.log.errors.map((e) => `${e.fn}:${e.message}`))].join(', '))
    return failed.length
  }
  return { backend, PORT, openDevice, wait, click, pickOption, shot, scenario, finish, fail }
}
