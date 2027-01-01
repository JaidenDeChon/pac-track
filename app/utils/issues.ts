/**
 * The official Congressional Research Service name that decides which bills go under an issue:
 * a policy area (one per bill) or a legislative subject term (many per bill).
 */
export interface OfficialName {
  name: string
  kind: 'policy-area' | 'subject'
}

export interface Issue {
  slug: string
  /** Working name, used until the issue has an official CRS name. */
  name: string
  official?: OfficialName
  /**
   * For a reader-added topic: the name that automatic research recommends. No person reviews
   * or merges reader-added topics; the reader who added it is asked before it replaces their name.
   */
  recommended?: string
}

/** v1 issue lenses, ranked by Pew Research Center (docs/PLAN.md, Issue lenses). */
export const ISSUES: Issue[] = [
  { slug: 'money-in-politics', name: 'Money in politics' },
  { slug: 'health-care-costs', name: 'Health care costs' },
  { slug: 'cost-of-living', name: 'Cost of living' },
  { slug: 'housing', name: 'Housing & homelessness', official: { name: 'Housing and Community Development', kind: 'policy-area' } },
  { slug: 'government-ethics', name: 'Government ethics' },
  { slug: 'budget-taxes', name: 'Budget & taxes' },
  { slug: 'immigration', name: 'Immigration & border', official: { name: 'Immigration', kind: 'policy-area' } },
  { slug: 'drug-addiction', name: 'Drug addiction' },
  { slug: 'gun-policy', name: 'Gun policy', official: { name: 'Firearms and explosives', kind: 'subject' } },
  { slug: 'crime', name: 'Crime & public safety' },
  { slug: 'climate-energy', name: 'Climate & energy' },
  { slug: 'jobs-wages', name: 'Jobs & wages', official: { name: 'Labor and Employment', kind: 'policy-area' } }
]

export const MAX_ISSUES = 3

/** Readers who skip the picker get the top 3 by Pew rank. */
export const DEFAULT_ISSUES = ISSUES.slice(0, MAX_ISSUES).map(i => i.slug)

/** Next tier (docs/PLAN.md, Issue lenses), shown under "More issues". */
export const MORE_ISSUES: Issue[] = [
  { slug: 'civil-rights', name: 'Civil rights & LGBTQ equality', official: { name: 'Civil Rights and Liberties, Minority Issues', kind: 'policy-area' } },
  { slug: 'foreign-policy', name: 'Foreign policy & defense' },
  { slug: 'education', name: 'Education', official: { name: 'Education', kind: 'policy-area' } },
  { slug: 'social-security-medicare', name: 'Social Security & Medicare' },
  { slug: 'abortion', name: 'Abortion' }
]

/** Every issue with a page, v1 lenses first. */
export const ALL_ISSUES: Issue[] = [...ISSUES, ...MORE_ISSUES]

/** Pew rank (1-based) for v1 lenses; null for the next tier. */
export function issueRank(slug: string): number | null {
  const i = ISSUES.findIndex(x => x.slug === slug)
  return i < 0 ? null : i + 1
}

/** The name an issue goes by before a reader renames it: its official CRS name when it has one. */
export function officialName(issue: Issue): string {
  return issue.official?.name ?? issue.name
}

export const ISSUE_NAMES_KEY = 'pt-issue-names'
export const ISSUE_NAMES_VERSION = 1
export const MAX_ISSUE_NAME = 60

/** A reader's own name for one issue. `updatedAt` lets a later merge into an account keep the newest. */
export interface IssueNameEntry {
  name: string
  updatedAt: string
}

/**
 * Readers' own issue names as saved in the browser: versioned so the same record can move into a
 * reader's account once sign-in exists (docs/design-drafts/issues.md, Issue names).
 */
export interface IssueNamesRecord {
  version: typeof ISSUE_NAMES_VERSION
  names: Record<string, IssueNameEntry>
  /** The reader's answer to a system-recommended name, so they are asked once per recommendation. */
  choices: Record<string, IssueNameChoice>
}

export interface IssueNameChoice {
  recommended: string
  answer: 'used' | 'kept'
  decidedAt: string
}

export const emptyIssueNames = (): IssueNamesRecord => ({ version: ISSUE_NAMES_VERSION, names: {}, choices: {} })

/**
 * Whether to ask this reader about the system's recommended name: only for a topic they named
 * themselves, when the recommendation differs from their name and they have not answered for it.
 */
export function shouldAskAboutName(record: IssueNamesRecord, issue: Issue): boolean {
  const own = record.names[issue.slug]?.name
  if (!issue.recommended || !own || own === issue.recommended) return false
  return record.choices[issue.slug]?.recommended !== issue.recommended
}

export function cleanIssueName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, MAX_ISSUE_NAME)
}

/**
 * Reads the saved record, keeping known slugs and non-empty names only. An unknown version or a
 * malformed record reads as empty. Never throws.
 */
export function parseIssueNames(raw: string | null | undefined): IssueNamesRecord {
  if (!raw) return emptyIssueNames()
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return emptyIssueNames()
  }
  const rec = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
  if (rec.version !== ISSUE_NAMES_VERSION || !rec.names || typeof rec.names !== 'object') return emptyIssueNames()
  const known = new Set(ALL_ISSUES.map(i => i.slug))
  const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v))
  const names: Record<string, IssueNameEntry> = {}
  for (const [slug, value] of Object.entries(rec.names as Record<string, unknown>)) {
    if (!known.has(slug) || !value || typeof value !== 'object') continue
    const v = value as Record<string, unknown>
    const name = typeof v.name === 'string' ? cleanIssueName(v.name) : ''
    if (name && isDate(v.updatedAt)) names[slug] = { name, updatedAt: v.updatedAt }
  }
  const choices: Record<string, IssueNameChoice> = {}
  const rawChoices = rec.choices && typeof rec.choices === 'object' ? rec.choices as Record<string, unknown> : {}
  for (const [slug, value] of Object.entries(rawChoices)) {
    if (!known.has(slug) || !value || typeof value !== 'object') continue
    const v = value as Record<string, unknown>
    const recommended = typeof v.recommended === 'string' ? cleanIssueName(v.recommended) : ''
    if (recommended && (v.answer === 'used' || v.answer === 'kept') && isDate(v.decidedAt)) {
      choices[slug] = { recommended, answer: v.answer, decidedAt: v.decidedAt }
    }
  }
  return { version: ISSUE_NAMES_VERSION, names, choices }
}

/** The names record after a reader renames an issue. A blank name or the official name itself reverts it. */
export function renamedRecord(record: IssueNamesRecord, issue: Issue, name: string, now: string): IssueNamesRecord {
  const clean = cleanIssueName(name)
  const rest = Object.fromEntries(Object.entries(record.names).filter(([slug]) => slug !== issue.slug))
  const names = !clean || clean === officialName(issue)
    ? rest
    : { ...rest, [issue.slug]: { name: clean, updatedAt: now } }
  return { ...record, names }
}

/** The names record after a reader answers a recommended name; "used" also switches their name to it. */
export function answeredRecord(record: IssueNamesRecord, issue: Issue, answer: IssueNameChoice['answer'], now: string): IssueNamesRecord {
  if (!issue.recommended) return record
  const base = answer === 'used' ? renamedRecord(record, issue, issue.recommended, now) : record
  return { ...base, choices: { ...base.choices, [issue.slug]: { recommended: issue.recommended, answer, decidedAt: now } } }
}
