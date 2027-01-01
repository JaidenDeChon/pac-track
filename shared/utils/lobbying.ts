import type {
  LobbyAmount, LobbyBill, LobbyContributionReport, LobbyDirectoryResult, LobbyEngagement, LobbyFilingRow, LobbyFirmProfile, LobbyFirmRow,
  LobbyIssue, LobbyLobbyist, LobbyOffice, LobbyOrganization, LobbyOrgProfile, LobbyOrgRow, LobbyOwnAmount, LobbyPeriod, LobbyQuarter, LobbyReport,
  LobbyReportInEffect, LobbySample
} from '../types/lobbying'

/*
 * Builds the lobbying pages from LD-1 and LD-2 reports. Income, expenses and contributions are added
 * only within one kind, from reports in effect: an amendment replaces the report it amends.
 */

const MAX_QUERY_LENGTH = 80

/* ------------------------------------------------------------- periods -- */

export const periodKey = (p: { year: number, quarter: number }) => `${p.year}-q${p.quarter}`
/** What periodKey writes, for reading one from an address. */
export const PERIOD_KEY = /^(?:19|20)\d{2}-q[1-4]$/
const periodOf = (r: { year: number, quarter: number }): LobbyPeriod => ({ key: periodKey(r), year: r.year, quarter: r.quarter })
const byPeriod = (a: LobbyPeriod, b: LobbyPeriod) => a.year - b.year || a.quarter - b.quarter

/** Quarters with a report in effect, oldest first. */
export function periodsOf(reports: LobbyReport[]): LobbyPeriod[] {
  return [...new Map(reports.filter(r => !isRegistration(r)).map(r => [periodKey(r), periodOf(r)])).values()].sort(byPeriod)
}

/** The quarter asked for ("2026-q3"), else the newest on file. */
export function pickPeriod(periods: LobbyPeriod[], value: unknown): LobbyPeriod | null {
  const key = String((Array.isArray(value) ? value[0] : value) ?? '').toLowerCase()
  return periods.find(p => p.key === key) ?? periods.at(-1) ?? null
}

/* ------------------------------------------------------------- reports -- */

/** Registrations (LD-1) carry the quarter they were filed in but report no money. */
export const isRegistration = (r: Pick<LobbyReport, 'filing_type'>) => r.filing_type === 'RR' || r.filing_type === 'RA'
export const isTermination = (r: Pick<LobbyReport, 'filing_type'>) => /^[1-4][T@]/.test(r.filing_type)
/** Filed as a report with no lobbying activity; it can still give an amount. */
export const isNoActivity = (r: Pick<LobbyReport, 'filing_type'>) => /^[0-9A-Z@]{2}Y$/.test(r.filing_type)
/** The organization filed this report itself. */
export const isOwn = (r: LobbyReport, org: Pick<LobbyOrganization, 'registrant_id'>) => org.registrant_id !== null && r.registrant_id === org.registrant_id
/** A firm hired by another firm: "TIBER CREEK GROUP ON BEHALF OF GILEAD SCIENCES, INC." */
export const isThroughFirm = (r: Pick<LobbyReport, 'client_name'>) => /\bon behalf of\b/i.test(r.client_name)

/**
 * Marks each report an amendment (or a later report of the same kind) replaces: same registrant,
 * client, year, quarter and kind, as the ingest does (markSupersededFilings). Reports come in the
 * order they were posted, which settles two posted on one day.
 */
export function markReplaced(reports: LobbyReport[]): LobbyReportInEffect[] {
  const group = (r: LobbyReport) => [r.registrant_id, r.client_id, periodKey(r), isRegistration(r)].join('|')
  const latest = new Map<string, LobbyReport>()
  for (const r of reports) {
    const seen = latest.get(group(r))
    if (!seen || r.posted_on >= seen.posted_on) latest.set(group(r), r)
  }
  return reports.map((r) => {
    const last = latest.get(group(r))!
    return { ...r, superseded_by: last === r ? null : last.filing_uuid }
  })
}

const newest = <T extends { posted_on: string }>(list: T[]): T | null =>
  list.reduce<T | null>((best, r) => (!best || r.posted_on >= best.posted_on ? r : best), null)

