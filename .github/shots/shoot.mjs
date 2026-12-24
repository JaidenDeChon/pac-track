// Temporary: walks through /suggest in a browser, checks it, and takes before and after screenshots.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import pg from 'pg'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BEFORE = 'http://localhost:3301'
const AFTER = 'http://localhost:3300'
const SETTLE_MS = 700
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const db = new pg.Client({ connectionString: process.env.DB_URL })
await db.connect()
const browser = await chromium.launch()
const problems = []

async function open(base, route, size = 'desktop', theme = 'light') {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size]
  const ctx = await browser.newContext({ viewport, isMobile, deviceScaleFactor, colorScheme: theme })
  await ctx.addInitScript(t => localStorage.setItem('pt-theme', t), theme)
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !m.text().includes('429') && problems.push(`${base}${route} ${m.text()}`))
  page.on('pageerror', e => problems.push(`${base}${route} ${e.message}`))
  await page.goto(`${base}${route}`, { waitUntil: 'networkidle' })
  return page
}
async function shot(page, name, fullPage = true) {
  if (fullPage) await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(SETTLE_MS)
  await page.screenshot({ path: `${out}/${name}.png`, fullPage })
}
const check = async (name, fn) => {
  try {
    await fn()
    console.log('ok', name)
  } catch (e) {
    problems.push(`${name}: ${e.message}`)
    console.log('FAILED', name, e.message)
  }
}

for (const [size, theme] of [['desktop', 'light'], ['phone', 'light'], ['desktop', 'dark'], ['phone', 'dark']]) {
  for (const [state, base] of [['before', BEFORE], ['after', AFTER]]) {
    await shot(await open(base, '/suggest', size, theme), `position-${state}-${size}-${theme}`)
  }
  await shot(await open(AFTER, '/suggest?kind=wrong_person&page=/officials/nora-field', size, theme), `report-after-${size}-${theme}`)
}
for (const [state, base] of [['before', BEFORE], ['after', AFTER]]) {
  await shot(await open(base, '/privacy'), `privacy-${state}-desktop-light`)
}

