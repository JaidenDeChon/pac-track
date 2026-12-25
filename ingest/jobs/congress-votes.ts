import { errorText, inTransaction, json, type Db, type JobResult } from '../lib/db.ts'
import { refusedBy } from '../lib/fetch.ts'
import { recordSkip, warn } from '../lib/report.ts'
import { selected } from '../lib/selection.ts'
import {
  billType, BudgetExhausted, child, childrenNamed, CongressApi, congressNumbers, dateOf, mapLimit, parseXml,
  partyCode, position, sessionsOf, textAt, type BillType, type Position
} from '../lib/congress.ts'
import { billItem, ensureBills, markLoaded, markSeen, pendingItems } from './congress-bills.ts'

// Roll-call votes and "votes with party".
//
// House: Congress.gov API v3 house-vote endpoints. The list (all votes of a
// Congress, 250 per request) is read every run; a vote's members are fetched
// (one request) when it is new or its update date changed.
// Senate: www.senate.gov XML. The session's vote menu lists vote numbers; each
// vote not loaded yet is fetched, and votes from the last SENATE_RECHECK_DAYS
// days are fetched again, since the Senate keeps editing a vote file after the
// vote (its modify_date moves, sometimes days later). www.senate.gov
// answers HTTP 403 partway through a long read: after about 300 files without a
// pause, and after about 650 and about 130 a second apart (2026-12-24 and 25).
// So files are read SENATE_INTERVAL_MS apart, votes never loaded come before
// those fetched again, and when a file cannot be read the job stops asking,
// keeps what it has, and leaves the rest to the next run.
// A vote is marked loaded only when its bill (if any) and every member resolve
// to rows here; otherwise it is retried next run.
//
// Each batch of votes is saved as soon as it is read, so a run that stops or
// fails keeps what it has and the next one goes on from there. A problem with
// one chamber's source does not stop the other's.

const CONCURRENCY = Number(process.env.CONGRESS_CONCURRENCY) || 4
const SENATE = 'https://www.senate.gov/legislative/LIS'
/** Days after a Senate vote during which its file is fetched again each run. */
export const SENATE_RECHECK_DAYS = 7
/** Least time between two requests to www.senate.gov, ms. At 5 s, 250 votes take about 21 minutes. */
const SENATE_INTERVAL_MS = 5000
/** Votes read before each write. */
const SENATE_BATCH = 50
const HOUSE_BATCH = 50
/** House votes that may fail to load in one run before the job stops asking for more. */
const MAX_HOUSE_FAILURES = 25

/** Wraps the writes of one batch, e.g. in a transaction of its own. */
type Write = <T>(work: () => Promise<T>) => Promise<T>
const plainWrite: Write = work => work()

export interface RollCallRecord {
  item: string
  chamber: 'lower' | 'upper'
  session: string
  roll_number: number
  voted_on: string
  question: string | null
  result: string | null
  /** The measure voted on, when the vote is on a bill or resolution itself (not on an amendment). */
  bill: { congress: number, type: BillType, number: number } | null
  yea: number
  nay: number
  present: number
  not_voting: number
  source_url: string
  as_of: string
  /** Source update date; the vote is loaded once this is stored. */
  seen_update: string
  members: MemberVote[]
}

export interface MemberVote {
  scheme: 'bioguide' | 'lis'
  id: string
  position: Position
  party: string | null
}

function tally(members: MemberVote[]) {
  const n = (p: Position) => members.filter(m => m.position === p).length
  return { yea: n('yea'), nay: n('nay'), present: n('present'), not_voting: n('not_voting') }
}

function membersFrom<T>(items: T[], scheme: MemberVote['scheme'], read: (m: T) => { id?: string | null, cast?: string | null, party?: string | null }): MemberVote[] {
  const out: MemberVote[] = []
  for (const item of items) {
    const m = read(item)
    const pos = position(m.cast)
    if (m.id && pos) out.push({ scheme, id: m.id, position: pos, party: partyCode(m.party) })
  }
  return out
}

// House ---------------------------------------------------------------------------

