// Ingest failure alerts sent to a chat webhook. Set INGEST_ALERT_WEBHOOK_URL
// to a Slack or Discord incoming webhook (or any endpoint that takes a JSON
// POST); unset, no alert is sent and one line says so. The GitHub Actions
// summary, annotations and INGEST_ALERT_FILE (lib/report.ts) are written
// either way.
//
// The message is the run report's Markdown: job names, row counts, data dates
// and stale sources. It carries no error text and no donor data (FEC donor data
// is never used for solicitation or commercial purposes, 52 U.S.C. §
// 30111(a)(4)).
import { runUrl, summaryMarkdown, type Report } from './report.ts'

type Fetch = typeof fetch

export type AlertOutcome = 'sent' | 'not-needed' | 'skipped' | 'failed'

/** Discord rejects message content over 2,000 characters. */
const DISCORD_LIMIT = 2000

/** An alert goes out when a job failed, a source is stale, or there are warnings. */
export const needsAlert = (report: Report) => report.status !== 'ok' || report.warnings.length > 0

/**
 * The webhook body: `text` for Slack, `content` for Discord (cut to its limit,
 * ending with the run link). Each service ignores the other's field.
 */
export function alertPayload(report: Report, url?: string): { text: string, content: string } {
  const text = summaryMarkdown(report, url)
  const tail = url ? `\n… ${url}` : '\n…'
  const content = text.length <= DISCORD_LIMIT ? text : text.slice(0, DISCORD_LIMIT - tail.length) + tail
  return { text, content }
}

/**
 * Posts the report to INGEST_ALERT_WEBHOOK_URL when it needs attention. Never
 * throws: a missing setting is logged and returns 'skipped'; a failed post is
 * retried, then logged (with a GitHub warning annotation) and returns 'failed',
 * so the run's own exit code still decides the job's result.
 */
export async function sendAlert(report: Report, options: {
  env?: NodeJS.ProcessEnv
  fetch?: Fetch
  tries?: number
  backoffMs?: number
} = {}): Promise<AlertOutcome> {
  const env = options.env ?? process.env
  if (!needsAlert(report)) return 'not-needed'
  const webhook = env.INGEST_ALERT_WEBHOOK_URL
  if (!webhook) {
    console.log('alert: INGEST_ALERT_WEBHOOK_URL not set; no webhook alert sent')
    return 'skipped'
  }
  const f = options.fetch ?? fetch
  const tries = options.tries ?? 3
  const backoffMs = options.backoffMs ?? 2000
  const body = JSON.stringify(alertPayload(report, runUrl(env)))
  let last = ''
  for (let n = 1; n <= tries; n++) {
    try {
      const res = await f(webhook, { method: 'POST', headers: { 'content-type': 'application/json' }, body })
      await res.body?.cancel()
      if (res.ok) {
        console.log(`alert: sent (${report.status})`)
        return 'sent'
      }
      last = `HTTP ${res.status}`
      // Other client errors (bad URL, revoked hook) will not pass on a retry.
      if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) break
    } catch (error) {
      last = error instanceof Error ? error.message : String(error)
    }
    if (n < tries) await new Promise(r => setTimeout(r, backoffMs * 2 ** (n - 1)))
  }
  // The webhook URL is a secret: name the setting, never the URL.
  const message = `alert: posting to INGEST_ALERT_WEBHOOK_URL failed (${last.replaceAll(webhook, '[webhook]')})`
  console.error(message)
  if (env.GITHUB_ACTIONS === 'true') console.log(`::warning title=Ingest alert not sent::${message.replaceAll('%', '%25').replaceAll('\n', '%0A')}`)
  return 'failed'
}
