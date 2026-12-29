import { describe, expect, it } from 'vitest'
import { byFiling, contributionItem, outsideItem, voteItem } from '../server/utils/feedItems'
import { feedXml } from '../server/utils/rss'
import { escapeMarkup } from '../shared/utils/markup'

const SITE = 'https://pac-track.com'
const pac = { slug: 'widget-pac', name: 'WIDGET & SONS PAC', jurisdiction: 'us' }
const person = { slug: 'ray-rep', full_name: 'Ray Rep' }
const other = { slug: 'sam-senator', full_name: 'Sam Senator' }
const payment = (over = {}) => ({ from: pac, to: person, amount: 5000, on: '2026-11-03' as string | null, filingId: '2032630', asOf: '2026-12-20', cycle: 2026, ...over })
const spending = (over = {}) => ({ ...payment(), stance: 'opposes' as const, ...over })
const row = (id: number, filing_id: string) => ({ id, cycle: 2026, amount: 1, filing_id, as_of: '2026-12-20' })

describe('money in a feed', () => {
  it('names one payment in the title, with its data date and filing under it', () => {
    const item = contributionItem(SITE, 'recipient', [payment()])
    expect(item.title).toBe('Widget & Sons PAC contributed $5,000 to Ray Rep')
    expect(item.html).toContain('<li>$5,000, Nov 3, 2026</li>')
    expect(item.html).toContain('As of Dec 20, 2026 · FEC filing 2032630')
    expect(item.link).toBe('https://pac-track.com/officials/ray-rep?cycle=2026')
    expect(item.isPublishedThen).toBeUndefined()
  })

  it('says when money came back, and never shows a small amount as $0', () => {
    expect(contributionItem(SITE, 'recipient', [payment({ amount: -500 })]).title).toBe('Widget & Sons PAC got a refund of $500 from Ray Rep')
    expect(outsideItem(SITE, 'recipient', [spending({ amount: 0.18 })]).title).toBe('Widget & Sons PAC spent under $1 opposing Ray Rep')
  })

  it('lists the payments of one filing apart, with no total', () => {
    const item = contributionItem(SITE, 'payer', [payment({ amount: 1000 }), payment({ to: other, amount: 2500, on: null })])
    expect(item.title).toBe('Widget & Sons PAC: 2 contributions to 2 candidates')
    expect(item.html).toContain('<li>$2,500 to <a href="https://pac-track.com/officials/sam-senator">Sam Senator</a>, date unavailable</li><li>$1,000 to')
    expect(item.html).not.toContain('3,500')
    expect(item.happenedOn).toBe('2026-11-03')
  })

  it('counts refunds apart from contributions', () => {
    const item = contributionItem(SITE, 'recipient', [payment(), payment({ amount: -1000 })])
    expect(item.title).toBe('Widget & Sons PAC: 1 contribution and 1 refund, Ray Rep')
    expect(item.html).toContain('<li>$1,000 refunded, Nov 3, 2026</li>')
  })

  it('names the candidate when a filing has several payments about just one', () => {
    expect(outsideItem(SITE, 'payer', [spending(), spending()]).title).toBe('Widget & Sons PAC: 2 payments of outside spending on Ray Rep')
    expect(outsideItem(SITE, 'payer', [spending(), spending({ to: other })]).title).toBe('Widget & Sons PAC: 2 payments of outside spending on 2 candidates')
  })

  it('writes out the largest payments of a long filing and counts the rest', () => {
    const item = contributionItem(SITE, 'payer', Array.from({ length: 291 }, (_, i) => payment({ amount: i + 1 })))
    expect(item.html.match(/<li>/g)).toHaveLength(20)
    expect(item.html).toContain('$291 to')
    expect(item.html).toContain('The filing has 271 more.')
  })

  it('keeps an entry\'s id for the same filing, and gives each kind of money its own', () => {
    expect(contributionItem(SITE, 'recipient', [payment()]).id).toBe('contributions:2032630:widget-pac:ray-rep')
    expect(contributionItem(SITE, 'recipient', [payment({ asOf: '2026-12-27', amount: 1 })]).id).toBe('contributions:2032630:widget-pac:ray-rep')
    expect(outsideItem(SITE, 'payer', [spending()]).id).toBe('outside-spending:2032630:widget-pac')
  })

  it('leaves out a filing that the read may have cut short', () => {
    const rows = [row(3, '2000003'), row(2, '2000002'), row(1, '2000002')]
    const ids = (limit: number) => byFiling(rows, () => 'pac', limit).map(filing => filing.map(r => r.id))
    expect(ids(1000)).toEqual([[3], [2, 1]])
    expect(ids(3)).toEqual([[3]])
  })
})