export interface ApiHouseVote {
  congress: number
  sessionNumber: number
  rollCallNumber: number
  startDate: string
  updateDate: string
  legislationType?: string
  legislationNumber?: string
  amendmentType?: string
  result?: string
  voteQuestion?: string
  sourceDataURL?: string
}

export interface ApiHouseMemberVotes extends ApiHouseVote {
  // The docs name the field bioguideId; responses send bioguideID.
  results: { bioguideID?: string, bioguideId?: string, voteCast?: string, voteParty?: string }[]
}

export const houseItem = (v: Pick<ApiHouseVote, 'congress' | 'sessionNumber' | 'rollCallNumber'>) =>
  `house-vote/${v.congress}/${v.sessionNumber}/${v.rollCallNumber}`

export function toHouseRollCall(v: ApiHouseMemberVotes): RollCallRecord {
  const members = membersFrom(v.results ?? [], 'bioguide', m => ({ id: m.bioguideID ?? m.bioguideId, cast: m.voteCast, party: m.voteParty }))
  const type = v.amendmentType ? null : billType(v.legislationType)
  const number = Number(v.legislationNumber)
  return {
    item: houseItem(v),
    chamber: 'lower',
    session: `${v.congress}-${v.sessionNumber}`,
    roll_number: v.rollCallNumber,
    voted_on: dateOf(v.startDate),
    question: v.voteQuestion?.trim() || null,
    result: v.result?.trim() || null,
    bill: type && Number.isInteger(number) && number > 0 ? { congress: v.congress, type, number } : null,
    ...tally(members),
    source_url: v.sourceDataURL || `https://api.congress.gov/v3/${houseItem(v)}`,
    as_of: dateOf(v.updateDate),
    seen_update: v.updateDate,
    members
  }
}

/**
 * Reads the House vote list for each Congress and loads new or changed votes
 * within the budget. A vote that cannot be read is left for the next run; past
 * MAX_HOUSE_FAILURES of them it throws.
 */
export async function syncHouseVotes(db: Db, api: CongressApi, congresses: number[], people: PeopleIndex, write = plainWrite): Promise<{ written: number, pending: number }> {
  let written = 0
  let failed = 0
  let cutShort = false
  try {
    for (const c of congresses) {
      for await (const page of api.pages<ApiHouseVote>(`house-vote/${c}`, 'houseRollCallVotes')) {
        await markSeen(db, page.map(v => ({ item: houseItem(v), seen_update: v.updateDate })))
      }
    }
    const pending = await pendingItems(db, congresses.map(c => `house-vote/${c}/`))
    for (let start = 0; start < pending.length && !api.exhausted; start += HOUSE_BATCH) {
      const { results, exhausted } = await mapLimit(pending.slice(start, start + HOUSE_BATCH), CONCURRENCY, async (p) => {
        try {
          const body = await api.get<{ houseRollCallVoteMemberVotes: ApiHouseMemberVotes }>(`${p.item}/members`)
          return toHouseRollCall(body.houseRollCallVoteMemberVotes)
        } catch (error) {
          if (error instanceof BudgetExhausted) throw error
          failed++
          console.warn(`congress-votes: ${p.item}: ${error instanceof Error ? error.message : error}`)
          return null
        }
      })
      const records = results.filter(r => r !== null)
      await ensureRollCallBills(db, api, records, people)
      written += await write(() => writeRollCalls(db, records, people))
      if (failed > MAX_HOUSE_FAILURES) throw new Error(`congress-votes: more than ${MAX_HOUSE_FAILURES} House votes could not be read`)
      if (exhausted) {
        cutShort = true
        break
      }
    }
  } catch (error) {
    if (!(error instanceof BudgetExhausted)) throw error
    cutShort = true
    console.warn(`congress-votes: ${error.message}; the rest waits for the next run`)
  }
  const pending = (await pendingItems(db, congresses.map(c => `house-vote/${c}/`))).length
  // Work left for the next run is normal; a run that got nowhere is not.
  if (failed && written) warn('congress-votes', `${failed} House votes could not be read; they are left for the next run`)
  else if (failed) recordSkip('congress-votes', `${failed} House votes could not be read, and none loaded`)
  if (!written && (cutShort || (api.exhausted && pending > 0))) recordSkip('congress-votes', 'the Congress.gov request budget or hourly limit ran out before any House vote loaded')
  return { written, pending }
}

