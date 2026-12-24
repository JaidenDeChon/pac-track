// Arizona candidate-committee receipts from See The Money, the Arizona
// Secretary of State's public campaign finance site
// (https://seethemoney.az.gov), through its JSON API at
// https://spotlightv2.arizona.vote. The API is free, needs no key, is in beta
// and is refreshed nightly. Requests are GET only, paged, a few at a time, and
// cached on disk for the day so a rerun does not fetch everything again.
//
// The site answered HTTP 403 to the first run from GitHub Actions (2026-12-24),
// to a request that matches its API page. Its terms allow automated access only
// through the interface it provides or by written agreement, so do not disguise
// the client or read the older site's pages instead: ask the Secretary of
// State's office for access.
//
//   /api/transactions/search?filerTypeId=1&cycleId=..   every candidate committee transaction
//   /api/committees/{id}                                committee, candidate, office, party
//   /api/committees/{id}/reports                        reports filed, with their PDF links
//
// Arizona money is its own jurisdiction ('az') in every table and is never
// added to federal money. Three kinds are loaded, kept apart from the first
// row to the last table and never summed: direct_individual, direct_pac and
// direct_party. Arizona filings have no conduit earmarks; independent
// expenditures are a later job.
//
// Rules:
//
// 1. Kinds come from the transaction type's name (classify): "Individual",
//    "PAC" and "Party" contributions count; "In-State Contributions $100 or
//    Less" is a lump sum of unitemized gifts with no donor, logged and not
//    counted; a refund counts as minus its amount in the same kind; anything
//    else (loans, the candidate's own money, transfers, interest, expenses) is
//    skipped and logged by type name, so new types show in the log. Placeholder
//    rows (no type name, negative type ID) are skipped.
//
// 2. Recipients are committees of type "Candidate" (officeholder expense
//    accounts and other filer types are skipped). Each becomes a committees row
//    keyed by its Secretary of State ID. Each candidate is a person keyed by
//    person_ids scheme az_sos = the master committee ID. Arizona people are never
//    matched to federal people by name.
//
// 3. Donors. Individuals are keyed like FEC donors (normalized name + ZIP5),
//    with source keys 'az-indiv:' + MD5. A donor is named only for recipients
//    they gave $1,000 or more in the cycle, net of refunds; every other itemized
//    individual dollar is summed by employer. A refund to a donor with no
//    receipts from that recipient in the cycle is left out (it returns money
//    this data does not count). PACs and parties are always named: each becomes
//    a committees row keyed 'az-name:' + normalized name, with a donor row.
//
// 4. Transaction IDs. The API gives none, so each row gets a synthetic ID: the
//    cycle, the committee, a hash of its fields and its ordinal among identical
//    rows. Each run replaces a cycle's Arizona rows.
//
// 5. Filings. Transactions carry no report ID. Each is credited to the first
//    public report its committee filed with a period end on or after the
//    transaction date (else the latest report; with no reports at all,
//    'az:committee:' + ID). Reports used are kept in state_filings. Rollups
//    carry the latest filing among their rows.
//
// 6. as_of is the run date: See The Money is refreshed nightly.
//
// Donor data is loaded for display only and is never used for solicitation or
// commercial purposes (CLAUDE.md).
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { json, type Db, type JobResult } from '../lib/db.ts'
import { donorKey, employerKey, firstLast, nameKey } from '../lib/donor-key.ts'
import { download } from '../lib/fetch.ts'
import { mapLimit } from '../lib/congress.ts'
import { parseFecName, type PersonName } from '../lib/names.ts'
import { selected } from '../lib/selection.ts'
import { SlugAllocator } from '../lib/slug.ts'

/** Run order: after every FEC job (ingest/run.ts). */
export const order = 45

export const API = 'https://spotlightv2.arizona.vote'
export const JOB = 'az-contributions'

/** See The Money cycle IDs by election year: 2026 covers 2025-01-01 to 2026-12-31. */
export const CYCLES: Readonly<Record<number, number>> = { 2024: 43, 2026: 44 }

/** Named individual donors: $1,000 or more to one recipient in a cycle (docs/PLAN.md). */
export const NAME_THRESHOLD = 1000
/** The API's largest page. */
export const PAGE_SIZE = 500
const CANDIDATE_FILER_TYPE = 1
const BATCH = 5000

const log = (message: string) => console.log(`${JOB}: ${message}`)

// API shapes -------------------------------------------------------------------

export interface ApiTransaction {
  committeeId: number
  committeeName?: string | null
  amount: number | null
  transactionDate: string | null
  transactionTypeId: number | null
  transactionTypeName: string | null
  transactionFirstName?: string | null
  transactionMiddleName?: string | null
  transactionLastName?: string | null
  transactionCity?: string | null
  transactionState?: string | null
  transactionZipCode?: string | null
  transactionOccupation?: string | null
  transactionEmployer?: string | null
  memo?: string | null
  entityLastName?: string | null
}

export interface ApiPage {
  page: number
  pageSize: number
  totalCount: number
  data: ApiTransaction[]
}

export interface ApiCommittee {
  committee: {
    committeeName: string | null
    committeeId: number
    masterCommitteeId: number | null
    committeeTypeName: string | null
    candidate: string | null
    officeName: string | null
    partyName: string | null
  }
}

export interface ApiReport {
  reportFileURL: string | null
  reportInstanceName: string | null
  filingPeriodEndDate: string | null
  filingDate: string | null
  committeeId: number
  isPublic: boolean | null
}

/** GETs a path under the API root and returns its parsed JSON. */
export type GetJson = (path: string) => Promise<unknown>

// Small values -------------------------------------------------------------------

export type Kind = 'individual' | 'pac' | 'party'
export type Classified = { kind: Kind, refund: boolean } | { kind: 'unitemized' | 'other' }

// Checked in order. A type is counted only when its name says it is a
// contribution received and names who gave it; everything else is 'other'.
const NOT_COUNTED = /loan|transfer|candidate|earmark|forgiv|personal|interest|\bto\b/i
const UNITEMIZED = /\$100 or less/i
const REFUND = /refund|return/i
const KINDS: [RegExp, Kind][] = [
  [/individual/i, 'individual'],
  [/\bpacs?\b/i, 'pac'],
  [/\bpart(y|ies)\b/i, 'party']
]

/**
 * Kind of a transaction by its type name, or null for a placeholder row (no
 * type name or a negative type ID).
 */
