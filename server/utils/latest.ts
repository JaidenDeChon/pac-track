import type { H3Event } from 'h3'
import type {
  LatestCommittee, LatestContribution, LatestList, LatestOfficial, LatestOutsideSpending, LatestResult, LatestVote
} from '#shared/types/latest'
import type { MappedSeat, PlaceOfficial, SeatLookup } from '#shared/types/search'
import { isoToday } from '#shared/utils/day'
import { LATEST_ROWS } from '#shared/utils/latest'
import { CURRENT_CYCLE } from '#shared/utils/period'
import type { TableFilter, TableRead } from './tables'

/** Ingest jobs behind each list (public.ingest_freshness), for the data date of a list with no rows. */
const SOURCES = { votes: 'congress-votes', contributions: 'fec-contributions', outside: 'fec-outside-spending' } as const

const COMMITTEE_COLUMNS = ['slug', 'name', 'committee_type', 'designation', 'jurisdiction', 'state'] as const

type Bill = { id: string, bill_type: string, number: number, title: string, short_title: string | null }
type RollCall = Omit<LatestVote, 'position' | 'bill'> & { bill_id: string | null }
type VoteRow = { position: LatestVote['position'], roll_call: RollCall }
type ContributionRow = Omit<LatestContribution, 'from'> & { donor: { slug: string, committee_id: string } }
type OutsideRow = Omit<LatestOutsideSpending, 'by'> & { disseminated_on: string | null, committee: LatestCommittee }

/** A person's newest roll-call votes, in either chamber. */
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
  limit: LATEST_ROWS
})

/**
 * The newest contributions to a person's campaign from committees: PACs, parties and other candidates.
 * Individual donors are left out. Money from the person's own other campaigns is not in this table
 * (rule 12 in ingest/jobs/fec-contributions.ts). A filing dated after `today` has a mistyped date, so it is not
 * counted as new.
 */
export const newestContributions = (personId: string, today: string): TableRead => ({
  table: 'contributions',
  columns: ['id', 'amount', 'contributed_on', 'filing_id', 'as_of'],
  join: { as: 'donor', table: 'donors', on: 'donor_id', columns: ['slug', 'committee_id'] },
  where: [
    { column: 'recipient_person_id', op: 'eq', value: personId },
    { column: 'donor.kind', op: 'eq', value: 'committee' },
    { column: 'contributed_on', op: 'upTo', value: today }
  ],
  order: [{ column: 'contributed_on', desc: true }, { column: 'id', desc: true }],
  limit: LATEST_ROWS
})

/**
 * The newest independent expenditures for or against a person. A filing gives the date spent, the date the
 * message went out, or both, so this is two reads: by the date spent, and by the other date where that is missing.
 */
export function newestOutsideSpending(personId: string, today: string): TableRead[] {
  const by = (date: string, where: TableFilter[] = []): TableRead => ({
    table: 'outside_spending',
    columns: ['id', 'amount', 'stance', 'spent_on', 'disseminated_on', 'purpose', 'filing_id', 'as_of'],
    join: { as: 'committee', table: 'committees', on: 'spender_committee_id', columns: COMMITTEE_COLUMNS },
    where: [{ column: 'candidate_person_id', op: 'eq', value: personId }, { column: date, op: 'upTo', value: today }, ...where],
    order: [{ column: date, desc: true }, { column: 'id', desc: true }],
    limit: LATEST_ROWS
  })
  return [by('spent_on'), by('disseminated_on', [{ column: 'spent_on', op: 'isNull' }])]
}

/** Rows of `table` by id, for the rows that point at them. */
async function byId<T extends { id: string }>(event: H3Event, table: string, columns: readonly string[], ids: (string | null)[]): Promise<Map<string, T>> {
  const wanted = [...new Set(ids.filter(id => id !== null))]
  const rows = await readTable<T>(event, {
    table, columns: ['id', ...columns], where: [{ column: 'id', op: 'in', value: wanted }], limit: wanted.length
  })
  return new Map(rows.map(r => [r.id, r]))
}