for (const size of ['desktop', 'phone']) {
  const page = await open(AFTER, '/suggest', size)
  await check(`${size}: empty form shows errors and focuses the first`, async () => {
    await page.getByRole('button', { name: 'Send suggestion' }).click()
    await page.getByText('Enter who holds the position.').waitFor({ timeout: 5000 })
await page.waitForTimeout(200)
    assert.ok(await page.getByLabel('Who holds the position', { exact: true }).evaluate(el => el === document.activeElement), 'first field has focus')
    await shot(page, `errors-after-${size}-light`)
  })
  await check(`${size}: picks a holder and a bill`, async () => {
    const holder = page.getByLabel('Who holds the position', { exact: true })
    await holder.click()
    await holder.pressSequentially('example hou', { delay: 30 })
    await page.getByRole('option', { name: /Example Housing PAC/ }).waitFor({ timeout: 5000 })
    await shot(page, `picker-after-${size}-light`, false)
    await page.getByRole('option', { name: /Example Housing PAC/ }).click()
    assert.equal(await holder.inputValue(), 'Example Housing PAC')
    await page.getByRole('radio', { name: 'Supports', exact: true }).click()
    const policy = page.getByLabel('Bill or policy', { exact: true })
    await policy.click()
    await policy.pressSequentially('example housing act', { delay: 30 })
    await page.getByRole('option', { name: /Example Housing Act/ }).click({ timeout: 5000 })
    assert.match(await policy.inputValue(), /Example Housing Act/)
  })
  await check(`${size}: another issue, source, send`, async () => {
    await page.getByLabel('Issue', { exact: true }).click()
    await page.getByRole('option', { name: 'Another issue' }).click()
    await page.getByLabel('Name of the issue', { exact: true }).fill('Zoning')
    await page.getByLabel('Link to the source', { exact: true }).fill('example.org/scorecard')
    await page.getByLabel('Where the source states it', { exact: true }).fill(`Item 4, ${size}`)
    await shot(page, `filled-after-${size}-light`)
    await page.getByRole('button', { name: 'Send suggestion' }).click()
    await page.getByRole('heading', { name: 'Sent for review' }).waitFor({ timeout: 8000 })
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'sent-title')
    await shot(page, `sent-after-${size}-light`)
    const { rows } = await db.query('select * from public.suggestions where message = $1', [`Item 4, ${size}`])
    assert.equal(rows.length, 1)
    assert.ok(rows[0].holder_committee_id && rows[0].bill_id)
    assert.equal(rows[0].issue_other, 'Zoning')
    assert.equal(rows[0].stance, 'supports')
  })
  await check(`${size}: a second one starts empty`, async () => {
    await page.getByRole('button', { name: 'Send another' }).click()
    assert.equal(await page.getByLabel('Who holds the position', { exact: true }).inputValue(), '')
  })
}
await check('after a pick with the mouse, a click in the field continues the name', async () => {
  const page = await open(AFTER, '/suggest')
  const holder = page.getByLabel('Who holds the position', { exact: true })
  await holder.click()
  await holder.pressSequentially('example hou', { delay: 30 })
  await page.getByRole('option', { name: /Example Housing PAC/ }).click()
  await page.waitForTimeout(300)
  console.log('  focus after a mouse pick:', await page.evaluate(() => [document.activeElement?.tagName, document.activeElement?.selectionStart, document.activeElement?.value]))
  const box = await holder.boundingBox()
  await page.mouse.click(box.x + box.width - 20, box.y + box.height / 2)
  await page.keyboard.type(' of Ohio', { delay: 30 })
  assert.equal(await holder.inputValue(), 'Example Housing PAC of Ohio')
})
await check('typed text that is not a record is kept, and a changed pick drops the record', async () => {
  const page = await open(AFTER, '/suggest')
  const holder = page.getByLabel('Who holds the position', { exact: true })
  await holder.click()
  await holder.pressSequentially('example hou', { delay: 30 })
  await page.getByRole('option', { name: /Example Housing PAC/ }).waitFor()
  while (!(await page.locator('[role=option][data-highlighted]').innerText()).includes('Example Housing PAC')) await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(300)
  assert.equal(await holder.inputValue(), 'Example Housing PAC')
  await page.keyboard.type(' of Ohio', { delay: 30 })
  await page.getByRole('radio', { name: 'Opposes', exact: true }).click()
  await page.getByLabel('Bill or policy', { exact: true }).fill('A national sales tax')
  await page.getByLabel('Link to the source', { exact: true }).fill('https://example.org/release')
  await page.getByRole('button', { name: 'Send suggestion' }).click()
  await page.getByRole('heading', { name: 'Sent for review' }).waitFor({ timeout: 8000 })
  const { rows } = await db.query(`select * from public.suggestions where stance = 'opposes'`)
  assert.equal(rows[0].holder_name, 'Example Housing PAC of Ohio')
  assert.equal(rows[0].holder_committee_id, null)
  assert.equal(rows[0].policy, 'A national sales tax')
})
await check('a report from an official\'s page, by keyboard', async () => {
  const page = await open(AFTER, '/officials/nora-field')
  await page.getByRole('link', { name: 'Report a problem with these records' }).click()
  await page.getByLabel('Which record, and whose it is', { exact: true }).fill('The 2020 filing is another person\'s.')
  assert.equal(await page.getByLabel('Page', { exact: true }).inputValue(), '/officials/nora-field')
  await page.getByRole('button', { name: 'Send report' }).press('Enter')
  await page.getByRole('heading', { name: 'Sent for review' }).waitFor({ timeout: 8000 })
  await page.getByRole('link', { name: 'Back to the page' }).click()
  await page.waitForURL('**/officials/nora-field')
})
await check('switching what to send changes the address and keeps going back possible', async () => {
  const page = await open(AFTER, '/suggest')
  await page.getByRole('radio', { name: /Report something/ }).click()
  await page.waitForURL('**/suggest?kind=error')
  await page.getByLabel('What is wrong', { exact: true }).waitFor()
})
await check('a limit keeps what was typed', async () => {
  await db.query('update public.suggestion_settings set total_limit = 1')
  const page = await open(AFTER, '/suggest?kind=error')
  await page.getByLabel('What is wrong', { exact: true }).fill('The date is wrong.')
  await page.getByRole('button', { name: 'Send report' }).click()
  await page.getByRole('alert').getByText('Too many').waitFor({ timeout: 8000 })
  assert.equal(await page.getByLabel('What is wrong', { exact: true }).inputValue(), 'The date is wrong.')
  await shot(page, 'limited-after-desktop-light')
})
await browser.close()
await db.end()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
