import type { H3Event } from 'h3'
import type { VotePosition } from '#shared/types/bill'
import { escapeMarkup } from '#shared/utils/markup'
import { billCode, donorHref, personHref } from '#shared/utils/search'
import { POSITION_LABEL, rollCallSource, tally } from '../../app/utils/bill'
import { NO_FILINGS } from '../../app/utils/csv'
import { countOf, formatDate, formatStamp, formatUsd } from '../../app/utils/format'
import { filingSource, titleCaseName } from '../../app/utils/record'
import type { FeedItem } from './rss'
import type { TableFilter, TableRead } from './tables'

/*
 * What the RSS feeds list (DESIGN.md, RSS feeds). A vote is one item. Money is one item per filing: a filing's
 * number never changes and newer filings have higher numbers, so the newest are the ones a reader has not seen,
 * however old the payments in them. Each payment keeps its own line, and nothing is added up.
 */

const VOTES_LISTED = 50
/** Of each kind of money. */
const FILINGS_LISTED = 30
/** Payments written out for one filing, largest first. A PAC's monthly report can list hundreds. */
const PAYMENTS_LISTED = 20
/** Characters of a bill's title or a question in an entry's title. One vote can cover over a hundred nominations. */
const SUBJECT_LENGTH = 140
/** The most rows Supabase returns for one request (max_rows in supabase/config.toml). */
const ROWS_READ = 1000

interface Person { slug: string, full_name: string }
interface Committee { slug: string, name: string, jurisdiction: string }

interface PaymentRow {
  id: number
  cycle: number
  amount: number
  filing_id: string
  as_of: string
}
interface ContributionRow extends PaymentRow { contributed_on: string | null }
interface OutsideRow extends PaymentRow { stance: 'supports' | 'opposes', spent_on: string | null, disseminated_on: string | null }

interface VoteRow {
  position: VotePosition
  roll_call: {
    chamber: 'lower' | 'upper'
    session: string
    roll_number: number
    voted_on: string
    question: string | null
    result: string | null
    yea: number | null
    nay: number | null
    source_url: string
    as_of: string
    bill_id: string | null
  }
}
interface Bill { id: string, bill_type: string, number: number, title: string, short_title: string | null }

/** A payment with both ends named, whichever of the two the feed is about. */
interface Payment { from: Committee, to: Person, amount: number, on: string | null, filingId: string, asOf: string, cycle: number }
interface OutsidePayment extends Payment { stance: OutsideRow['stance'] }

// Reads ---------------------------------------------------------------------------

const PAYMENT_COLUMNS = ['id', 'cycle', 'amount', 'filing_id', 'as_of'] as const
const PERSON_COLUMNS = ['slug', 'full_name'] as const
const COMMITTEE_COLUMNS = ['id', 'slug', 'name', 'jurisdiction'] as const
/** Filing numbers all have seven digits, so their order as text is their order as numbers. */
const NEWEST_FILING_FIRST = [{ column: 'filing_id', desc: true }, { column: 'id', desc: true }]

export const newestVotes = (personId: string): TableRead => ({
  table: 'votes',
  columns: ['position'],
  join: {
    as: 'roll_call',
    table: 'roll_calls',
    on: 'roll_call_id',
    columns: ['chamber', 'session', 'roll_number', 'voted_on', 'question', 'result', 'yea', 'nay', 'source_url', 'as_of', 'bill_id']
  },
  where: [{ column: 'person_id', op: 'eq', value: personId }, { column: 'roll_call.jurisdiction', op: 'eq', value: 'us' }],
  order: [{ column: 'roll_call.voted_on', desc: true }, { column: 'roll_call.roll_number', desc: true }],
  limit: VOTES_LISTED
})

/** Contributions to a person's campaign from committees. Individual donors are left out here, so no feed can name one. */
export const contributionsTo = (personId: string): TableRead => ({
  table: 'contributions',
  columns: [...PAYMENT_COLUMNS, 'contributed_on'],
  join: { as: 'donor', table: 'donors', on: 'donor_id', columns: ['committee_id'] },
  where: [{ column: 'recipient_person_id', op: 'eq', value: personId }, { column: 'donor.kind', op: 'eq', value: 'committee' }],
  order: NEWEST_FILING_FIRST,
  limit: ROWS_READ
})