/** Adds one kind of amount over reports. Null when there are no reports; a null amount when none gives one. */
export function amountOf(reports: LobbyReport[], kind: 'income' | 'expenses'): LobbyAmount | null {
  const last = newest(reports)
  if (!last) return null
  const given = reports.map(r => r[kind]).filter((v): v is number => v !== null)
  return { amount: given.length ? given.reduce((s, v) => s + v, 0) : null, reports: reports.length, as_of: last.posted_on, filing_uuid: last.filing_uuid }
}

function ownAmount(all: LobbyReportInEffect[], own: LobbyReportInEffect[]): LobbyOwnAmount | null {
  const total = amountOf(own, 'expenses')
  if (!total) return null
  const before = newest(all.filter(r => r.superseded_by !== null && own.some(o => o.filing_uuid === r.superseded_by)))
  const differs = before && before.expenses !== total.amount
  return { ...total, replaced: differs ? { amount: before.expenses, filing_uuid: before.filing_uuid, as_of: before.posted_on } : null }
}

/* --------------------------------------------------------------- bills -- */

const BILL_NUMBER = /(?<![\w.])(H\.?\s?R\.?|S\.)\s?(\d{1,5})\b/g

/** Bill numbers written in a filer's words: "S. 890/H.R. 1981" gives S.890 and H.R.1981. */
export function billNumbers(words: string | null): string[] {
  if (!words) return []
  return [...new Set([...words.matchAll(BILL_NUMBER)].map(m => `${/^H/i.test(m[1]!) ? 'H.R.' : 'S.'}${m[2]}`))]
}

/* ------------------------------------------------------------- helpers -- */

export interface LobbyData {
  registrants: Record<string, string>
  organizations: LobbyOrganization[]
  reports: LobbyReport[]
  contributions: Record<string, LobbyContributionReport>
  /** Firms whose reports are all loaded, by registrant ID. */
  firms: { registrant_id: number, slug: string }[]
  /** Quarters every organization is loaded for, which the lists can show. */
  list_periods: LobbyPeriod[]
  sample: LobbySample | null
}

const uniq = <T>(list: T[]) => [...new Set(list)]
const orgPath = (slug: string | null) => (slug ? `/lobbying/${slug}` : null)
const firmPath = (data: LobbyData, id: number) => {
  const firm = data.firms.find(f => f.registrant_id === id)
  return firm ? `/lobbying/firms/${firm.slug}` : null
}
const firmName = (data: LobbyData, id: number) => data.registrants[String(id)] ?? `Registrant ${id}`
const inPeriod = (p: LobbyPeriod) => (r: LobbyReport) => r.year === p.year && r.quarter === p.quarter
const quarterly = (reports: LobbyReportInEffect[]) => reports.filter(r => r.superseded_by === null && !isRegistration(r))
const byIncome = (a: LobbyEngagement, b: LobbyEngagement) => (b.income.amount ?? -1) - (a.income.amount ?? -1) || a.name.localeCompare(b.name)

function tally(codes: string[][]): { code: string, count: number }[] {
  const m = new Map<string, number>()
  for (const list of codes) for (const c of uniq(list)) m.set(c, (m.get(c) ?? 0) + 1)
  return [...m].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
}

const filingRow = (data: LobbyData, own: (r: LobbyReport) => boolean) => (r: LobbyReportInEffect): LobbyFilingRow => ({
  filing_uuid: r.filing_uuid, filing_type: r.filing_type, year: r.year, quarter: r.quarter, filed_by: firmName(data, r.registrant_id), self: own(r),
  client: r.client_name, income: r.income, expenses: r.expenses, posted_on: r.posted_on, superseded: r.superseded_by !== null
})

/** One row per firm and client pair for a quarter, with its registration or termination marked. */
function engagements(period: LobbyReportInEffect[], side: (r: LobbyReport) => Pick<LobbyEngagement, 'name' | 'path' | 'filed_as'>): LobbyEngagement[] {
  const registered = new Set(period.filter(r => r.filing_type === 'RR').map(r => `${r.registrant_id}|${r.client_id}`))
  return quarterly(period).map(r => ({
    key: `${r.registrant_id}|${r.client_id}`,
    ...side(r),
    income: amountOf([r], 'income')!,
    issue_codes: r.issue_codes,
    change: isTermination(r) ? 'ended' as const : registered.has(`${r.registrant_id}|${r.client_id}`) ? 'new' as const : null,
    no_activity: isNoActivity(r)
  })).sort(byIncome)
}

