// Temporary: ZIP search before and after, today and on January 3 with only the old map loaded.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } }
const browser = await chromium.launch()
async function shoot(day, zips, only = Object.keys(sizes)) {
  for (const size of only) for (const [state, base] of Object.entries(BASE)) for (const zip of zips) {
    const ctx = await browser.newContext({ viewport: sizes[size], deviceScaleFactor: size === 'phone' ? 2 : 1, colorScheme: 'light' })
    const page = await ctx.newPage()
    page.on('pageerror', e => console.log('error', state, e.message))
    await page.goto(`${base}/?q=${zip}`, { waitUntil: 'networkidle' })
    await page.getByRole('heading', { name: 'In office' }).waitFor({ timeout: 10000 })
    await page.waitForTimeout(500)
    console.log(`== ${day} ${zip} ${state} ${size}\n${(await page.locator('main').innerText()).slice(0, 900)}`)
    await page.screenshot({ path: `${out}/${day}-${zip}-${state}-${size}.png` })
    await ctx.close()
  }
}
await shoot('today', ['77002'], ['desktop'])
// The lookup's day is today unless told otherwise; here it becomes January 3.
execFileSync('psql', ['-v', 'ON_ERROR_STOP=1', '-c', `do $do$ declare d text; begin
  select replace(pg_get_functiondef('public.lookup_zip(text,date)'::regprocedure), 'CURRENT_DATE', '''2027-01-03''::date') into d; execute d; end $do$`],
{ env: { ...process.env, PGHOST: 'localhost', PGUSER: 'postgres', PGPASSWORD: 'postgres' }, stdio: 'inherit' })
await shoot('january-3', ['77002', '85003'])
await browser.close()
