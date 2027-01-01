import type { OfficialCandidacy, OfficialRecord, OfficialTerm, PersonId } from '#shared/types/official'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { stateName } from './states'

export type OfficialStatus = 'incumbent' | 'challenger' | 'former'

export { isoToday } from '#shared/utils/day'

/** The term in effect on `today`: started on or before it and ending after it (terms end the day the next begins). */
export function currentTerm(terms: OfficialTerm[], today: string): OfficialTerm | null {
  return terms.find(t => t.start <= today && (!t.end || t.end > today)) ?? null
}

/** Newest term, current or not. */
export function latestTerm(terms: OfficialTerm[]): OfficialTerm | null {
  return [...terms].sort((a, b) => b.start.localeCompare(a.start))[0] ?? null
}

/** Races from this year on that the person is still in. */
export function activeCandidacies(candidacies: OfficialCandidacy[], today: string): OfficialCandidacy[] {
  const year = Number(today.slice(0, 4))
  return candidacies.filter(c => c.year >= year && !c.withdrew_on && c.result === null)
}

/** Incumbent while a term is in effect; challenger while running for office without one; former otherwise. */
export function officialStatus(terms: OfficialTerm[], candidacies: OfficialCandidacy[], today: string): OfficialStatus {
  if (currentTerm(terms, today)) return 'incumbent'
  if (activeCandidacies(candidacies, today).length) return 'challenger'
  return 'former'
}

export const STATUS_LABELS: Record<OfficialStatus, string> = {
  incumbent: 'Incumbent',
  challenger: 'Challenger',
  former: 'Former'
}

/** A district's number, or null for a Senate seat and for a state with one House seat ("at-large", or "00" in FEC files). */
export function districtNumber(district: string | null): number | null {
  const n = Number(district)
  return Number.isInteger(n) && n > 0 ? n : null
}

/** "AZ-07"-style district label, or null for at-large and Senate seats. */
export function districtLabel(state: string, district: string | null): string | null {
  const n = districtNumber(district)
  return n ? `${state.toUpperCase()}-${String(n).padStart(2, '0')}` : null
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${s}`
}

/** Office held in a term, e.g. "U.S. Senator, Arizona" or "U.S. Representative, Arizona's 3rd district". */
export function officeLabel(term: Pick<OfficialTerm, 'jurisdiction' | 'chamber' | 'state' | 'district'>): string {
  const state = stateName(term.state)
  if (term.jurisdiction === 'us') {
    if (term.chamber === 'upper') return `U.S. Senator, ${state}`
    const n = districtNumber(term.district)
    return n ? `U.S. Representative, ${state}'s ${ordinal(n)} district` : `U.S. Representative, ${state} at large`
  }
  const house = term.chamber === 'upper' ? 'State Senator' : 'State Representative'
  return term.district ? `${house}, ${state} District ${Number(term.district) || term.district}` : `${house}, ${state}`
}

/** Office sought in a race, e.g. "U.S. Senate, Arizona, 2026" or "U.S. House, AZ-07, 2026". */
export function raceLabel(c: Pick<OfficialCandidacy, 'jurisdiction' | 'chamber' | 'state' | 'district' | 'year' | 'election_type'>): string {
  const special = c.election_type === 'special' ? ' special election' : ''
  if (c.jurisdiction === 'us') {
    if (c.chamber === 'upper') return `U.S. Senate, ${stateName(c.state)}, ${c.year}${special}`
    return `U.S. House, ${districtLabel(c.state, c.district) ?? `${c.state.toUpperCase()} at large`}, ${c.year}${special}`
  }
  const house = c.chamber === 'upper' ? 'State Senate' : 'State House'
  return `${stateName(c.state)} ${house}${c.district ? ` District ${Number(c.district) || c.district}` : ''}, ${c.year}${special}`
}

/** Route to a race page: /races/az/house-07/2026. */
export function racePath(c: Pick<OfficialCandidacy, 'state' | 'office_slug' | 'year'>): string {
  return `/races/${c.state}/${c.office_slug}/${c.year}`
}

/**
 * Start of the unbroken run of terms in the same office that leads up to `term`.
 * Terms count as unbroken when one starts within a week of the last one ending.
 */
export function inOfficeSince(terms: OfficialTerm[], term: OfficialTerm): string {
  const same = terms
    .filter(t => t.jurisdiction === term.jurisdiction && t.chamber === term.chamber && t.state === term.state && t.start <= term.start)
    .sort((a, b) => b.start.localeCompare(a.start))
  let since = term.start
  for (let i = 1; i < same.length; i++) {
    const prev = same[i]!
    const gapDays = prev.end ? (Date.parse(since) - Date.parse(prev.end)) / 86_400_000 : 0
    if (gapDays > 7) break
    since = prev.start
  }
  return since
}

