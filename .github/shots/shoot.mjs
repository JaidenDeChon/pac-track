// Temporary: before and after screenshots of one official's receipts and one race's money.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SETTLE_MS = 600
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const shots = {
  record: { route: '/officials/ruben-gallego?cycle=2026', target: page => page.locator('.glance .card').first() },
  race: { route: '/races/ky/senate/2026', target: page => page.locator('section[aria-labelledby="h-receipts"]') },
  cards: { route: '/races/ky/senate/2026', target: page => page.locator('section[aria-labelledby="h-cands"]') }
}
const views = [['desktop', 'light'], ['phone', 'dark']]
const browser = await chromium.launch()
const problems = []
const jobs = Object.keys(BASE).flatMap(state => views.flatMap(([size, theme]) => Object.entries(shots).map(async ([name, { route, target }]) => {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size]
  const ctx = await browser.newContext({ viewport, isMobile, deviceScaleFactor, colorScheme: theme })
  await ctx.addInitScript(t => localStorage.setItem('pt-theme', t), theme)
  const page = await ctx.newPage()
  page.on('pageerror', e => problems.push(`${state} ${name} ${e.message}`))
  await page.goto(BASE[state] + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  const box = target(page)
  console.log(state, name, size, (await box.innerText()).match(/\$[\d.,]+[MK]?/g)?.slice(0, 6).join(' '))
  await box.screenshot({ path: `${out}/${name}-${state}-${size}-${theme}.png` })
})))
for (const r of await Promise.allSettled(jobs)) if (r.reason) problems.push(r.reason.message)
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
