// Temporary (donors table fit): before and after of the donors and officials lists, with
// measurements of how far the table runs past its container and how the first heading aligns.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const SETTLE_MS = 1200
const sides = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const sizes = {
  'desktop-1280': { width: 1280, height: 800 },
  'desktop-1024': { width: 1024, height: 768 },
  'desktop-1440': { width: 1440, height: 900 },
  'phone': { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 }
}
const shots = [
  { page: 'donors', route: '/donors', size: 'desktop-1280', theme: 'light' },
  { page: 'donors', route: '/donors', size: 'desktop-1280', theme: 'dark' },
  { page: 'donors', route: '/donors', size: 'desktop-1024', theme: 'light' },
  { page: 'donors', route: '/donors', size: 'desktop-1440', theme: 'light' },
  { page: 'donors', route: '/donors', size: 'phone', theme: 'light' },
  { page: 'officials', route: '/officials', size: 'desktop-1280', theme: 'light' },
  { page: 'officials', route: '/officials', size: 'desktop-1024', theme: 'light' }
]
const metrics = []
const browser = await chromium.launch()
for (const [side, base] of Object.entries(sides)) {
  for (const s of shots) {
    const vp = sizes[s.size]
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor ?? 1, colorScheme: s.theme })
    await ctx.addInitScript((t) => {
      localStorage.setItem('pt-theme', t)
    }, s.theme)
    const page = await ctx.newPage()
    await page.goto(`${base}${s.route}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(SETTLE_MS)
    const m = await page.evaluate(() => {
      const table = document.querySelector('table.dir')
      const parent = table?.parentElement
      const th = table?.querySelector('thead th')
      const doc = document.documentElement
      return {
        pageOverflow: doc.scrollWidth - doc.clientWidth,
        tableOverflow: table && parent ? Math.round(table.getBoundingClientRect().right - (parent.getBoundingClientRect().right - parseFloat(getComputedStyle(parent).paddingRight))) : null,
        firstHeadingAlign: th ? getComputedStyle(th).textAlign : null
      }
    })
    metrics.push({ side, ...s, ...m })
    const name = `${side}-${s.page}-${s.size}-${s.theme}`
    await page.screenshot({ path: `${out}/${name}.png` })
    await ctx.close()
  }
}
await browser.close()
writeFileSync(`${out}/metrics.json`, JSON.stringify(metrics, null, 2))
console.log(JSON.stringify(metrics, null, 2))
