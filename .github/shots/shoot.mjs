// Temporary: screenshots of the home page before and after, and a walk through what it promises: no flash of the
// other view, no layout jump, the ZIP code never sent, no guessed representative, keyboard focus, and an axe check.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const axeSource = readFileSync('/tmp/node_modules/axe-core/axe.min.js', 'utf8')
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SETTLE_MS = 500
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const browser = await chromium.launch()
const problems = []

async function context(size, theme) {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size]
  const ctx = await browser.newContext({ viewport, isMobile, deviceScaleFactor, colorScheme: theme })
  await ctx.addInitScript((t) => {
    localStorage.setItem('pt-theme', t)
    window.shifts = []
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.shifts.push([e.value, e.sources.map(s => s.node?.className ?? s.node?.nodeName).slice(0, 3)])
    }).observe({ type: 'layout-shift', buffered: true })
  }, theme)
  return ctx
}
async function open(ctx, state, route = '/') {
  const page = await ctx.newPage()
  page.setDefaultTimeout(6000)
  page.on('console', async m => ['error', 'warning'].includes(m.type()) && problems.push(`${state}${route} ${m.text()} ${(await Promise.all(m.args().map(a => a.evaluate(x => String(x?.cause ?? x?.message ?? x)).catch(() => '')))).join(' ')} at ${page.url()}`))
  page.on('pageerror', e => problems.push(`${state}${route} ${e.message}`))
  await page.goto(`${BASE[state]}${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  return page
}
async function enter(page, zip) {
  await page.getByLabel('ZIP code', { exact: true }).fill(zip)
  await page.getByRole('main').getByRole('button', { name: 'Save' }).click()
}
async function saved(size, theme, zip) {
  const ctx = await context(size, theme)
  const page = await open(ctx, 'after')
  await enter(page, zip)
  await page.getByRole('heading', { name: 'Your officials', level: 1 }).waitFor()
  await page.locator('.home-cards:not(.home-skeleton-cards)').waitFor()
  await page.waitForTimeout(SETTLE_MS)
  if (!await page.evaluate(() => document.activeElement?.textContent.includes('Your officials') && document.activeElement !== document.body)) problems.push(`focus lost after saving ${zip}`)
  return page
}
async function audit(page, name) {
  await page.evaluate(axeSource)
  const { violations } = await page.evaluate(() => window.axe.run('body', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }))
  for (const v of violations) problems.push(`axe ${name} ${v.id}: ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.failureSummary?.split('\n')[1] ?? ''}`).join(' || ')} (${v.nodes.length})`)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (wide > 0) problems.push(`${name} scrolls sideways by ${wide}px`)
}
const shot = (page, name, opts = { fullPage: true }) => page.screenshot({ path: `${out}/${name}.png`, ...opts })
const names = page => page.locator('.home-cards h2').allInnerTexts()

