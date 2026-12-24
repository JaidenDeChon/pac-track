import type { BillRef, HolderRef, ReportKind, Suggestion, SuggestionField, SuggestionKind } from '#shared/types/suggestion'
import type { SearchGroups } from '#shared/types/search'
import { billCode, billSession, committeeKind, personMeta } from '#shared/utils/search'
import { pageAddress, SUGGESTION_KINDS } from '#shared/utils/suggestions'
import { donorMeta } from './searchItems'

/** One kind of report, with the wording of its fields. */
export interface ReportKindInfo {
  value: ReportKind
  label: string
  /** Label of the message field. */
  message: string
  /** Help under the source field, or null when the kind has no source field. */
  source: string | null
}

const CORRECT_SOURCE = 'A page that shows the correct information, such as a filing on fec.gov.'

/** Kinds of report, in the order the form lists them. */
export const REPORT_KINDS: readonly ReportKindInfo[] = [
  { value: 'error', label: 'Something on a page is wrong', message: 'What is wrong', source: CORRECT_SOURCE },
  { value: 'bad_merge', label: 'Donor records of different people shown as one', message: 'Which records, and how they differ', source: CORRECT_SOURCE },
  { value: 'wrong_person', label: 'A record linked to the wrong person', message: 'Which record, and whose it is', source: CORRECT_SOURCE },
  { value: 'logo', label: 'Removing a committee\'s logo', message: 'Which committee, and your role there', source: null },
  { value: 'response', label: 'A response from an official or campaign', message: 'The response, and who it is from', source: 'A page where the response is published, if there is one.' }
]

/** Address of the form, opened on a kind and with the page it is about filled in. */
export function suggestLink(kind: SuggestionKind, page?: string) {
  return { path: '/suggest', query: { ...(kind === 'tag' ? {} : { kind }), ...(page ? { page } : {}) } }
}

/** The kind and page in the form's address. An unknown kind opens the position form. */
export function readSuggestQuery(query: Record<string, unknown>): { kind: SuggestionKind, page: string } {
  return {
    kind: SUGGESTION_KINDS.find(k => k === query.kind) ?? 'tag',
    page: typeof query.page === 'string' ? pageAddress(query.page) ?? '' : ''
  }
}

/** A search result offered while typing; `ref` says which record it is. */
export interface PickOption<R> {
  label: string
  description: string
  ref: R
}

/** People, organizations and committees that can hold a position. */
export function holderOptions(groups: SearchGroups): PickOption<HolderRef>[] {
  return [
    ...groups.people.map(p => ({ label: p.name, description: personMeta(p), ref: { type: 'person' as const, slug: p.slug } })),
    ...groups.donors.map(d => ({ label: d.name, description: donorMeta(d), ref: { type: 'donor' as const, slug: d.slug } })),
    ...groups.committees.map(c => ({ label: c.name, description: committeeKind(c), ref: { type: 'donor' as const, slug: c.slug } }))
  ]
}

export function billOptions(groups: SearchGroups): PickOption<BillRef>[] {
  return groups.bills.map(b => ({
    label: `${billCode(b)} · ${b.title}`,
    description: billSession(b),
    ref: { jurisdiction: b.jurisdiction, session: b.session, slug: b.slug }
  }))
}

/** Choices in the issue list that are not an issue. */
export const ISSUE_UNSURE = 'unsure'
export const ISSUE_OTHER = 'other'

/** What the form holds while it is filled in. */
export interface SuggestForm {
  kind: SuggestionKind
  holder_name: string
  holder: HolderRef | null
  stance: string | undefined
  policy: string
  bill: BillRef | null
  issue: string
  issue_other: string
  page_url: string
  message: string
  source_url: string
  contact_email: string
}

export const emptyForm = (kind: SuggestionKind = 'tag', page = ''): SuggestForm => ({
  kind,
  holder_name: '',
  holder: null,
  stance: undefined,
  policy: '',
  bill: null,
  issue: ISSUE_UNSURE,
  issue_other: '',
  page_url: page,
  message: '',
  source_url: '',
  contact_email: ''
})

/** The fields shown for the form's kind, as the server takes them. Text left in a hidden field is not sent. */
export function formBody(form: SuggestForm): Partial<Record<keyof Suggestion, unknown>> {
  const { kind, message, source_url, contact_email } = form
  if (kind !== 'tag') {
    const hasSource = REPORT_KINDS.find(k => k.value === kind)?.source != null
    return { kind, message, contact_email, page_url: form.page_url, ...(hasSource ? { source_url } : {}) }
  }
  return {
    kind, message, contact_email, source_url,
    holder_name: form.holder_name,
    holder: form.holder,
    stance: form.stance,
    policy: form.policy,
    bill: form.bill,
    ...(form.issue === ISSUE_OTHER ? { issue_other: form.issue_other } : {}),
    ...(form.issue !== ISSUE_OTHER && form.issue !== ISSUE_UNSURE ? { issue_slug: form.issue } : {})
  }
}

/** Errors as Nuxt UI's form takes them. "Another issue" with no name is an error only the form can see. */
export function formErrors(form: SuggestForm, errors: Partial<Record<SuggestionField, string>> | null): { name: string, message: string }[] {
  const list = Object.entries(errors ?? {}).map(([name, message]) => ({ name, message }))
  if (form.kind === 'tag' && form.issue === ISSUE_OTHER && !form.issue_other.trim()) {
    list.push({ name: 'issue_other', message: 'Enter the issue.' })
  }
  return list
}