/* ----------------------------------------------------------- directory -- */

export type LobbyView = 'organizations' | 'firms'
export type LobbySort = 'own' | 'firms_paid' | 'firms' | 'income' | 'clients' | 'name'

export interface LobbyQuery {
  view: LobbyView
  issue: string | null
  q: string
  sort: LobbySort
  desc: boolean
}

/** Sorts each list offers; the first is its default. */
export const LOBBY_SORTS: Record<LobbyView, LobbySort[]> = {
  organizations: ['own', 'firms_paid', 'firms', 'name'],
  firms: ['income', 'clients', 'name']
}
export const defaultLobbySort = (view: LobbyView) => LOBBY_SORTS[view][0]!
/** Names sort A to Z first; amounts and counts largest first. */
export const defaultLobbyDesc = (sort: LobbySort) => sort !== 'name'
export const DEFAULT_LOBBY_QUERY: LobbyQuery = { view: 'organizations', issue: null, q: '', sort: 'own', desc: true }

const one = (v: unknown) => (Array.isArray(v) ? v[0] : v)

export function parseLobbyQuery(query: Record<string, unknown>): LobbyQuery {
  const view: LobbyView = one(query.view) === 'firms' ? 'firms' : 'organizations'
  const asked = String(one(query.sort) ?? '') as LobbySort
  const sort = LOBBY_SORTS[view].includes(asked) ? asked : defaultLobbySort(view)
  const issue = String(one(query.issue) ?? '').toUpperCase()
  const dir = String(one(query.dir) ?? '')
  return {
    view,
    issue: /^[A-Z]{3}$/.test(issue) ? issue : null,
    q: String(one(query.q) ?? '').trim().slice(0, MAX_QUERY_LENGTH),
    sort,
    desc: dir === 'asc' ? false : dir === 'desc' ? true : defaultLobbyDesc(sort)
  }
}

/** Only the choices that differ from the defaults go in the URL. */
export function lobbyQueryToRoute(q: LobbyQuery): Record<string, string> {
  const out: Record<string, string> = {}
  if (q.view !== 'organizations') out.view = q.view
  if (q.issue) out.issue = q.issue.toLowerCase()
  if (q.q) out.q = q.q
  if (q.sort !== defaultLobbySort(q.view)) out.sort = q.sort
  if (q.desc !== defaultLobbyDesc(q.sort)) out.dir = q.desc ? 'desc' : 'asc'
  return out
}

export const hasLobbyFilters = (q: LobbyQuery) => Boolean(q.issue || q.q)

function orgRow(data: LobbyData, org: LobbyOrganization, period: LobbyReportInEffect[]): LobbyOrgRow {
  const all = period.filter(r => r.organization === org.slug)
  const current = quarterly(all)
  const own = current.filter(r => isOwn(r, org))
  const firms = current.filter(r => !isOwn(r, org) && !isThroughFirm(r))
  return {
    slug: org.slug,
    name: org.name,
    state: org.state,
    own: ownAmount(all, own),
    firms_paid: amountOf(firms, 'income'),
    firms: new Set(firms.map(r => r.registrant_id)).size,
    issue_codes: tally(current.map(r => r.issue_codes)).map(t => t.code),
    issues_complete: org.issues_complete
  }
}

function firmRows(data: LobbyData, period: LobbyReportInEffect[]): LobbyFirmRow[] {
  const own = new Set(data.organizations.map(o => o.registrant_id))
  const m = new Map<number, LobbyReport[]>()
  for (const r of quarterly(period)) if (!own.has(r.registrant_id)) m.set(r.registrant_id, [...(m.get(r.registrant_id) ?? []), r])
  return [...m].map(([id, list]) => ({
    registrant_id: id,
    name: firmName(data, id),
    slug: data.firms.find(f => f.registrant_id === id)?.slug ?? null,
    income: amountOf(list, 'income'),
    clients: new Set(list.map(r => r.client_id)).size,
    issue_codes: tally(list.map(r => r.issue_codes)).map(t => t.code)
  }))
}