export const contributionsFrom = (donorId: string): TableRead => ({
  table: 'contributions',
  columns: [...PAYMENT_COLUMNS, 'contributed_on'],
  join: { as: 'person', table: 'people', on: 'recipient_person_id', columns: PERSON_COLUMNS },
  where: [{ column: 'donor_id', op: 'eq', value: donorId }],
  order: NEWEST_FILING_FIRST,
  limit: ROWS_READ
})

const outsideSpending = (join: TableRead['join'], where: TableFilter): TableRead => ({
  table: 'outside_spending',
  columns: [...PAYMENT_COLUMNS, 'stance', 'spent_on', 'disseminated_on'],
  join,
  where: [where],
  order: NEWEST_FILING_FIRST,
  limit: ROWS_READ
})

export const outsideSpendingOn = (personId: string): TableRead => outsideSpending(
  { as: 'committee', table: 'committees', on: 'spender_committee_id', columns: COMMITTEE_COLUMNS },
  { column: 'candidate_person_id', op: 'eq', value: personId }
)

export const outsideSpendingBy = (committeeId: string): TableRead => outsideSpending(
  { as: 'person', table: 'people', on: 'candidate_person_id', columns: PERSON_COLUMNS },
  { column: 'spender_committee_id', op: 'eq', value: committeeId }
)

const payment = (row: PaymentRow, on: string | null, from: Committee, to: Person): Payment =>
  ({ from, to, on, amount: Number(row.amount), filingId: row.filing_id, asOf: row.as_of, cycle: row.cycle })
const outsidePayment = (row: OutsideRow, from: Committee, to: Person): OutsidePayment =>
  ({ ...payment(row, row.spent_on ?? row.disseminated_on, from, to), stance: row.stance })

/**
 * Rows by filing and by who paid, newest filing first. (A federal filing has one payer. An Arizona report is the
 * campaign's own, and lists everyone who gave to it.)
 */
export function byFiling<Row extends PaymentRow>(rows: Row[], payerOf: (row: Row) => string, rowsRead = ROWS_READ): Row[][] {
  const filings = [...Map.groupBy(rows, row => `${row.filing_id}:${payerOf(row)}`).values()]
  // A full answer can stop in the middle of its last filing, which is then left for the page to show.
  if (rows.length >= rowsRead && filings.length > 1) filings.pop()
  return filings.slice(0, FILINGS_LISTED)
}

// Items ---------------------------------------------------------------------------

/** Whole dollars. An amount under a dollar says so, because it would round to $0. */
const usd = (amount: number) => (amount !== 0 && Math.abs(amount) < 1 ? 'under $1' : formatUsd(Math.abs(amount)))
const STANCE = { supports: 'supporting', opposes: 'opposing' }
const nameOf = (committee: Committee) => titleCaseName(committee.name)

const shorten = (text: string) => (text.length > SUBJECT_LENGTH ? `${text.slice(0, SUBJECT_LENGTH).trimEnd()}…` : text)

const paragraph = (text: string) => `<p>${escapeMarkup(text)}</p>`
const list = (lines: string[]) => `<ul>${lines.map(line => `<li>${line}</li>`).join('')}</ul>`

export function voteItem(site: string, person: Person, { position, roll_call: rollCall }: VoteRow, bill: Bill | undefined): FeedItem {
  const subject = bill ? `${billCode({ jurisdiction: 'us', ...bill })} · ${bill.short_title ?? bill.title}` : rollCall.question ?? 'Question unavailable'
  const vote = position === 'not_voting' ? 'did not vote' : `voted ${POSITION_LABEL[position]}`
  const count = rollCall.yea !== null && rollCall.nay !== null ? tally({ yea: rollCall.yea, nay: rollCall.nay }) : 'Count unavailable'
  const outcome = [rollCall.question, rollCall.result ?? 'Result unavailable', count].filter(Boolean).join(' · ')
  return {
    id: ['vote', rollCall.chamber, rollCall.session, rollCall.roll_number, person.slug].join(':'),
    title: `${person.full_name} ${vote}: ${shorten(subject)}`,
    link: rollCall.source_url,
    html: paragraph(outcome)
      + paragraph(`Voted on ${formatDate(rollCall.voted_on)}. ${formatStamp(rollCall.as_of, rollCallSource(rollCall))}`)
      + `<p><a href="${escapeMarkup(site + personHref(person.slug))}">${escapeMarkup(person.full_name)} on pac-track</a></p>`,
    happenedOn: rollCall.voted_on,
    isPublishedThen: true
  }
}