// Senate ----------------------------------------------------------------------------

export const senateMenuUrl = (congress: number, session: number) =>
  `${SENATE}/roll_call_lists/vote_menu_${congress}_${session}.xml`

export const senateVoteUrl = (congress: number, session: number, vote: number) =>
  `${SENATE}/roll_call_votes/vote${congress}${session}/vote_${congress}_${session}_${String(vote).padStart(5, '0')}.xml`

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** 'January 9, 2025,  12:09 PM' -> '2025-01-09'. */
export function senateDate(text: string | null): string | null {
  const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(text?.trim() ?? '')
  if (!m) return null
  const month = MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase())
  if (month < 0) return null
  return `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[2]!.padStart(2, '0')}`
}

/**
 * Vote numbers and dates from a session's vote menu ('18-Dec' plus the menu's
 * year). A session runs to noon on January 3 of the next year at the latest,
 * so a vote dated January 1 or 2 belongs to the year after congress_year.
 * En bloc votes list their matters inside <en_bloc>; only the vote number and
 * date are read here, so they need nothing else.
 */
export function parseSenateMenu(xml: string): { congress: number, session: number, votes: { number: number, date: string | null }[] } {
  const root = child(parseXml(xml), 'vote_summary')
  if (!root) throw new Error('Senate vote menu: no <vote_summary>')
  const year = Number(textAt(root, 'congress_year'))
  const votes = childrenNamed(child(root, 'votes'), 'vote').map((v) => {
    const [day, mon] = (textAt(v, 'vote_date') ?? '').split('-')
    const month = MONTHS.indexOf((mon ?? '').slice(0, 3).toLowerCase())
    const y = month === 0 && Number(day) < 3 ? year + 1 : year
    const date = year && day && month >= 0 ? `${y}-${String(month + 1).padStart(2, '0')}-${day.padStart(2, '0')}` : null
    return { number: Number(textAt(v, 'vote_number')), date }
  }).filter(v => Number.isInteger(v.number) && v.number > 0)
  return { congress: Number(textAt(root, 'congress')), session: Number(textAt(root, 'session')), votes }
}

/** One Senate roll-call vote file. */
export function parseSenateVote(xml: string, sourceUrl: string): RollCallRecord {
  const root = child(parseXml(xml), 'roll_call_vote')
  if (!root) throw new Error(`${sourceUrl}: no <roll_call_vote>`)
  const congress = Number(textAt(root, 'congress'))
  const session = Number(textAt(root, 'session'))
  const number = Number(textAt(root, 'vote_number'))
  const votedOn = senateDate(textAt(root, 'vote_date'))
  if (!congress || !session || !number || !votedOn) throw new Error(`${sourceUrl}: missing congress, session, vote number or date`)
  const members = membersFrom(childrenNamed(child(root, 'members'), 'member'), 'lis', m => ({
    id: textAt(m, 'lis_member_id'), cast: textAt(m, 'vote_cast'), party: textAt(m, 'party')
  }))

  // Linked to a bill only when the vote is on the measure itself, not on an
  // amendment to it, and on one measure: an en bloc vote (e.g. nominations
  // under S. Res. 817) repeats <document> and <amendment> once per matter.
  const documents = childrenNamed(root, 'document')
  const onAmendment = childrenNamed(root, 'amendment').some(a => Boolean(textAt(a, 'amendment_number')))
  const docType = documents.length === 1 ? billType(textAt(documents[0], 'document_type')) : null
  const docNumber = Number(textAt(documents[0], 'document_number'))
  const docCongress = Number(textAt(documents[0], 'document_congress')) || congress
  const bill = docType && !onAmendment && Number.isInteger(docNumber) && docNumber > 0
    ? { congress: docCongress, type: docType, number: docNumber }
    : null

  // The Vice President is not a member and is not in the counts. When they
  // break a tie, keep the Senate's own result text, which names the tie-breaker
  // ('Bill Passed (50-50, Vice President of the United States, voted Yea)').
  const tieBrokenBy = textAt(root, 'tie_breaker', 'by_whom')
  const result = (tieBrokenBy && textAt(root, 'vote_result_text'))
    || textAt(root, 'vote_result') || textAt(root, 'vote_result_text')

  const counted = tally(members)
  const count = (name: string, fallback: number) => {
    const t = textAt(root, 'count', name)
    return t !== null && Number.isFinite(Number(t)) ? Number(t) : fallback
  }
  const modified = senateDate(textAt(root, 'modify_date'))
  return {
    item: `senate-vote/${congress}/${session}/${number}`,
    chamber: 'upper',
    session: `${congress}-${session}`,
    roll_number: number,
    voted_on: votedOn,
    question: textAt(root, 'vote_question_text') ?? textAt(root, 'question'),
    result,
    bill,
    yea: count('yeas', counted.yea),
    nay: count('nays', counted.nay),
    present: count('present', counted.present),
    not_voting: count('absent', counted.not_voting),
    source_url: sourceUrl,
    as_of: modified ?? votedOn,
    seen_update: votedOn,
    members
  }
}