const ORG_VALUE: Partial<Record<LobbySort, (r: LobbyOrgRow) => number>> = { own: r => r.own?.amount ?? -1, firms_paid: r => r.firms_paid?.amount ?? -1, firms: r => r.firms }
const FIRM_VALUE: Partial<Record<LobbySort, (r: LobbyFirmRow) => number>> = { income: r => r.income?.amount ?? -1, clients: r => r.clients }

/** Filters by name and issue area, then sorts; ties go by name. */
function arrange<T extends { name: string, issue_codes: string[] }>(rows: T[], q: LobbyQuery, value: ((r: T) => number) | undefined): T[] {
  const text = q.q.toLowerCase()
  const sign = q.desc ? -1 : 1
  return rows
    .filter(r => (!text || r.name.toLowerCase().includes(text)) && (!q.issue || r.issue_codes.includes(q.issue)))
    .sort((a, b) => (value ? (value(a) - value(b)) * sign || a.name.localeCompare(b.name) : a.name.localeCompare(b.name) * sign))
}

export function buildDirectory(data: LobbyData, q: LobbyQuery, quarter: unknown): LobbyDirectoryResult {
  const period = pickPeriod(data.list_periods, quarter)!
  const reports = markReplaced(data.reports).filter(inPeriod(period))
  const orgs = q.view === 'organizations' ? data.organizations.map(o => orgRow(data, o, reports)) : []
  const firms = q.view === 'firms' ? firmRows(data, reports) : []
  const organizations = arrange(orgs, q, ORG_VALUE[q.sort])
  const firmList = arrange(firms, q, FIRM_VALUE[q.sort])
  return {
    view: q.view,
    period,
    periods: data.list_periods,
    total: organizations.length + firmList.length,
    issues: tally([...orgs, ...firms].map(r => r.issue_codes)),
    organizations,
    firms: firmList,
    as_of: newest(reports)!.posted_on,
    sample: data.sample
  }
}

/* -------------------------------------------------------- organization -- */

function issuesOf(data: LobbyData, org: LobbyOrganization, current: LobbyReport[]): LobbyIssue[] {
  return tally(current.map(r => r.issue_codes)).map(({ code, count }) => {
    const listed = current.filter(r => r.issue_codes.includes(code))
    return {
      code,
      reports: count,
      own: listed.some(r => isOwn(r, org)),
      words: listed
        .flatMap(r => (r.activities ?? []).filter(a => a.issue_code === code && a.words)
          .map(a => ({ filed_by: firmName(data, r.registrant_id), self: isOwn(r, org), words: a.words!, filing_uuid: r.filing_uuid, posted_on: r.posted_on })))
        .sort((a, b) => Number(b.self) - Number(a.self) || a.filed_by.localeCompare(b.filed_by))
    }
  })
}

function billsOf(data: LobbyData, current: LobbyReport[]): LobbyBill[] {
  interface Named { reports: Map<string, LobbyReport>, codes: string[] }
  const m = new Map<string, Named>()
  for (const r of current) {
    for (const a of r.activities ?? []) {
      for (const key of uniq([...a.bills, ...billNumbers(a.words)])) {
        const b: Named = m.get(key) ?? { reports: new Map(), codes: [] }
        b.reports.set(r.filing_uuid, r)
        b.codes.push(a.issue_code)
        m.set(key, b)
      }
    }
  }
  return [...m].map(([key, b]) => {
    const list = [...b.reports.values()]
    const last = newest(list)!
    return { key, reports: list.length, issue_codes: uniq(b.codes), filed_by: list.map(r => firmName(data, r.registrant_id)), filing_uuid: last.filing_uuid, posted_on: last.posted_on }
  }).sort((a, b) => b.reports - a.reports || b.issue_codes.length - a.issue_codes.length || a.key.localeCompare(b.key, 'en', { numeric: true }))
}

function officesOf(current: LobbyReport[]): LobbyOffice[] {
  return tally(current.map(r => (r.activities ?? []).flatMap(a => a.offices))).map(({ code, count }) => ({ name: code, reports: count }))
}

