import { describe, expect, it, vi } from 'vitest'
import { billFixture } from '../server/fixtures/bill-us-119-s-1582'
import { lobbyingFixture } from '../server/fixtures/lobbying'
import type { DonorDirectoryRow } from '../shared/types/donor'
import { MAX_ROWS_PER_REQUEST, parseLimit } from '../shared/utils/paging'
import { buildDirectory, buildFirm, buildOrganization, parseLobbyQuery } from '../shared/utils/lobbying'
import { csvCell, NO_FILINGS, toCsv, UNAVAILABLE, type CsvFile } from '../app/utils/csv'
import { downloadName } from '../app/utils/download'
import { billFiles } from '../app/utils/exports/bill'
import { exportPage } from '../app/utils/exports/common'
import { allRows, donorsDirectoryFiles, lobbyingDirectoryFiles } from '../app/utils/exports/directories'
import { donorFiles } from '../app/utils/exports/donor'
import { lobbyFirmFiles, lobbyOrganizationFiles } from '../app/utils/exports/lobbying'
import { campaignsOnce, officialFiles } from '../app/utils/exports/official'
import { raceFiles } from '../app/utils/exports/race'
import { donor, funding, listedTwice, money, NAMED_DONOR, race, record, summary } from './money.fixtures'

const page = exportPage('https://pac-track.com', '/officials/ruben-gallego', { cycle: '2026' }, 'ruben-gallego')

