import { describe, expect, it } from 'vitest'
import {
  billPageUrl, billType, BudgetExhausted, citation, CongressApi, congressNumbers, mapLimit, ordinal,
  parseXml, partyCode, position, sessionsOf, textAt
} from '../../ingest/lib/congress.ts'
import { congressOn } from '../../shared/utils/congress'
import { shortTitle, toBillDetail, toBillRow, toCrsDocument, type ApiBill, type ApiTitle } from '../../ingest/jobs/congress-bills.ts'
import {
  getText, paced, parseSenateMenu, parseSenateVote, senateDate, senateMenuUrl, senateVoteUrl, toHouseRollCall, voteChambers,
  type ApiHouseMemberVotes
} from '../../ingest/jobs/congress-votes.ts'
import {
  BILL_ITEMS, BILL_LIST, fakeCongressFetch, HOUSE_MEMBER_VOTES, SENATE_MENU_119_1, SENATE_MENU_EN_BLOC, SENATE_VOTE_119_1_1,
  SENATE_VOTE_119_1_2, SENATE_VOTE_EN_BLOC, SENATE_VOTE_EN_BLOC_BILLS, SENATE_VOTE_ON_AMENDMENT, SENATE_VOTE_TIE, SUMMARIES
} from './congress.fixtures'
import { cutOffResponse } from './fixtures'

const noSleep = async () => {}

describe('Congress numbering', () => {
  it('finds the sitting Congress', () => {
    expect(congressOn(new Date('2026-12-17T00:00:00Z'))).toBe(119)
    expect(congressOn(new Date('2025-01-03T18:00:00Z'))).toBe(119)
    expect(congressOn(new Date('2027-01-02T00:00:00Z'))).toBe(119)
    expect(congressOn(new Date('2027-01-03T18:00:00Z'))).toBe(120)
  })

  it('reads CONGRESS_NUMBERS on top of the current Congress', () => {
    const now = new Date('2026-12-17T00:00:00Z')
    expect(congressNumbers(undefined, now)).toEqual([119])
    expect(congressNumbers('118, 119,x,12', now)).toEqual([118, 119])
  })

  it('keeps the Congress before the current one, but none from before the site\'s first', () => {
    expect(congressNumbers(undefined, new Date('2027-01-02T07:17:00Z'))).toEqual([119])
    expect(congressNumbers(undefined, new Date('2027-01-03T07:17:00Z'))).toEqual([119, 120])
    expect(congressNumbers(undefined, new Date('2029-01-03T07:17:00Z'))).toEqual([120, 121])
  })

  it('lists sessions that have started', () => {
    expect(sessionsOf(119, new Date('2025-06-01T00:00:00Z'))).toEqual([1])
    expect(sessionsOf(119, new Date('2026-06-01T00:00:00Z'))).toEqual([1, 2])
  })

  it('writes ordinals and Congress.gov URLs', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 111, 112, 119, 122].map(ordinal))
      .toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '111th', '112th', '119th', '122nd'])
    expect(billPageUrl(119, 'hjres', 3)).toBe('https://www.congress.gov/bill/119th-congress/house-joint-resolution/3')
    expect(citation('sconres', 4)).toBe('S.Con.Res. 4')
  })

  it('maps bill types from API and Senate spellings', () => {
    expect(['HR', 'S.', 'H.J.Res.', 'S.Con.Res.', 'hres', 'PN', 'HAMDT', ''].map(billType))
      .toEqual(['hr', 's', 'hjres', 'sconres', 'hres', null, null, null])
  })

  it('maps parties and vote positions', () => {
    expect(['R', 'D', 'I', 'X'].map(partyCode)).toEqual(['REP', 'DEM', 'IND', null])
    expect(['Yea', 'Aye', 'Nay', 'No', 'Present', 'Present, Giving Live Pair', 'Not Voting', 'Guilty', 'Not Guilty', 'Jeffries'].map(position))
      .toEqual(['yea', 'yea', 'nay', 'nay', 'present', 'present', 'not_voting', 'yea', 'nay', null])
  })
})

