// Temporary: pictures of the admin pages on sample data, and main's /admin.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const SETTLE_MS = 900
const AFTER = 'http://localhost:3300'
const BEFORE = 'http://localhost:3301'
const SIZES = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 2 } }
const browser = await chromium.launch()
async function open(size, theme) {
  const ctx = await browser.newContext({ ...SIZES[size], colorScheme: theme })
  await ctx.addInitScript(t => localStorage.setItem('pt-theme', t), theme)
  const page = await ctx.newPage()
  page.on('pageerror', e => console.log('PAGE ERROR', e.message))
  page.on('console', m => m.type() === 'error' && console.log('console', m.text()))
  const shot = async (name) => {
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.mouse.move(0, 0)
    await page.waitForTimeout(SETTLE_MS)
    await page.screenshot({ path: `${out}/${name}-${size}-${theme}.png`, fullPage: true })
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (wide > 0) console.log('SCROLLS SIDEWAYS', name, size, wide)
  }
  const go = path => page.goto(`${AFTER}${path}`, { waitUntil: 'networkidle' })
  return { ctx, page, shot, go }
}
async function signIn({ page, go }, path = '/admin') {
  await go(path)
  await page.getByLabel('Email').fill('admin@example.test')
  await page.getByLabel('Password').fill('throwaway-admin')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByRole('heading', { name: 'Review desk' }).waitFor()
}
{
  const b = await open('desktop', 'light')
  await b.page.goto(`${BEFORE}/admin`, { waitUntil: 'networkidle' }); await b.shot('before-admin')
  await b.page.goto(`${BEFORE}/admin/suggestions`, { waitUntil: 'networkidle' }); await b.shot('before-suggestions')
  await b.page.goto(`${BEFORE}/officials/nora-field`, { waitUntil: 'networkidle' }); await b.shot('before-record')
}
const d = await open('desktop', 'light')
await d.go('/admin'); await d.shot('sign-in')
await d.page.getByLabel('Email').fill('admin@example.test'); await d.page.getByLabel('Password').fill('wrong')
await d.page.getByRole('button', { name: 'Sign in' }).click(); await d.page.getByText('not recognized').waitFor(); await d.shot('sign-in-refused')
// Signing in at a deeper address opens it.
await signIn(d, '/admin/suggestions'); await d.page.getByText('clerk').waitFor(); await d.shot('suggestions')
// Accept one with a note, then see the toast, and take it back.
const card = d.page.getByRole('article').filter({ hasText: 'clerk' })
await card.getByRole('button', { name: 'Add a note' }).click(); await card.getByRole('textbox').fill('Checked against the roster. Fixed in the next load.')
await d.shot('note')
await card.getByRole('button', { name: 'Accept' }).click(); await d.page.getByRole('button', { name: 'Undo' }).waitFor(); await d.shot('accepted')
await d.page.getByRole('button', { name: 'Undo' }).click(); await d.page.getByText('clerk').waitFor(); console.log('undo works')
await d.page.getByRole('article').filter({ hasText: 'clerk' }).getByRole('button', { name: 'Accept' }).click(); await d.page.getByText('clerk').waitFor({ state: 'detached' })
await d.page.getByRole('button', { name: 'Decided' }).click(); await d.page.getByText('clerk').waitFor(); await d.shot('suggestions-decided')
await d.go('/admin/records'); await d.page.getByText('Filing in question').first().waitFor(); await d.shot('records')
await d.go('/admin/matches'); await d.page.getByText('Match score').waitFor(); await d.shot('matches')
await d.go('/admin/matches?view=reported'); await d.page.getByText('father and son').waitFor(); await d.shot('matches-reported')
await d.go('/admin/positions'); await d.page.getByText('permitting staff').waitFor(); await d.shot('positions')
await d.page.getByRole('button', { name: 'Approve and publish' }).first().click(); await d.page.getByText('Approved and published').first().waitFor()
await d.go('/admin/records'); await d.page.getByRole('button', { name: 'Different person' }).first().click(); await d.page.getByText('Link marked wrong').first().waitFor()
await d.go('/admin/activity'); await d.page.getByText('Different person').first().waitFor(); await d.shot('activity')
await d.go('/admin'); await d.page.getByText('Latest decisions').waitFor(); await d.shot('overview')
await d.go('/officials/nora-field'); await d.shot('record')
for (const [size, theme] of [['phone', 'light'], ['desktop', 'dark']]) {
  const p = await open(size, theme)
  await p.go('/admin'); await p.shot('sign-in')
  await signIn(p); await p.page.getByText('Latest decisions').waitFor(); await p.shot('overview')
  for (const tab of ['suggestions', 'records', 'matches', 'positions']) { await p.go(`/admin/${tab}`); await p.page.getByRole('article').first().waitFor(); await p.shot(tab) }
  await p.page.getByRole('button', { name: 'Sign out' }).click(); await p.page.getByLabel('Password').waitFor()
  console.log('signed out', size)
}
await browser.close()
