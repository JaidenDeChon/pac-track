// The run report: what each job did, what was skipped, which sources are stale,
// and the alerts GitHub shows for them. A skipped load counts as a failed one. run.ts writes it to the job summary
// (GITHUB_STEP_SUMMARY), as annotations (::error:: / ::warning::), as step
// outputs (GITHUB_OUTPUT: status, failed, skipped, stale) and, when anything is wrong,
// to INGEST_ALERT_FILE, the body the workflow posts as an issue. lib/alert.ts
// also posts it to a chat webhook (INGEST_ALERT_WEBHOOK_URL).
//
// Error text stays out of the summary, annotations and issue: workflow pages of
// a public repository are public, and ingest_runs.error is not. The
// error is printed to the job log and stored in ingest_runs.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Db } from './db.ts'

/** The run's page in GitHub Actions, when running there. */
export function runUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return env.GITHUB_SERVER_URL && env.GITHUB_REPOSITORY && env.GITHUB_RUN_ID
    ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
    : undefined
}

export interface JobOutcome {
  name: string
  status: 'succeeded' | 'failed'
  rows?: number
  asOf?: string | null
  seconds: number
}

/** One row of public.ingest_freshness. */
export interface Freshness {
  source: string
  max_run_age_hours: number
  max_data_age_days: number | null
  last_succeeded_at: string | null
  data_as_of: string | null
  run_stale: boolean
  data_stale: boolean
}

export interface Warning {
  source: string
  message: string
}

/** A load that should have happened and did not. */
export interface Skip {
  source: string
  reason: string
}

export type Status = 'ok' | 'stale' | 'failed'

export interface Report {
  status: Status
  outcomes: JobOutcome[]
  failed: string[]
  /** Loads that did not happen, whole or in part. Any of them fails the run. */
  skipped: Skip[]
  stale: Freshness[]
  /** Jobs with no row in public.ingest_expectations, so never checked. */
  unchecked: string[]
  warnings: Warning[]
}

const warnings: Warning[] = []
const skips: Skip[] = []

/**
 * Records a problem that does not fail the job (e.g. a Parquet upload to
 * Storage). It is logged now and listed in the run report. Keep `message`
 * free of secrets and donor data: it is shown on the public workflow page.
 */
export function warn(source: string, message: string): void {
  console.warn(`${source}: ${message}`)
  warnings.push({ source, message })
}

/** Warnings recorded so far in this process. */
export const recordedWarnings = (): Warning[] => [...warnings]

/**
 * Records that a load, or part of one, did not happen. What the job did load is
 * kept, but the run fails. Use it when nothing will make up for the gap by
 * itself: a missing setting, a source that could not be read, a read cut short
 * that starts over next time. Work that the next run picks up where this one
 * stopped is not a skip. `reason` names what is missing and why, and like a
 * warning it is public: name a setting, never its value.
 */
export function recordSkip(source: string, reason: string): void {
  console.error(`${source}: skipped: ${reason}`)
  skips.push({ source, reason })
}

/** Skips recorded so far in this process. */
export const recordedSkips = (): Skip[] => [...skips]

/** Every source's freshness, from the view the Coverage page also reads. */
export async function readFreshness(db: Db): Promise<Freshness[]> {
  const { rows } = await db.query<Freshness>(`
    select source, max_run_age_hours, max_data_age_days, last_succeeded_at::text, data_as_of::text, run_stale, data_stale
    from public.ingest_freshness order by source`)
  return rows
}

/**
 * Puts the report together. Only sources that are jobs are checked, so a
 * renamed or removed job does not alert forever.
 */
export function buildReport(input: { outcomes: JobOutcome[], freshness: Freshness[], jobs: string[], warnings?: Warning[], skipped?: Skip[] }): Report {
  const jobs = new Set(input.jobs)
  const failed = input.outcomes.filter(o => o.status === 'failed').map(o => o.name)
  const skipped = input.skipped ?? []
  const stale = input.freshness.filter(f => jobs.has(f.source) && (f.run_stale || f.data_stale))
  const expected = new Set(input.freshness.map(f => f.source))
  const unchecked = input.jobs.filter(j => !expected.has(j))
  const status: Status = failed.length || skipped.length ? 'failed' : stale.length ? 'stale' : 'ok'
  return { status, outcomes: input.outcomes, failed, skipped, stale, unchecked, warnings: input.warnings ?? [] }
}

function staleReason(f: Freshness): string {
  if (!f.last_succeeded_at) return 'has never succeeded'
  const reasons: string[] = []
  if (f.run_stale) {
    reasons.push(`last succeeded ${f.last_succeeded_at.slice(0, 16).replace('T', ' ')} UTC, more than ${f.max_run_age_hours} hours ago`)
  }
  if (f.data_stale) {
    reasons.push(f.data_as_of
      ? `data as of ${f.data_as_of}, more than ${f.max_data_age_days} days old`
      : 'no data date recorded')
  }
  return reasons.join('; ')
}

