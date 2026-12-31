// Temporary: how each page loads before and after, for hydration errors, layout shifts and a different picture.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { chromium } from 'playwright'
const { PNG } = createRequire('/tmp/')('pngjs')
const pixelmatch = (await import('pixelmatch')).default
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const NAR = 'national-association-of-realtors-political-action-committee'
const ROUTES = {
  home: '/', officials: '/officials', record: '/officials/ruben-gallego', pac: '/officials/ruben-gallego/pac-money', donors: '/donors', donor: `/donors/${NAR}`,
  races: '/races', race: '/races/az/house-06/2026', bills: '/bills', bill: '/bills/119/s-1582', lobbying: '/lobbying', org: '/lobbying/coinbase', firm: '/lobbying/firms/franklin-square-group',
  issues: '/issues', compare: '/compare', disclosures: '/disclosures', settings: '/settings', report: '/report', terms: '/terms', privacy: '/privacy', methodology: '/methodology'
}
const READERS = {
  new: {},
  career: { 'pt-settings': JSON.stringify({ issues: ['housing', 'crime'], cardBill: 'most-money', period: 'career' }) }
}
const SIZES = { desktop: { width: 1280, height: 860 }, phone: { width: 390, height: 844 } }
const browser = await chromium.launch()
const lines = []
const rows = {}
async function visit(state, reader, size, name, js = true) {
  const ctx = await browser.newContext({ viewport: SIZES[size], colorScheme: 'light', javaScriptEnabled: js, reducedMotion: 'reduce' })
  await ctx.addInitScript((s) => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
    window.__cls = 0
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value }).observe({ type: 'layout-shift', buffered: true })
  }, READERS[reader])
  const page = await ctx.newPage()
  const notes = []
  const maps = []
  page.on('console', m => ['error', 'warning'].includes(m.type()) && notes.push(m.text().slice(0, 160)))
  page.on('pageerror', e => notes.push(`threw ${e.message}`))
  page.on('request', r => r.url().includes('us-states.json') && maps.push(1))
  await page.goto(BASE[state] + ROUTES[name], { waitUntil: 'networkidle' })
  await page.waitForTimeout(js ? 500 : 100)
  const shot = await page.screenshot({ fullPage: js, animations: 'disabled' })
  const facts = js ? await page.evaluate(() => ({ cls: Number(window.__cls.toFixed(4)), pressed: [...document.querySelectorAll('main [aria-pressed=true]')].map(b => `${b.textContent.trim()}:${getComputedStyle(b).backgroundColor}`).slice(0, 6), text: document.querySelector('main').innerText.length })) : {}
  await ctx.close()
  return { shot, notes, maps: maps.length, ...facts }
}
const jobs = []
for (const reader of Object.keys(READERS)) {
  for (const size of Object.keys(SIZES)) {
    if (reader === 'career' && size === 'phone') continue
    for (const name of Object.keys(ROUTES)) {
      jobs.push(async () => {
        const [b, a] = [await visit('before', reader, size, name), await visit('after', reader, size, name)]
        const [pb, pa] = [PNG.sync.read(b.shot), PNG.sync.read(a.shot)]
        const same = pb.width === pa.width && pb.height === pa.height
        const diff = same ? pixelmatch(pb.data, pa.data, null, pb.width, pb.height, { threshold: 0.1 }) : `size ${pb.width}x${pb.height} to ${pa.width}x${pa.height}`
        if (diff !== 0) { writeFileSync(`${out}/${reader}-${size}-${name}-before.png`, b.shot); writeFileSync(`${out}/${reader}-${size}-${name}-after.png`, a.shot) }
        lines.push(`${reader} ${size} ${name}: pixels ${diff}; cls ${b.cls} to ${a.cls}; map requests ${b.maps} to ${a.maps}; text ${b.text} to ${a.text}`)
        for (const [k, v] of [['before', b], ['after', a]]) for (const n of v.notes) lines.push(`    ${k}: ${n}`)
        if (reader === 'career' && /settings|officials|donors|record|donor$/.test(name)) lines.push(`    pressed before ${JSON.stringify(b.pressed)}\n    pressed after  ${JSON.stringify(a.pressed)}`)
      })
    }
  }
}
// The page as the server sends it, with no script run.
for (const state of ['before', 'after']) for (const size of Object.keys(SIZES)) jobs.push(async () => {
  const { shot } = await visit(state, 'new', size, 'race', false)
  writeFileSync(`${out}/race-as-sent-${state}-${size}.png`, shot)
})
const next = jobs.values()
await Promise.all(Array.from({ length: 4 }, async () => { for (const j of next) await j().catch(e => lines.push(`FAILED ${e.message}`)) }))
await browser.close()
console.log(lines.join('\n'))