export type GetText = (url: string) => Promise<string | null>

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/**
 * GET text with retries. Null on 404 (a session with no votes yet). Retries
 * network errors and 5xx with backoff, and waits out 429 (Retry-After in
 * seconds, else 60s); other statuses fail at once.
 */
export async function getText(url: string, tries = 4, doFetch: typeof fetch = fetch, sleep = wait): Promise<string | null> {
  let lastError: unknown
  for (let attempt = 1; attempt <= tries; attempt++) {
    let delay = 2 ** attempt * 1000
    try {
      const res = await doFetch(url, { headers: { 'user-agent': 'pac-track-ingest' } })
      if (res.status === 404) return null
      if (res.ok) return await res.text()
      lastError = new Error(`GET ${url}: HTTP ${res.status}${refusedBy(res)}`)
      if (res.status === 429) {
        const seconds = Number(res.headers.get('retry-after'))
        delay = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 60_000
      } else if (res.status < 500) {
        break
      }
    } catch (error) {
      lastError = error
    }
    if (attempt < tries) await sleep(delay)
  }
  throw lastError
}

/** `get` with its requests started at least `intervalMs` apart. */
export function paced(get: GetText, intervalMs: number, sleep = wait): GetText {
  let next = 0
  return async (url) => {
    const start = Math.max(Date.now(), next)
    next = start + intervalMs
    const gap = start - Date.now()
    if (gap > 0) await sleep(gap)
    return get(url)
  }
}

/**
 * Reads each session's vote menu and loads votes not loaded yet, plus votes
 * from the last SENATE_RECHECK_DAYS days (marked as seen now, so they are
 * pending again, after those never loaded). When a file cannot be read it stops there and keeps the votes
 * read so far: a warning, or a skip when there are none.
 */
