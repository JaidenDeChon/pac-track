// Temporary: pages that name North Dakota's only House seat, before and after.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const pages = { record: '/officials/julie-fedorchak', race: '/races/nd/house-at-large/2026', donor: '/donors/herbalife-international-inc-pac' }
const sizes = { desktop: { width: 1280, height: 900 }, phone: { width: 390, height: 844 } }
const browser = await chromium.launch()
for (const [size, viewport] of Object.entries(sizes)) {
  for (const [state, base] of Object.entries(BASE)) {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: size === 'phone' ? 2 : 1, colorScheme: 'light' })
    for (const [name, route] of Object.entries(pages)) {
      const page = await ctx.newPage()
      page.on('pageerror', e => console.log('error', state, route, e.message))
      await page.goto(base + route, { waitUntil: 'networkidle' })
      await page.waitForTimeout(500)
      if (name === 'donor') {
        await page.locator('section[aria-labelledby=h-recip]').getByRole('button', { name: 'View all as a table' }).first().click()
        await page.waitForTimeout(400)
      }
      const text = await page.locator('main').innerText()
      console.log(size, state, name, JSON.stringify([...new Set(text.match(/.*(NaN|at.large).*/gi) ?? [])]), JSON.stringify(await page.locator('meta[name=description]').getAttribute('content')))
      if (name === 'donor') await page.locator('section[aria-labelledby=h-recip] :text-matches("at.large", "i")').last().scrollIntoViewIfNeeded({ timeout: 3000 }).catch(e => console.log('no seat shown', e.message))
      await page.screenshot({ path: `${out}/${name}-${state}-${size}.png` })
      await page.close()
    }
  }
}
await browser.close()
