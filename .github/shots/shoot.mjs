// Temporary: before and after screenshots of the Follow button and the Embed tab, embeds framed by another
// site, and an axe check of the dialogs and the embeds in light and dark.
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium, firefox } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const axeSource = readFileSync('/tmp/node_modules/axe-core/axe.min.js', 'utf8')
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const OTHER_SITE = 'http://127.0.0.1:3400'
const SETTLE_MS = 600
const sizes = { desktop: { width: 1280, height: 860 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const NAR = 'national-association-of-realtors-political-action-committee'
const PAGES = {
  'record': '/officials/ruben-gallego?cycle=2026', 'donor': `/donors/${NAR}?cycle=2026`, 'race': '/races/az/house-06/2026',
  'bill': '/bills/119/s-1582', 'lobbying': '/lobbying/coinbase', 'firm': '/lobbying/firms/franklin-square-group'
}
// Another site: shows whatever frame code it is given.
http.createServer((req, res) => {
  const { searchParams } = new URL(req.url, OTHER_SITE)
  res.writeHead(200, { 'content-type': 'text/html' })
  res.end(`<!doctype html><meta name=viewport content="width=device-width"><title>Another site</title><body style="margin:24px;font:18px/1.5 Georgia;max-width:680px"><h1>The Example Gazette</h1><p>A story on another site, with the card in the middle of it.</p>${searchParams.get('code') ?? ''}<p>The story goes on under the card.</p>`)
}).listen(3400, '127.0.0.1')
const onOtherSite = code => `${OTHER_SITE}/?code=${encodeURIComponent(code)}`

const browser = await chromium.launch()
const problems = []
async function open(url, size = 'desktop', theme = 'light', from = browser) {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size] ?? size
  const ctx = await from.newContext({ viewport, deviceScaleFactor, colorScheme: theme, ...(isMobile && { isMobile }), ...(from === browser && { permissions: ['clipboard-read', 'clipboard-write'] }) })
  await ctx.addInitScript((t) => { try { localStorage.setItem('pt-theme', t) } catch { /* sandboxed */ } }, theme)
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !/Blocked script execution|postMessage|fonts\/none|frame-ancestors|status of 404|Framing/.test(m.text()) && problems.push(`${url.slice(0, 90)} ${m.text()}`))
  page.on('pageerror', e => problems.push(`${url.slice(0, 90)} ${e.message}`))
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  return page
}
/** An embed runs no script, not even axe's: the same markup is checked in a page of its own. */
async function auditEmbed(src, name, theme) {
  const page = await open(BASE.after + '/embed/fonts/none', 'desktop', theme)
  await page.setContent(await (await fetch(src)).text())
  await audit(page, name, 'body')
}
async function audit(page, name, root) {
  await page.evaluate(axeSource)
  const { violations } = await page.evaluate(r => window.axe.run(r, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }), root)
  for (const v of violations) problems.push(`axe ${name} ${v.id}: ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.failureSummary?.split('\n')[1] ?? ''}`).join(' || ')} (${v.nodes.length})`)
}
const button = (page, name) => page.getByRole('main').getByRole('button', { name, exact: true })
async function openEmbedTab(page) {
  await button(page, 'Share').click()
  await page.getByRole('tab', { name: 'Embed' }).click()
  await page.frameLocator('[role=dialog] iframe').getByRole('link', { name: 'Full page and sources' }).waitFor()
  await page.waitForTimeout(SETTLE_MS)
}
const codeIn = page => page.getByRole('dialog').getByLabel('Code to paste into a web page').inputValue()
const local = code => code.replaceAll('https://pac-track.com', BASE.after)

const jobs = []
for (const [size, theme] of [['desktop', 'light'], ['desktop', 'dark'], ['phone', 'light'], ['phone', 'dark']]) {
  jobs.push(async () => {
    const shot = (page, name) => page.screenshot({ path: `${out}/${name}-${size}-${theme}.png` })
    for (const [state, base] of Object.entries(BASE)) {
      const page = await open(base + PAGES.record, size, theme)
      await shot(page, `record-${state}`)
      await button(page, 'Share').click()
      await page.waitForFunction(() => document.querySelector('[role=dialog] img')?.naturalWidth === 1200)
      await page.waitForTimeout(SETTLE_MS)
      await shot(page, `share-${state}`)
      if (state === 'after') await audit(page, `share-${size}-${theme}`, '[role=dialog]')
    }
    const page = await open(BASE.after + PAGES.record, size, theme)
    await button(page, 'Follow with RSS').click()
    await page.getByRole('dialog').waitFor()
    await page.waitForTimeout(SETTLE_MS)
    await audit(page, `follow-${size}-${theme}`, '[role=dialog]')
    await shot(page, 'follow')
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await openEmbedTab(page)
    await audit(page, `embed-tab-${size}-${theme}`, '[role=dialog]')
    await shot(page, 'embed-tab')
    const wide = await page.evaluate(() => document.querySelector('[role=dialog]').scrollWidth - document.querySelector('[role=dialog]').clientWidth)
    if (wide > 0) problems.push(`embed tab scrolls sideways by ${wide}px, ${size}`)
    const host = await open(onOtherSite(local(await codeIn(page))), size, theme)
    await shot(host, 'other-site')
  })
}
for (const [name, route] of Object.entries(PAGES)) {
  jobs.push(async () => {
    for (const state of ['before', 'after']) {
      if (name !== 'donor') break
      const page = await open(BASE[state] + route)
      await page.screenshot({ path: `${out}/donor-header-${state}-desktop-light.png`, clip: { x: 0, y: 0, width: 1280, height: 420 } })
    }
    const page = await open(BASE.after + route)
    await openEmbedTab(page)
    const code = local(await codeIn(page))
    const height = Number(code.match(/height="(\d+)"/)[1])
    const src = code.match(/src="([^"]+)"/)[1].replaceAll('&amp;', '&')
    for (const width of [600, 340, 300]) {
      const embed = await open(src, { width, height })
      const tall = await embed.evaluate(() => document.documentElement.scrollHeight)
      const side = await embed.evaluate(() => document.documentElement.scrollWidth)
      const needed = await embed.evaluate(() => document.querySelector('.note').getBoundingClientRect().bottom + document.querySelector('footer').offsetHeight + 16)
      console.log(`${name} at ${width}: frame ${height}, needs ${Math.round(needed)}`)
      if (tall > height) problems.push(`${name} embed at ${width} is ${tall - height}px too tall`)
      if (side > width) problems.push(`${name} embed at ${width} scrolls sideways`)
      if (width === 600) {
        await embed.screenshot({ path: `${out}/embed-${name}.png` })
        for (const theme of ['light', 'dark']) {
          await auditEmbed(src, `embed-${name}-${theme}`, theme)
        }
      }
    }
  })
}
const check = (name, fn) => jobs.push(async () => {
  try {
    await fn()
    console.log('ok', name)
  } catch (e) {
    problems.push(`${name}: ${e.message}`)
  }
})
check('follow: keyboard only, copies the address, gives focus back, and the page names its feed', async () => {
  const page = await open(BASE.after + '/officials/ruben-gallego')
  await button(page, 'Follow with RSS').focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Copy', exact: true }).focus()
  await page.keyboard.press('Enter')
  await dialog.getByRole('button', { name: 'Copied' }).waitFor()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'https://pac-track.com/officials/ruben-gallego/feed.xml')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.waitForTimeout(SETTLE_MS)
  assert.equal(await button(page, 'Follow with RSS').evaluate(e => e === document.activeElement), true)
  assert.equal(await page.locator('link[type="application/rss+xml"]').getAttribute('href'), '/officials/ruben-gallego/feed.xml')
})
check('feeds are well-formed, and pages without one have no button', async () => {
  const page = await open(BASE.after + PAGES.bill)
  assert.equal(await button(page, 'Follow with RSS').count(), 0)
  for (const path of ['/officials/ruben-gallego', `/donors/${NAR}`]) {
    const xml = await (await fetch(`${BASE.after}${path}/feed.xml`)).text()
    const [errors, items] = await page.evaluate((x) => {
      const doc = new DOMParser().parseFromString(x, 'application/xml')
      return [doc.querySelectorAll('parsererror').length, [...doc.querySelectorAll('item title')].map(t => t.textContent)]
    }, xml)
    assert.equal(errors, 0)
    console.log(`  ${path}: ${items.length} entries`)
  }
})
check('colors: the select changes the frame and the code', async () => {
  const page = await open(BASE.after + PAGES.record)
  await openEmbedTab(page)
  await page.getByRole('dialog').getByRole('combobox', { name: 'Colors' }).click()
  await page.getByRole('option', { name: 'Dark' }).click()
  assert.match(await codeIn(page), /cycle=2026&amp;theme=dark"/)
  assert.equal(await page.frameLocator('[role=dialog] iframe').locator('html').getAttribute('data-theme'), 'dark')
})
for (const type of [chromium, firefox]) {
  check(`another site, ${type.name()}: an embed shows with its fonts and nothing else to reach; our other pages are refused`, async () => {
    const from = type === chromium ? browser : await type.launch()
    const page = await open(onOtherSite(`<iframe src="${BASE.after}/embed/officials/ruben-gallego?cycle=2026" width="600" height="640"></iframe>`), 'desktop', 'light', from)
    const frame = page.frames()[1]
    await frame.getByRole('link', { name: 'Ruben Gallego' }).waitFor()
    const state = await frame.evaluate(() => {
      let storage = 'open'
      try { localStorage.getItem('x') } catch { storage = 'refused' }
      return { origin: self.origin, storage, fonts: [...document.fonts].filter(f => f.status === 'loaded').length }
    })
    console.log(`  ${type.name()}: ${JSON.stringify(state)}`)
    assert.equal(state.origin, 'null')
    assert.equal(state.storage, 'refused')
    if (type === chromium) assert.equal(state.fonts, 4)
    const refused = await open(onOtherSite(`<iframe src="${BASE.after}/officials/ruben-gallego" width="600" height="640"></iframe>`), 'desktop', 'light', from)
    assert.equal(await refused.frameLocator('iframe').getByText('Ruben Gallego').count(), 0)
    if (from !== browser) await from.close()
  })
}
check('a link in an embed opens the page in a new tab', async () => {
  const page = await open(onOtherSite(`<iframe src="${BASE.after}/embed/officials/ruben-gallego?cycle=2026" width="600" height="640"></iframe>`))
  await page.context().route('https://pac-track.com/**', r => r.fulfill({ body: 'ok' }))
  const [tab] = await Promise.all([page.context().waitForEvent('page'), page.frames()[1].getByRole('link', { name: 'Full page and sources' }).click()])
  assert.equal(tab.url(), 'https://pac-track.com/officials/ruben-gallego?cycle=2026')
})
check('an address with no card says so in the frame', async () => {
  const page = await open(onOtherSite(`<iframe src="${BASE.after}/embed/officials/nobody?cycle=2026" width="600" height="300"></iframe>`))
  await page.frames()[1].getByText('This card is not on pac-track.').first().waitFor()
})
const AT_ONCE = 4
const next = jobs.values()
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (const job of next) await job().catch(e => problems.push(e.message))
}))
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
process.exit(0)
