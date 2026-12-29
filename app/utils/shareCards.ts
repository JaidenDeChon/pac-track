/*
 * What a page's share card says (DESIGN.md, Share cards). The server draws the picture from this
 * (server/utils/shareCardImage.ts) and pages read their picture's alt text from it, so both say the same.
 * Cards show each kind of money on its own, with its data date and filing, and never name an individual donor.
 */
import type { BillPage } from '#shared/types/bill'
import type { DonorProfile } from '#shared/types/donor'
import type { LobbyAmount, LobbyFirmProfile, LobbyOrgProfile } from '#shared/types/lobbying'
import type { OfficialRecord } from '#shared/types/official'
import type { RaceCandidate, RaceRecord } from '#shared/types/race'
import { billEyebrow, chamberName, rollCallSource, STATUS_LABEL, tally } from './bill'
import { NO_FILINGS, UNAVAILABLE } from './csv'
import { DONOR_KIND_SINGULAR } from './donor'
import { donorFigures, mainFigures, type MoneyFigure } from './figures'
import { formatDate, formatStamp } from './format'
import { amountStamp, filerName, NO_AMOUNT, quarterName } from './lobbying'
import { compactUsd } from './money'
import { candidateResult, hasMoney, raceEyebrow, raceTitle, sortCandidates, splitFinalists } from './race'
import { filingSource, initialsOf, officialProfile, partyInfo, personInitials, STATUS_LABELS, titleCaseName } from './record'

/** Pixels, the size link previews ask for. */
export const CARD_SIZE = { width: 1200, height: 630 }

/** The card for every page without one of its own. */
export const SITE_CARD_PATH = '/api/cards/site'
export const SITE_CARD_TITLE = 'Who funds whom in US politics'
export const SITE_CARD_NOTE = 'Contributions and outside spending, each with its data date and filing.'
export const SITE_CARD_ALT = `pac-track. ${SITE_CARD_TITLE}. ${SITE_CARD_NOTE}`

export interface ShareCardFigure {
  label: string
  value: string
  /** "As of Dec 20, 2026 · FEC filing 1849570". Null when nothing is on file. */
  stamp: string | null
  /** Set when the figure belongs to a candidate: their party code. */
  party?: string | null
}

export interface ShareCard {
  eyebrow: string
  title: string
  /** Initials, or a bill's number, in the square tile. */
  tile: string
  /** A person's party code; left out for anything that has no party. */
  party?: string | null
  pills: string[]
  /** Heads the figures, e.g. "Campaign money, 2026". */
  heading: string
  figures: ShareCardFigure[]
  /** Said under the figures. */
  note: string
}

const SEPARATE_AMOUNTS = 'Separate amounts, never added together.'
/** Candidates a race card has room for. */
const RACE_CANDIDATES = 4

const periodLabel = (cycle: number | null) => (cycle === null ? 'career' : String(cycle))

function moneyFigure(figure: MoneyFigure, jurisdiction: string, missing = UNAVAILABLE): ShareCardFigure {
  const { label, amount, asOf, filing } = figure
  if (!asOf) return { label, value: missing, stamp: null }
  return { label, value: compactUsd(amount), stamp: formatStamp(asOf, filingSource(jurisdiction, filing) ?? NO_FILINGS) }
}

export function officialCard(record: OfficialRecord, today: string): ShareCard {
  const profile = officialProfile(record, today)
  const money = record.money.find(m => m.jurisdiction === 'us') ?? record.money[0]
  return {
    eyebrow: profile.eyebrow,
    title: record.person.full_name,
    tile: personInitials(record.person.first_name, record.person.last_name),
    party: profile.party,
    pills: [STATUS_LABELS[profile.status], ...(profile.since ? [`Since ${profile.since}`] : [])],
    heading: `Campaign money, ${periodLabel(record.cycle)}`,
    figures: money ? mainFigures(money.totals).map(f => moneyFigure(f, money.jurisdiction)) : [],
    note: money ? SEPARATE_AMOUNTS : `No campaign finance filings on file for ${periodLabel(record.cycle)}.`
  }
}

export function donorCard(profile: DonorProfile): ShareCard {
  const { committee, totals } = profile
  return {
    eyebrow: DONOR_KIND_SINGULAR[committee.kind],
    title: titleCaseName(committee.name),
    tile: initialsOf(committee.name),
    pills: committee.fec_id ? [committee.fec_id] : [],
    heading: `Money, ${periodLabel(profile.cycle)}`,
    figures: donorFigures(totals).map(f => moneyFigure(f, committee.jurisdiction, 'None on file')),
    note: SEPARATE_AMOUNTS
  }
}