describe('XML reader', () => {
  it('reads elements, entities, CDATA and attributes and skips the rest', () => {
    const doc = parseXml(`<?xml version="1.0"?><!DOCTYPE x><!-- note --><a id="1" b='x &amp; y'>
      <t>A &amp; B &lt;C&gt; &#65;&#x42; &nope; R&amp;D</t><c><![CDATA[<p>raw & kept</p>]]></c><e/><e></e></a>`)
    const a = doc.children[0]!
    expect(a.attrs).toEqual({ id: '1', b: 'x & y' })
    expect(textAt(a, 't')).toBe('A & B <C> AB &nope; R&D')
    expect(textAt(a, 'c')).toBe('<p>raw & kept</p>')
    expect(textAt(a, 'e')).toBeNull()
    expect(a.children.map(c => c.name)).toEqual(['t', 'c', 'e', 'e'])
  })

  it('rejects mismatched or unclosed tags', () => {
    expect(() => parseXml('<a><b></a>')).toThrow(/does not close/)
    expect(() => parseXml('<a><b>')).toThrow(/not closed/)
    expect(() => parseXml('</a>')).toThrow(/does not close/)
  })
})

describe('Congress.gov client', () => {
  it('sends the key header when set, and JSON format', async () => {
    const fake = fakeCongressFetch({ 'bill/119/hr/2': BILL_ITEMS['bill/119/hr/2'] })
    const api = new CongressApi({ key: 'k', fetch: fake.fetch })
    await api.get('bill/119/hr/2')
    expect(fake.headers[0]!['x-api-key']).toBe('k')
    expect(api.url('bill/119', { sort: 'updateDate desc' })).toBe('https://api.congress.gov/v3/bill/119?sort=updateDate+desc&format=json')
    const unkeyed = fakeCongressFetch({ 'bill/119/hr/2': {} })
    await new CongressApi({ fetch: unkeyed.fetch }).get('bill/119/hr/2')
    expect(unkeyed.headers[0]!['x-api-key']).toBeUndefined()
    expect(api.remaining).toBe(4000)
  })

  it('pages through lists with a small overlap', async () => {
    const items = Array.from({ length: 600 }, (_, i) => ({ id: i, updateDate: new Date(Date.UTC(2025, 0, 1, 0, i)).toISOString() }))
    const fake = fakeCongressFetch({}, { 'bill/119': { key: 'bills', items } })
    const api = new CongressApi({ fetch: fake.fetch })
    const seen: number[] = []
    for await (const page of api.pages<{ id: number }>('bill/119', 'bills')) seen.push(...page.map(i => i.id))
    expect(fake.calls).toEqual(['bill/119?offset=0', 'bill/119?offset=245', 'bill/119?offset=490'])
    expect(new Set(seen).size).toBe(600)
  })

  it('stops at the request budget and at the hourly-limit floor', async () => {
    const fake = fakeCongressFetch({ x: {} })
    const api = new CongressApi({ fetch: fake.fetch, maxRequests: 2 })
    await api.get('x')
    await api.get('x')
    await expect(api.get('x')).rejects.toBeInstanceOf(BudgetExhausted)
    const floored = new CongressApi({ fetch: fake.fetch, floor: 4000 })
    await floored.get('x')
    await expect(floored.get('x')).rejects.toBeInstanceOf(BudgetExhausted)
  })

  it('retries server errors, treats 429 as the end of the budget and explains 403', async () => {
    let n = 0
    const flaky = async () => (++n < 3 ? new Response('', { status: 503 }) : new Response('{"ok":true}', { status: 200 }))
    const api = new CongressApi({ fetch: flaky, sleep: noSleep })
    expect(await api.get('x')).toEqual({ ok: true })
    expect(api.requests).toBe(3)
    await expect(new CongressApi({ fetch: async () => new Response('', { status: 429 }) }).get('x')).rejects.toBeInstanceOf(BudgetExhausted)
    await expect(new CongressApi({ fetch: async () => new Response('', { status: 403 }) }).get('x')).rejects.toThrow(/API_DATA_GOV_KEY/)
    await expect(new CongressApi({ fetch: async () => new Response('', { status: 404 }) }).get('x')).rejects.toThrow(/HTTP 404/)
  })

  it('asks again when the connection closes partway through a response', async () => {
    let n = 0
    const api = new CongressApi({ fetch: async () => (++n < 2 ? cutOffResponse() : new Response('{"ok":true}')), sleep: noSleep })
    expect(await api.get('x')).toEqual({ ok: true })
    expect(api.requests).toBe(2)
  })

  it('maps with a concurrency limit and stops after BudgetExhausted', async () => {
    const { results, exhausted } = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
      if (n === 3) throw new BudgetExhausted()
      return n * 10
    })
    expect(exhausted).toBe(true)
    expect(results.length).toBeLessThan(6)
    expect(results).toContain(10)
  })
})