/** Which end of the payments the feed is about: its page is linked, and the other end is named on every line. */
type About = 'recipient' | 'payer'

interface MoneyItemSpec<P extends Payment> {
  kind: string
  about: About
  /** One payment as a sentence without its date, for a filing that has just one. */
  sentence: (p: P) => string
  /** The title of a filing with several. */
  heading: (payments: P[]) => string
  /** One payment as the start of a line. */
  line: (p: P) => string
}

function moneyItem<P extends Payment>(site: string, payments: P[], spec: MoneyItemSpec<P>): FeedItem {
  const [first] = payments as [P]
  const { from, to, filingId, asOf, cycle } = first
  const href = (path: string) => escapeMarkup(site + path)
  const otherEnd = (p: P) => spec.about === 'payer' ? `<a href="${href(personHref(p.to.slug))}">${escapeMarkup(p.to.full_name)}</a>` : ''
  const listed = payments.toSorted((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, PAYMENTS_LISTED)
  const rest = payments.length - listed.length
  const page = spec.about === 'payer' ? donorHref(from.slug) : personHref(to.slug)
  return {
    id: [spec.kind, filingId, from.slug, ...(spec.about === 'recipient' ? [to.slug] : [])].join(':'),
    title: payments.length === 1 ? spec.sentence(first) : spec.heading(payments),
    link: `${site}${page}?cycle=${cycle}`,
    html: list(listed.map(p => [`${escapeMarkup(spec.line(p))} ${otherEnd(p)}`.trim(), p.on ? formatDate(p.on) : 'date unavailable'].join(', ')))
      + (rest ? paragraph(`The ${PAYMENTS_LISTED} largest are listed. The filing has ${rest.toLocaleString('en-US')} more.`) : '')
      + paragraph(formatStamp(asOf, filingSource(from.jurisdiction, filingId) ?? NO_FILINGS))
      + (spec.about === 'recipient' ? `<p><a href="${href(donorHref(from.slug))}">${escapeMarkup(nameOf(from))} on pac-track</a></p>` : ''),
    happenedOn: payments.map(p => p.on ?? '').sort().at(-1)!
  }
}

/** The one candidate the payments are for or about, or how many there are. */
function recipientsOf(payments: Payment[]): string {
  const slugs = new Set(payments.map(p => p.to.slug))
  return slugs.size === 1 ? payments[0]!.to.full_name : countOf(slugs.size, 'candidate')
}

export const contributionItem = (site: string, about: About, payments: Payment[]): FeedItem => moneyItem(site, payments, {
  kind: 'contributions',
  about,
  sentence: p => p.amount < 0
    ? `${nameOf(p.from)} got a refund of ${usd(p.amount)} from ${p.to.full_name}`
    : `${nameOf(p.from)} contributed ${usd(p.amount)} to ${p.to.full_name}`,
  heading: (ps) => {
    const refunds = ps.filter(p => p.amount < 0).length
    if (refunds) return `${nameOf(ps[0]!.from)}: ${countOf(ps.length - refunds, 'contribution')} and ${countOf(refunds, 'refund')}, ${recipientsOf(ps)}`
    return `${nameOf(ps[0]!.from)}: ${countOf(ps.length, 'contribution')} to ${recipientsOf(ps)}`
  },
  line: p => [usd(p.amount), p.amount < 0 ? 'refunded' : '', about === 'payer' ? (p.amount < 0 ? 'by' : 'to') : ''].filter(Boolean).join(' ')
})

export const outsideItem = (site: string, about: About, payments: OutsidePayment[]): FeedItem => moneyItem(site, payments, {
  kind: 'outside-spending',
  about,
  sentence: p => `${nameOf(p.from)} spent ${usd(p.amount)} ${STANCE[p.stance]} ${p.to.full_name}`,
  heading: ps => `${nameOf(ps[0]!.from)}: ${countOf(ps.length, 'payment')} of outside spending on ${recipientsOf(ps)}`,
  line: p => `${usd(p.amount)} ${STANCE[p.stance]}${about === 'payer' ? '' : ` ${p.to.full_name}`}`
})

// Feeds ---------------------------------------------------------------------------

/** Rows of `table` by id. */
async function byId<T extends { id: string }>(event: H3Event, table: string, columns: readonly string[], ids: (string | null)[]): Promise<Map<string, T>> {
  const wanted = [...new Set(ids.filter(id => id !== null))]
  const rows = await readTable<T>(event, { table, columns: ['id', ...columns], where: [{ column: 'id', op: 'in', value: wanted }], limit: ROWS_READ })
  return new Map(rows.map(r => [r.id, r]))
}

async function oneBySlug<T>(event: H3Event, table: string, slug: string, columns: readonly string[]): Promise<T | null> {
  const [row] = await readTable<T>(event, { table, columns, where: [{ column: 'slug', op: 'eq', value: slug }], limit: 1 })
  return row ?? null
}

async function readVotes(event: H3Event, site: string, person: Person & { id: string }): Promise<FeedItem[]> {
  const rows = await readTable<VoteRow>(event, newestVotes(person.id))
  const bills = await byId<Bill>(event, 'bills', ['bill_type', 'number', 'title', 'short_title'], rows.map(r => r.roll_call.bill_id))
  return rows.map(row => voteItem(site, person, row, bills.get(row.roll_call.bill_id ?? '')))
}

async function readContributionsTo(event: H3Event, site: string, person: Person & { id: string }): Promise<FeedItem[]> {
  const rows = await readTable<ContributionRow & { donor: { committee_id: string } }>(event, contributionsTo(person.id))
  const filings = byFiling(rows, r => r.donor.committee_id)
  const payers = await byId<Committee & { id: string }>(event, 'committees', COMMITTEE_COLUMNS.slice(1), filings.map(([r]) => r!.donor.committee_id))
  const payerOf = (id: string) => {
    const payer = payers.get(id)
    if (!payer) throw new Error(`Committee ${id} made a contribution and is not on file`)
    return payer
  }
  return filings.map(filing => contributionItem(site, 'recipient',
    filing.map(r => payment(r, r.contributed_on, payerOf(r.donor.committee_id), person))))
}

async function readOutsideSpendingOn(event: H3Event, site: string, person: Person & { id: string }): Promise<FeedItem[]> {
  const rows = await readTable<OutsideRow & { committee: Committee }>(event, outsideSpendingOn(person.id))
  return byFiling(rows, r => r.committee.slug).map(filing => outsideItem(site, 'recipient',
    filing.map(r => outsidePayment(r, r.committee, person))))
}

const newestFirst = (items: FeedItem[]) => items.toSorted((a, b) => b.happenedOn.localeCompare(a.happenedOn))

interface FeedContent { name: string, items: FeedItem[] }

/** A person's votes and the money to and about them. Null when no one has the slug. */
export async function officialFeedItems(event: H3Event, site: string, slug: string): Promise<FeedContent | null> {
  const person = await oneBySlug<Person & { id: string }>(event, 'people', slug, ['id', ...PERSON_COLUMNS])
  if (!person) return null
  const items = await Promise.all([
    readVotes(event, site, person),
    readContributionsTo(event, site, person),
    readOutsideSpendingOn(event, site, person)
  ])
  return { name: person.full_name, items: newestFirst(items.flat()) }
}

/** A committee's contributions to candidates and its outside spending. Null when no committee has the slug. */
export async function donorFeedItems(event: H3Event, site: string, slug: string): Promise<FeedContent | null> {
  const committee = await oneBySlug<Committee & { id: string }>(event, 'committees', slug, COMMITTEE_COLUMNS)
  if (!committee) return null
  // A committee is on file as a donor only once it has given to a candidate.
  const [donor] = await readTable<{ id: string }>(event, {
    table: 'donors', columns: ['id'], where: [{ column: 'committee_id', op: 'eq', value: committee.id }], limit: 1
  })
  const [contributions, outside] = await Promise.all([
    donor ? readTable<ContributionRow & { person: Person }>(event, contributionsFrom(donor.id)) : [],
    readTable<OutsideRow & { person: Person }>(event, outsideSpendingBy(committee.id))
  ])
  const samePayer = () => committee.id
  return {
    name: titleCaseName(committee.name),
    items: newestFirst([
      ...byFiling(contributions, samePayer).map(filing => contributionItem(site, 'payer', filing.map(r => payment(r, r.contributed_on, committee, r.person)))),
      ...byFiling(outside, samePayer).map(filing => outsideItem(site, 'payer', filing.map(r => outsidePayment(r, committee, r.person))))
    ])
  }
}
