import { describe, expect, it } from 'vitest'
import { alertPayload, needsAlert, sendAlert } from '../../ingest/lib/alert.ts'
import { buildReport, runUrl, type JobOutcome } from '../../ingest/lib/report.ts'

const HOOK = 'https://hooks.example.test/services/T000/B000/secret-token'
const ACTIONS = { GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '42' }

const ok: JobOutcome[] = [{ name: 'legislators', status: 'succeeded', rows: 12, asOf: '2026-12-18', seconds: 3 }]
const okReport = buildReport({ outcomes: ok, freshness: [], jobs: [] })
const failed = buildReport({ outcomes: [...ok, { name: 'lda', status: 'failed', seconds: 4 }], freshness: [], jobs: [] })

/** A fetch that answers each call with the next status (or throws for an Error) and records the calls. */
function fakeFetch(answers: (number | Error)[]) {
  const calls: { url: string, init: RequestInit }[] = []
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    const answer = answers.shift() ?? 200
    if (answer instanceof Error) throw answer
    return new Response(answer === 204 ? null : 'ok', { status: answer })
  }) as unknown as typeof fetch
  return { f, calls }
}

describe('ingest alerts', () => {
  it('go out only when something needs attention', async () => {
    expect(needsAlert(okReport)).toBe(false)
    expect(needsAlert(failed)).toBe(true)
    expect(needsAlert(buildReport({ outcomes: ok, freshness: [], jobs: [], warnings: [{ source: 'x', message: 'y' }] }))).toBe(true)
    const { f, calls } = fakeFetch([])
    expect(await sendAlert(okReport, { env: { INGEST_ALERT_WEBHOOK_URL: HOOK }, fetch: f })).toBe('not-needed')
    expect(calls).toEqual([])
  })

  it('are skipped with a log line when no webhook is set', async () => {
    const { f, calls } = fakeFetch([])
    expect(await sendAlert(failed, { env: {}, fetch: f })).toBe('skipped')
    expect(calls).toEqual([])
  })

  it('post the report as Slack text and Discord content', async () => {
    const { f, calls } = fakeFetch([204])
    expect(await sendAlert(failed, { env: { INGEST_ALERT_WEBHOOK_URL: HOOK, ...ACTIONS }, fetch: f })).toBe('sent')
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe(HOOK)
    expect(calls[0]!.init.method).toBe('POST')
    const body = JSON.parse(String(calls[0]!.init.body)) as { text: string, content: string }
    expect(body.text).toContain('## Ingest failed')
    expect(body.text).toContain('**Failed:** lda. The error is in the run log (https://github.com/o/r/actions/runs/42)')
    expect(body.content).toBe(body.text)
  })

  it('cut Discord content to 2,000 characters, ending with the run link', () => {
    const many: JobOutcome[] = Array.from({ length: 80 }, (_, i) => ({ name: `job-${i}`, status: 'failed', seconds: 1 }))
    const url = runUrl(ACTIONS)!
    const { text, content } = alertPayload(buildReport({ outcomes: many, freshness: [], jobs: [] }), url)
    expect(text.length).toBeGreaterThan(2000)
    expect(content.length).toBeLessThanOrEqual(2000)
    expect(content.endsWith(`… ${url}`)).toBe(true)
  })

  it('retry server errors, then give up without throwing or naming the URL', async () => {
    const { f, calls } = fakeFetch([502, 503, new Error(`fetch failed: ${HOOK}`)])
    const errors: string[] = []
    const original = console.error
    console.error = (...args: unknown[]) => errors.push(args.join(' '))
    try {
      expect(await sendAlert(failed, { env: { INGEST_ALERT_WEBHOOK_URL: HOOK }, fetch: f, backoffMs: 1 })).toBe('failed')
    } finally {
      console.error = original
    }
    expect(calls).toHaveLength(3)
    expect(errors.join('\n')).toContain('fetch failed: [webhook]')
    expect(errors.join('\n')).not.toContain('secret-token')
  })

  it('do not retry a rejected webhook', async () => {
    const { f, calls } = fakeFetch([404])
    expect(await sendAlert(failed, { env: { INGEST_ALERT_WEBHOOK_URL: HOOK }, fetch: f, backoffMs: 1 })).toBe('failed')
    expect(calls).toHaveLength(1)
  })
})
