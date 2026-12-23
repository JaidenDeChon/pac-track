// Temporary (PR 54 screenshots): the donor pages on committee-level FEC 2026 data, and main's /donors.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const SETTLE_MS = 1200
const BEFORE = 'http://localhost:3301'
const AFTER = 'http://localhost:3300'
const NAR = '/donors/national-association-of-realtors-political-action-committee'
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const shots = [
  { name: 'before-directory-desktop-light', base: BEFORE, route: '/donors', size: 'desktop', theme: 'light' },
  { name: 'after-directory-desktop-light', base: AFTER, route: '/donors', size: 'desktop', theme: 'light' },
  { name: 'after-directory-desktop-dark', base: AFTER, route: '/donors', size: 'desktop', theme: 'dark' },
  { name: 'after-directory-phone-light', base: AFTER, route: '/donors', size: 'phone', theme: 'light' },
  { name: 'after-directory-super-desktop-light', base: AFTER, route: '/donors?kind=super&sort=supports', size: 'desktop', theme: 'light' },
  { name: 'before-profile-desktop-light', base: BEFORE, route: NAR, size: 'desktop', theme: 'light' },
  { name: 'after-profile-desktop-light', base: AFTER, route: NAR, size: 'desktop', theme: 'light' },
  { name: 'after-profile-desktop-dark', base: AFTER, route: NAR, size: 'desktop', theme: 'dark' },
  { name: 'after-profile-phone-light', base: AFTER, route: NAR, size: 'phone', theme: 'light' },
  { name: 'after-profile-super-desktop-light', base: AFTER, route: '/donors/lcv-victory-fund', size: 'desktop', theme: 'light' }
]
const browser = await chromium.launch()
for (const s of shots) {
  const vp = sizes[s.size]
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor ?? 1, colorScheme: s.theme })
  await ctx.addInitScript((t) => {
    localStorage.setItem('pt-theme', t)
  }, s.theme)
  const page = await ctx.newPage()
  await page.goto(`${s.base}${s.route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  await page.screenshot({ path: `${out}/${s.name}.png`, fullPage: true })
  await ctx.close()
}
await browser.close()