export async function syncSenateVotes(db: Db, get: GetText, api: CongressApi, congresses: number[], people: PeopleIndex, now = new Date(), write = plainWrite): Promise<{ written: number, pending: number }> {
  let written = 0
  let failure: unknown
  /** Reads a file, or records why it could not be read. */
  const read = async (url: string): Promise<string | null> => {
    try {
      return await get(url)
    } catch (error) {
      failure = error
      return null
    }
  }
  const recheckFrom = new Date(now.getTime() - SENATE_RECHECK_DAYS * 86_400_000).toISOString().slice(0, 10)
  for (const c of congresses) {
    for (const s of sessionsOf(c, now)) {
      if (failure) break
      const menu = await read(senateMenuUrl(c, s))
      if (!menu) continue
      const { votes } = parseSenateMenu(menu)
      await markSeen(db, votes.map(v => ({
        item: `senate-vote/${c}/${s}/${v.number}`,
        seen_update: !v.date || v.date >= recheckFrom ? now.toISOString() : v.date
      })))
    }
    const pending = (await pendingItems(db, [`senate-vote/${c}/`])).sort((a, b) => Number(a.loaded) - Number(b.loaded))
    for (let start = 0; start < pending.length && !failure; start += SENATE_BATCH) {
      const records: RollCallRecord[] = []
      for (const p of pending.slice(start, start + SENATE_BATCH)) {
        const [, , session, number] = p.item.split('/')
        const url = senateVoteUrl(c, Number(session), Number(number))
        const xml = await read(url)
        if (failure) break
        if (xml) records.push(parseSenateVote(xml, url))
      }
      await ensureRollCallBills(db, api, records, people)
      written += await write(() => writeRollCalls(db, records, people))
    }
  }
  const pending = (await pendingItems(db, congresses.map(c => `senate-vote/${c}/`))).length
  if (failure) {
    const reason = `could not read every Senate vote (${failure instanceof Error ? failure.message : String(failure)})`
    // A backlog the next run continues is normal; a run that got nowhere is not.
    if (written) warn('congress-votes', `${reason}; ${pending} are left for the next run`)
    else recordSkip('congress-votes', `${reason}, and none loaded`)
  }
  return { written, pending }
}

// Database ---------------------------------------------------------------------------

export interface PeopleIndex {
  person: (scheme: MemberVote['scheme'], id: string) => string | undefined
  bill: (congress: number, type: BillType, number: number) => string | undefined
  /** Re-reads bill IDs, after bills were added. */
  refreshBills: () => Promise<void>
}

export async function loadIndex(db: Db, congresses: number[]): Promise<PeopleIndex> {
  const ids = new Map((await db.query<{ k: string, person_id: string }>(
    `select scheme || ':' || value as k, person_id from public.person_ids where scheme in ('bioguide', 'lis')`)).rows.map(r => [r.k, r.person_id]))
  const bills = new Map<string, string>()
  const refreshBills = async () => {
    const { rows } = await db.query<{ k: string, id: string }>(
      `select session || '/' || bill_type || '/' || number as k, id from public.bills where jurisdiction = 'us' and session = any($1::text[])`,
      [congresses.map(String)])
    for (const r of rows) bills.set(r.k, r.id)
  }
  await refreshBills()
  return {
    person: (scheme, id) => ids.get(`${scheme}:${id}`),
    bill: (congress, type, number) => bills.get(`${congress}/${type}/${number}`),
    refreshBills
  }
}

/** Loads bills that roll calls refer to but no bill list has delivered yet. */
export async function ensureRollCallBills(db: Db, api: CongressApi, records: RollCallRecord[], index: PeopleIndex): Promise<void> {
  const missing = records.flatMap(r => (r.bill && !index.bill(r.bill.congress, r.bill.type, r.bill.number)
    ? [billItem(r.bill.congress, r.bill.type, r.bill.number)]
    : []))
  if (!missing.length || api.exhausted) return
  try {
    await ensureBills(db, api, missing)
  } catch (error) {
    if (!(error instanceof BudgetExhausted)) throw error
  }
  await index.refreshBills()
}

