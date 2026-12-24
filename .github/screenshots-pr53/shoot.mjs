// Temporary (PR 53 only): before and after screenshots of the sample bill page.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BILL = '/bills/119/s-1582'
const SENATE_VOTE = `${BILL}?vote=senate-119-1-318`
const SETTLE_MS = 1200
const sides = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const sizes = {
  desktop: { width: 1280, height: 800 },
  phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 },
}
const themes = ['light', 'dark']

const browser = await chromium.launch()
async function shoot(base, path, vp, theme, file, expand = false) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    isMobile: vp.isMobile ?? false,
    deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    colorScheme: theme,
    reducedMotion: 'reduce',
  })
  await ctx.addInitScript((t) => {
    try { localStorage.setItem('pt-theme', t) }
    catch {}
  }, theme)
  const page = await ctx.newPage()
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  if (expand) {
    await page.getByRole('button', { name: /Show the full summary/ }).click()
    await page.waitForTimeout(SETTLE_MS)
    await page.locator('section[aria-labelledby="h-summary"]').screenshot({ path: `${out}/${file}.png` })
  }
  else {
    await page.screenshot({ path: `${out}/${file}.png`, fullPage: true })
  }
  await ctx.close()
}
for (const [side, base] of Object.entries(sides)) {
  for (const [size, vp] of Object.entries(sizes)) {
    for (const theme of themes) {
      await shoot(base, BILL, vp, theme, `${side}-${size}-${theme}`)
    }
  }
}
for (const [size, vp] of Object.entries(sizes)) {
  await shoot(sides.after, SENATE_VOTE, vp, 'light', `after-${size}-light-senate-318`)
}
await shoot(sides.after, BILL, sizes.desktop, 'light', 'after-desktop-light-summary-open', true)
await browser.close()
