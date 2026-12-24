// Temporary: walks through the changed pages in a browser, checks them, and takes before and after screenshots.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = { before: 'http://localhost:3301', after: 'http://localhost:3300' }
const SETTLE_MS = 700
const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 } }
const browser = await chromium.launch()
const problems = []

async function open(state, route, size = 'desktop', theme = 'light') {
  const { isMobile, deviceScaleFactor = 1, ...viewport } = sizes[size]
  const ctx = await browser.newContext({ viewport, isMobile, deviceScaleFactor, colorScheme: theme })
  await ctx.addInitScript(t => localStorage.setItem('pt-theme', t), theme)
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !m.text().includes('404') && problems.push(`${state}${route} ${m.text()}`))
  page.on('pageerror', e => problems.push(`${state}${route} ${e.message}`))
  await page.goto(`${BASE[state]}${route}`, { waitUntil: 'networkidle' })
  return page
}
async function shot(target, page, name, options = {}) {
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(SETTLE_MS)
  await target.screenshot({ path: `${out}/${name}.png`, ...options })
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

const views = [['desktop', 'light'], ['phone', 'light'], ['desktop', 'dark'], ['phone', 'dark']]
for (const [size, theme] of views) {
  for (const [state, route] of [['before', '/suggest'], ['after', '/report']]) {
    const page = await open(state, route, size, theme)
    await shot(page, page, `form-${state}-${size}-${theme}`, { fullPage: true })
  }
}
for (const size of ['desktop', 'phone']) {
  for (const state of ['before', 'after']) {
    const official = await open(state, '/officials/nora-field', size)
    await shot(official.locator('section[aria-labelledby=link-doubts-title]'), official, `doubts-${state}-${size}`)
    const corrections = await open(state, '/corrections', size)
    await shot(corrections, corrections, `corrections-${state}-${size}`, { fullPage: true })
  }
}
const sections = [
  ['methodology-donors', '/methodology', 'h-donors'],
  ['methodology-records', '/methodology', 'h-records'],
  ['methodology-positions', '/methodology', 'h-positions'],
  ['privacy-reports', '/privacy', 'p-suggestions', 'p-reports'],
  ['privacy-reviewers', '/privacy', 'p-admins', null],
  ['terms-reports', '/terms', 't-suggestions', 't-reports'],
  ['terms-logos', '/terms', 't-logos', null]
]
for (const [name, route, before, after = before] of sections) {
  for (const [state, id] of [['before', before], ['after', after]]) {
    const page = await open(state, route)
    if (id) await shot(page.locator(`section[aria-labelledby=${id}]`), page, `${name}-${state}`)
    else assert.equal(await page.locator(`section[aria-labelledby=${before}]`).count(), 0)
  }
}
for (const state of ['before', 'after']) {
  const page = await open(state, '/coverage')
  await shot(page.getByText('The public sources pac-track loads'), page, `coverage-${state}`)
}

async function stubForms(page, status) {
  const sent = []
  await page.route('**/__forms.html', (route) => {
    sent.push({ method: route.request().method(), type: route.request().headers()['content-type'], body: new URLSearchParams(route.request().postData()) })
    return route.fulfill({ status, contentType: 'text/html', body: '<!DOCTYPE html><title>x</title>' })
  })
  return sent
}
for (const size of ['desktop', 'phone']) {
  await check(`${size}: an empty form shows its error and focuses the field`, async () => {
    const page = await open('after', '/report', size)
    await page.getByRole('button', { name: 'Send report' }).click()
    await page.getByText('Enter what is wrong.').waitFor()
    await page.waitForTimeout(200)
    assert.ok(await page.getByLabel('What is wrong', { exact: true }).evaluate(el => el === document.activeElement))
    await shot(page, page, `errors-after-${size}`, { fullPage: true })
  })
  await check(`${size}: a report from an official's page is sent to Netlify`, async () => {
    const page = await open('after', '/officials/nora-field', size)
    const sent = await stubForms(page, 200)
    await page.getByRole('link', { name: 'Report a problem with these records' }).click()
    assert.equal(await page.getByLabel('Page', { exact: true }).inputValue(), '/officials/nora-field')
    await page.getByLabel('What is wrong', { exact: true }).fill('The 2020 filing is another person\'s.')
    await page.getByLabel('Link to a source', { exact: true }).fill('fec.gov/data/candidate/H0CA36011')
    await page.getByLabel('Your email address', { exact: true }).fill('reader@example.org')
    await shot(page, page, `filled-after-${size}`, { fullPage: true })
    await page.getByRole('button', { name: 'Send report' }).press('Enter')
    await page.getByRole('heading', { name: 'Report sent' }).waitFor()
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'sent-title')
    await shot(page, page, `sent-after-${size}`, { fullPage: true })
    assert.equal(sent.length, 1)
    assert.equal(sent[0].method, 'POST')
    assert.match(sent[0].type, /^application\/x-www-form-urlencoded/)
    assert.deepEqual(Object.fromEntries(sent[0].body), {
      'form-name': 'error-report', 'subject': 'pac-track error report (%{submissionId})', 'bot-field': '',
      'page': '/officials/nora-field', 'message': 'The 2020 filing is another person\'s.',
      'source': 'fec.gov/data/candidate/H0CA36011', 'email': 'reader@example.org'
    })
    await page.getByRole('link', { name: 'Back to the page' }).click()
    await page.waitForURL('**/officials/nora-field')
  })
}
await check('a report that cannot be sent keeps what was typed', async () => {
  const page = await open('after', '/report')
  await stubForms(page, 404)
  await page.getByLabel('What is wrong', { exact: true }).fill('The date is wrong.')
  await page.getByRole('button', { name: 'Send report' }).click()
  await page.getByRole('alert').getByText('This could not be sent. Try again later.').waitFor()
  assert.equal(await page.getByLabel('What is wrong', { exact: true }).inputValue(), 'The date is wrong.')
  await shot(page, page, 'failed-after-desktop', { fullPage: true })
})
await check('the old address leads to the form, and the admin page is gone', async () => {
  const page = await open('after', '/suggest')
  assert.equal(new URL(page.url()).pathname, '/report')
  assert.equal((await page.request.get(`${BASE.after}/admin`)).status(), 404)
})
await check('links to the form work', async () => {
  for (const route of ['/corrections', '/methodology', '/privacy']) {
    const page = await open('after', route)
    await page.getByRole('link', { name: 'error report form' }).click()
    await page.waitForURL('**/report')
    await page.getByLabel('What is wrong', { exact: true }).waitFor()
  }
})
await browser.close()
console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'NO PROBLEMS')