export function classify(typeName: string | null | undefined, typeId?: number | null): Classified | null {
  if (!typeName?.trim() || (typeId ?? 0) < 0) return null
  if (!/contribution/i.test(typeName) || NOT_COUNTED.test(typeName)) return { kind: 'other' }
  if (UNITEMIZED.test(typeName)) return { kind: 'unitemized' }
  const hits = KINDS.filter(([re]) => re.test(typeName))
  if (hits.length !== 1) return { kind: 'other' }
  return { kind: hits[0]![1], refund: REFUND.test(typeName) }
}

const PARTIES: Record<string, string> = {
  'DEMOCRATIC': 'DEM',
  'DEMOCRAT': 'DEM',
  'REPUBLICAN': 'REP',
  'LIBERTARIAN': 'LIB',
  'GREEN': 'GRE',
  'N/A': 'UNK',
  'NONPARTISIAN': 'NNE',
  'NONPARTISAN': 'NNE'
}

/** Party code (as in committees.party) from a See The Money party name. */
export function partyCode(name: string | null | undefined): string {
  const key = (name ?? '').trim().toUpperCase()
  if (!key) return 'UNK'
  return PARTIES[key] ?? 'OTH'
}

/**
 * A candidate name as See The Money lists it, "Hobbs, Katie" (Last, First
 * Middle). Parsed with the FEC rules, keeping the filer's own capitals when the
 * name is not all capitals (DeGrazia stays DeGrazia).
 */