/** Length of the year at the start of an ISO date. */
const YEAR_LENGTH = 4

/** What a profile header says about a person: party, office line and status. */
export interface OfficialProfile {
  party: string | null
  /** e.g. "U.S. Senator, Arizona" or "Candidate, U.S. House, AZ-07, 2026". */
  eyebrow: string
  status: OfficialStatus
  /** Year the current run in office began, or null out of office. */
  since: string | null
  onBallot: boolean
}

/** The office held now, else the one the person runs for, else the last one held. */
function eyebrowOf(term: OfficialTerm | null, race: OfficialCandidacy | undefined, last: OfficialTerm | null): string {
  if (term) return officeLabel(term)
  if (race) return `Candidate, ${raceLabel(race)}`
  if (last) return `Former ${officeLabel(last)}`
  return 'Candidate'
}

export function officialProfile(record: Pick<OfficialRecord, 'terms' | 'candidacies'>, today: string): OfficialProfile {
  const { terms, candidacies } = record
  const term = currentTerm(terms, today)
  const last = latestTerm(terms)
  const running = activeCandidacies(candidacies, today)
  const race = running[0] ?? (last ? undefined : candidacies[0])
  return {
    party: term?.party ?? running[0]?.party ?? last?.party ?? candidacies[0]?.party ?? null,
    eyebrow: eyebrowOf(term, race, last),
    status: officialStatus(terms, candidacies, today),
    since: term ? inOfficeSince(terms, term).slice(0, YEAR_LENGTH) : null,
    onBallot: running.some(c => c.year === CURRENT_CYCLE && c.on_ballot)
  }
}

/** The state a person represents, last represented or is running in. */
export function homeStateOf(record: Pick<OfficialRecord, 'terms' | 'candidacies'>, today: string): string | null {
  return (currentTerm(record.terms, today) ?? latestTerm(record.terms))?.state ?? record.candidacies[0]?.state ?? null
}

export interface PartyInfo {
  code: string | null
  letter: string
  name: string
  /** Class that sets the party color (main.css). */
  cls: 'p-dem' | 'p-rep' | 'p-oth'
}

const PARTY_NAMES: Record<string, string> = {
  DEM: 'Democratic', REP: 'Republican', IND: 'Independent', LIB: 'Libertarian', GRE: 'Green',
  DFL: 'Democratic-Farmer-Labor', CON: 'Constitution', NPA: 'No party', NNE: 'No party', UN: 'Unaffiliated'
}

/** Party chip content. Democratic and Republican get their own color; every other party is neutral. */
export function partyInfo(code: string | null | undefined): PartyInfo {
  const c = code?.toUpperCase() ?? null
  if (c === 'DEM' || c === 'DFL') return { code: c, letter: 'D', name: PARTY_NAMES[c]!, cls: 'p-dem' }
  if (c === 'REP') return { code: c, letter: 'R', name: 'Republican', cls: 'p-rep' }
  if (!c) return { code: null, letter: '?', name: 'Party not listed', cls: 'p-oth' }
  return { code: c, letter: c[0]!, name: PARTY_NAMES[c] ?? c, cls: 'p-oth' }
}

export interface ResourceLink {
  label: string
  kind: 'Official' | 'Filings' | 'Reference'
  url: string
}

/** Outside pages about the person, from their IDs and newest term. Only well-formed IDs get a link. */
export function resourceLinks(ids: PersonId[], term: OfficialTerm | null): ResourceLink[] {
  const links: ResourceLink[] = []
  if (term?.website) links.push({ label: 'Official website', kind: 'Official', url: term.website })
  const of = (scheme: string) => ids.filter(i => i.scheme === scheme).map(i => i.value)
  for (const v of of('fec_candidate')) {
    if (/^[HSP][0-9A-Z]{8}$/.test(v)) links.push({ label: `FEC filings (${v})`, kind: 'Filings', url: `https://www.fec.gov/data/candidate/${v}/` })
  }
  for (const v of of('bioguide')) {
    if (/^[A-Z]\d{6}$/.test(v)) links.push({ label: 'Biographical Directory of Congress', kind: 'Reference', url: `https://bioguide.congress.gov/search/bio/${v}` })
  }
  for (const v of of('govtrack')) {
    if (/^\d+$/.test(v)) links.push({ label: 'GovTrack', kind: 'Reference', url: `https://www.govtrack.us/congress/members/${v}` })
  }
  for (const v of of('ballotpedia')) {
    if (v.trim()) links.push({ label: 'Ballotpedia', kind: 'Reference', url: `https://ballotpedia.org/${encodeURIComponent(v.trim().replace(/ /g, '_'))}` })
  }
  for (const v of of('wikidata')) {
    if (/^Q\d+$/.test(v)) links.push({ label: 'Wikidata', kind: 'Reference', url: `https://www.wikidata.org/wiki/${v}` })
  }
  for (const v of of('votesmart')) {
    if (/^\d+$/.test(v)) links.push({ label: 'Vote Smart', kind: 'Reference', url: `https://justfacts.votesmart.org/candidate/${v}` })
  }
  return links
}