/** Writes roll calls and their votes (replacing earlier votes on each). Returns rows written. */
export async function writeRollCalls(db: Db, records: RollCallRecord[], index: PeopleIndex): Promise<number> {
  if (!records.length) return 0
  const rollCalls = records.map(r => ({ ...r, members: undefined, bill: undefined, bill_id: r.bill ? index.bill(r.bill.congress, r.bill.type, r.bill.number) ?? null : null }))
  const { rows: ids } = await db.query<{ id: string, chamber: string, session: string, roll_number: number }>(`
    insert into public.roll_calls (jurisdiction, chamber, session, roll_number, voted_on, question, result, bill_id,
      yea, nay, present, not_voting, source_url, as_of)
    select 'us', chamber, session, roll_number, voted_on, question, result, bill_id, yea, nay, present, not_voting, source_url, as_of
    from json_to_recordset($1::json) as x(chamber text, session text, roll_number int, voted_on date, question text,
      result text, bill_id uuid, yea int, nay int, present int, not_voting int, source_url text, as_of date)
    on conflict (jurisdiction, chamber, session, roll_number) do update set
      voted_on = excluded.voted_on, question = excluded.question, result = excluded.result, bill_id = excluded.bill_id,
      yea = excluded.yea, nay = excluded.nay, present = excluded.present, not_voting = excluded.not_voting,
      source_url = excluded.source_url, as_of = excluded.as_of
    returning id, chamber, session, roll_number`,
  [json(rollCalls)])
  const idOf = new Map(ids.map(r => [`${r.chamber}/${r.session}/${r.roll_number}`, r.id]))

  const votes = new Map<string, { roll_call_id: string, person_id: string, position: Position, party: string | null }>()
  const loaded: { item: string, loaded_update: string }[] = []
  const unresolved: string[] = []
  for (const r of records) {
    const rollCallId = idOf.get(`${r.chamber}/${r.session}/${r.roll_number}`)!
    let complete = !r.bill || Boolean(index.bill(r.bill.congress, r.bill.type, r.bill.number))
    if (!complete) unresolved.push(`${r.item}: bill ${r.bill!.type}-${r.bill!.number}`)
    for (const m of r.members) {
      const personId = index.person(m.scheme, m.id)
      if (!personId) {
        complete = false
        unresolved.push(`${r.item}: ${m.scheme} ${m.id}`)
        continue
      }
      votes.set(`${rollCallId}/${personId}`, { roll_call_id: rollCallId, person_id: personId, position: m.position, party: m.party })
    }
    if (complete) loaded.push({ item: r.item, loaded_update: r.seen_update })
  }
  if (unresolved.length) {
    console.warn(`congress-votes: ${unresolved.length} unresolved (retried next run): ${unresolved.slice(0, 10).join('; ')}`)
  }

  await db.query(`delete from public.votes where roll_call_id = any($1::uuid[])`, [ids.map(r => r.id)])
  await db.query(`
    insert into public.votes (roll_call_id, person_id, position, party)
    select roll_call_id, person_id, position, party
    from json_to_recordset($1::json) as x(roll_call_id uuid, person_id uuid, position text, party text)`,
  [json([...votes.values()])])
  await markSeen(db, records)
  await markLoaded(db, loaded)
  return ids.length + votes.size
}

/**
 * Votes with party, per person and chamber, over every loaded roll call.
 *
 * - Only yea and nay count. Present and not voting are left out of both numbers.
 * - A party's majority on a roll call is the side (yea or nay) most of its
 *   members took, by the party recorded on each vote. When the party splits
 *   evenly, or fewer than two of its members voted yea or nay, the roll call
 *   is left out for that party's members.
 * - Members recorded as independent (IND) are compared with the party they
 *   caucus with on the vote date (terms.caucus), and the row is marked
 *   by_caucus. Independents with no caucus get no row.
 */
export async function computeVoteStats(db: Db): Promise<number> {
  await db.query(`delete from public.person_vote_stats where jurisdiction = 'us'`)
  const { rowCount } = await db.query(`
    with cast_votes as (
      select v.roll_call_id, v.person_id, v.party, v.position, rc.chamber, rc.voted_on
      from public.votes v join public.roll_calls rc on rc.id = v.roll_call_id
      where rc.jurisdiction = 'us' and v.position in ('yea', 'nay') and v.party is not null
    ),
    party_lines as (
      select roll_call_id, party,
        case
          when count(*) filter (where position = 'yea') > count(*) filter (where position = 'nay') then 'yea'
          when count(*) filter (where position = 'nay') > count(*) filter (where position = 'yea') then 'nay'
        end as majority
      from cast_votes
      where party <> 'IND'
      group by roll_call_id, party
      having count(*) >= 2
    ),
    compared as (
      select c.*, coalesce(nullif(c.party, 'IND'), (
        select t.caucus from public.terms t
        where t.person_id = c.person_id and t.jurisdiction = 'us' and t.chamber = c.chamber
          and t.start_date <= c.voted_on and (t.end_date is null or t.end_date >= c.voted_on)
        order by t.start_date desc limit 1)) as compared_party
      from cast_votes c
    ),
    data_dates as (
      select chamber, max(as_of) as as_of from public.roll_calls where jurisdiction = 'us' group by chamber
    )
    insert into public.person_vote_stats (person_id, jurisdiction, chamber, votes_cast, votes_with_party,
      first_vote_on, last_vote_on, as_of, compared_party, by_caucus)
    select c.person_id, 'us', c.chamber, count(*), count(*) filter (where c.position = p.majority),
      min(c.voted_on), max(c.voted_on), d.as_of,
      -- Latest party compared with, and whether any vote used an independent's caucus.
      (array_agg(c.compared_party order by c.voted_on desc))[1], bool_or(c.party = 'IND')
    from compared c
    join party_lines p on p.roll_call_id = c.roll_call_id and p.party = c.compared_party and p.majority is not null
    join data_dates d on d.chamber = c.chamber
    group by c.person_id, c.chamber, d.as_of`)
  return rowCount ?? 0
}

