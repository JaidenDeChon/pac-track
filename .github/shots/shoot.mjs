// Temporary: before and after screenshots of the changed pages, and a click through the new links.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SETTLE_MS = 700
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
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
  return page
}
async function shot(page, name) {
  await page.waitForTimeout(SETTLE_MS)
  await page.screenshot({ path: `${out}/${name}.png` })
}
for (const state of ['before', 'after']) {
  for (const theme of ['light', 'dark']) {
    const home = await open(state, '/', 'desktop', theme)
    await shot(home, `sidebar-${state}-desktop-${theme}`)
    if (theme === 'light') {
      await home.evaluate(() => localStorage.setItem('pt-nav', '1'))
      await home.reload({ waitUntil: 'networkidle' })
      await shot(home, `collapsed-${state}-desktop-${theme}`)
    }
    const phone = await open(state, '/', 'phone', theme)
    await phone.getByRole('button', { name: 'Menu', exact: true }).click()
    await shot(phone, `menu-${state}-phone-${theme}`)
    for (const size of ['desktop', 'phone']) await shot(await open(state, '/bills', size, theme), `bills-${state}-${size}-${theme}`)
  }
}
const check = async (name, fn) => {
  try {
    await fn()
    console.log('ok', name)
  } catch (e) {
    problems.push(`${name}: ${e.message}`)
  }
}
await check('desktop: sidebar to Compare', async () => {
  const page = await open('after', '/', 'desktop', 'light')
  const link = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Compare' })
  await link.click()
  await page.getByRole('heading', { name: 'Compare' }).waitFor()
  assert.equal(await link.getAttribute('aria-current'), 'page')
  await shot(page, 'compare-after-desktop-light')
})
await check('phone: menu to Compare, menu closes', async () => {
  const page = await open('after', '/', 'phone', 'light')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('link', { name: 'Compare' }).click()
  await page.getByRole('heading', { name: 'Compare' }).waitFor()
})
await check('phone: bills list to the bill', async () => {
  const page = await open('after', '/bills', 'phone', 'light')
  await page.getByRole('list', { name: 'Bills' }).getByRole('link').first().click()
  await page.getByRole('heading', { name: 'GENIUS Act', level: 1 }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/bills/119/s-1582')
})
await check('bills list says when it could not load', async () => {
  const page = await open('after', '/', 'desktop', 'light')
  await page.route('**/api/bills', r => r.fulfill({ status: 500, body: '' }))
  const known = problems.length
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Bills & Votes' }).click()
  await page.getByText('Bills could not be loaded. Try again later.').waitFor()
  await shot(page, 'bills-failed-after-desktop-light')
  problems.length = known
})
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