const cell = (s: string) => s.replaceAll('|', '\\|')

/** Markdown for the job summary and the alert issue. `runUrl` links the run's log. */
export function summaryMarkdown(report: Report, runUrl?: string): string {
  const title = report.outcomes.length
    ? { ok: 'Ingest succeeded', stale: 'Ingest succeeded with stale sources', failed: 'Ingest failed' }[report.status]
    : { ok: 'Ingest sources are fresh', stale: 'Stale ingest sources', failed: 'Ingest failed' }[report.status]
  const lines = [`## ${title}`, '']
  if (report.outcomes.length) {
    lines.push('| Job | Result | Rows | Data as of | Time |', '|---|---|---:|---|---:|')
    const incomplete = new Set(report.skipped.map(s => s.source))
    for (const o of report.outcomes) {
      const result = o.status === 'succeeded' && incomplete.has(o.name) ? 'incomplete' : o.status
      lines.push(`| ${cell(o.name)} | ${result} | ${o.rows ?? ''} | ${o.asOf ?? ''} | ${o.seconds.toFixed(0)}s |`)
    }
    lines.push('')
  }
  if (report.failed.length) {
    lines.push(`**Failed:** ${report.failed.join(', ')}. The error is in the run log${runUrl ? ` (${runUrl})` : ''} and in ingest_runs.error.`, '')
  }
  if (report.skipped.length) {
    lines.push('**Skipped** (counts as failed):', '')
    for (const s of report.skipped) lines.push(`- ${s.source}: ${s.reason}`)
    lines.push('')
  }
  if (report.stale.length) {
    lines.push('**Stale sources:**', '')
    for (const f of report.stale) lines.push(`- ${f.source}: ${staleReason(f)}`)
    lines.push('')
  }
  if (report.unchecked.length) {
    lines.push(`**No freshness expectation** (add a row to public.ingest_expectations): ${report.unchecked.join(', ')}`, '')
  }
  if (report.warnings.length) {
    lines.push('**Warnings:**', '')
    for (const w of report.warnings) lines.push(`- ${w.source}: ${w.message}`)
    lines.push('')
  }
  return lines.join('\n')
}

// https://docs.github.com/actions/reference/workflow-commands-for-github-actions
const escapeData = (s: string) => s.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')
const escapeProperty = (s: string) => escapeData(s).replaceAll(':', '%3A').replaceAll(',', '%2C')

/** Workflow commands that show the problems as annotations on the run. */
export function annotations(report: Report): string[] {
  const out: string[] = []
  for (const name of report.failed) {
    out.push(`::error title=${escapeProperty(`Ingest failed: ${name}`)}::${escapeData(`${name} failed. Jobs that save as they go keep what they had saved. See the log above.`)}`)
  }
  for (const s of report.skipped) {
    out.push(`::error title=${escapeProperty(`Ingest skipped: ${s.source}`)}::${escapeData(s.reason)}`)
  }
  for (const f of report.stale) {
    out.push(`::warning title=${escapeProperty(`Stale source: ${f.source}`)}::${escapeData(`${f.source} ${staleReason(f)}`)}`)
  }
  for (const w of report.warnings) {
    out.push(`::warning title=${escapeProperty(`Ingest warning: ${w.source}`)}::${escapeData(w.message)}`)
  }
  return out
}

/**
 * Publishes the report to GitHub Actions when running there, and writes the
 * alert body for the workflow's issue step. Outside Actions it only logs.
 */
export function publishReport(report: Report, env: NodeJS.ProcessEnv = process.env): void {
  const markdown = summaryMarkdown(report, runUrl(env))
  if (env.GITHUB_ACTIONS === 'true') {
    for (const line of annotations(report)) console.log(line)
  }
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}\n`)
  if (env.GITHUB_OUTPUT) {
    appendFileSync(env.GITHUB_OUTPUT, [
      `status=${report.status}`,
      `failed=${report.failed.join(' ')}`,
      `skipped=${[...new Set(report.skipped.map(s => s.source))].join(' ')}`,
      `stale=${report.stale.map(f => f.source).join(' ')}`
    ].join('\n') + '\n')
  }
  if (env.INGEST_ALERT_FILE) {
    mkdirSync(dirname(env.INGEST_ALERT_FILE), { recursive: true })
    writeFileSync(env.INGEST_ALERT_FILE, report.status === 'ok' && !report.warnings.length ? '' : markdown)
  }
  if (report.status !== 'ok') console.log(markdown)
}

/**
 * The process exit code: 1 when a job failed or a load was skipped, or when sources are stale and
 * INGEST_STALE is 'fail'; otherwise 0 (stale sources warn).
 */
export function exitCode(report: Report, env: NodeJS.ProcessEnv = process.env): number {
  if (report.status === 'failed') return 1
  if (report.status === 'stale' && env.INGEST_STALE === 'fail') return 1
  return 0
}
