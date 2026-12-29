// Temporary: the Privacy page before and after.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 1000 } }
const browser = await chromium.launch()
for (const [size, viewport] of Object.entries(sizes)) for (const [state, base] of Object.entries(BASE)) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: size === 'phone' ? 2 : 1, colorScheme: 'light' })
  const page = await ctx.newPage()
  await page.goto(`${base}/privacy`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  console.log(size, state, await page.getByText('If you save your ZIP code').count())
  await page.screenshot({ path: `${out}/privacy-${state}-${size}.png` })
  await ctx.close()
}
await browser.close()
