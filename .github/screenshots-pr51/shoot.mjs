// Temporary (PR 51 only): before and after screenshots of the issue pages. Removed before merge.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const sides = { main: 'http://localhost:3301', after: 'http://localhost:3300', previous: 'http://localhost:3302' }
const routes = { 'index': '/issues', 'gun-policy': '/issues/gun-policy', 'empty': '/issues/housing' }
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const SETTLE_MS = 1200
const browser = await chromium.launch()
for (const [side, base] of Object.entries(sides)) {
  for (const [route, path] of Object.entries(routes)) {
    for (const [size, vp] of Object.entries(sizes)) {
      for (const theme of ['light', 'dark']) {
        const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor ?? 1, colorScheme: theme })
        await ctx.addInitScript((t) => {
          try {
            localStorage.setItem('pt-theme', t)
          } catch {
          // Storage blocked: the color scheme still sets the theme.
          }
        }, theme)
        const page = await ctx.newPage()
        await page.goto(`${base}${path}`, { waitUntil: 'networkidle' })
        await page.waitForTimeout(SETTLE_MS)
        await page.screenshot({ path: `${out}/${route}-${side}-${size}-${theme}.png`, fullPage: true })
        await ctx.close()
      }
    }
  }
}
await browser.close()