/** Chambers to load: CONGRESS_VOTE_CHAMBERS (comma-separated 'house', 'senate'), default both. */
export function voteChambers(env = process.env.CONGRESS_VOTE_CHAMBERS): Set<'house' | 'senate'> {
  const value = env || 'house,senate'
  const list = value.split(',').map(s => s.trim().toLowerCase())
  return new Set(selected('CONGRESS_VOTE_CHAMBERS', value, list.filter((s): s is 'house' | 'senate' => s === 'house' || s === 'senate')))
}

/**
 * Loads both chambers, then recomputes votes with party. When one chamber's
 * load throws, the other still loads and the stats cover what was saved; the
 * error is thrown at the end, so the job still fails.
 */
export async function syncVotes(db: Db, opts: {
  api: CongressApi
  getText: GetText
  congresses: number[]
  chambers?: Set<'house' | 'senate'>
  now?: Date
  write?: Write
}): Promise<JobResult> {
  const { write = plainWrite } = opts
  const chambers = opts.chambers ?? new Set(['house', 'senate'])
  const index = await loadIndex(db, opts.congresses)
  let rows = 0
  const errors: unknown[] = []
  const attempt = async (work: () => Promise<void>) => {
    try {
      await work()
    } catch (error) {
      errors.push(error)
    }
  }
  if (chambers.has('house')) {
    await attempt(async () => {
      const house = await syncHouseVotes(db, opts.api, opts.congresses, index, write)
      rows += house.written
      console.log(`congress-votes: House: ${opts.api.requests} API requests, ${house.pending} votes pending`)
    })
  }
  if (chambers.has('senate')) {
    await attempt(async () => {
      const senate = await syncSenateVotes(db, opts.getText, opts.api, opts.congresses, index, opts.now, write)
      rows += senate.written
      console.log(`congress-votes: Senate: ${senate.pending} votes pending`)
    })
  }
  await attempt(async () => {
    rows += await write(() => computeVoteStats(db))
  })
  if (errors.length > 1) throw new AggregateError(errors, errors.map(errorText).join('; '))
  if (errors.length) throw errors[0]
  const { rows: [latest] } = await db.query<{ as_of: string | null }>(
    `select max(as_of)::text as as_of from public.roll_calls where jurisdiction = 'us'`)
  return { rows, asOf: latest?.as_of ?? null }
}

/** Run order: see ingest/run.ts. After congress-bills (roll calls link to bills). */
export const order = 51

/** Reads and stores both chambers' votes, each batch in a transaction of its own. */
export async function prepare(db: Db): Promise<JobResult> {
  return syncVotes(db, {
    api: CongressApi.fromEnv(),
    getText: paced(getText, SENATE_INTERVAL_MS),
    congresses: congressNumbers(),
    chambers: voteChambers(),
    write: work => inTransaction(db, work)
  })
}

/** Nothing is left to write: prepare stored every batch. */
export async function load(_db: Db, stored: JobResult): Promise<JobResult> {
  return stored
}
