// Temporary: before and after screenshots of the Download and Share buttons, a keyboard walk-through that
// saves files and pictures, and an axe check of the open menu and dialog in light and dark.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const axeSource = readFileSync('/tmp/node_modules/axe-core/axe.min.js', 'utf8')
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SETTLE_MS = 600
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const NAR = 'national-association-of-realtors-political-action-committee'
const RECORD = '/officials/ruben-gallego?cycle=2026'
const CARDS = {
  official: '/officials/ruben-gallego?cycle=2026', donor: `/donors/${NAR}?cycle=2026`, race: '/races/az/house-06/2026',
  bill: '/bills/119/s-1582', lobbying: '/lobbying/coinbase', site: '/site'
}
const browser = await chromium.launch()
const problems = []

async function open(state, route, size, theme) {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size]
  const ctx = await browser.newContext({ viewport, isMobile, deviceScaleFactor, colorScheme: theme, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addInitScript(t => localStorage.setItem('pt-theme', t), theme)
  const page = await ctx.newPage()
  page.setDefaultTimeout(6000)
  page.on('console', m => ['error', 'warning'].includes(m.type()) && problems.push(`${state}${route} ${m.text()}`))
  page.on('pageerror', e => problems.push(`${state}${route} ${e.message}`))
  await page.goto(`${BASE[state]}${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(SETTLE_MS)
  return page
}
async function audit(page, name, root = 'body') {
  await page.evaluate(axeSource)
  const { violations } = await page.evaluate(r => window.axe.run(r, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }), root)
  for (const v of violations) problems.push(`axe ${name} ${v.id}: ${v.nodes.slice(0, 3).map(n => `${n.target} ${n.failureSummary?.split('\n')[1] ?? ''}`).join(' || ')} (${v.nodes.length})`)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (wide > 0) problems.push(`${name} scrolls sideways by ${wide}px`)
}
const button = (page, name) => page.getByRole('main').getByRole('button', { name, exact: true })
const pictureShown = page => page.waitForFunction(() => {
  const img = document.querySelector('[role=dialog] img')
  return img?.complete && img.naturalWidth === 1200
})
const jobs = []
for (const [size, theme] of [['desktop', 'light'], ['phone', 'dark']]) {
  jobs.push(async () => {
    const page = await open('after', CARDS.donor, size, theme)
    await button(page, 'Download CSV').click()
    await page.getByRole('menuitem', { name: /Funded by/ }).waitFor()
    await page.waitForTimeout(SETTLE_MS)
    await audit(page, `donor-menu-${size}-${theme}`, '[role=menu]')
    await page.screenshot({ path: `${out}/donor-download-menu-${size}-${theme}.png` })
    console.log((await page.getByRole('menu').innerText()).replaceAll('\n', ' | '))
  })
}
const check = (name, fn) => jobs.push(async () => {
  try {
    await fn()
    console.log('ok', name)
  } catch (e) {
    problems.push(`${name}: ${e.message}`)
  }
})
const textOf = async (download) => {
  const path = await download.path()
  return readFileSync(path, 'utf8')
}
for (const name of [/Money received/, /Funded by/]) {
  check(`file ${name}`, async () => {
    const page = await open('after', CARDS.donor, 'desktop', 'light')
    await button(page, 'Download CSV').click()
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name }).click()])
    const text = await textOf(download)
    console.log(download.suggestedFilename(), text.split('\r\n').length - 2, 'rows')
    console.log(text.split('\r\n').slice(0, 7).join('\n'))
  })
}
await Promise.all(jobs.map(job => job().catch(e => problems.push(e.message))))
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