describe('votes in a feed', () => {
  const rollCall = {
    chamber: 'lower' as const, session: '119-2', roll_number: 383, voted_on: '2026-12-10', question: 'On Passage', result: 'Passed',
    yea: 218, nay: 214, source_url: 'https://clerk.house.gov/Votes/2026383', as_of: '2026-12-28', bill_id: 'b'
  }
  const bill = { id: 'b', bill_type: 'hr', number: 2, title: 'A bill with a long title', short_title: 'Short Act' }

  it('names the position and the bill, and dates the entry by the vote', () => {
    const item = voteItem(SITE, person, { position: 'nay', roll_call: rollCall }, bill)
    expect(item.title).toBe('Ray Rep voted Nay: H.R. 2 · Short Act')
    expect(item.html).toContain('On Passage · Passed · 218–214')
    expect(item.html).toContain('As of Dec 28, 2026 · House roll call 2026-383')
    expect(item).toMatchObject({ happenedOn: '2026-12-10', isPublishedThen: true, link: rollCall.source_url })
  })

  it('says a missed vote was missed, and what is not on file', () => {
    const item = voteItem(SITE, person, { position: 'not_voting', roll_call: { ...rollCall, result: null, yea: null } }, undefined)
    expect(item.title).toBe('Ray Rep did not vote: On Passage')
    expect(item.html).toContain('On Passage · Result unavailable · Count unavailable')
  })

  it('shortens a question that lists a hundred nominations, in the title only', () => {
    const question = `On the Nomination ${'PN1479-14 and '.repeat(100)}PN1`
    const item = voteItem(SITE, person, { position: 'nay', roll_call: { ...rollCall, question } }, undefined)
    expect(item.title.length).toBeLessThan(180)
    expect(item.title).toMatch(/…$/)
    expect(item.html).toContain(question)
  })
})

describe('feedXml', () => {
  const xml = feedXml({
    title: 'Ray Rep', description: 'A & B', link: `${SITE}/officials/ray-rep`, self: `${SITE}/officials/ray-rep/feed.xml`,
    items: [
      { id: 'vote:1', title: 'Vote <1>', link: `${SITE}/x?a=1&b=2`, html: '<p>Yea &amp; nay</p>', happenedOn: '2026-12-10', isPublishedThen: true },
      { id: 'filing:1', title: 'Filing', link: SITE, html: '<p>\u0007Money</p>', happenedOn: '2026-11-03' }
    ]
  })

  it('escapes text once for XML, and the HTML inside it as text', () => {
    expect(xml).toContain('<title>Vote &lt;1&gt;</title>')
    expect(xml).toContain('<link>https://pac-track.com/x?a=1&amp;b=2</link>')
    expect(xml).toContain('<description>&lt;p&gt;Yea &amp;amp; nay&lt;/p&gt;</description>')
    expect(xml).toContain('&lt;p&gt;Money&lt;/p&gt;')
  })

  it('dates votes only, since a filing\'s own date is not known', () => {
    expect(xml.match(/<pubDate>.*?<\/pubDate>/g)).toEqual(['<pubDate>Thu, 10 Dec 2026 00:00:00 GMT</pubDate>'])
  })

  it('escapes quotes for attributes', () => {
    expect(escapeMarkup('"O\'Neil"')).toBe('&quot;O&#39;Neil&quot;')
  })
})
