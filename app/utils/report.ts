/**
 * The error report form (/report). Netlify Forms takes the report and emails it to the maintainer. It
 * registers the form from public/__forms.html, so that file and REPORT_FIELDS list the same fields.
 */
export const REPORT_FORM = 'error-report'
/** Netlify handles a POST to a static file; any other path is answered by the app. */
export const REPORT_ENDPOINT = '/__forms.html'
/** Hidden from people. Netlify drops a report that fills it in. */
export const TRAP_FIELD = 'bot-field'

/** Netlify fills in the ID, so each report starts its own email thread. */
export const REPORT_SUBJECT = 'pac-track error report (%{submissionId})'

/** Longest text each field takes. */
export const REPORT_LIMITS = {
  page: 2000,
  message: 4000,
  source: 2000,
  email: 254
} as const

/** Netlify's notification email uses `email` as its reply-to address. */
export type ReportField = keyof typeof REPORT_LIMITS
export type ErrorReport = Record<ReportField, string>
export const REPORT_FIELDS = Object.keys(REPORT_LIMITS) as ReportField[]

export const emptyReport = (page = ''): ErrorReport => ({ page, message: '', source: '', email: '' })

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** A web address, typed with or without https://. */
function isWebAddress(v: string): boolean {
  const address = /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`
  if (/^[/\\]|\s/.test(v) || !URL.canParse(address)) return false
  const { protocol, hostname } = new URL(address)
  return /^https?:$/.test(protocol) && /[^.]\.[^.]/.test(hostname)
}

/** A path on this site, such as "/officials/x". "//host" and "/\host" are other sites. */
const isPath = (v: string) => /^\/([^/\\\s]\S*)?$/.test(v)

/** The page in the form's address (?page=), or nothing when it is not a path on this site. */
export const pageFromQuery = (page: unknown): string => (typeof page === 'string' && isPath(page) ? page : '')

/** What needs a change, as Nuxt UI's form takes it. Only the message is required. */
export function reportErrors(report: ErrorReport): { name: ReportField, message: string }[] {
  const { page, message, source, email } = Object.fromEntries(
    REPORT_FIELDS.map(f => [f, report[f].trim()])) as ErrorReport
  const errors: { name: ReportField, message: string }[] = []
  if (page && !isPath(page) && !isWebAddress(page)) errors.push({ name: 'page', message: 'Enter a page address, such as pac-track.com/officials.' })
  if (!message) errors.push({ name: 'message', message: 'Enter what is wrong.' })
  if (source && !isWebAddress(source)) errors.push({ name: 'source', message: 'Enter a web address, such as https://www.fec.gov/data.' })
  if (email && !EMAIL.test(email)) errors.push({ name: 'email', message: 'Enter an email address, such as name@example.org.' })
  return errors
}

/** The report as Netlify Forms takes it: form-encoded, with the form's name. */
export function reportBody(report: ErrorReport, trap = ''): string {
  return new URLSearchParams({
    'form-name': REPORT_FORM,
    'subject': REPORT_SUBJECT,
    [TRAP_FIELD]: trap,
    ...Object.fromEntries(REPORT_FIELDS.map(f => [f, report[f].trim()]))
  }).toString()
}