const SMALL_WORDS = new Set(['of', 'and', 'the', 'for', 'in', 'on', 'to', 'a', 'an', 'at', 'by'])
const KEEP_CAPS = new Set([
  'PAC', 'LLC', 'LLP', 'USA', 'US', 'U.S.', 'SSF', 'II', 'III', 'IV', 'AFL-CIO', 'UAW', 'IBEW', 'NRA', 'AT&T',
  'ABC', 'CEO', 'PG&E', 'KPMG', 'UBS', 'HSBC', 'RBC', 'BMO', 'HCA', 'CTIA', 'NEA', 'AFT', 'AFSCME', 'SEIU',
  'BNSF', 'CSX', 'UPS', 'CVS', 'GE', 'IBM', 'JPMORGAN', 'DC', 'D.C.', 'LCV', 'NAR', 'AMA', 'ADA', 'NAHB',
  'ACEC', 'ASCO', 'PHRMA', 'AIPAC', 'AARP', 'NFIB', 'NCTA', 'SMART', 'IUOE', 'NALC', 'NAACP'
])

/**
 * FEC committee and donor names arrive in capitals. Title case for reading, keeping known
 * acronyms and short initialisms (up to three letters with no vowel, such as "BNSF" or "CVS").
 */
export function titleCaseName(name: string): string {
  if (name !== name.toUpperCase()) return name
  return name.split(/(\s+|\/|\()/).map((word, i) => {
    if (!/[A-Z]/.test(word)) return word
    if (KEEP_CAPS.has(word.replace(/[,;:)]+$/, ''))) return word
    if (/^[B-DF-HJ-NP-TV-Z]{2,4}[,;:)]*$/.test(word)) return word
    const lower = word.toLowerCase()
    if (i > 0 && SMALL_WORDS.has(lower)) return lower
    // Capitalize after a hyphen, period or ampersand, and after an apostrophe only in names like O'Neil.
    return lower.replace(/(^|[-.&])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase())
      .replace(/\b([A-Z])'([a-z])/g, (_m, a: string, b: string) => `${a}'${b.toUpperCase()}`)
  }).join('')
}

const INITIAL_STOP = new Set([
  'THE', 'INC', 'PAC', 'POLITICAL', 'ACTION', 'COMMITTEE', 'LLC', 'LLP', 'CORPORATION', 'CORP', 'COMPANY',
  'EMPLOYEE', 'EMPLOYEES', 'FEDERAL', 'FUND', 'GROUP', 'OF', 'AND', '&', 'FOR', 'USA', 'US', 'U.S.', 'AMERICA', 'AMERICAN'
])

/** Two-letter initials for a committee or person avatar, skipping filler words. */
export function initialsOf(name: string): string {
  const words = name.replace(/\(.*?\)/g, ' ').replace(/[;,.]/g, ' ').split(/\s+/).filter(Boolean)
  const kept = words.filter(w => !INITIAL_STOP.has(w.toUpperCase()))
  const src = kept.length ? kept : words
  if (!src.length) return '?'
  const raw = src.length === 1 ? src[0]!.slice(0, 2) : src[0]![0]! + src[1]![0]!
  return raw.toUpperCase().replace(/[^A-Z0-9&]/g, '') || '?'
}

/** A person's initials from first and last name, e.g. "RG". */
export function personInitials(first: string | null, last: string): string {
  return `${first?.[0] ?? ''}${last[0] ?? ''}`.toUpperCase() || '?'
}

/** Stamp source for a filing ID: "FEC filing 1849570" for federal money, "Arizona report 123" for a state's. */
export function filingSource(jurisdiction: string, filingId: string | null | undefined): string | null {
  if (!filingId) return null
  return jurisdiction === 'us' ? `FEC filing ${filingId}` : `${stateName(jurisdiction)} report ${filingId}`
}

/** Short name of the agency whose filings a jurisdiction's money comes from. */
export function jurisdictionLabel(jurisdiction: string): string {
  return jurisdiction === 'us' ? 'Federal (FEC)' : `${stateName(jurisdiction)} (state)`
}