const RESULT_LABELS = { won: 'Won', lost: 'Lost' }

function candidateFigure(candidate: RaceCandidate, jurisdiction: string): ShareCardFigure {
  const result = candidateResult(candidate)
  const label = result ? `${candidate.full_name} · ${RESULT_LABELS[result]}` : candidate.full_name
  const [fromPacs] = candidate.totals ? mainFigures(candidate.totals) : []
  const figure = fromPacs ? moneyFigure(fromPacs, jurisdiction) : { value: UNAVAILABLE, stamp: null }
  return { ...figure, label, party: candidate.party }
}

/** General-election finalists, else everyone with money on file, by last name so the order favors no one. */
export function raceCard(record: RaceRecord): ShareCard {
  const { race } = record
  const byName = sortCandidates(record.candidates, 'name')
  const { finalists } = splitFinalists(byName)
  const listed = finalists.length ? sortCandidates(finalists, 'name') : byName.filter(hasMoney)
  const shown = listed.slice(0, RACE_CANDIDATES)
  const others = record.candidates.length - shown.length
  return {
    eyebrow: raceEyebrow(race),
    title: raceTitle(race),
    tile: race.state.toUpperCase(),
    pills: [`${record.candidates.length} ${record.candidates.length === 1 ? 'candidate' : 'candidates'} filed`],
    heading: `From PACs, ${race.year}`,
    figures: shown.map(c => candidateFigure(c, race.jurisdiction)),
    note: `Direct contributions from PACs only.${others ? ` ${others} more ${others === 1 ? 'candidate is' : 'candidates are'} on the page.` : ''}`
  }
}

export function billCard(bill: BillPage): ShareCard {
  const passages = bill.roll_calls.filter(r => r.passage).sort((a, b) => a.voted_on.localeCompare(b.voted_on))
  return {
    eyebrow: `${billEyebrow(bill)} · ${bill.label}`,
    title: bill.short_title ?? bill.label,
    tile: String(bill.number),
    pills: [STATUS_LABEL[bill.status], ...(bill.public_law ? [bill.public_law] : [])],
    heading: 'Passage votes, yea to nay',
    figures: passages.map(r => ({
      label: `${chamberName(r.chamber, bill.jurisdiction)}, ${formatDate(r.voted_on)}`,
      value: tally(r),
      stamp: formatStamp(r.as_of, rollCallSource(r))
    })),
    note: passages.length ? 'Recorded votes on passage.' : 'No recorded vote on passage is on file.'
  }
}

function lobbyFigure(label: string, amount: LobbyAmount | null): ShareCardFigure {
  if (!amount) return { label, value: 'None on file', stamp: null }
  return {
    label,
    value: amount.amount === null ? NO_AMOUNT : compactUsd(amount.amount),
    stamp: formatStamp(amount.as_of, amountStamp(amount).source ?? NO_FILINGS)
  }
}

export function lobbyOrganizationCard(profile: LobbyOrgProfile): ShareCard {
  return {
    eyebrow: 'Lobbying · Organization',
    title: profile.organization.name,
    tile: initialsOf(profile.organization.name),
    pills: [quarterName(profile.period)],
    heading: 'Lobbying reported',
    figures: [lobbyFigure('Own expenses', profile.own), lobbyFigure('Paid to firms', profile.firms_paid)],
    note: 'Separate amounts. Own expenses can already include what it paid firms.'
  }
}

export function lobbyFirmCard(profile: LobbyFirmProfile): ShareCard {
  return {
    eyebrow: 'Lobbying · Firm',
    title: filerName(profile.firm.name),
    tile: initialsOf(profile.firm.name),
    pills: [quarterName(profile.period)],
    heading: 'Lobbying reported',
    figures: [lobbyFigure('Income from clients', profile.income)],
    note: `From ${profile.clients.length} ${profile.clients.length === 1 ? 'client' : 'clients'} with a report for the quarter.`
  }
}

/** The card in words, for its alt text. */
export function shareCardText(card: ShareCard): string {
  const figures = card.figures.map((f) => {
    const party = f.party === undefined ? '' : ` (${partyInfo(f.party).letter})`
    return `${f.label}${party}: ${f.value}${f.stamp ? ` (${f.stamp})` : ''}`
  })
  return `${card.title}, ${card.eyebrow}. ${card.heading}: ${figures.join('; ')}${figures.length ? '. ' : ''}${card.note}`
}
