// Temporary: checks the footer's report link and takes before and after screenshots.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const browser = await chromium.launch()
const problems = []
async function open(state, route, size = 'desktop', theme = 'light') {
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
for (const [size, theme] of [['desktop', 'light'], ['phone', 'light'], ['desktop', 'dark'], ['phone', 'dark']]) {
  for (const state of ['before', 'after']) {
    const page = await open(state, '/officials/nora-field', size, theme)
    await page.waitForTimeout(500)
    await page.locator('footer').screenshot({ path: `${out}/footer-${state}-${size}-${theme}.png` })
  }
}
const check = async (name, fn) => {
  try {
    await fn()
    console.log('ok', name)
  } catch (e) {
    problems.push(`${name}: ${e.message}`)
    console.log('FAILED', name, e.message)
  }
}
const link = page => page.locator('footer').getByRole('link', { name: 'Report an error' })
for (const route of ['/', '/?q=85001', '/corrections', '/officials/nora-field?cycle=2026']) {
  await check(`from ${route}`, async () => {
    const page = await open('after', route)
    await link(page).click()
    await page.waitForURL('**/report?page=**')
    assert.equal(await page.getByLabel('Page', { exact: true }).inputValue(), route)
  })
}
await check('follows client-side navigation', async () => {
  const page = await open('after', '/corrections')
  await page.locator('footer').getByRole('link', { name: 'Coverage' }).click()
  await page.waitForURL('**/coverage')
  await link(page).click()
  await page.waitForURL('**/report?page=**')
  assert.equal(await page.getByLabel('Page', { exact: true }).inputValue(), '/coverage')
  assert.equal(await link(page).getAttribute('href'), '/report')
})
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