describe('bills', () => {
  it('turns list items into bill rows', () => {
    expect(toBillRow(BILL_LIST[0]!)).toEqual({
      item: 'bill/119/hr/2',
      session: '119',
      bill_type: 'hr',
      number: 2,
      slug: 'hr-2',
      title: 'Example Act',
      introduced_on: '2025-01-03',
      latest_action: 'Passed/agreed to in House: On passage Passed by the Yeas and Nays: 215 - 210.',
      latest_action_on: '2025-03-01',
      source_url: 'https://www.congress.gov/bill/119th-congress/house-bill/2',
      as_of: '2025-03-02',
      seen_update: '2025-03-02'
    })
    expect(toBillRow({ ...BILL_LIST[0]!, title: undefined })!.title).toBe('H.R. 2')
    expect(toBillRow({ ...BILL_LIST[0]!, type: 'XX' })).toBeNull()
  })

  it('picks the latest whole-bill short title', () => {
    const titles = (BILL_ITEMS['bill/119/hr/2/titles'] as { titles: ApiTitle[] }).titles
    expect(shortTitle(titles)).toBe('Example Act')
    expect(shortTitle(titles.slice(0, 2))).toBeNull()
  })

  it('reads sponsor, text and CBO estimates from the bill item', () => {
    const { bill } = BILL_ITEMS['bill/119/hr/2'] as { bill: ApiBill }
    const detail = toBillDetail(bill, null)!
    expect(detail).toMatchObject({
      sponsor_bioguide: 'S000001',
      text_url: 'https://www.congress.gov/bill/119th-congress/house-bill/2/text',
      short_title: undefined, // titles not read: keep the stored one
      titles_count: 5,
      as_of: '2025-03-02'
    })
    expect(detail.cbo).toEqual([expect.objectContaining({
      kind: 'cbo_estimate',
      url: 'https://www.cbo.gov/publication/60001',
      title: 'H.R. 2, Example Act',
      action: 'As ordered reported by the House Committee on Ways and Means on February 12, 2025',
      published_at: '2025-02-20T15:00:00Z',
      text_html: null
    })])
    const s5 = toBillDetail((BILL_ITEMS['bill/119/s/5'] as { bill: ApiBill }).bill, null)!
    expect(s5).toMatchObject({ text_url: null, short_title: null, cbo: [] })
  })

  it('keeps CRS summaries as published, with their version', () => {
    expect(toCrsDocument(SUMMARIES[0]!)).toEqual({
      session: '119',
      bill_type: 'hr',
      number: 2,
      kind: 'crs_summary',
      version_code: '00',
      action: 'Introduced in House',
      action_on: '2025-01-03',
      title: null,
      published_at: '2025-01-20T16:00:00Z',
      url: 'https://www.congress.gov/bill/119th-congress/house-bill/2/summary/00',
      text_html: '<p><strong>Example Act</strong></p><p>This bill requires examples.</p>',
      as_of: '2025-01-20'
    })
  })
})