export function parseAzName(raw: string): PersonName {
  const parsed = parseFecName(raw)
  if (!/\p{Ll}/u.test(raw)) return parsed
  const original = new Map<string, string>()
  for (const token of raw.split(/[\s,"()“”]+/)) {
    const word = token.replace(/^[.'’-]+/, '')
    if (word && !original.has(word.toUpperCase())) original.set(word.toUpperCase(), word)
  }
  const recase = (part: string | null) => part && part.split(' ')
    .map(w => (/^(II|III|IV|Jr\.|Sr\.)$/.test(w) ? w : original.get(w.toUpperCase()) ?? w)).join(' ')
  const firstName = recase(parsed.firstName)
  const middleName = recase(parsed.middleName)
  const lastName = recase(parsed.lastName) ?? parsed.lastName
  return {
    ...parsed,
    firstName,
    middleName,
    lastName,
    nickname: recase(parsed.nickname),
    fullName: [firstName, middleName, lastName].filter(Boolean).join(' ') + (parsed.suffix ? `, ${parsed.suffix}` : '')
  }
}

/** "MM/DD/YYYY" or an ISO date-time as YYYY-MM-DD; null when it is neither. */
export function isoDate(value: string | null | undefined): string | null {
  const v = (value ?? '').trim()
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(v)
  if (us) return `${us[3]}-${us[1]!.padStart(2, '0')}-${us[2]!.padStart(2, '0')}`
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(v)
  return iso ? iso[1]! : null
}

/** A PAC or party name as a key: capitals, letters and digits, single spaces. */
export function orgKey(name: string | null | undefined): string {
  return (name ?? '').normalize('NFKD').replace(/[\u0300-\u036F]/g, '').toUpperCase()
    .replace(/&/g, ' AND ').replace(/[^A-Z0-9]+/g, ' ').trim()
}

const md5 = (s: string) => createHash('md5').update(s).digest('hex')
const text = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
const twoLetterState = (s: string | null | undefined) => (/^[A-Z]{2}$/i.test(text(s)) ? text(s).toLowerCase() : '')
const cents = (amount: number | null) => Math.round((amount ?? 0) * 100)
const dollars = (c: number) => (c / 100).toFixed(2)

/** The donor's name as filed, "Last, First Middle"; an organization's name alone. */
export function donorName(t: ApiTransaction): string {
  const given = [t.transactionFirstName, t.transactionMiddleName].map(text).filter(Boolean).join(' ')
  const last = text(t.transactionLastName)
  return given ? `${last}, ${given}` : last
}

/** A PAC's or party's name as filed (See The Money puts it in the last-name field). */
export function orgName(t: ApiTransaction): string {
  return text(t.transactionLastName)
    || [t.transactionFirstName, t.transactionMiddleName].map(text).filter(Boolean).join(' ')
    || text(t.entityLastName)
}

// Transaction IDs -------------------------------------------------------------

/** Short hash of the fields that tell two transactions of one committee apart. */
export function txnHash(t: ApiTransaction): string {
  return md5(JSON.stringify([
    isoDate(t.transactionDate), cents(t.amount), t.transactionTypeId,
    text(t.transactionFirstName), text(t.transactionMiddleName), text(t.transactionLastName),
    text(t.transactionCity), text(t.transactionZipCode), text(t.transactionEmployer),
    text(t.transactionOccupation), text(t.memo)
  ])).slice(0, 12)
}

/**
 * Hands out synthetic transaction IDs for one cycle:
 * az:{cycle}:{committee}:{hash}:{n}, where n counts identical rows from 1.
 */
export class TxnIds {
  private seen = new Map<string, number>()
  private cycle: number

  constructor(cycle: number) {
    this.cycle = cycle
  }

  next(t: ApiTransaction): string {
    const base = `az:${this.cycle}:${t.committeeId}:${txnHash(t)}`
    const n = (this.seen.get(base) ?? 0) + 1
    this.seen.set(base, n)
    return `${base}:${n}`
  }
}

// Filings ---------------------------------------------------------------------

export interface Filing {
  filingId: string
  committeeId: number
  name: string
  periodEnd: string | null
  filedOn: string | null
  url: string | null
}

const GUID = /([0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12})\.pdf$/i

/** A committee's public reports, by period end then filing date. Reports with no PDF ID are left out. */
export function toFilings(committeeId: number, reports: ApiReport[]): Filing[] {
  return reports
    .filter(r => r.isPublic !== false && GUID.test(r.reportFileURL ?? ''))
    .map(r => ({
      filingId: `az:${GUID.exec(r.reportFileURL!)![1]!.toUpperCase()}`,
      committeeId,
      name: text(r.reportInstanceName) || 'Report',
      periodEnd: isoDate(r.filingPeriodEndDate),
      filedOn: isoDate(r.filingDate),
      url: /^https?:\/\//.test(r.reportFileURL!) ? r.reportFileURL! : null
    }))
    .sort((a, b) => filingSortKey(a).localeCompare(filingSortKey(b)))
}

const filingSortKey = (f: Pick<Filing, 'periodEnd' | 'filedOn' | 'filingId'>) =>
  `${f.periodEnd ?? '0000'}|${f.filedOn ?? '0000'}|${f.filingId}`

/** The filing a transaction dated `date` is credited to (rule 5). */
export function filingFor(filings: Filing[], committeeId: number, date: string | null): string {
  if (!filings.length) return `az:committee:${committeeId}`
  const found = date ? filings.find(f => f.periodEnd && f.periodEnd >= date) : undefined
  return (found ?? filings[filings.length - 1]!).filingId
}

// Collecting ------------------------------------------------------------------

/** One counted transaction, kept small. Amounts are in cents. */
export interface Receipt {
  txnId: string
  committeeId: number
  kind: Kind
  refund: boolean
  cents: number
  date: string | null
  /** Individuals: donor key (name|ZIP5). PACs and parties: orgKey of the name. */
  key: string
  name: string
  employer: string | null
  employerKey: string
  occupation: string | null
  city: string | null
  state: string
  memo: string | null
}

export interface Collected {
  receipts: Receipt[]
  /** Committee names as the transactions give them. */
  committeeNames: Map<number, string>
  rowsRead: number
  totalCount: number
  placeholders: number
  /** Skipped rows by type name: count and cents. */
  skipped: Map<string, { count: number, cents: number }>
  unitemized: { count: number, cents: number }
}

export function emptyCollected(): Collected {
  return {
    receipts: [], committeeNames: new Map(), rowsRead: 0, totalCount: 0, placeholders: 0,
    skipped: new Map(), unitemized: { count: 0, cents: 0 }
  }
}

/** Adds one page of transactions to `into`. */
export function collectRows(into: Collected, rows: ApiTransaction[], ids: TxnIds): void {
  for (const t of rows) {
    into.rowsRead++
    const c = classify(t.transactionTypeName, t.transactionTypeId)
    if (!c || !cents(t.amount)) {
      into.placeholders++
      continue
    }
    if (!('refund' in c)) {
      const bucket = c.kind === 'unitemized' ? into.unitemized : into.skipped.get(t.transactionTypeName!) ?? { count: 0, cents: 0 }
      bucket.count++
      bucket.cents += cents(t.amount)
      if (c.kind === 'other') into.skipped.set(t.transactionTypeName!, bucket)
      continue
    }
    if (t.committeeName && !into.committeeNames.has(t.committeeId)) into.committeeNames.set(t.committeeId, text(t.committeeName))
    const individual = c.kind === 'individual'
    const name = individual ? donorName(t) : orgName(t)
    const amount = cents(t.amount)
    into.receipts.push({
      txnId: ids.next(t),
      committeeId: t.committeeId,
      kind: c.kind,
      refund: c.refund,
      cents: c.refund ? -Math.abs(amount) : amount,
      date: isoDate(t.transactionDate),
      key: individual ? donorKey(name, t.transactionZipCode ?? null) : orgKey(name),
      name,
      employer: text(t.transactionEmployer) || null,
      employerKey: employerKey(t.transactionEmployer ?? null),
      occupation: text(t.transactionOccupation) || null,
      city: text(t.transactionCity) || null,
      state: twoLetterState(t.transactionState),
      memo: text(t.memo) || null
    })
  }
}

/** Every candidate committee transaction of one cycle, page by page. */
export async function collectCycle(get: GetJson, cycle: number, concurrency = 3, pageSize = PAGE_SIZE): Promise<Collected> {
  const cycleId = CYCLES[cycle]
  if (!cycleId) throw new Error(`No See The Money cycle ID for ${cycle}`)
  const url = (page: number) => `/api/transactions/search?filerTypeId=${CANDIDATE_FILER_TYPE}&cycleId=${cycleId}&page=${page}&pageSize=${pageSize}`
  const fetchPage = async (page: number) => {
    const body = await get(url(page)) as ApiPage
    if (!body || !Array.isArray(body.data)) throw new Error(`GET ${url(page)}: not a page of transactions`)
    return body
  }
  const out = emptyCollected()
  const ids = new TxnIds(cycle)
  const first = await fetchPage(1)
  out.totalCount = first.totalCount
  collectRows(out, first.data, ids)
  const pages = Math.ceil(first.totalCount / pageSize)
  const rest = Array.from({ length: Math.max(0, pages - 1) }, (_, i) => i + 2)
  // Pages are fetched a few at a time, 100 pages per round, and collected in page order.
  for (let i = 0; i < rest.length; i += 100) {
    const { results } = await mapLimit(rest.slice(i, i + 100), concurrency, async p => ({ p, body: await fetchPage(p) }))
    for (const { body } of results.sort((a, b) => a.p - b.p)) collectRows(out, body.data, ids)
    log(`${cycle}: ${out.rowsRead} of ${out.totalCount} rows read`)
  }
  if (out.rowsRead !== out.totalCount) {
    log(`${cycle}: warning: read ${out.rowsRead} rows, the API reported ${out.totalCount}`)
  }
  return out
}

// Committees --------------------------------------------------------------------

export interface CommitteeInfo {
  committeeId: number
  masterCommitteeId: number
  name: string
  typeName: string | null
  /** "Last, First" as registered. */
  candidate: string | null
  officeName: string | null
  partyName: string | null
  filings: Filing[]
}

/** Committee details and reports. */
export async function fetchCommittee(get: GetJson, committeeId: number): Promise<CommitteeInfo> {
  const [detail, reports] = await Promise.all([
    get(`/api/committees/${committeeId}`) as Promise<ApiCommittee>,
    get(`/api/committees/${committeeId}/reports`) as Promise<ApiReport[] | null>
  ])
  const c = detail?.committee
  if (!c) throw new Error(`GET /api/committees/${committeeId}: no committee`)
  return {
    committeeId,
    masterCommitteeId: c.masterCommitteeId ?? committeeId,
    name: text(c.committeeName),
    typeName: text(c.committeeTypeName) || null,
    candidate: text(c.candidate) || null,
    officeName: text(c.officeName) || null,
    partyName: text(c.partyName) || null,
    filings: toFilings(committeeId, Array.isArray(reports) ? reports : [])
  }
}

// Computing -------------------------------------------------------------------

export interface RecipientCommittee {
  committeeId: number
  personKey: string
  name: string
  officeName: string | null
  party: string
}

export interface RecipientPerson {
  personKey: string
  name: PersonName
  /** Plainest first: name, name + az, name + office. */
  slugCandidates: string[]
}

export interface NamedDonor {
  sourceKey: string
  name: string
  employer: string | null
  occupation: string | null
  city: string | null
  state: string | null
  aliases: { raw_name: string, raw_employer: string | null, raw_city: string | null, raw_state: string | null }[]
}

export interface OrgDonor {
  sourceKey: string
  name: string
  filerType: 'pac' | 'party'
}

export interface ContributionRow {
  committeeId: number
  personKey: string
  /** az-indiv: or az-name: source key of the donor. */
  sourceKey: string
  cents: number
  date: string | null
  memo: string | null
  filingId: string
  txnId: string
}

export interface DonorTotal {
  personKey: string
  sourceKey: string
  cents: number
  count: number
  firstOn: string | null
  lastOn: string | null
  filingId: string
}

export interface GroupTotal {
  personKey: string
  /** Employer key or lowercase state. */
  group: string
  cents: number
  count: number
  filingId: string
}

export interface CycleTotal {
  personKey: string
  individual: number
  individualCount: number
  pac: number
  pacCount: number
  party: number
  partyCount: number
  filingId: string
}

export interface Computed {
  committees: RecipientCommittee[]
  people: RecipientPerson[]
  filings: Filing[]
  namedDonors: NamedDonor[]
  orgDonors: OrgDonor[]
  contributions: ContributionRow[]
  donorTotals: DonorTotal[]
  employerTotals: GroupTotal[]
  stateTotals: GroupTotal[]
  cycleTotals: CycleTotal[]
  /** Committees left out because they are not candidate committees, by type. */
  skippedCommittees: Map<string, number>
  /** Refund rows left out because the donor gave the recipient nothing in the cycle. */
  unmatchedRefunds: { count: number, cents: number }
  /** PAC or party rows with no name: counted in totals only. */
  unnamedOrgRows: number
}

/** The latest of some filing IDs, by period end and filing date. */
class LatestFiling {
  private keys = new Map<string, string>()
  constructor(filings: Iterable<Filing>) {
    for (const f of filings) this.keys.set(f.filingId, filingSortKey(f))
  }

  private key(id: string): string {
    return this.keys.get(id) ?? filingSortKey({ periodEnd: null, filedOn: null, filingId: id })
  }

  pick(a: string | undefined, b: string): string {
    if (!a) return b
    return this.key(b) > this.key(a) ? b : a
  }
}

/** Groups `items` by `key`. */
function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    const list = out.get(k)
    if (list) list.push(item)
    else out.set(k, [item])
  }
  return out
}

const latestFirst = (a: Receipt, b: Receipt) => (b.date ?? '').localeCompare(a.date ?? '') || b.txnId.localeCompare(a.txnId)

/** Everything one cycle loads, from its receipts and committee details (rules 1-5). */
export function computeCycle(receipts: Receipt[], committees: Map<number, CommitteeInfo>, committeeNames = new Map<number, string>()): Computed {
  const out: Computed = {
    committees: [], people: [], filings: [], namedDonors: [], orgDonors: [], contributions: [], donorTotals: [],
    employerTotals: [], stateTotals: [], cycleTotals: [], skippedCommittees: new Map(),
    unmatchedRefunds: { count: 0, cents: 0 }, unnamedOrgRows: 0
  }

  // Recipients and people.
  const people = new Map<string, RecipientPerson>()
  for (const info of [...committees.values()].sort((a, b) => a.committeeId - b.committeeId)) {
    if (info.typeName !== 'Candidate') {
      const type = info.typeName ?? 'unknown'
      out.skippedCommittees.set(type, (out.skippedCommittees.get(type) ?? 0) + 1)
      continue
    }
    const personKey = String(info.masterCommitteeId)
    out.committees.push({
      committeeId: info.committeeId,
      personKey,
      name: info.name || committeeNames.get(info.committeeId) || `Committee ${info.committeeId}`,
      officeName: info.officeName,
      party: partyCode(info.partyName)
    })
    // The master committee's registration names the person when there are several.
    if (!people.has(personKey) || info.committeeId === info.masterCommitteeId) {
      const name = parseAzName(info.candidate || info.name || `Committee ${info.committeeId}`)
      const base = `${name.nickname ?? name.firstName ?? ''} ${name.lastName}`.trim()
      people.set(personKey, {
        personKey,
        name,
        slugCandidates: [base, `${base} az`, ...(info.officeName ? [`${base} ${info.officeName}`] : [])]
      })
    }
  }
  out.people = [...people.values()].sort((a, b) => a.personKey.localeCompare(b.personKey))
  const recipients = new Map(out.committees.map(c => [c.committeeId, c]))

  const filingsUsed = new Map<string, Filing>()
  const allFilings = [...committees.values()].flatMap(c => c.filings)
  const latest = new LatestFiling(allFilings)
  const byId = new Map(allFilings.map(f => [f.filingId, f]))
  const rows = receipts.filter(r => recipients.has(r.committeeId)).map((r) => {
    const filingId = filingFor(committees.get(r.committeeId)!.filings, r.committeeId, r.date)
    const f = byId.get(filingId)
    if (f) filingsUsed.set(filingId, f)
    return { ...r, personKey: recipients.get(r.committeeId)!.personKey, filingId }
  })
  out.filings = [...filingsUsed.values()].sort((a, b) => a.filingId.localeCompare(b.filingId))
  type Row = typeof rows[number]

  const totals = new Map<string, CycleTotal>()
  const total = (personKey: string) => {
    let t = totals.get(personKey)
    if (!t) {
      t = { personKey, individual: 0, individualCount: 0, pac: 0, pacCount: 0, party: 0, partyCount: 0, filingId: '' }
      totals.set(personKey, t)
    }
    return t
  }
  const add = (t: CycleTotal, r: Row) => {
    const positive = r.cents > 0 ? 1 : 0
    if (r.kind === 'individual') {
      t.individual += r.cents
      t.individualCount += positive
    } else if (r.kind === 'pac') {
      t.pac += r.cents
      t.pacCount += positive
    } else {
      t.party += r.cents
      t.partyCount += positive
    }
    t.filingId = latest.pick(t.filingId || undefined, r.filingId)
  }
  const contribution = (r: Row, sourceKey: string): ContributionRow => ({
    committeeId: r.committeeId, personKey: r.personKey, sourceKey, cents: r.cents, date: r.date,
    memo: r.memo, filingId: r.filingId, txnId: r.txnId
  })

  // Individuals: one pair per recipient person and donor key.
  const named = new Map<string, Row[]>()
  const employers = new Map<string, GroupTotal>()
  const states = new Map<string, GroupTotal>()
  const addGroup = (map: Map<string, GroupTotal>, personKey: string, group: string, r: Row) => {
    const k = `${personKey}|${group}`
    const g = map.get(k) ?? { personKey, group, cents: 0, count: 0, filingId: '' }
    g.cents += r.cents
    g.count += r.cents > 0 ? 1 : 0
    g.filingId = latest.pick(g.filingId || undefined, r.filingId)
    map.set(k, g)
  }
  const pairs = groupBy(rows.filter(r => r.kind === 'individual'), r => `${r.personKey}\n${r.key}`)
  for (const [pair, list] of [...pairs].sort(([a], [b]) => a.localeCompare(b))) {
    const personKey = pair.slice(0, pair.indexOf('\n'))
    const gifts = list.filter(r => !r.refund)
    if (!gifts.length) {
      out.unmatchedRefunds.count += list.length
      out.unmatchedRefunds.cents += list.reduce((s, r) => s + r.cents, 0)
      continue
    }
    const counted = list
    const net = counted.reduce((s, r) => s + r.cents, 0)
    // A donor with no name on file (key "|ZIP") is never named.
    const isNamed = net >= NAME_THRESHOLD * 100 && !gifts[0]!.key.startsWith('|')
    for (const r of counted) {
      add(total(personKey), r)
      addGroup(states, personKey, r.state, r)
    }
    if (isNamed) {
      const sourceKey = `az-indiv:${md5(gifts[0]!.key)}`
      named.set(sourceKey, [...named.get(sourceKey) ?? [], ...counted])
      const dates = gifts.map(r => r.date).filter((d): d is string => !!d).sort()
      out.donorTotals.push({
        personKey, sourceKey, cents: net, count: counted.filter(r => r.cents > 0).length,
        firstOn: dates[0] ?? null, lastOn: dates[dates.length - 1] ?? null,
        filingId: counted.reduce<string | undefined>((a, r) => latest.pick(a, r.filingId), undefined)!
      })
      for (const r of counted) out.contributions.push(contribution(r, sourceKey))
    } else {
      // By the employer on the donor's latest receipt.
      const employer = [...gifts].sort(latestFirst)[0]!.employerKey
      for (const r of counted) addGroup(employers, personKey, employer, r)
    }
  }
  for (const [sourceKey, list] of [...named].sort(([a], [b]) => a.localeCompare(b))) {
    const gifts = list.filter(r => !r.refund).sort(latestFirst)
    const last = gifts[0]!
    const aliases = new Map<string, NamedDonor['aliases'][number]>()
    for (const r of gifts) {
      const a = { raw_name: r.name, raw_employer: r.employer, raw_city: r.city, raw_state: r.state || null }
      aliases.set(JSON.stringify(a), a)
    }
    out.namedDonors.push({
      sourceKey, name: last.name, employer: last.employer, occupation: last.occupation, city: last.city,
      state: last.state || null,
      aliases: [...aliases.values()].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
    })
  }
  out.employerTotals = [...employers.values()]
  out.stateTotals = [...states.values()]

  // PACs and parties: always named.
  // Name and filer type from each PAC's or party's latest gift.
  const orgs = new Map<string, OrgDonor & { date: string }>()
  const orgPairs = new Map<string, DonorTotal>()
  for (const r of [...rows.filter(r => r.kind !== 'individual')].sort((a, b) => a.txnId.localeCompare(b.txnId))) {
    add(total(r.personKey), r)
    if (!r.key) {
      out.unnamedOrgRows++
      continue
    }
    const sourceKey = `az-name:${r.key}`
    const org = orgs.get(sourceKey)
    if (!org || (r.date ?? '') >= org.date) {
      orgs.set(sourceKey, { sourceKey, name: r.name, filerType: r.kind === 'party' ? 'party' : 'pac', date: r.date ?? '' })
    }
    out.contributions.push(contribution(r, sourceKey))
    const k = `${r.personKey}|${sourceKey}`
    const t = orgPairs.get(k) ?? { personKey: r.personKey, sourceKey, cents: 0, count: 0, firstOn: null, lastOn: null, filingId: '' }
    t.cents += r.cents
    t.count += r.cents > 0 ? 1 : 0
    if (r.date && (!t.firstOn || r.date < t.firstOn)) t.firstOn = r.date
    if (r.date && (!t.lastOn || r.date > t.lastOn)) t.lastOn = r.date
    t.filingId = latest.pick(t.filingId || undefined, r.filingId)
    orgPairs.set(k, t)
  }
  out.orgDonors = [...orgs.values()].map(o => ({ sourceKey: o.sourceKey, name: o.name, filerType: o.filerType }))
    .sort((a, b) => a.sourceKey.localeCompare(b.sourceKey))
  out.donorTotals.push(...orgPairs.values())

  // Every recipient person gets a row, zero or not.
  for (const p of out.people) total(p.personKey)
  out.cycleTotals = [...totals.values()].sort((a, b) => a.personKey.localeCompare(b.personKey))
  return out
}

// Loading ---------------------------------------------------------------------

export interface CycleCounts {
  committees: number
  people: number
  filings: number
  donors: number
  committeeDonors: number
  contributions: number
  donorTotals: number
  employerTotals: number
  stateTotals: number
  cycleTotals: number
  removedDonors: number
}

async function inBatches<T>(rows: T[], load: (batch: T[]) => Promise<unknown>): Promise<number> {
  for (let i = 0; i < rows.length; i += BATCH) await load(rows.slice(i, i + BATCH))
  return rows.length
}

/** Loads one computed cycle, replacing that cycle's Arizona money rows. */
export async function loadCycle(db: Db, cycle: number, data: Computed, asOf: string): Promise<CycleCounts> {
  const counts: CycleCounts = {
    committees: 0, people: 0, filings: 0, donors: 0, committeeDonors: 0, contributions: 0, donorTotals: 0,
    employerTotals: 0, stateTotals: 0, cycleTotals: 0, removedDonors: 0
  }
  const committeeSlugs = new SlugAllocator((await db.query<{ slug: string }>('select slug from public.committees')).rows.map(r => r.slug))

  // Candidate committees, keyed by Secretary of State ID. Slugs are kept once given.
  const known = new Map((await db.query<{ state_filer_id: string, slug: string }>(`
    select state_filer_id, slug from public.committees where jurisdiction = 'az' and state_filer_id is not null`))
    .rows.map(r => [r.state_filer_id, r.slug]))
  const committeeRows = data.committees.map(c => ({
    state_filer_id: String(c.committeeId),
    slug: known.get(String(c.committeeId)) ?? committeeSlugs.take([c.name, `${c.name} az`, `${c.name} ${c.committeeId}`]),
    name: c.name,
    office_name: c.officeName,
    party: c.party
  }))
  await db.query(`
    insert into public.committees (jurisdiction, state_filer_id, filer_type, slug, name, office_name, party, state, as_of)
    select 'az', state_filer_id, 'candidate', slug, name, office_name, party, 'az', $2
    from json_to_recordset($1::json) as x(state_filer_id text, slug text, name text, office_name text, party text)
    on conflict (jurisdiction, state_filer_id) where state_filer_id is not null do update set
      filer_type = excluded.filer_type, name = excluded.name, office_name = excluded.office_name,
      party = excluded.party, state = excluded.state, as_of = excluded.as_of`,
  [json(committeeRows), asOf])
  counts.committees = committeeRows.length
  const committeeIds = new Map((await db.query<{ state_filer_id: string, id: string }>(`
    select state_filer_id, id from public.committees where jurisdiction = 'az' and state_filer_id is not null`))
    .rows.map(r => [Number(r.state_filer_id), r.id]))

  // People, keyed by az_sos. Names are refreshed only for people known by no other ID.
  const personIds = new Map((await db.query<{ value: string, person_id: string, az_only: boolean }>(`
    select pi.value, pi.person_id,
      not exists (select 1 from public.person_ids o where o.person_id = pi.person_id and o.scheme <> 'az_sos') as az_only
    from public.person_ids pi where pi.scheme = 'az_sos'`)).rows.map(r => [r.value, r]))
  const peopleSlugs = new SlugAllocator((await db.query<{ slug: string }>('select slug from public.people')).rows.map(r => r.slug))
  const personOf = new Map<string, string>()
  const inserts: object[] = []
  const updates: object[] = []
  for (const p of data.people) {
    const found = personIds.get(p.personKey)
    const id = found?.person_id ?? randomUUID()
    personOf.set(p.personKey, id)
    const fields = {
      id, full_name: p.name.fullName, first_name: p.name.firstName, last_name: p.name.lastName,
      suffix: p.name.suffix, nickname: p.name.nickname
    }
    if (!found) inserts.push({ ...fields, slug: peopleSlugs.take(p.slugCandidates), value: p.personKey })
    else if (found.az_only) updates.push(fields)
  }
  await db.query(`
    insert into public.people (id, slug, full_name, first_name, last_name, suffix, nickname)
    select id, slug, full_name, first_name, last_name, suffix, nickname
    from json_to_recordset($1::json) as x(id uuid, slug text, full_name text, first_name text, last_name text, suffix text, nickname text)`,
  [json(inserts)])
  await db.query(`
    insert into public.person_ids (scheme, value, person_id)
    select 'az_sos', value, id from json_to_recordset($1::json) as x(id uuid, value text)
    on conflict (scheme, value) do nothing`,
  [json(inserts)])
  await db.query(`
    update public.people p set full_name = x.full_name, first_name = x.first_name, last_name = x.last_name,
      suffix = x.suffix, nickname = x.nickname
    from json_to_recordset($1::json) as x(id uuid, full_name text, first_name text, last_name text, suffix text, nickname text)
    where p.id = x.id and (p.full_name, p.first_name, p.last_name, p.suffix, p.nickname)
      is distinct from (x.full_name, x.first_name, x.last_name, x.suffix, x.nickname)`,
  [json(updates)])
  counts.people = inserts.length

  // Each candidate committee is the person's principal committee for the cycle.
  await db.query(`
    insert into public.committee_candidates (committee_id, person_id, cycle, designation)
    select committee_id, person_id, $2, 'P' from json_to_recordset($1::json) as x(committee_id uuid, person_id uuid)
    on conflict (committee_id, person_id, cycle) do update set designation = excluded.designation`,
  [json(data.committees.map(c => ({ committee_id: committeeIds.get(c.committeeId), person_id: personOf.get(c.personKey) }))), cycle])

  // Reports used.
  counts.filings = await inBatches(data.filings, batch => db.query(`
    insert into public.state_filings (jurisdiction, filing_id, committee_id, name, period_end, filed_on, url, as_of)
    select 'az', x.filing_id, c.id, x.name, x.period_end, x.filed_on, x.url, $2
    from json_to_recordset($1::json) as x(filing_id text, committee_id text, name text, period_end date, filed_on date, url text)
    join public.committees c on c.jurisdiction = 'az' and c.state_filer_id = x.committee_id
    on conflict (jurisdiction, filing_id) do update set committee_id = excluded.committee_id, name = excluded.name,
      period_end = excluded.period_end, filed_on = excluded.filed_on, url = excluded.url, as_of = excluded.as_of`,
  [json(batch.map(f => ({
    filing_id: f.filingId, committee_id: String(f.committeeId), name: f.name, period_end: f.periodEnd, filed_on: f.filedOn, url: f.url
  }))), asOf]))

  // PACs and parties named in candidates' reports: a committee and a donor each.
  const orgKnown = new Map((await db.query<{ source_key: string, slug: string }>(`
    select source_key, slug from public.committees where source_key = any($1)`, [data.orgDonors.map(o => o.sourceKey)]))
    .rows.map(r => [r.source_key, r.slug]))
  const orgRows = data.orgDonors.map(o => ({
    source_key: o.sourceKey,
    slug: orgKnown.get(o.sourceKey) ?? committeeSlugs.take([o.name, `${o.name} az`]),
    name: o.name,
    filer_type: o.filerType
  }))
  await inBatches(orgRows, batch => db.query(`
    insert into public.committees (jurisdiction, source_key, filer_type, slug, name, as_of)
    select 'az', source_key, filer_type, slug, name, $2
    from json_to_recordset($1::json) as x(source_key text, slug text, name text, filer_type text)
    on conflict (source_key) do update set name = excluded.name, filer_type = excluded.filer_type, as_of = excluded.as_of`,
  [json(batch), asOf]))
  const donorSlugs = new SlugAllocator((await db.query<{ slug: string }>('select slug from public.donors')).rows.map(r => r.slug))
  const orgCommittees = (await db.query<{ id: string, slug: string, name: string, has_donor: boolean }>(`
    select c.id, c.slug, c.name, exists (select 1 from public.donors d where d.committee_id = c.id) as has_donor
    from public.committees c where c.source_key = any($1) order by c.source_key`, [data.orgDonors.map(o => o.sourceKey)])).rows
  await db.query(`
    update public.donors d set name = c.name from public.committees c
    where d.committee_id = c.id and c.id = any($1::uuid[]) and d.name is distinct from c.name`,
  [orgCommittees.filter(c => c.has_donor).map(c => c.id)])
  const orgDonorRows = orgCommittees.filter(c => !c.has_donor)
    .map(c => ({ committee_id: c.id, name: c.name, slug: donorSlugs.take([c.slug, `${c.name} az`]) }))
  await inBatches(orgDonorRows, batch => db.query(`
    insert into public.donors (slug, kind, name, committee_id)
    select slug, 'committee', name, committee_id from json_to_recordset($1::json) as x(slug text, name text, committee_id uuid)`,
  [json(batch)]))
  counts.committeeDonors = orgRows.length

  // Replace this cycle's Arizona money.
  await db.query(`delete from public.contributions where cycle = $1 and source_txn_id like 'az:%'`, [cycle])
  for (const table of ['recipient_donor_totals', 'recipient_employer_totals', 'recipient_state_totals', 'recipient_cycle_totals']) {
    await db.query(`delete from public.${table} where cycle = $1 and jurisdiction = 'az'`, [cycle])
  }

  // Named individuals.
  const existingDonors = new Set((await db.query<{ source_key: string }>(`
    select source_key from public.donors where source_key = any($1)`, [data.namedDonors.map(d => d.sourceKey)])).rows.map(r => r.source_key))
  const donorRows = data.namedDonors.map((d) => {
    const plain = firstLast(nameKey(d.name))
    return {
      source_key: d.sourceKey,
      slug: existingDonors.has(d.sourceKey) ? null : donorSlugs.take([plain, `${plain} ${d.state ?? ''}`, `${plain} ${d.city ?? ''} ${d.state ?? ''}`]),
      name: d.name, employer: d.employer, occupation: d.occupation, city: d.city, state: d.state
    }
  })
  await inBatches(donorRows.filter(r => !r.slug), batch => db.query(`
    update public.donors d set kind = 'individual', name = x.name, employer = x.employer,
      occupation = x.occupation, city = x.city, state = x.state
    from json_to_recordset($1::json) as x(source_key text, name text, employer text, occupation text, city text, state text)
    where d.source_key = x.source_key
      and (d.kind, d.name, d.employer, d.occupation, d.city, d.state)
        is distinct from ('individual', x.name, x.employer, x.occupation, x.city, x.state)`,
  [json(batch)]))
  await inBatches(donorRows.filter(r => r.slug), batch => db.query(`
    insert into public.donors (source_key, slug, kind, name, employer, occupation, city, state)
    select source_key, slug, 'individual', name, employer, occupation, city, state
    from json_to_recordset($1::json) as x(source_key text, slug text, name text, employer text, occupation text, city text, state text)`,
  [json(batch)]))
  counts.donors = donorRows.length
  await inBatches(data.namedDonors.flatMap(d => d.aliases.map(a => ({ source_key: d.sourceKey, ...a }))), batch => db.query(`
    insert into public.donor_aliases (donor_id, raw_name, raw_employer, raw_city, raw_state, confidence, method)
    select d.id, x.raw_name, x.raw_employer, x.raw_city, x.raw_state, 1.0, 'exact'
    from json_to_recordset($1::json) as x(source_key text, raw_name text, raw_employer text, raw_city text, raw_state text)
    join public.donors d on d.source_key = x.source_key
    where not exists (
      select 1 from public.donor_aliases a
      where a.donor_id = d.id and a.method = 'exact' and a.raw_name = x.raw_name
        and a.raw_employer is not distinct from x.raw_employer
        and a.raw_city is not distinct from x.raw_city and a.raw_state is not distinct from x.raw_state)`,
  [json(batch)]))

  // Donor IDs by source key: individuals by their key, PACs and parties through their committee.
  const donorIdSql = `coalesce(
    (select d.id from public.donors d where d.source_key = x.source_key),
    (select d.id from public.donors d join public.committees c on c.id = d.committee_id where c.source_key = x.source_key))`
  const recipient = (personKey: string) => personOf.get(personKey)

  counts.contributions = await inBatches(data.contributions, batch => db.query(`
    insert into public.contributions (cycle, recipient_committee_id, recipient_person_id, donor_id, amount,
      contributed_on, memo, filing_id, source_txn_id, as_of)
    select $2, x.recipient_committee_id, x.person_id, ${donorIdSql}, x.amount, x.contributed_on, x.memo, x.filing_id, x.source_txn_id, $3
    from json_to_recordset($1::json) as x(recipient_committee_id uuid, person_id uuid, source_key text, amount numeric,
      contributed_on date, memo text, filing_id text, source_txn_id text)`,
  [json(batch.map(c => ({
    recipient_committee_id: committeeIds.get(c.committeeId), person_id: recipient(c.personKey), source_key: c.sourceKey,
    amount: dollars(c.cents), contributed_on: c.date, memo: c.memo, filing_id: c.filingId, source_txn_id: c.txnId
  }))), cycle, asOf]))

  counts.donorTotals = await inBatches(data.donorTotals, batch => db.query(`
    insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count,
      first_on, last_on, as_of, source_filing_id)
    select x.person_id, ${donorIdSql}, $2, 'az', x.direct, x.direct_count, x.first_on, x.last_on, $3, x.filing_id
    from json_to_recordset($1::json) as x(person_id uuid, source_key text, direct numeric, direct_count int,
      first_on date, last_on date, filing_id text)`,
  [json(batch.map(t => ({
    person_id: recipient(t.personKey), source_key: t.sourceKey, direct: dollars(t.cents), direct_count: t.count,
    first_on: t.firstOn, last_on: t.lastOn, filing_id: t.filingId
  }))), cycle, asOf]))

  const groupRows = (rows: GroupTotal[]) => json(rows.map(g => ({
    person_id: recipient(g.personKey), grp: g.group, direct: dollars(g.cents), direct_count: g.count, filing_id: g.filingId
  })))
  counts.employerTotals = await inBatches(data.employerTotals, batch => db.query(`
    insert into public.recipient_employer_totals (person_id, cycle, jurisdiction, employer, direct, direct_count, as_of, source_filing_id)
    select x.person_id, $2, 'az', x.grp, x.direct, x.direct_count, $3, x.filing_id
    from json_to_recordset($1::json) as x(person_id uuid, grp text, direct numeric, direct_count int, filing_id text)`,
  [groupRows(batch), cycle, asOf]))
  counts.stateTotals = await inBatches(data.stateTotals, batch => db.query(`
    insert into public.recipient_state_totals (person_id, cycle, jurisdiction, state, direct, direct_count, as_of, source_filing_id)
    select x.person_id, $2, 'az', x.grp, x.direct, x.direct_count, $3, x.filing_id
    from json_to_recordset($1::json) as x(person_id uuid, grp text, direct numeric, direct_count int, filing_id text)`,
  [groupRows(batch), cycle, asOf]))

  // Cycle totals. A person with no receipts gets zeros, dated, with no filing.
  counts.cycleTotals = await inBatches(data.cycleTotals, batch => db.query(`
    insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction, direct_individual, direct_individual_count,
      direct_pac, direct_pac_count, direct_party, direct_party_count, direct_as_of, direct_filing_id)
    select x.person_id, $2, 'az', x.direct_individual, x.direct_individual_count, x.direct_pac, x.direct_pac_count,
      x.direct_party, x.direct_party_count, $3, x.direct_filing_id
    from json_to_recordset($1::json) as x(person_id uuid, direct_individual numeric, direct_individual_count int,
      direct_pac numeric, direct_pac_count int, direct_party numeric, direct_party_count int, direct_filing_id text)`,
  [json(batch.map(t => ({
    person_id: recipient(t.personKey),
    direct_individual: dollars(t.individual), direct_individual_count: t.individualCount,
    direct_pac: dollars(t.pac), direct_pac_count: t.pacCount,
    direct_party: dollars(t.party), direct_party_count: t.partyCount,
    direct_filing_id: t.filingId || null
  }))), cycle, asOf]))

  // An individual named in an earlier run who no longer reaches the threshold
  // anywhere is removed, so no name stays public below it. Donors that tags
  // point to are kept.
  const { rowCount } = await db.query(`
    delete from public.donors d
    where d.source_key like 'az-indiv:%'
      and not exists (select 1 from public.recipient_donor_totals t where t.donor_id = d.id)
      and not exists (select 1 from public.contributions c where c.donor_id = d.id)
      and not exists (select 1 from public.conduit_earmarks e where e.donor_id = d.id)
      and not exists (select 1 from public.tags t where t.holder_donor_id = d.id)`)
  counts.removedDonors = rowCount ?? 0
  return counts
}

// Running ---------------------------------------------------------------------

export interface IngestOptions {
  /** Election years to load, oldest first. */
  cycles?: number[]
  /** Data date for every row, YYYY-MM-DD. */
  asOf: string
  concurrency?: number
  pageSize?: number
}

function summarize(cycle: number, collected: Collected, data: Computed): void {
  const skipped = [...collected.skipped].sort(([a], [b]) => a.localeCompare(b))
    .map(([type, s]) => `${type} ${s.count} rows $${dollars(s.cents)}`).join('; ')
  log(`${cycle}: ${collected.receipts.length} receipts counted, ${collected.placeholders} placeholder rows, `
    + `unitemized lump sums ${collected.unitemized.count} rows $${dollars(collected.unitemized.cents)} (not counted)`)
  if (skipped) log(`${cycle}: skipped types: ${skipped}`)
  if (data.skippedCommittees.size) {
    log(`${cycle}: skipped committees by type: ${[...data.skippedCommittees].map(([t, n]) => `${t} ${n}`).join(', ')}`)
  }
  if (data.unmatchedRefunds.count) {
    log(`${cycle}: ${data.unmatchedRefunds.count} refunds to donors with no receipts in the cycle left out ($${dollars(data.unmatchedRefunds.cents)})`)
  }
  if (data.unnamedOrgRows) log(`${cycle}: ${data.unnamedOrgRows} PAC or party rows with no name (totals only)`)
}

/** Fetches and computes every cycle; touches no database. */
export async function fetchAll(get: GetJson, options: IngestOptions): Promise<{ cycle: number, data: Computed }[]> {
  const { concurrency = 4, pageSize = PAGE_SIZE } = options
  const cycles = [...options.cycles ?? Object.keys(CYCLES).map(Number)].sort()
  const details = new Map<number, CommitteeInfo>()
  const computed = []
  for (const cycle of cycles) {
    const collected = await collectCycle(get, cycle, Math.min(concurrency, 3), pageSize)
    const ids = [...new Set(collected.receipts.map(r => r.committeeId))].filter(id => !details.has(id)).sort((a, b) => a - b)
    const { results } = await mapLimit(ids, concurrency, id => fetchCommittee(get, id))
    for (const info of results) details.set(info.committeeId, info)
    const used = new Map([...new Set(collected.receipts.map(r => r.committeeId))].map(id => [id, details.get(id)!]))
    const data = computeCycle(collected.receipts, used, collected.committeeNames)
    summarize(cycle, collected, data)
    computed.push({ cycle, data })
  }
  return computed
}

/** Loads computed cycles. */
export async function loadAll(db: Db, computed: { cycle: number, data: Computed }[], asOf: string): Promise<JobResult> {
  let rows = 0
  for (const { cycle, data } of computed) {
    const counts = await loadCycle(db, cycle, data, asOf)
    log(`${cycle}: loaded ${JSON.stringify(counts)}`)
    rows += counts.committees + counts.people + counts.filings + counts.donors + counts.committeeDonors
      + counts.contributions + counts.donorTotals + counts.employerTotals + counts.stateTotals + counts.cycleTotals
  }
  return { rows, asOf }
}

/** Fetches, computes and loads every cycle. */
export async function ingest(db: Db, get: GetJson, options: IngestOptions): Promise<JobResult> {
  return loadAll(db, await fetchAll(get, options), options.asOf)
}

/**
 * A GET-JSON function for the See The Money API with retries (lib/fetch.ts),
 * requests at least `intervalMs` apart, and responses cached in `cacheDir` for
 * the day.
 */
export function azClient(options: { base?: string, cacheDir?: string, intervalMs?: number } = {}): GetJson {
  const { base = API, cacheDir, intervalMs = 250 } = options
  if (cacheDir) mkdirSync(cacheDir, { recursive: true })
  let next = 0
  return async (path) => {
    const file = cacheDir ? join(cacheDir, `${md5(path)}.json`) : null
    if (file && existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
    const now = Date.now()
    const start = Math.max(now, next)
    next = start + intervalMs
    if (start > now) await new Promise(r => setTimeout(r, start - now))
    const { body } = await download(`${base}${path}`)
    const parsed = JSON.parse(body.toString('utf8')) as unknown
    if (file) writeFileSync(file, body)
    return parsed
  }
}

/** Election years to load: AZ_CYCLES (comma-separated) or every year in CYCLES. */
export function azCycles(env = process.env.AZ_CYCLES): number[] {
  const all = Object.keys(CYCLES).map(Number).sort()
  if (!env) return all
  return selected('AZ_CYCLES', env, env.split(',').map(Number).filter(c => all.includes(c)).sort())
}

/** Fetches and computes, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare() {
  const asOf = new Date().toISOString().slice(0, 10)
  const root = resolve(import.meta.dirname, '../../.cache/az')
  // Keep only today's responses: See The Money changes nightly.
  if (existsSync(root)) {
    for (const day of readdirSync(root)) if (day !== asOf) rmSync(join(root, day), { recursive: true, force: true })
  }
  return { asOf, computed: await fetchAll(azClient({ cacheDir: join(root, asOf) }), { cycles: azCycles(), asOf }) }
}

export async function load(db: Db, { asOf, computed }: Awaited<ReturnType<typeof prepare>>): Promise<JobResult> {
  return loadAll(db, computed, asOf)
}
