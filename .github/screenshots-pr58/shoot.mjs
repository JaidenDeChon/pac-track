// Temporary (PR 58 screenshots): before and after of the sample officeholder page.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const ROUTE = '/officials/avery-lane?cycle=2026'
const SETTLE_MS = 800
const sides = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const browser = await chromium.launch()
for (const [side, base] of Object.entries(sides)) {
  for (const [size, vp] of Object.entries(sizes)) {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor ?? 1, colorScheme: theme })
      await ctx.addInitScript((t) => {
        localStorage.setItem('pt-theme', t)
      }, theme)
      const page = await ctx.newPage()
      await page.goto(`${base}${ROUTE}`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(SETTLE_MS)
      await page.locator('dl.figs').first().locator('..').screenshot({ path: `${out}/${side}-${size}-${theme}-figures.png` })
      if (theme === 'light') await page.screenshot({ path: `${out}/${side}-${size}-${theme}-page.png`, fullPage: true })
      await ctx.close()
    }
  }
}
await browser.close()
