// Temporary: before and after screenshots of the lobbying pages.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const SETTLE_MS = 1200
const sides = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const sizes = {
  desktop: { width: 1280, height: 800 },
  phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 }
}
const themes = ['light', 'dark']
const ORG = '/lobbying/coinbase'
const FIRM = '/lobbying/firms/franklin-square-group'

const browser = await chromium.launch()
async function shoot(base, path, size, theme, file, act) {
  const vp = sizes[size]
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile ?? false, deviceScaleFactor: vp.deviceScaleFactor ?? 1,
    colorScheme: theme, reducedMotion: 'reduce'
  })
  await ctx.addInitScript((t) => {
    try {
      localStorage.setItem('pt-theme', t)
    } catch {
      // Storage can be blocked; the color scheme above still applies.
    }
  }, theme)
  const page = await ctx.newPage()
  page.on('console', m => ['error', 'warning'].includes(m.type()) && console.log(file, m.type(), m.text().slice(0, 300)))
  page.on('pageerror', e => console.log(file, 'pageerror', e.message))
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  if (act) {
    await act(page)
    await page.waitForTimeout(SETTLE_MS)
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (wide > 0) console.log(file, 'overflows sideways by', wide)
  await page.screenshot({ path: `${out}/${file}.png`, fullPage: !act })
  await ctx.close()
}
const jobs = []
for (const [side, base] of Object.entries(sides)) for (const size of Object.keys(sizes)) for (const theme of themes) jobs.push([base, '/lobbying', size, theme, `${side}-list-${size}-${theme}`])
for (const size of Object.keys(sizes)) {
  for (const theme of themes) jobs.push([sides.after, ORG, size, theme, `after-organization-${size}-${theme}`])
  for (const theme of themes) jobs.push([sides.after, FIRM, size, theme, `after-firm-${size}-${theme}`])
  jobs.push([sides.after, '/lobbying?view=firms', size, 'light', `after-firms-list-${size}-light`, async () => {}])
}
jobs.push([sides.after, '/lobbying/gilead-sciences', 'desktop', 'light', 'check-gilead'])
jobs.push([sides.after, '/lobbying/national-association-of-realtors', 'desktop', 'light', 'check-realtors'])
jobs.push([sides.after, '/lobbying', 'desktop', 'light', 'check-stamp', p => p.getByRole('button', { name: /Gilead Sciences, own expenses/ }).click()])
jobs.push([sides.after, ORG, 'desktop', 'light', 'check-words', async (p) => {
  await p.getByRole('button', { name: /^Finance/ }).click()
  await p.getByRole('button', { name: /^Finance/ }).scrollIntoViewIfNeeded()
}])
jobs.push([sides.after, ORG, 'desktop', 'light', 'check-filings-table', p => p.getByRole('button', { name: 'View all as a table' }).click()])
jobs.push([sides.after, ORG, 'desktop', 'light', 'check-quarter', async (p) => {
  await p.getByRole('button', { name: /^Q1 2025: \$1,160,000/ }).click()
  await p.waitForURL(/quarter=2025-q1/)
}])
for (const j of jobs) await shoot(...j).catch(e => console.log(j[4], 'failed', e.message))
await browser.close()