/** Reads a file back the way a spreadsheet does. */
function parseCsv(text: string): Record<string, string>[] {
  const lines = text.trimEnd().split('\r\n').map(line =>
    [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^",]*))/g)].map(m => m[1]?.replaceAll('""', '"') ?? m[2] ?? ''))
  const [head, ...rows] = lines
  return rows.map(cells => Object.fromEntries(head!.map((name, i) => [name, cells[i]!])))
}
const read = async (files: CsvFile[], key: string) => parseCsv(await files.find(f => f.key === key)!.build())

describe('csvCell', () => {
  it.each(['=1+1', '+1', '-1+1', '@SUM(A1)', '\t=1+1', '  =1+1', '\r\n=1', '＝1+1'])('makes %j plain text', (text) => {
    expect(csvCell(text)).toMatch(/^"?'[=+\-@＝]/)
  })
  it('leaves negative amounts as numbers', () => {
    expect(csvCell(-1000.5)).toBe('-1000.5')
  })
  it('quotes commas and quotes, and keeps a cell on one line', () => {
    expect(csvCell('Smith, "Al"\nJr.')).toBe('"Smith, ""Al"" Jr."')
  })
  it('never turns a missing value into a zero', () => {
    for (const missing of [null, undefined, '', '  ', Number.NaN]) expect(csvCell(missing)).toBe(UNAVAILABLE)
    expect(csvCell(0)).toBe('0')
  })
  it('writes one line per row', () => {
    expect(toCsv([{ header: 'A', value: (r: number) => r }], [1, 2])).toBe('A\r\n1\r\n2\r\n')
  })
})

describe('every file', () => {
  const lobbyList = (view: string) => buildDirectory(lobbyingFixture, parseLobbyQuery({ view }), undefined)
  const all = [
    ...officialFiles(page, record, money), ...donorFiles(page, donor, funding), ...raceFiles(page, race), ...billFiles(page, billFixture),
    ...lobbyOrganizationFiles(page, buildOrganization(lobbyingFixture, 'coinbase', undefined)!),
    ...lobbyFirmFiles(page, buildFirm(lobbyingFixture, 'franklin-square-group', undefined)!),
    ...lobbyingDirectoryFiles(page, lobbyList('organizations')), ...lobbyingDirectoryFiles(page, lobbyList('firms'))
  ]
  it.each(all.map(f => [f.fileName, f] as const))('%s has a data date, a filing and its page on every row', async (_name, file) => {
    const rows = parseCsv(await file.build())
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) {
      const dates = Object.keys(row).filter(h => /data date$/i.test(h))
      expect(dates.length).toBeGreaterThan(0)
      for (const h of dates) {
        expect(row[h]).toMatch(/^(\d{4}-\d{2}-\d{2}|Unavailable)$/)
        expect(row[h.replace(/data date$/, 'filing').replace(/Data date$/, 'Filing')]).toBeTruthy()
      }
      expect(row.Page).toBe('https://pac-track.com/officials/ruben-gallego?cycle=2026')
    }
  })
  it('of campaign money carries the FEC notice and names no individual donor', async () => {
    for (const file of [...officialFiles(page, record, money), ...donorFiles(page, donor, funding), ...raceFiles(page, race)]) {
      const text = await file.build()
      expect(text).toContain('52 U.S.C. § 30111(a)(4)')
      expect(text.toUpperCase()).not.toContain('EXAMPLE')
      expect(text.toUpperCase()).not.toContain(NAMED_DONOR.city)
    }
  })
})

describe('official files', () => {
  const files = officialFiles(page, record, money)
  it('keeps each kind of money on its own row, with no total', async () => {
    const rows = await read(files, 'money-by-kind')
    const amount = 'Amount (USD, each row a separate kind)'
    const of = (kind: string) => rows.find(r => r['Kind of money'] === kind)!
    expect(of('From PACs')).toMatchObject({ [amount]: '510961', 'Data date': '2026-12-20', 'Filing': 'FEC filing 2032630' })
    expect(of('From the candidate\'s other campaigns')[amount]).toBe('25000')
    expect(of('Outside spending for')).toMatchObject({ [amount]: UNAVAILABLE, 'Data date': UNAVAILABLE, 'Filing': UNAVAILABLE })
    expect(of('Candidate\'s own money')).toMatchObject({ [amount]: '0', Filing: NO_FILINGS })
    expect(rows.filter(r => /total/i.test(r['Kind of money']!))).toEqual([])
  })
  it('lists the PACs of the page\'s table: no party committees, refunds kept signed', async () => {
    const rows = await read(files, 'pac-contributors')
    expect(rows.map(r => r['Direct contributions (USD)'])).toEqual(['10000', '-1000'])
    expect(rows[0]!.Committee).toMatch(/^'=/)
  })
  it('says when a list is cut short', () => {
    expect(files.find(f => f.key === 'employers')!.detail).toBe('Largest 1 of 651 employers')
  })
  it('counts a campaign once when it is listed under two candidate IDs', async () => {
    const [report, ...others] = await read(files, 'campaign-reports')
    expect(others).toEqual([])
    expect(report).toMatchObject({ 'Total receipts (USD)': '4841014.45', 'FEC candidate IDs': 'H4AZ07043 and S4AZ00139' })
    expect(campaignsOnce([...listedTwice, summary({ cycle: 2024 })])).toHaveLength(2)
  })
  it('goes by the committees behind each candidate ID, as the page does', () => {
    const principal = summary({ fec_candidate_id: 'H6VA11249', receipts: 40558, committee_ids: ['principal', 'shared'] })
    const shared = summary({ fec_candidate_id: 'H6VA11264', receipts: 5142, individual_contributions: 5142, committee_contributions: 0, cash_start: 0, cash_end: 0, committee_ids: ['shared'] })
    expect(campaignsOnce([principal, shared])).toMatchObject([{ receipts: 40558, candidateIds: ['H6VA11249', 'H6VA11264'] }])
    const senate = { ...shared, committee_ids: ['senate'] }
    expect(campaignsOnce([principal, senate])).toHaveLength(2)
  })
  it('has no files when no money is on file', () => {
    expect(officialFiles(page, record, null)).toEqual([])
  })
})

describe('donor files', () => {
  const files = donorFiles(page, donor, funding)
  it('lists who funded the committee without the named individual, each kind of money on its own row', async () => {
    const rows = await read(files, 'funded-by')
    expect(rows.map(r => [r['Kind of giver'], r['Kind of money'], r['Amount (USD, each kind of money separate)']])).toEqual([
      ['Individuals under $1,000, by reported employer', 'Contributions', '700'],
      ['Committee', 'Transfers', '40000']
    ])
    expect(rows[1]).toMatchObject({ 'FEC committee ID': 'C00000002', 'Committee matched by name only': 'Yes', 'First gift': UNAVAILABLE })
    expect(files.find(f => f.key === 'funded-by')!.detail).toBe('Largest 2 givers')
  })
  it('keeps kinds of money received apart, and says Unavailable for one with nothing on file', async () => {
    const amounts = (await read(files, 'money-received')).map(r => r['Amount (USD, each row a separate kind)'])
    expect(amounts).toEqual(['4400', UNAVAILABLE, UNAVAILABLE, UNAVAILABLE, '40000'])
  })
  it('leaves both out while the funding is not loaded', () => {
    expect(donorFiles(page, donor, null).map(f => f.key)).not.toEqual(expect.arrayContaining(['funded-by']))
  })
})

describe('race files', () => {
  it('gives each candidate\'s kinds their own rows and does not double a campaign listed twice', async () => {
    const rows = await read(raceFiles(page, race), 'candidates-money')
    expect(rows.find(r => r['Kind of money'] === 'Raised')!['Amount (USD, each row a separate kind)']).toBe('4841014.45')
    expect(new Set(rows.map(r => r.Candidate))).toEqual(new Set(['Ruben Gallego']))
  })
})

describe('list files', () => {
  it('loads every row in order, within the limit of one request', async () => {
    const people = Array.from({ length: MAX_ROWS_PER_REQUEST * 6 + 7 }, (_, i) => i)
    const fetchRows = vi.fn(async (offset: number, limit: number) => ({ total: people.length, rows: people.slice(offset, offset + limit) }))
    expect(await allRows(fetchRows)).toEqual(people)
    expect(fetchRows).toHaveBeenCalledTimes(7)
  })
  it('says Unavailable, not 0, for a kind of money a committee has no records of', async () => {
    const row: DonorDirectoryRow = {
      slug: 'ad-fund', name: 'AD FUND', fec_id: 'C00000003', committee_type: 'O', designation: 'U', connected_org: null, state: 'az', party: null, kind: 'super-pac',
      direct: 0, direct_count: 0, recipients: 0, to_dem: 0, to_rep: 0, to_other: 0, direct_as_of: null, direct_filing_id: null,
      supports: 90_000, supports_count: 2, opposes: 0, opposes_count: 0, outside_as_of: '2026-12-29', outside_filing_id: '2001198'
    }
    const [listed] = await read(donorsDirectoryFiles(page, 1, async () => ({ total: 1, rows: [row] })), 'donors')
    expect(listed).toMatchObject({ 'To candidates (USD)': UNAVAILABLE, 'Gifts': UNAVAILABLE, 'Of gifts: to Democratic candidates (USD)': UNAVAILABLE })
    expect(listed).toMatchObject({ 'Spent supporting (USD)': '90000', 'Spent opposing (USD)': '0', 'Outside spending: data date': '2026-12-29' })
  })
  it('reads the limit from the query', () => {
    expect(parseLimit(undefined, 50)).toBe(50)
    expect(parseLimit('200', 50)).toBe(200)
    expect(parseLimit('100000', 50)).toBe(MAX_ROWS_PER_REQUEST)
    expect(parseLimit('-1', 50)).toBe(50)
  })
})

it('names files after the page, the file and the period', () => {
  expect(downloadName('csv', 'ruben-gallego', 'pac-contributors', '2026')).toBe('pac-track-ruben-gallego-pac-contributors-2026.csv')
  expect(downloadName('png', 'Łucja Ñúñez', '')).toBe('pac-track-ucja-nunez.png')
})
