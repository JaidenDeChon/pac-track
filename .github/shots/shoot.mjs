// Temporary: before and after screenshots of the Download and Share buttons, a keyboard walk-through that
// saves files and pictures, and an axe check of the open menu and dialog in light and dark.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const axeSource = readFileSync('/tmp/node_modules/axe-core/axe.min.js', 'utf8')
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SETTLE_MS = 600
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const NAR = 'national-association-of-realtors-political-action-committee'
const RECORD = '/officials/ruben-gallego?cycle=2026'
const CARDS = {
  official: '/officials/ruben-gallego?cycle=2026', donor: `/donors/${NAR}?cycle=2026`, race: '/races/az/house-06/2026',
  bill: '/bills/119/s-1582', lobbying: '/lobbying/coinbase', site: '/site'
}
const browser = await chromium.launch()
const problems = []

async function open(state, route, size, theme) {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size]
  const ctx = await browser.newContext({ viewport, isMobile, deviceScaleFactor, colorScheme: theme, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addInitScript(t => localStorage.setItem('pt-theme', t), theme)
  const page = await ctx.newPage()
  page.setDefaultTimeout(6000)
  page.on('console', m => ['error', 'warning'].includes(m.type()) && problems.push(`${state}${route} ${m.text()}`))
  page.on('pageerror', e => problems.push(`${state}${route} ${e.message}`))
  await page.goto(`${BASE[state]}${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  return page
}
async function audit(page, name, root = 'body') {
  await page.evaluate(axeSource)
  const { violations } = await page.evaluate(r => window.axe.run(r, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }), root)
  for (const v of violations) problems.push(`axe ${name} ${v.id}: ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.failureSummary?.split('\n')[1] ?? ''}`).join(' || ')} (${v.nodes.length})`)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (wide > 0) problems.push(`${name} scrolls sideways by ${wide}px`)
}
const button = (page, name) => page.getByRole('main').getByRole('button', { name, exact: true })
const pictureShown = page => page.waitForFunction(() => {
  const img = document.querySelector('[role=dialog] img')
  return img?.complete && img.naturalWidth === 1200
})
const jobs = []
for (const theme of ['light', 'dark']) {
  for (const size of ['desktop', 'phone']) {
    jobs.push(async () => {
      const shot = (page, name, opts) => page.screenshot({ path: `${out}/${name}-${size}-${theme}.png`, ...opts })
      const before = await open('before', RECORD, size, theme)
      await shot(before, 'record-before')
      const page = await open('after', RECORD, size, theme)
      await shot(page, 'record-after')
      await button(page, 'Download CSV').click()
      await page.getByRole('menu').waitFor()
      await page.waitForTimeout(SETTLE_MS)
      await audit(page, `menu-${size}-${theme}`, '[role=menu]')
      await shot(page, 'download-menu')
      await page.keyboard.press('Escape')
      await page.getByRole('menu').waitFor({ state: 'hidden' })
      await button(page, 'Share').click()
      await pictureShown(page)
      await page.waitForTimeout(SETTLE_MS)
      await audit(page, `share-${size}-${theme}`, '[role=dialog]')
      await shot(page, 'share-dialog')
    })
  }
}
for (const [state, size, theme] of [['before', 'desktop', 'light'], ['after', 'desktop', 'light'], ['before', 'phone', 'dark'], ['after', 'phone', 'dark']]) {
  jobs.push(async () => {
    for (const [name, route] of [['officials-list', '/officials?state=az'], ['donors-list', '/donors'], ['lobbying-list', '/lobbying']]) {
      const page = await open(state, route, size, theme)
      if (state === 'after') await button(page, 'Download CSV').waitFor()
      await audit(page, `${name}-${state}-${size}-${theme}`, 'main')
      await page.screenshot({ path: `${out}/${name}-${state}-${size}-${theme}.png` })
    }
  })
}
for (const [name, route] of [['donor', CARDS.donor], ['race', CARDS.race], ['bill', CARDS.bill], ['lobbying', CARDS.lobbying], ['firm', '/lobbying/firms/franklin-square-group'], ['pac-money', '/officials/ruben-gallego/pac-money']]) {
  jobs.push(async () => {
    for (const state of ['before', 'after']) {
      const top = await open(state, route, 'desktop', 'light')
      await top.screenshot({ path: `${out}/${name}-header-${state}-desktop-light.png`, clip: { x: 0, y: 0, width: 1280, height: 420 } })
    }
    const page = await open('after', route, 'phone', 'light')
    await audit(page, `${name}-header`, 'main')
    await button(page, 'Download CSV').click()
    await page.getByRole('menu').waitFor()
    await page.waitForTimeout(SETTLE_MS)
    await page.screenshot({ path: `${out}/${name}-menu-phone-light.png` })
    const files = await page.getByRole('menuitem').allTextContents()
    console.log(name, files.join(' | '))
    await page.getByRole('menuitem').first().press('Escape')
    await button(page, 'Share').click()
    await pictureShown(page)
  })
}
for (const [name, path] of Object.entries(CARDS)) {
  jobs.push(async () => {
    const res = await fetch(`${BASE.after}/api/cards${path}`)
    assert.equal(res.status, 200)
    writeFileSync(`${out}/card-${name}.png`, Buffer.from(await res.arrayBuffer()))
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
const textOf = async (download) => {
  const path = await download.path()
  return readFileSync(path, 'utf8')
}
check('every file on the record page saves, keyboard only', async () => {
  const page = await open('after', RECORD, 'desktop', 'light')
  const trigger = button(page, 'Download CSV')
  await trigger.focus()
  await page.keyboard.press('Enter')
  const count = await page.getByRole('menuitem').count()
  await page.keyboard.press('Escape')
  for (let i = 0; i < count; i++) {
    await trigger.focus()
    await page.keyboard.press('Enter')
    await page.getByRole('menuitem').first().waitFor()
    await page.waitForTimeout(SETTLE_MS)
    for (let j = 0; j < i; j++) await page.keyboard.press('ArrowDown')
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Enter')])
    const text = await textOf(download)
    assert.ok(text.startsWith('\uFEFF'))
    assert.match(text, /30111/)
    console.log(`  ${download.suggestedFilename()}: ${text.trimEnd().split('\r\n').length - 1} rows`)
    if (i === 0) console.log(text.split('\r\n').slice(0, 7).join('\n'))
    await page.waitForTimeout(SETTLE_MS)
  }
  assert.equal(await trigger.evaluate(e => e === document.activeElement), true)
})
check('list file follows the filters', async () => {
  const page = await open('after', '/officials?state=az', 'desktop', 'light')
  await button(page, 'Download CSV').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem').first().click()])
  const text = await textOf(download)
  assert.equal(text.trimEnd().split('\r\n').length, 12)
  assert.match(text, /officials\?state=az&cycle=2026/)
})
check('share: copy link spells out the period, picture saves, focus goes back', async () => {
  const page = await open('after', '/officials/ruben-gallego', 'desktop', 'light')
  await button(page, 'Share').focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await pictureShown(page)
  await dialog.getByRole('button', { name: 'Copy link' }).click()
  await dialog.getByRole('button', { name: 'Link copied' }).waitFor()
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /\/officials\/ruben-gallego\?cycle=2026$/)
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Save image' }).click()])
  assert.equal(download.suggestedFilename(), 'pac-track-ruben-gallego-2026.png')
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.waitForTimeout(SETTLE_MS)
  assert.equal(await button(page, 'Share').evaluate(e => e === document.activeElement), true)
})
check('career switches the card', async () => {
  const page = await open('after', RECORD, 'desktop', 'light')
  await button(page, 'Career').click()
  await page.waitForURL(/cycle=career/)
  await page.waitForTimeout(SETTLE_MS)
  assert.match(await page.locator('meta[property="og:image"]').getAttribute('content'), /cycle=career$/)
  await button(page, 'Share').click()
  await pictureShown(page)
  assert.match(await page.getByRole('dialog').locator('img').getAttribute('src'), /cycle=career$/)
})
check('failures say so', async () => {
  const known = problems.length
  const page = await open('after', '/officials?state=az', 'phone', 'light')
  await page.route('**/api/officials?**', r => r.fulfill({ status: 500 }))
  await button(page, 'Download CSV').click()
  await page.getByRole('menuitem').first().click()
  await page.getByText('The file could not be made').first().waitFor()
  const record = await open('after', RECORD, 'phone', 'light')
  await record.route('**/api/cards/**', r => r.fulfill({ status: 500 }))
  await button(record, 'Share').click()
  await record.getByText('The card could not be drawn').waitFor()
  await record.screenshot({ path: `${out}/share-failed-phone-light.png` })
  problems.splice(known, problems.length, ...problems.slice(known).filter(p => !/500/.test(p)))
})
check('pages without a card use the site card', async () => {
  for (const path of ['/', '/methodology', '/officials']) {
    const html = await (await fetch(`${BASE.after}${path}`)).text()
    assert.match(html, /og:image" content="[^"]*\/api\/cards\/site"/)
  }
})
await Promise.all(jobs.map(job => job().catch(e => problems.push(e.message))))
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