describe('House votes', () => {
  it('reads a roll call with member votes, party at the time, and counts', () => {
    const rc = toHouseRollCall((HOUSE_MEMBER_VOTES['house-vote/119/1/10/members'] as { houseRollCallVoteMemberVotes: ApiHouseMemberVotes }).houseRollCallVoteMemberVotes)
    expect(rc).toMatchObject({
      item: 'house-vote/119/1/10',
      chamber: 'lower',
      session: '119-1',
      roll_number: 10,
      voted_on: '2025-03-01',
      question: 'On Passage',
      result: 'Passed',
      bill: { congress: 119, type: 'hr', number: 2 },
      yea: 3,
      nay: 3,
      present: 0,
      not_voting: 0,
      source_url: 'https://clerk.house.gov/evs/2025/roll010.xml',
      as_of: '2025-03-02'
    })
    expect(rc.members[0]).toEqual({ scheme: 'bioguide', id: 'S000001', position: 'yea', party: 'REP' })
  })

  it('does not link amendment votes to the bill', () => {
    const rc = toHouseRollCall((HOUSE_MEMBER_VOTES['house-vote/119/1/11/members'] as { houseRollCallVoteMemberVotes: ApiHouseMemberVotes }).houseRollCallVoteMemberVotes)
    expect(rc.bill).toBeNull()
    expect(rc).toMatchObject({ yea: 4, nay: 1, present: 1, not_voting: 1 })
  })
})

