// Temporary: before and after screenshots of "Funded by", with an axe check and a walk through its dropdowns.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const axeSource = readFileSync('/tmp/node_modules/axe-core/axe.min.js', 'utf8')
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SETTLE_MS = 600
const MARGIN = 16
const sizes = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const NAR = '/donors/national-association-of-realtors-political-action-committee?cycle=2026'
const RNC = '/donors/republican-national-committee?cycle=2026'
const browser = await chromium.launch()
const problems = []

async function open(state, route, size, theme) {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size]
  const ctx = await browser.newContext({ viewport, isMobile, deviceScaleFactor, colorScheme: theme })
  await ctx.addInitScript(t => localStorage.setItem('pt-theme', t), theme)
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('console', m => ['error', 'warning'].includes(m.type()) && problems.push(`${state}${route} ${m.text()}`))
  page.on('pageerror', e => problems.push(`${state}${route} ${e.message}`))
  await page.goto(`${BASE[state]}${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  return page
}
async function audit(page, name, root) {
  await page.evaluate(axeSource)
  const { violations } = await page.evaluate(r => window.axe.run(r, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }), root)
  for (const v of violations) problems.push(`axe ${name} ${v.id}: ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.failureSummary?.split('\n')[1] ?? ''}`).join(' || ')} (${v.nodes.length})`)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (wide > 0) problems.push(`${name} scrolls sideways by ${wide}px`)
}
const box = (page, heading) => page.locator(`section[aria-labelledby=${heading}]`).evaluate((e) => {
  const r = e.getBoundingClientRect()
  return { top: r.top + scrollY, bottom: r.bottom + scrollY }
})
/** The part of the page where "Funded by" goes, with a little of what is above and below it. */
async function shootPlace(page, name, size) {
  const [funded, src] = [await section(page).count() ? await box(page, 'h-funded') : null, await box(page, 'h-src')]
  const context = 190
  const y = Math.max(0, (funded?.top ?? src.top) - context)
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true, clip: { x: 0, y, width: sizes[size].width, height: src.top + context - y } })
}
const section = page => page.locator('section[aria-labelledby=h-funded]')
async function shootSection(page, name) {
  const r = await section(page).boundingBox()
  const top = r.y + await page.evaluate(() => scrollY)
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true, clip: { x: Math.max(0, r.x - MARGIN), y: top - MARGIN, width: Math.min(r.width + 2 * MARGIN, page.viewportSize().width), height: r.height + 2 * MARGIN } })
}
async function choose(page, label, option) {
  await section(page).getByRole('combobox', { name: label }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
  await page.waitForTimeout(SETTLE_MS)
}
async function openTable(page) {
  await section(page).getByRole('button', { name: 'View as table' }).click()
  await page.getByRole('dialog').waitFor()
  await page.waitForTimeout(SETTLE_MS)
}
const jobs = []
for (const theme of ['light', 'dark']) {
  for (const size of ['desktop', 'phone']) {
    const at = `${size}-${theme}`
    jobs.push(async () => {
      const before = await open('before', NAR, size, theme)
      const tab = section(before).getByRole('button', { name: 'Employers' }).or(section(before).getByRole('tab', { name: 'Employers' })).or(section(before).getByRole('radio', { name: 'Employers' }))
      await tab.first().click()
      await before.waitForTimeout(SETTLE_MS)
      await shootSection(before, `nar-before-${at}`)
      const after = await open('after', NAR, size, theme)
      await audit(after, `nar-${at}`, 'section[aria-labelledby=h-funded]')
      await shootSection(after, `nar-after-${at}`)
    })
    jobs.push(async () => {
      await shootPlace(await open('before', RNC, size, theme), `rnc-before-${at}`, size)
      const page = await open('after', RNC, size, theme)
      await choose(page, 'Who gave', 'Committees')
      await choose(page, 'Kind of money', 'Transfers in')
      await audit(page, `rnc-${at}`, 'section[aria-labelledby=h-funded]')
      await shootPlace(page, `rnc-after-${at}`, size)
      await openTable(page)
      await audit(page, `rnc-table-${at}`, '[role=dialog]')
      await page.screenshot({ path: `${out}/rnc-table-${at}.png` })
    })
    jobs.push(async () => {
      const page = await open('after', '/donors/example-pac?cycle=2026', size, theme)
      await audit(page, `individuals-${at}`, 'section[aria-labelledby=h-funded]')
      await shootSection(page, `individuals-${at}`)
      await openTable(page)
      await audit(page, `individuals-table-${at}`, '[role=dialog]')
      await page.screenshot({ path: `${out}/individuals-table-${at}.png` })
    })
    jobs.push(async () => {
      for (const [name, slug] of [['campaign', 'gallego-for-arizona'], ['not-loaded', 'not-loaded-pac']]) {
        const page = await open('after', `/donors/${slug}?cycle=2026`, size, theme)
        await audit(page, `${name}-${at}`, 'section[aria-labelledby=h-funded]')
        await shootSection(page, `${name}-${at}`)
      }
    })
  }
}
jobs.push(async () => {
  for (const state of ['before', 'after']) {
    const donor = await open(state, RNC, 'desktop', 'light')
    await donor.locator('section[aria-labelledby=h-src]').screenshot({ path: `${out}/sources-${state}-desktop-light.png` })
    const coverage = await open(state, '/coverage', 'desktop', 'light')
    await coverage.screenshot({ path: `${out}/coverage-${state}-desktop-light.png`, fullPage: true })
  }
  const page = await open('after', '/methodology', 'desktop', 'light')
  await page.locator('#funded-by').screenshot({ path: `${out}/methodology-after-desktop-light.png` })
})
jobs.push(async () => {
  // The dropdowns work from the keyboard, a giver links to its page, and the choice survives the period switch.
  const page = await open('after', NAR, 'desktop', 'light')
  await section(page).getByRole('combobox', { name: 'Who gave' }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('option', { name: 'Committees' }).waitFor()
  await page.waitForTimeout(SETTLE_MS)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(SETTLE_MS)
  assert.match(await section(page).innerText(), /from 2 committees/)
  await page.getByRole('main').getByRole('button', { name: 'Career', exact: true }).or(page.getByRole('main').getByRole('tab', { name: 'Career' })).first().click()
  await page.waitForURL(/cycle=career/)
  await page.waitForTimeout(SETTLE_MS)
  assert.match(await section(page).getByRole('combobox', { name: 'Who gave' }).innerText(), /Committees/)
  const link = section(page).getByRole('link').first()
  console.log('first giver links to', await link.getAttribute('href'))
  console.log('ok keyboard')
})
await Promise.all(jobs.map(job => job().catch(e => problems.push(e.message))))
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
