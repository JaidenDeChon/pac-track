// Temporary (PR 57 only): before and after screenshots of the footer, Terms, Privacy and the end of Methodology.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })

const SIDES = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SIZES = {
  desktop: { width: 1280, height: 800, isMobile: false, deviceScaleFactor: 1, tail: 900 },
  phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2, tail: 900 }
}
const THEMES = ['light', 'dark']
const SETTLE_MS = 800

function setTheme(theme) {
  try {
    localStorage.setItem('pt-theme', theme)
  }
  catch {
    // storage unavailable: the color scheme still applies
  }
}

async function open(page, url) {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
}

const browser = await chromium.launch()
for (const [side, base] of Object.entries(SIDES)) {
  for (const [size, vp] of Object.entries(SIZES)) {
    for (const theme of THEMES) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        deviceScaleFactor: vp.deviceScaleFactor,
        colorScheme: theme
      })
      await ctx.addInitScript(setTheme, theme)
      const page = await ctx.newPage()
      const name = `${side}-${size}-${theme}.png`

      await open(page, `${base}/terms`)
      await page.screenshot({ path: `${out}/terms-${name}`, fullPage: true })
      await page.locator('footer').first().screenshot({ path: `${out}/footer-${name}` })

      await open(page, `${base}/privacy`)
      await page.screenshot({ path: `${out}/privacy-${name}`, fullPage: true })

      await open(page, `${base}/methodology`)
      const height = await page.evaluate(() => document.documentElement.scrollHeight)
      const top = Math.max(0, height - vp.tail)
      await page.screenshot({ path: `${out}/methodology-end-${name}`, fullPage: true, clip: { x: 0, y: top, width: vp.width, height: height - top } })

      await ctx.close()
    }
  }
}
await browser.close()
