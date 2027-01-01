// Temporary (officials list fit): before and after of the officials list at several widths, with
// measurements of how far the page, the filter bar and the table run past the content.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const SETTLE_MS = 1200
const sides = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
// The narrowest width that still shows the sidebar is one pixel past the layout's 959px breakpoint.
const sizes = {
  'desktop-960': { width: 960, height: 800 },
  'desktop-1024': { width: 1024, height: 800 },
  'desktop-1100': { width: 1100, height: 800 },
  'desktop-1280': { width: 1280, height: 800 },
  'desktop-1440': { width: 1440, height: 900 },
  'phone': { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 }
}
const shots = [
  { size: 'desktop-960', theme: 'light' },
  { size: 'desktop-960', theme: 'light', sort: 'individuals' },
  { size: 'desktop-1024', theme: 'light' },
  { size: 'desktop-1024', theme: 'dark' },
  { size: 'desktop-1024', theme: 'light', nav: 'collapsed' },
  { size: 'desktop-1100', theme: 'light' },
  { size: 'desktop-1280', theme: 'light' },
  { size: 'desktop-1440', theme: 'light' },
  { size: 'phone', theme: 'light' }
]
const metrics = []
const browser = await chromium.launch()
for (const [side, base] of Object.entries(sides)) {
  for (const s of shots) {
    const vp = sizes[s.size]
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor ?? 1, colorScheme: s.theme })
    await ctx.addInitScript(([t, nav]) => {
      localStorage.setItem('pt-theme', t)
      if (nav === 'collapsed') localStorage.setItem('pt-nav', '1')
    }, [s.theme, s.nav])
    const page = await ctx.newPage()
    await page.goto(`${base}/officials${s.sort ? `?sort=${s.sort}` : ''}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(SETTLE_MS)
    const m = await page.evaluate(() => {
      const table = document.querySelector('table.dir')
      const filters = document.querySelector('.filters')
      const content = table?.parentElement
      const doc = document.documentElement
      const innerRight = content ? content.getBoundingClientRect().right - parseFloat(getComputedStyle(content).paddingRight) : null
      const heads = [...(table?.querySelectorAll('thead th') ?? [])]
      return {
        pageOverflow: doc.scrollWidth - doc.clientWidth,
        tableOverflow: table && innerRight !== null ? Math.round(table.getBoundingClientRect().right - innerRight) : null,
        filtersOverflow: filters && innerRight !== null ? Math.round(Math.max(filters.getBoundingClientRect().right, filters.getBoundingClientRect().left + filters.scrollWidth) - innerRight) : null,
        headingHeights: heads.map(h => Math.round(h.getBoundingClientRect().height)),
        columns: heads.length
      }
    })
    metrics.push({ side, ...s, ...m })
    await page.screenshot({ path: `${out}/${side}-officials-${s.size}-${s.theme}${s.nav ? `-${s.nav}` : ''}${s.sort ? `-by-${s.sort}` : ''}.png` })
    await ctx.close()
  }
}
await browser.close()
writeFileSync(`${out}/metrics.json`, JSON.stringify(metrics, null, 2))
console.log(JSON.stringify(metrics, null, 2))
