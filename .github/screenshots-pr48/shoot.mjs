// Temporary (PR 48 only): before and after screenshots of /officials on sample data.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const sides = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const browser = await chromium.launch()
for (const [side, base] of Object.entries(sides)) {
  for (const [size, vp] of Object.entries(sizes)) {
    for (const theme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor ?? 1, colorScheme: theme })
      await ctx.addInitScript(t => { try { localStorage.setItem('pt-theme', t) } catch {} }, theme)
      const page = await ctx.newPage()
      await page.goto(`${base}/officials`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(800)
      await page.screenshot({ path: `${out}/${side}-${size}-${theme}.png`, fullPage: true })
      if (side === 'after' && size === 'desktop' && theme === 'light') {
        await page.getByRole('button', { name: /Ann Alder, from PACs/ }).click()
        await page.waitForTimeout(500)
        await page.screenshot({ path: `${out}/after-desktop-light-stamp.png` })
        await page.keyboard.press('Escape')
        await page.goto(`${base}/officials?sort=pacs&party=dem,rep`, { waitUntil: 'networkidle' })
        await page.waitForTimeout(800)
        await page.screenshot({ path: `${out}/after-desktop-light-sorted.png`, fullPage: true })
      }
      await ctx.close()
    }
  }
}
await browser.close()
