// Temporary: how every page of the combined build loads, for hydration errors, layout shifts, sideways scroll and a picture.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const NAR = 'national-association-of-realtors-political-action-committee'
const AIPAC = 'american-israel-public-affairs-committee-political-action-committee'
const ROUTES = {
  home: '/', officials: '/officials', record: '/officials/ruben-gallego', pac: '/officials/ruben-gallego/pac-money', donors: '/donors', donor: `/donors/${NAR}`,
  races: '/races', race: '/races/az/house-06/2026', bills: '/bills', bill: '/bills/119/s-1582', lobbying: '/lobbying', org: '/lobbying/coinbase', firm: '/lobbying/firms/franklin-square-group',
  issues: '/issues', issue: '/issues/gun-policy', housing: '/issues/housing', compare: '/compare', compared: '/compare?a=ruben-gallego&b=mark-kelly', comparedonors: `/compare?type=donors&a=${NAR}&b=${AIPAC}`,
  coverage: '/coverage', disclosures: '/disclosures', settings: '/settings', report: '/report', terms: '/terms', privacy: '/privacy', methodology: '/methodology', corrections: '/corrections', embed: '/embed/officials/ruben-gallego'
}
const when = '2026-12-30T00:00:00.000Z'
const READERS = {
  new: {},
  returning: {
    'pt-settings': JSON.stringify({ issues: ['housing', 'gun-policy'], cardBill: 'most-money', period: 'career' }),
    'pt-issue-names': JSON.stringify({ version: 1, names: { 'housing': { name: 'My rent', updatedAt: when }, 'gun-policy': { name: 'Guns, my words', updatedAt: when } }, choices: {} }),
    'pt-nav': '1'
  }
}
const SIZES = { desktop: { width: 1280, height: 860 }, phone: { width: 390, height: 844 } }
const browser = await chromium.launch()
const lines = []
async function open(state, reader, size) {
  const ctx = await browser.newContext({ viewport: SIZES[size], colorScheme: 'light', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] })
  await ctx.addInitScript((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
    window.__cls = 0
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true })
  }, READERS[reader])
  const page = await ctx.newPage()
  const notes = []
  page.on('console', m => ['error', 'warning'].includes(m.type()) && notes.push(m.text().slice(0, 200)))
  page.on('pageerror', e => notes.push(`threw ${e.message}`))
  page.on('response', r => r.status() >= 400 && notes.push(`${r.status()} ${r.url()}`))
  return { ctx, page, notes }
}
async function visit(state, reader, size, name) {
  const { ctx, page, notes } = await open(state, reader, size)
  await page.goto(BASE[state] + ROUTES[name], { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  if (state === 'after') await page.screenshot({ path: `${out}/${reader}-${size}-${name}.jpg`, type: 'jpeg', quality: 55, fullPage: true, animations: 'disabled' })
  const f = await page.evaluate(() => ({ cls: Number((window.__cls ?? 0).toFixed(4)), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, text: (document.querySelector('main') ?? document.body).innerText }))
  await ctx.close()
  return { notes, ...f }
}
const jobs = []
for (const [reader, size] of [['returning', 'desktop']]) for (const name of ['issues', 'issue', 'housing']) jobs.push(async () => {
  const [b, a] = [await visit('before', reader, size, name), await visit('after', reader, size, name)]
  lines.push(`${reader} ${size} ${name}: cls ${b.cls} to ${a.cls}; sideways ${a.over}; text ${b.text === a.text ? 'same' : 'DIFFERENT'} ${a.text.length}${/issue|housing/.test(name) && reader === 'returning' ? `; own names shown ${/My rent|Guns, my words/.test(a.text)}` : ''}`)
  for (const [k, v] of [['before', b], ['after', a]]) for (const n of v.notes) lines.push(`${reader} ${size} ${name}:    ${k}: ${n}`)
})
// The buttons that two or more of the changes put in the same place.
const walk = (label, fn) => jobs.push(async () => {
  const s = await open('after', 'new', 'desktop')
  try { lines.push(`WALK ${label}: ${await fn(s.page)}; notes ${JSON.stringify(s.notes)}`) } catch (e) { lines.push(`WALK FAILED ${label}: ${e.message.slice(0, 300)}`) }
  await s.ctx.close()
})
const go = (page, path) => page.goto(BASE.after + path, { waitUntil: 'networkidle' })
for (const [label, path] of [['record', ROUTES.record], ['donor', ROUTES.donor]]) walk(`${label} header buttons`, async (page) => {
  await go(page, path)
  const names = await page.locator('main header, main').first().locator('button[aria-label], a[aria-label]').evaluateAll(l => l.slice(0, 8).map(b => b.getAttribute('aria-label')))
  await page.getByRole('button', { name: /^Download/ }).first().click(); await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/walk-${label}-download.jpg`, type: 'jpeg', quality: 60 }); await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await page.getByRole('button', { name: /^Share/ }).first().click(); await page.waitForTimeout(900)
  await page.screenshot({ path: `${out}/walk-${label}-share.jpg`, type: 'jpeg', quality: 60 }); await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  await page.locator('main a[title="Compare"]').click(); await page.waitForURL(/compare\?/); await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/walk-${label}-compare.jpg`, type: 'jpeg', quality: 60 })
  return `${names.join(', ')} -> ${new URL(page.url()).search}`
})
walk('compare follows the saved period', async () => {
  const s = await open('after', 'returning', 'desktop')
  await go(s.page, ROUTES.compared); await s.page.waitForTimeout(500)
  const pressed = await s.page.locator('main [aria-pressed=true]').allInnerTexts(); const notes = s.notes; await s.ctx.close()
  return `${pressed.join(', ')}; ${JSON.stringify(notes)}`
})
walk('sidebar links', async (page) => {
  await go(page, '/')
  const links = await page.locator('aside a, nav a').evaluateAll(l => [...new Set(l.map(a => a.getAttribute('href')))])
  const bad = []
  for (const l of links.filter(l => l?.startsWith('/'))) { const r = await page.request.get(BASE.after + l); if (!r.ok()) bad.push(`${l} ${r.status()}`) }
  return `${links.join(' ')}; broken ${bad.join(' ') || 'none'}`
})
walk('collapse', async (page) => {
  await go(page, '/officials')
  const w = () => page.locator('main').evaluate(m => m.getBoundingClientRect().left)
  const a = await w(); await page.getByRole('button', { name: /collapse|sidebar/i }).first().click(); await page.waitForTimeout(600); const b = await w()
  const keys = await page.evaluate(() => JSON.stringify({ ...localStorage })); await page.reload({ waitUntil: 'networkidle' })
  return `main starts at ${a}, then ${b}, after reload ${await w()}, cls on reload ${await page.evaluate(() => window.__cls)}; ${keys}`
})
const next = jobs.values()
await Promise.all(Array.from({ length: 4 }, async () => { for (const j of next) await j().catch(e => lines.push(`FAILED ${e.message.slice(0, 300)}`)) }))
await browser.close()
console.log(lines.sort().join('\n'))
