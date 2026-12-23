// Temporary (PR 57 only): before and after screenshots of the footer, Terms and Methodology.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const SIDES = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SIZES = {
  desktop: { width: 1280, height: 800, isMobile: false, deviceScaleFactor: 1 },
  phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 }
}
const THEMES = ['light', 'dark']
const SETTLE_MS = 800

const browser = await chromium.launch()
for (const [side, base] of Object.entries(SIDES)) {
  for (const [size, vp] of Object.entries(SIZES)) {
    for (const theme of THEMES) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor, colorScheme: theme })
      await ctx.addInitScript(t => { try { localStorage.setItem('pt-theme', t) } catch {} }, theme)
      const page = await ctx.newPage()
      await page.goto(`${base}/terms`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(SETTLE_MS)
      await page.screenshot({ path: `${out}/terms-${side}-${size}-${theme}.png`, fullPage: true })
      await page.locator('footer').first().screenshot({ path: `${out}/footer-${side}-${size}-${theme}.png` })
      await page.goto(`${base}/methodology`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(SETTLE_MS)
      await page.screenshot({ path: `${out}/methodology-${side}-${size}-${theme}.png`, fullPage: true })
      await ctx.close()
    }
  }
}
await browser.close()