const jobs = []
for (const theme of ['light', 'dark']) {
  for (const size of ['desktop', 'phone']) {
    const suffix = `${size}-${theme}`
    jobs.push(async () => {
      const ctx = await context(size, theme)
      await shot(await open(ctx, 'before'), `home-before-${suffix}`, {})
      const first = await open(ctx, 'after')
      await audit(first, `first-visit-${suffix}`)
      await shot(first, `first-visit-${suffix}`, {})
      const one = await saved(size, theme, '85004')
      await audit(one, `one-district-${suffix}`)
      await shot(one, `one-district-${suffix}`)
      const split = await saved(size, theme, '85016')
      await audit(split, `split-${suffix}`)
      await shot(split, `split-${suffix}`)
    })
  }
}
jobs.push(async () => {
  const page = await saved('desktop', 'light', '80134')
  await audit(page, 'vacant')
  await shot(page, 'vacant-desktop-light')
})
jobs.push(async () => {
  const page = await saved('phone', 'light', '20001')
  await audit(page, 'dc')
  await shot(page, 'dc-phone-light')
})
jobs.push(async () => {
  const page = await saved('desktop', 'dark', '20135')
  await audit(page, 'two-states')
  await shot(page, 'two-states-desktop-dark')
  console.log('two states:', (await names(page)).join(', '))
})
jobs.push(async () => {
  const ctx = await context('desktop', 'light')
  await shot(await open(ctx, 'before', '/settings'), 'settings-before-desktop-light')
  const page = await open(ctx, 'after', '/settings')
  await enter(page, '85004')
  await page.getByText('ZIP code 85004', { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'ZIP code 85004')
  await audit(page, 'settings')
  await shot(page, 'settings-after-desktop-light')
  await page.getByRole('button', { name: 'Remove ZIP code' }).click()
  assert.equal(await page.evaluate(() => localStorage.getItem('pt-home-place')), null)
  await page.waitForTimeout(SETTLE_MS)
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'INPUT')
  console.log('ok settings keeps focus')
})
const check = (name, fn) => jobs.push(async () => {
  try {
    await fn()
    console.log('ok', name)
  } catch (e) {
    problems.push(`${name}: ${e.message}`)
  }
})
check('the ZIP code is in no request, address or history entry', async () => {
  const ctx = await context('desktop', 'light')
  const sent = []
  ctx.on('request', r => sent.push(`${r.url()} ${r.postData() ?? ''} ${JSON.stringify(r.headers())}`))
  const page = await open(ctx, 'after')
  await enter(page, '85016')
  await page.locator('.home-cards article').first().waitFor()
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /^AZ-03/ }).click()
  await page.getByRole('link', { name: 'Full record of Ruben Gallego' }).click()
  await page.waitForURL(/officials/)
  assert.ok(sent.some(s => s.includes('/api/zips/850 ')))
  assert.ok(sent.some(s => s.includes('/api/officials/latest')))
  assert.deepEqual(sent.filter(s => s.includes('85016')), [])
})
for (const [zip, size] of [['85004', 'desktop'], ['85016', 'desktop'], ['85004', 'phone'], ['85016', 'phone'], ['20001', 'phone']]) {
  check(`no flash and no jump on a return visit: ${zip}, ${size}`, async () => {
    const page = await saved(size, 'light', zip)
    const ctx = page.context()
    // With the page's code held back, only the marked view may show.
    const still = await ctx.newPage()
    await still.route('**/_nuxt/**/*.js', r => r.abort())
    await still.route('**/_nuxt/*.js', r => r.abort())
    await still.goto(BASE.after, { waitUntil: 'load' })
    assert.deepEqual(await still.locator('h1:visible').allInnerTexts(), ['Your officials'])
    const held = await still.locator('.home-skeleton-cards > li:visible').count()
    if (zip === '85016' && size === 'desktop') await shot(still, 'loading-desktop-light', {})
    if (size === 'phone' && zip === '85004') await shot(still, 'loading-phone-light', {})
    const back = await ctx.newPage()
    await back.goto(BASE.after, { waitUntil: 'networkidle' })
    await back.locator('.home-cards:not(.home-skeleton-cards)').waitFor()
    await back.waitForTimeout(SETTLE_MS)
    assert.equal(held, await back.locator('.home-cards > li').count())
    const shifts = await back.evaluate(() => window.shifts)
    const total = shifts.reduce((sum, [v]) => sum + v, 0)
    console.log(`  ${zip} ${size}: ${held} cards held, layout shift ${total.toFixed(4)} ${JSON.stringify(shifts)}`)
    assert.ok(total < 0.01, `layout shift ${total}`)
  })
}
check('no flash with a slow answer', async () => {
  const page = await saved('desktop', 'light', '85004')
  const back = await page.context().newPage()
  await back.route('**/api/officials/latest**', async (r) => {
    await new Promise(done => setTimeout(done, 5000))
    await r.continue()
  })
  await back.goto(BASE.after)
  await back.waitForTimeout(1000)
  assert.deepEqual(await back.locator('h1:visible').allInnerTexts(), ['Your officials'])
  assert.equal(await back.locator('.home-skeleton-cards > li:visible').count(), 3)
})
check('a search link stays a search', async () => {
  const page = await saved('desktop', 'light', '85004')
  await page.goto(`${BASE.after}/?q=85004`, { waitUntil: 'networkidle' })
  assert.deepEqual(await page.locator('h1:visible').allInnerTexts(), ['Who funds whom in US politics'])
  await page.getByRole('heading', { name: 'Races for 85004' }).waitFor()
  assert.equal(await page.getByLabel('Search, or enter a ZIP code or address').inputValue(), '85004')
  await page.getByRole('link', { name: 'pac-track' }).first().click()
  await page.getByRole('heading', { name: 'Your officials', level: 1 }).waitFor()
})
check('no representative is guessed; a pick narrows, holds on return, and can be undone', async () => {
  const page = await saved('desktop', 'light', '85016')
  assert.deepEqual(await names(page), ['Mark Kelly', 'Ruben Gallego', 'David Schweikert', 'Yassamin Ansari'])
  assert.equal(await page.getByText('1 of 2 possible').count(), 2)
  await page.getByRole('button', { name: /^AZ-03/ }).click()
  await page.waitForTimeout(SETTLE_MS)
  assert.deepEqual(await names(page), ['Mark Kelly', 'Ruben Gallego', 'Yassamin Ansari'])
  assert.equal(await page.getByText('possible').count(), 0)
  await shot(page, 'picked-desktop-light')
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.home-cards:not(.home-skeleton-cards)').waitFor()
  assert.deepEqual(await names(page), ['Mark Kelly', 'Ruben Gallego', 'Yassamin Ansari'])
  await page.getByRole('button', { name: /^Not sure/ }).click()
  await page.waitForTimeout(SETTLE_MS)
  assert.equal((await names(page)).length, 4)
})
check('ZIP codes that do not work say why, and keep focus on the field', async () => {
  const page = await open(await context('phone', 'light'), 'after')
  await enter(page, '12')
  await page.getByText('Enter a 5-digit ZIP code.').waitFor()
  await enter(page, '85099')
  await page.getByText('No House district is on file for this ZIP code').waitFor()
  assert.equal(await page.getByLabel('ZIP code', { exact: true }).evaluate(e => e === document.activeElement), true)
  await audit(page, 'unknown')
  await shot(page, 'unknown-phone-light', {})
})
check('change and remove, by keyboard', async () => {
  const page = await saved('phone', 'dark', '85004')
  await page.getByRole('button', { name: 'Change ZIP code' }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Remove ZIP code' }).waitFor()
  await page.waitForTimeout(SETTLE_MS)
  await audit(page, 'change')
  await shot(page, 'change-phone-dark', {})
  await page.getByLabel('ZIP code', { exact: true }).fill('20001')
  await page.keyboard.press('Enter')
  await page.getByRole('link', { name: 'Eleanor Holmes Norton', exact: true }).waitFor()
  await page.getByText('ZIP code 20001', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Change ZIP code' }).click()
  await page.getByRole('button', { name: 'Remove ZIP code' }).click()
  await page.getByRole('heading', { name: 'Who funds whom in US politics' }).waitFor()
  await page.waitForTimeout(SETTLE_MS)
  assert.equal(await page.evaluate(() => document.activeElement?.tagName), 'INPUT')
  assert.equal(await page.evaluate(() => localStorage.getItem('pt-home-place')), null)
})
check('a list that could not be read says Unavailable, an empty one says none', async () => {
  const page = await saved('desktop', 'light', '85004')
  await page.route('**/api/officials/latest**', async (r) => {
    const res = await r.fetch()
    const body = await res.json()
    body.officials[0].contributions.rows = null
    body.officials[0].outside.rows = []
    await r.fulfill({ response: res, json: body })
  })
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByText('Unavailable').first().waitFor()
  await page.getByText(/^None on file as of/).first().waitFor()
  await audit(page, 'missing')
  await shot(page, 'missing-desktop-light')
})
check('a failed load says so, and tries again', async () => {
  const known = problems.length
  const page = await saved('desktop', 'light', '85004')
  let failing = true
  await page.route('**/api/officials/latest**', r => failing ? r.fulfill({ status: 500 }) : r.continue())
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByText('Your officials could not be loaded.').waitFor()
  await shot(page, 'failed-desktop-light', {})
  failing = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByRole('link', { name: 'Mark Kelly', exact: true }).waitFor()
  problems.splice(known, problems.length, ...problems.slice(known).filter(p => !/status of 500/.test(p)))
})
const AT_ONCE = 6
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) await job().catch(e => problems.push(e.message))
}))
await browser.close()
console.log(problems.length ? `PROBLEMS\n${[...new Set(problems)].join('\n')}` : 'NO PROBLEMS')
