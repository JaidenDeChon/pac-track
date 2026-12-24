import type { BillRef, HolderRef, Stance, Suggestion, SuggestionErrors, SuggestionField, SuggestionKind } from '../types/suggestion'

export const SUGGESTION_KINDS: readonly SuggestionKind[] = ['tag', 'error', 'bad_merge', 'wrong_person', 'logo', 'response']
export const STANCES: readonly Stance[] = ['supports', 'opposes']

/** Longest text each field takes. The table checks the same limits (supabase/migrations/20261224033000_suggestion_form.sql). */
export const SUGGESTION_LIMITS = {
  message: 4000,
  page_url: 2000,
  source_url: 2000,
  contact_email: 254,
  holder_name: 200,
  policy: 500,
  issue_other: 100
} as const satisfies Partial<Record<SuggestionField, number>>

/** The largest request the form can produce, with room for characters that take several bytes. */
export const MAX_SUGGESTION_BYTES = 40_000

/** The hidden field: people leave it empty, form-filling scripts tend not to. */
export const TRAP_FIELD = 'fax_extension'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const SESSION = /^[A-Za-z0-9-]{1,20}$/
const JURISDICTION = /^[a-z]{2}$/
/** Control characters other than tab and line breaks. Postgres refuses some of them in text. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? v as Record<string, unknown> : {})

function text(v: unknown): string | null {
  if (typeof v !== 'string') return null
  return v.replace(CONTROL, '').trim() || null
}

/** Adds https:// to an address typed without it ("fec.gov/data"). */
function withScheme(v: string): string {
  return /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`
}

/** A public web address in standard form, or null when it is not one. */
export function webAddress(v: string): string | null {
  if (/^[/\\]|\s/.test(v) || !URL.canParse(withScheme(v))) return null
  const url = new URL(withScheme(v))
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.username || url.password || !/[^.]\.[^.]/.test(url.hostname)) return null
  return url.href
}

/** A page on this site as a path ("/officials/x"), a web address, or null. */
export function pageAddress(v: string): string | null {
  return /^\/([^/\\\s]\S*)?$/.test(v) ? v : webAddress(v)
}

function holderRef(v: unknown): HolderRef | null {
  const { type, slug } = record(v)
  if ((type !== 'person' && type !== 'donor') || typeof slug !== 'string' || !SLUG.test(slug)) return null
  return { type, slug }
}

function billRef(v: unknown): BillRef | null {
  const { jurisdiction, session, slug } = record(v)
  if (typeof jurisdiction !== 'string' || !JURISDICTION.test(jurisdiction)) return null
  if (typeof session !== 'string' || !SESSION.test(session)) return null
  if (typeof slug !== 'string' || !SLUG.test(slug)) return null
  return { jurisdiction, session, slug }
}

/**
 * Checks what a reader entered. The form uses it to show errors and the server uses it again on what it
 * receives. Returns the suggestion to save, or a message per field that needs a change. A position needs a
 * holder, a stance, a bill or policy, and a source; a report needs a message.
 */
export function parseSuggestion(input: unknown): { value: Suggestion, errors: null } | { value: null, errors: SuggestionErrors } {
  const i = record(input)
  const errors: SuggestionErrors = {}

  const kind = SUGGESTION_KINDS.find(k => k === i.kind)
  if (!kind) return { value: null, errors: { kind: 'Choose what the report is about.' } }
  const position = kind === 'tag'

  const limited = (field: keyof typeof SUGGESTION_LIMITS, missing?: string): string | null => {
    const v = text(i[field])
    if (!v && missing) errors[field] = missing
    if (v && v.length > SUGGESTION_LIMITS[field]) {
      errors[field] = `Use ${SUGGESTION_LIMITS[field].toLocaleString('en-US')} characters or fewer.`
    }
    return v
  }
  const address = (field: 'page_url' | 'source_url', read: (v: string) => string | null, invalid: string, missing?: string) => {
    const typed = limited(field, missing)
    if (!typed || errors[field]) return null
    const v = read(typed)
    // Standard form can be longer than what was typed (percent-encoding).
    if (!v || v.length > SUGGESTION_LIMITS[field]) errors[field] = invalid
    return v
  }

  const value: Suggestion = {
    kind,
    message: limited('message', position ? undefined : 'Enter a description.'),
    page_url: address('page_url', pageAddress, 'Enter a page address, such as pac-track.com/officials.'),
    source_url: address('source_url', webAddress, 'Enter a web address, such as https://www.fec.gov/data.',
      position ? 'Enter a link to the source.' : undefined),
    contact_email: limited('contact_email'),
    holder_name: null,
    holder: null,
    stance: null,
    policy: null,
    bill: null,
    issue_slug: null,
    issue_other: null
  }
  if (value.contact_email && !errors.contact_email && !EMAIL.test(value.contact_email)) {
    errors.contact_email = 'Enter an email address, such as name@example.org.'
  }

  if (position) {
    value.holder_name = limited('holder_name', 'Enter who holds the position.')
    value.holder = holderRef(i.holder)
    value.stance = STANCES.find(s => s === i.stance) ?? null
    if (!value.stance) errors.stance = 'Choose supports or opposes.'
    value.policy = limited('policy', 'Enter the bill or policy.')
    value.bill = billRef(i.bill)
    value.issue_other = limited('issue_other')
    if (!value.issue_other && typeof i.issue_slug === 'string' && SLUG.test(i.issue_slug)) value.issue_slug = i.issue_slug
  }

  return Object.keys(errors).length ? { value: null, errors } : { value, errors: null }
}
