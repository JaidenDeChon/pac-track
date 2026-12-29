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
const check = async (name, fn) => {
  try {
    await fn()
    console.log('ok', name)
  } catch (e) {
    problems.push(`${name}: ${e.message}`)
  }
}
for (const state of ['before', 'after']) {
  for (const theme of ['light', 'dark']) {
    const home = await open(state, '/', 'desktop', theme)
    await shot(home, `sidebar-${state}-desktop-${theme}`)
    for (const size of ['desktop', 'phone']) {
      const page = await open(state, '/', size, theme)
      await page.getByRole('combobox', { name: 'Search' }).fill('genius act')
      await page.locator('#search-results').getByRole('option').first().waitFor()
      await shot(page, `search-${state}-${size}-${theme}`)
    }
    if (state === 'after') {
      await check(`${theme}: Collapse works by keyboard and shows focus`, async () => {
        await home.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings' }).focus()
        await home.keyboard.press('Tab')
        const button = home.getByRole('button', { name: 'Collapse sidebar' })
        assert.ok(await button.evaluate(el => el === document.activeElement && el.matches(':focus-visible')))
        const look = await button.evaluate((el) => {
          const s = getComputedStyle(el)
          return { visibility: s.visibility, outline: s.outline, color: s.color }
        })
        assert.equal(look.visibility, 'visible')
        console.log(theme, JSON.stringify(look))
        await shot(home, `focus-after-desktop-${theme}`)
        await home.keyboard.press('Enter')
        await home.getByRole('button', { name: 'Expand sidebar' }).waitFor()
        await shot(home, `collapsed-after-desktop-${theme}`)
        await home.keyboard.press('Enter')
        await button.waitFor()
      })
    } else {
      await home.evaluate(() => localStorage.setItem('pt-nav', '1'))
      await home.reload({ waitUntil: 'networkidle' })
      await shot(home, `collapsed-before-desktop-${theme}`)
    }
  }
}
await check('phone: no Collapse button in the menu', async () => {
  const page = await open('after', '/', 'phone', 'light')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: 'Collapse sidebar' }).count(), 0)
})
await check('every bill in search opens its page', async () => {
  const page = await open('after', '/', 'desktop', 'light')
  for (const q of ['genius act', 'S. 1582', 'S. 919']) {
    const { bills } = await (await page.request.get(`${BASE.after}/api/search?q=${encodeURIComponent(q)}`)).json()
    console.log(q, bills.map(b => b.slug).join())
    for (const b of bills) assert.equal((await page.request.get(`${BASE.after}/bills/${b.session}/${b.slug}`)).status(), 200)
  }
  await page.getByRole('combobox', { name: 'Search' }).fill('genius act')
  await page.locator('#search-results').getByRole('option').first().click()
  await page.getByRole('heading', { name: 'GENIUS Act', level: 1 }).waitFor()
})
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