describe('Senate votes', () => {
  it('builds senate.gov URLs', () => {
    expect(senateMenuUrl(119, 1)).toBe('https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_1.xml')
    expect(senateVoteUrl(119, 2, 7)).toBe('https://www.senate.gov/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00007.xml')
  })

  it('reads dates and the vote menu', () => {
    expect(senateDate('February 10, 2025,  05:31 PM')).toBe('2025-02-10')
    expect(senateDate('Sept 3, 2025')).toBe('2025-09-03')
    expect(senateDate('')).toBeNull()
    expect(parseSenateMenu(SENATE_MENU_119_1)).toEqual({
      congress: 119,
      session: 1,
      votes: [{ number: 2, date: '2025-02-11' }, { number: 1, date: '2025-02-10' }]
    })
  })

  it('reads a vote on a bill, with LIS member IDs and official counts', () => {
    const rc = parseSenateVote(SENATE_VOTE_119_1_1, 'https://example.org/v1.xml')
    expect(rc).toMatchObject({
      item: 'senate-vote/119/1/1',
      chamber: 'upper',
      session: '119-1',
      roll_number: 1,
      voted_on: '2025-02-10',
      question: 'On Passage of the Bill (S. 5 as Amended)',
      result: 'Bill Passed',
      bill: { congress: 119, type: 's', number: 5 },
      yea: 3,
      nay: 1,
      present: 0,
      not_voting: 1,
      as_of: '2025-02-10'
    })
    expect(rc.members).toHaveLength(5)
    expect(rc.members[0]).toEqual({ scheme: 'lis', id: 'S275', position: 'yea', party: 'DEM' })
  })

  it('does not link amendment votes to the bill', () => {
    expect(parseSenateVote(SENATE_VOTE_119_1_2, 'https://example.org/v2.xml').bill).toBeNull()
  })

  it('rejects files that are not roll-call votes', () => {
    expect(() => parseSenateVote('<html></html>', 'u')).toThrow(/roll_call_vote/)
  })

  it('keeps the Senate\'s result text when the Vice President breaks a tie', () => {
    const rc = parseSenateVote(SENATE_VOTE_TIE, 'u')
    expect(rc).toMatchObject({
      voted_on: '2025-07-01', result: 'Bill Passed (50-50, Vice President of the United States, voted Yea)',
      bill: { congress: 119, type: 'hr', number: 1 }, yea: 50, nay: 50, present: 0, not_voting: 0, as_of: '2025-07-01'
    })
    // The Vice President is not a member: only senators are recorded.
    expect(rc.members.map(m => m.id)).toEqual(['S275', 'S900'])
    expect(parseSenateVote(SENATE_VOTE_119_1_1, 'u').result).toBe('Bill Passed')
  })

  it('reads en bloc votes, linking no bill when the vote covers several measures', () => {
    const rc = parseSenateVote(SENATE_VOTE_EN_BLOC, 'u')
    expect(rc).toMatchObject({
      item: 'senate-vote/119/2/225', voted_on: '2026-08-07', result: 'Nomination Confirmed', bill: null,
      yea: 51, nay: 47, present: 0, not_voting: 2
    })
    expect(rc.members.map(m => m.position)).toEqual(['nay', 'yea', 'not_voting'])
    expect(SENATE_VOTE_EN_BLOC_BILLS).toContain('<document_number>6')
    expect(parseSenateVote(SENATE_VOTE_EN_BLOC_BILLS, 'u').bill).toBeNull()
  })

  it('does not link a motion on an amendment, whose document is the amendment', () => {
    const rc = parseSenateVote(SENATE_VOTE_ON_AMENDMENT, 'u')
    expect(rc).toMatchObject({ bill: null, result: 'Motion Rejected', voted_on: '2026-06-05', yea: 54, nay: 45, not_voting: 1 })
    expect(rc.members[1]).toEqual({ scheme: 'lis', id: 'S999', position: 'yea', party: 'IND' })
  })

  it('reads menus with en bloc entries, and early-January votes as the next year', () => {
    expect(parseSenateMenu(SENATE_MENU_EN_BLOC).votes).toEqual([{ number: 225, date: '2026-08-07' }, { number: 158, date: '2026-06-05' }])
    const late = SENATE_MENU_119_1.replace('11-Feb', '02-Jan').replace('10-Feb', '31-Dec')
    expect(parseSenateMenu(late).votes).toEqual([{ number: 2, date: '2026-01-02' }, { number: 1, date: '2025-12-31' }])
  })

  it('spaces its requests to the Senate', async () => {
    const intervalMs = 60_000
    const sleeps: number[] = []
    const get = paced(async url => url, intervalMs, async (ms) => {
      sleeps.push(ms)
    })
    await expect(get('a')).resolves.toBe('a')
    expect(sleeps).toEqual([])
    await get('b')
    expect(sleeps).toHaveLength(1)
    expect(sleeps[0]).toBeGreaterThan(intervalMs - 5000)
  })

  it('fetches Senate files with retries, waiting out 429', async () => {
    const sleeps: number[] = []
    const statuses = [429, 503, 200]
    const fetchStub = (async () => new Response('<x/>', { status: statuses.shift()!, headers: { 'retry-after': '5' } })) as unknown as typeof fetch
    const record = async (ms: number) => {
      sleeps.push(ms)
    }
    await expect(getText('https://www.senate.gov/x.xml', 4, fetchStub, record)).resolves.toBe('<x/>')
    expect(sleeps).toEqual([5000, 4000])
    const notFound = (async () => new Response('', { status: 404 })) as unknown as typeof fetch
    await expect(getText('u', 4, notFound, noSleep)).resolves.toBeNull()
    let calls = 0
    const forbidden = (async () => {
      calls++
      return new Response('', { status: 403 })
    }) as unknown as typeof fetch
    await expect(getText('u', 4, forbidden, noSleep)).rejects.toThrow(/HTTP 403/)
    expect(calls).toBe(1)
  })

  it('reads CONGRESS_VOTE_CHAMBERS', () => {
    expect([...voteChambers(undefined)]).toEqual(['house', 'senate'])
    expect([...voteChambers('House')]).toEqual(['house'])
  })
})