async function readVotes(event: H3Event, personId: string): Promise<LatestVote[]> {
  const rows = await readTable<VoteRow>(event, newestVotes(personId))
  const bills = await byId<Bill>(event, 'bills', ['bill_type', 'number', 'title', 'short_title'], rows.map(r => r.roll_call.bill_id))
  return rows.map(({ position, roll_call: { bill_id, ...rollCall } }) => {
    const bill = bill_id ? bills.get(bill_id) : undefined
    return {
      ...rollCall,
      position,
      bill: bill ? { bill_type: bill.bill_type, number: bill.number, title: bill.short_title ?? bill.title } : null
    }
  })
}

async function readContributions(event: H3Event, personId: string, today: string): Promise<LatestContribution[]> {
  const rows = await readTable<ContributionRow>(event, newestContributions(personId, today))
  const committees = await byId<LatestCommittee & { id: string }>(event, 'committees', COMMITTEE_COLUMNS, rows.map(r => r.donor.committee_id))
  return rows.flatMap(({ donor, ...row }) => {
    const committee = committees.get(donor.committee_id)
    if (!committee) return []
    const { id: _id, ...from } = committee
    return [{ ...row, from: { ...from, slug: donor.slug } }]
  })
}

async function readOutsideSpending(event: H3Event, personId: string, today: string): Promise<LatestOutsideSpending[]> {
  const reads = newestOutsideSpending(personId, today).map(read => readTable<OutsideRow>(event, read))
  return (await Promise.all(reads)).flat()
    .map(({ committee, disseminated_on, ...row }) => ({ ...row, spent_on: row.spent_on ?? disseminated_on, by: committee }))
    .sort((a, b) => (b.spent_on ?? '').localeCompare(a.spent_on ?? '') || b.id - a.id)
    .slice(0, LATEST_ROWS)
}

/** For a read the page can do without: logs why it failed, and answers `instead`. */
const orElse = <T>(what: string, instead: T) => (error: unknown): T => {
  console.error(`Latest officials: could not read ${what}`, error)
  return instead
}

/** One list that failed to load leaves the others standing. */
async function listOf<T>(source: string, rows: Promise<T[]>, asOf: string | null): Promise<LatestList<T>> {
  return { rows: await rows.catch(orElse(source, null)), as_of: asOf }
}

/** The officials for a set of House districts, with each one's newest votes, contributions and outside spending. */
export async function latestForSeats(event: H3Event, seats: MappedSeat[]): Promise<LatestResult> {
  const place = await rpc<SeatLookup>(event, 'lookup_seats', { p_seats: { seats }, p_cycle: CURRENT_CYCLE })
  const [people, sources] = await Promise.all([
    readTable<{ id: string, slug: string }>(event, {
      table: 'people',
      columns: ['id', 'slug'],
      where: [{ column: 'slug', op: 'in', value: place.officials.map(o => o.slug) }],
      limit: Math.max(place.officials.length, 1)
    }),
    readTable<{ source: string, data_as_of: string | null }>(event, {
      table: 'ingest_freshness',
      columns: ['source', 'data_as_of'],
      where: [{ column: 'source', op: 'in', value: Object.values(SOURCES) }],
      limit: Object.keys(SOURCES).length
    }).catch(orElse('data dates', []))
  ])
  const today = isoToday()
  const personIds = new Map(people.map(p => [p.slug, p.id]))
  const asOf = (source: string) => sources.find(s => s.source === source)?.data_as_of ?? null

  const officials = place.officials.map(async (official: PlaceOfficial): Promise<LatestOfficial> => {
    const id = personIds.get(official.slug)
    if (!id) throw createError({ statusCode: 500, statusMessage: 'An official has no record' })
    const [votes, contributions, outside] = await Promise.all([
      listOf(SOURCES.votes, readVotes(event, id), asOf(SOURCES.votes)),
      listOf(SOURCES.contributions, readContributions(event, id, today), asOf(SOURCES.contributions)),
      listOf(SOURCES.outside, readOutsideSpending(event, id, today), asOf(SOURCES.outside))
    ])
    return { ...official, votes, contributions, outside }
  })
  return { districts: place.districts, officials: await Promise.all(officials) }
}