/** Lobbyists on this quarter's reports. A position listed only on an earlier report is taken from the newest one that has it. */
function lobbyistsOf(data: LobbyData, org: LobbyOrganization, current: LobbyReport[], all: LobbyReport[]): LobbyLobbyist[] {
  const m = new Map<string, LobbyLobbyist>()
  for (const r of current) {
    for (const l of r.lobbyists ?? []) {
      const key = `${r.registrant_id}|${l.name}`
      if (m.has(key)) continue
      const disclosed = l.position
        ? { r, position: l.position }
        : all.filter(x => x.registrant_id === r.registrant_id).toSorted((a, b) => b.posted_on.localeCompare(a.posted_on))
          .flatMap(x => (x.lobbyists ?? []).filter(y => y.name === l.name && y.position).map(y => ({ r: x, position: y.position! })))[0]
      m.set(key, {
        key, name: l.name, filed_by: firmName(data, r.registrant_id), self: isOwn(r, org), position: disclosed?.position ?? null,
        position_filing: disclosed?.r.filing_uuid ?? null, position_as_of: disclosed?.r.posted_on ?? null
      })
    }
  }
  return [...m.values()].sort((a, b) => Number(b.self) - Number(a.self) || a.filed_by.localeCompare(b.filed_by) || a.name.localeCompare(b.name))
}

export function buildOrganization(data: LobbyData, slug: string, quarter: unknown): LobbyOrgProfile | null {
  const organization = data.organizations.find(o => o.slug === slug)
  if (!organization) return null
  const all = markReplaced(data.reports).filter(r => r.organization === slug)
  const periods = periodsOf(all)
  const period = pickPeriod(periods, quarter)
  if (!period) return null
  const inQuarter = all.filter(inPeriod(period))
  const current = quarterly(inQuarter)
  const own = current.filter(r => isOwn(r, organization))
  const others = inQuarter.filter(r => !isOwn(r, organization))
  const firmSide = (r: LobbyReport) => ({ name: firmName(data, r.registrant_id), path: firmPath(data, r.registrant_id), filed_as: r.client_name })
  const quarters: LobbyQuarter[] = periods.map((p) => {
    const reports = quarterly(all.filter(inPeriod(p)))
    const firms = reports.filter(r => !isOwn(r, organization) && !isThroughFirm(r))
    return { ...p, own: amountOf(reports.filter(r => isOwn(r, organization)), 'expenses'), firms_paid: amountOf(firms, 'income'), firms: new Set(firms.map(r => r.registrant_id)).size }
  })
  return {
    organization,
    names: uniq(all.map(r => r.client_name)).sort(),
    period,
    periods,
    own: ownAmount(inQuarter, own),
    firms_paid: amountOf(current.filter(r => !isOwn(r, organization) && !isThroughFirm(r)), 'income'),
    firms: engagements(others.filter(r => !isThroughFirm(r)), firmSide),
    through: engagements(others.filter(isThroughFirm), firmSide),
    quarters,
    issues: issuesOf(data, organization, current),
    bills: billsOf(data, current),
    offices: officesOf(current),
    lobbyists: lobbyistsOf(data, organization, current, all),
    contributions: data.contributions[slug] ?? null,
    filings: all.map(filingRow(data, r => isOwn(r, organization))).sort((a, b) => b.posted_on.localeCompare(a.posted_on)),
    as_of: newest(all)!.posted_on,
    sample: data.sample
  }
}

/* ---------------------------------------------------------------- firm -- */

export function buildFirm(data: LobbyData, slug: string, quarter: unknown): LobbyFirmProfile | null {
  const firm = data.firms.find(f => f.slug === slug)
  if (!firm) return null
  const list = data.list_periods
  const all = markReplaced(data.reports).filter(r => r.registrant_id === firm.registrant_id && list.some(p => inPeriod(p)(r)))
  const period = pickPeriod(periodsOf(all), quarter)
  if (!period) return null
  const inQuarter = all.filter(inPeriod(period))
  const current = quarterly(inQuarter)
  return {
    firm: { ...firm, name: firmName(data, firm.registrant_id) },
    period,
    periods: periodsOf(all),
    income: amountOf(current, 'income'),
    clients: engagements(inQuarter, (r) => {
      const org = data.organizations.find(o => o.slug === r.organization)
      return { name: org?.name ?? r.client_name, path: orgPath(r.organization), filed_as: org ? r.client_name : null }
    }),
    issues: tally(current.map(r => r.issue_codes)).map(({ code, count }) => ({ code, clients: count })),
    filings: all.map(filingRow(data, () => false)).sort((a, b) => b.posted_on.localeCompare(a.posted_on)),
    as_of: newest(all)!.posted_on,
    sample: data.sample
  }
}
