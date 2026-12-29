// Temporary: before and after screenshots of the compare page and the Compare buttons, a keyboard
// walk-through, and an axe check of every state in light and dark.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const axeSource = readFileSync('/tmp/node_modules/axe-core/axe.min.js', 'utf8')
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SETTLE_MS = 600
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const NAR = 'national-association-of-realtors-political-action-committee'
const AIPAC = 'american-israel-public-affairs-committee-political-action-committee'
const OFFICIALS = '/compare?a=ruben-gallego&b=john-cornyn&cycle=2026'
const DONORS = `/compare?type=donors&a=${NAR}&b=${AIPAC}&cycle=2026`
const browser = await chromium.launch()
const problems = []

async function open(state, route, size, theme) {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size]
  const ctx = await browser.newContext({ viewport, isMobile, deviceScaleFactor, colorScheme: theme })
  await ctx.addInitScript(t => localStorage.setItem('pt-theme', t), theme)
  const page = await ctx.newPage()
  page.setDefaultTimeout(6000)
  page.on('console', m => ['error', 'warning'].includes(m.type()) && problems.push(`${state}${route} ${m.text()}`))
  page.on('pageerror', e => problems.push(`${state}${route} ${e.message}`))
  await page.goto(`${BASE[state]}${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  return page
}
async function audit(page, name) {
  await page.evaluate(axeSource)
  const { violations } = await page.evaluate(() => window.axe.run('main', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }))
  for (const v of violations) problems.push(`axe ${name} ${v.id}: ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.failureSummary?.split('\n')[1] ?? ''}`).join(' || ')} (${v.nodes.length})`)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (wide > 0) problems.push(`${name} scrolls sideways by ${wide}px`)
}
const jobs = []
for (const theme of ['light', 'dark']) {
  for (const size of ['desktop', 'phone']) {
    jobs.push(async () => {
      for (const [name, route] of [['officials', OFFICIALS], ['donors', DONORS], ['empty', '/compare']]) {
        const page = await open('after', route, size, theme)
        await audit(page, `${name}-${size}-${theme}`)
        await page.screenshot({ path: `${out}/${name}-after-${size}-${theme}.png`, fullPage: name !== 'empty' })
      }
      const before = await open('before', OFFICIALS, size, theme)
      await before.screenshot({ path: `${out}/compare-before-${size}-${theme}.png` })
    })
  }
}
for (const state of ['before', 'after']) {
  jobs.push(async () => {
    const record = await open(state, '/officials/ruben-gallego?cycle=2026', 'desktop', 'light')
    await record.screenshot({ path: `${out}/record-header-${state}-desktop-light.png`, clip: { x: 0, y: 0, width: 1280, height: 420 } })
    await record.locator('.glance .card').first().screenshot({ path: `${out}/record-receipts-${state}-desktop-light.png` })
    const donor = await open(state, `/donors/${NAR}?cycle=2026`, 'phone', 'dark')
    await donor.screenshot({ path: `${out}/donor-header-${state}-phone-dark.png` })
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
const params = page => Object.fromEntries(new URL(page.url()).searchParams)
check('record to a full comparison with the keyboard only', async () => {
  const page = await open('after', '/officials/ruben-gallego?cycle=2026', 'desktop', 'light')
  await page.getByRole('link', { name: 'Compare', exact: true }).last().focus()
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'Compare', level: 1 }).waitFor()
  await page.getByRole('combobox', { name: 'Second official' }).focus()
  await page.keyboard.type('Cornyn', { delay: 30 })
  await page.getByRole('option', { name: /John Cornyn/ }).waitFor()
  await page.screenshot({ path: `${out}/picker-after-desktop-light.png` })
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.getByRole('heading', { name: 'PACs that gave to both' }).waitFor()
  assert.deepEqual(params(page), { a: 'ruben-gallego', b: 'john-cornyn', cycle: '2026' })
  await page.waitForTimeout(SETTLE_MS)
  const focused = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))
  console.log('focus after pick:', focused)
})
check('change, swap, sort and period all land in the link', async () => {
  const page = await open('after', OFFICIALS, 'desktop', 'light')
  await page.getByRole('button', { name: 'Swap sides' }).click()
  await page.waitForURL(/a=john-cornyn/)
  await page.getByRole('combobox', { name: 'Sort by' }).click()
  await page.getByRole('option', { name: 'Name, A to Z' }).click()
  await page.waitForURL(/sort=name/)
  await page.getByRole('button', { name: 'Career' }).click()
  await page.waitForURL(/cycle=career/)
  assert.deepEqual(params(page), { a: 'john-cornyn', b: 'ruben-gallego', sort: 'name', cycle: 'career' })
  await page.getByRole('button', { name: 'Change Ruben Gallego' }).click()
  await page.keyboard.type('Kelly', { delay: 30 })
  await page.getByRole('option', { name: /Mark Kelly/ }).click()
  await page.waitForURL(/b=mark-kelly/)
  await page.getByRole('heading', { name: 'Mark Kelly' }).first().waitFor()
  const link = await page.evaluate(() => location.pathname + location.search)
  const again = await open('after', link, 'desktop', 'light')
  await again.getByRole('heading', { name: 'Mark Kelly' }).first().waitFor()
})
check('table opens with data dates and filings, and gives focus back', async () => {
  const page = await open('after', OFFICIALS, 'desktop', 'light')
  const button = page.getByRole('region', { name: /Campaign money/ }).getByRole('button', { name: 'View as table' })
  await button.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await dialog.getByText('FEC filing').first().waitFor()
  await page.waitForTimeout(SETTLE_MS)
  await page.screenshot({ path: `${out}/table-after-desktop-light.png` })
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  await page.waitForTimeout(SETTLE_MS)
  assert.equal(await button.evaluate(e => e === document.activeElement), true)
})
check('officials to donors and a donor picked by name', async () => {
  const page = await open('after', '/compare', 'phone', 'light')
  await page.getByRole('button', { name: 'Donors' }).click()
  await page.waitForURL(/type=donors/)
  await page.getByRole('combobox', { name: 'First donor' }).fill('realtors')
  await page.getByRole('option').first().click()
  await page.waitForURL(/a=national-association-of-realtors/)
})
check('missing and failed sides say so', async () => {
  const known = problems.length
  const page = await open('after', '/compare?a=nobody&b=server-down', 'phone', 'light')
  await page.getByText('No official was found for this link.').waitFor()
  await page.getByText('This official could not be loaded.').waitFor()
  await audit(page, 'missing')
  assert.equal(problems.length, known)
})
check('reduced motion stops the bars', async () => {
  const page = await open('after', OFFICIALS, 'desktop', 'light')
  const time = () => page.locator('main li span[style*="width"]').first().evaluate(e => getComputedStyle(e).transitionDuration)
  assert.equal(await time(), '0.3s')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await time(), '0s')
})
await Promise.all(jobs.map(job => job().catch(e => problems.push(e.message))))
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
