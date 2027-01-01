import { describe, expect, it } from 'vitest'
import { billFixture } from '../server/fixtures/bill-us-119-s-1582'
import { lobbyingFixture } from '../server/fixtures/lobbying'
import { buildFirm, buildOrganization } from '../shared/utils/lobbying'
import { billCard, donorCard, lobbyFirmCard, lobbyOrganizationCard, officialCard, raceCard, shareCardText } from '../app/utils/shareCards'
import { donor, race, record, summary } from './money.fixtures'

const TODAY = '2026-12-29'

describe('share cards', () => {
  it('shows an official\'s kinds of money apart, each with its date and filing', () => {
    const card = officialCard(record, TODAY)
    expect(card).toMatchObject({ title: 'Ruben Gallego', eyebrow: 'U.S. Senator, Arizona', tile: 'RG', party: 'DEM', heading: 'Campaign money, 2026' })
    expect(card.figures.map(f => [f.label, f.value, f.stamp])).toEqual([
      ['From PACs', '$511K', 'As of Dec 20, 2026 · FEC filing 2032630'],
      ['From individuals', '$461K', 'As of Dec 20, 2026 · FEC filing 2032630'],
      ['Via conduits', '$1.48M', 'As of Dec 20, 2026 · FEC filing 2023487'],
      ['Outside spending for', 'Unavailable', null],
      ['Outside spending against', 'Unavailable', null]
    ])
  })
  it('says so when nothing is on file', () => {
    expect(officialCard({ ...record, cycle: null, money: [] }, TODAY)).toMatchObject({ figures: [], note: 'No campaign finance filings on file for career.' })
  })
  it('gives every figure on a donor, bill or lobbying card a date and a source', () => {
    const cards = [
      donorCard(donor), billCard(billFixture),
      lobbyOrganizationCard(buildOrganization(lobbyingFixture, 'coinbase', undefined)!),
      lobbyFirmCard(buildFirm(lobbyingFixture, 'franklin-square-group', undefined)!)
    ]
    for (const card of cards) {
      expect(card.figures.length).toBeGreaterThan(0)
      for (const f of card.figures) expect(f.stamp).toMatch(/^As of \w{3} \d{1,2}, \d{4} · .+/)
    }
  })
  it('orders a race\'s candidates by last name and leaves missing money unavailable', () => {
    const [gallego, cole] = race.candidates
    const both = { ...race, candidates: [gallego!, { ...cole!, summaries: [summary({ fec_candidate_id: 'H6AZ06099' })] }] }
    const card = raceCard(both)
    expect(card.figures.map(f => [f.label, f.value, f.party])).toEqual([['Casey Cole', 'Unavailable', 'REP'], ['Ruben Gallego', '$511K', 'DEM']])
    expect(raceCard({ ...both, candidates: both.candidates.map(c => ({ ...c, result: c === gallego ? 'won' : 'lost' })) }).figures.map(f => f.label))
      .toEqual(['Casey Cole · Lost', 'Ruben Gallego · Won'])
  })
  it('counts the candidates a race card has no room for', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ ...race.candidates[0]!, slug: `c-${i}`, last_name: `C${i}` }))
    const card = raceCard({ ...race, candidates: many })
    expect(card.figures).toHaveLength(4)
    expect(card.note).toBe('Direct contributions from PACs only. 2 more candidates are on the page.')
  })
  it('reads the same in the alt text', () => {
    expect(shareCardText(donorCard(donor))).toBe(
      'National Association of Realtors PAC, Political action committee. Money, 2026: To candidates: $5,000 (As of Dec 20, 2026 · FEC filing 2030315); '
      + 'Spent supporting: $90K (As of Dec 29, 2026 · FEC filing 2001198); Spent opposing: $0 (As of Dec 29, 2026 · FEC filing 2001198). Separate amounts, never added together.'
    )
  })
})
