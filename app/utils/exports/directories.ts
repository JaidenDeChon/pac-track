/* CSV files for the list pages: every row that matches the page's filters, not only the rows loaded so far. */
import type { DirectoryRow } from '#shared/types/directory'
import type { DonorDirectoryRow } from '#shared/types/donor'
import type { LobbyDirectoryResult, LobbyFirmRow, LobbyOrgRow } from '#shared/types/lobbying'
import { MAX_ROWS_PER_REQUEST } from '#shared/utils/paging'
import { CURRENT_CYCLE } from '#shared/utils/period'
import { sourceColumns, stampColumns, toCsv, type CsvColumn, type CsvFile } from '../csv'
import { DIRECTORY_STATUS_LABELS, directoryOffice, partyLabel, votesWithPartyShare } from '../directory'
import { DONOR_KIND_SINGULAR } from '../donor'
import { downloadName } from '../download'
import { filerName } from '../lobbying'
import { committeeTypeLabel } from '../money'
import { filingSource, titleCaseName } from '../record'
import { stateName } from '../states'
import { countOf } from '../format'
import { csvFile, presentFiles, stateCode, type ExportPage } from './common'
import { issueAreas, lobbyAmountColumns, sampleColumns } from './lobbying'

/** Requests in flight at once while a file's rows load. */
const PARALLEL_REQUESTS = 4

export interface RowPage<Row> {
  total: number
  rows: Row[]
}
/** Asks a list's API for the rows after the first `offset`, at most `limit` of them. */
export type FetchRows<Row> = (offset: number, limit: number) => Promise<RowPage<Row>>

/** Every row of a list, a few requests at a time, in the list's own order. */
export async function allRows<Row>(fetchRows: FetchRows<Row>): Promise<Row[]> {
  const first = await fetchRows(0, MAX_ROWS_PER_REQUEST)
  const pages = [first.rows]
  const offsets: number[] = []
  for (let offset = MAX_ROWS_PER_REQUEST; offset < first.total; offset += MAX_ROWS_PER_REQUEST) offsets.push(offset)
  while (offsets.length) {
    const batch = offsets.splice(0, PARALLEL_REQUESTS)
    pages.push(...(await Promise.all(batch.map(offset => fetchRows(offset, MAX_ROWS_PER_REQUEST)))).map(page => page.rows))
  }
  return pages.flat()
}

interface ListFileSpec<Row> {
  key: string
  label: string
  total: number
  noun: [one: string, many: string]
  fetchRows: FetchRows<Row>
  columns: CsvColumn<Row>[]
}

function listFile<Row>(page: ExportPage, { key, label, total, noun, fetchRows, columns }: ListFileSpec<Row>): CsvFile[] {
  if (!total) return []
  return [{
    key,
    label,
    detail: countOf(total, ...noun),
    fileName: downloadName('csv', page.slug, page.period),
    build: async () => toCsv([...columns, ...sourceColumns<Row>(page.url, true)], await allRows(fetchRows))
  }]
}

const officialColumns: CsvColumn<DirectoryRow>[] = [
  { header: 'Name', value: r => r.full_name },
  { header: 'Status', value: r => DIRECTORY_STATUS_LABELS[r.status] },
  { header: 'Office', value: r => directoryOffice(r) },
  { header: 'State', value: r => r.state_name },
  { header: 'Party', value: r => (r.party ? partyLabel(r.party).name : null) },
  { header: `On the ${CURRENT_CYCLE} ballot`, value: r => (r.on_ballot ? 'Yes' : 'Not confirmed') },
  { header: 'From PACs and party committees (USD)', value: r => r.from_pacs },
  { header: 'From individuals, direct (USD)', value: r => r.from_individuals },
  ...stampColumns<DirectoryRow>(r => r.direct_as_of, r => filingSource('us', r.direct_filing_id), 'Contributions'),
  { header: 'Outside spending for (USD)', value: r => r.outside_support },
  { header: 'Outside spending against (USD)', value: r => r.outside_oppose },
  ...stampColumns<DirectoryRow>(r => r.outside_as_of, r => filingSource('us', r.outside_filing_id), 'Outside spending'),
  { header: 'Votes with party (percent)', value: r => votesWithPartyShare(r) },
  { header: 'Votes counted', value: r => r.votes_cast },
  { header: 'Votes: data date', value: r => r.votes_as_of }
]

export function officialsDirectoryFiles(page: ExportPage, total: number, fetchRows: FetchRows<DirectoryRow>): CsvFile[] {
  return listFile(page, { key: 'officials', label: 'Officials & Candidates', total, noun: ['person', 'people'], fetchRows, columns: officialColumns })
}

/** The list gives 0 for a kind of money a committee has no records of; only a data date tells it from a real 0. */
const ifGiftsOnFile = (value: (r: DonorDirectoryRow) => number) => (r: DonorDirectoryRow) => (r.direct_as_of ? value(r) : null)
const ifSpendingOnFile = (value: (r: DonorDirectoryRow) => number) => (r: DonorDirectoryRow) => (r.outside_as_of ? value(r) : null)

const donorColumns: CsvColumn<DonorDirectoryRow>[] = [
  { header: 'Committee', value: r => titleCaseName(r.name) },
  { header: 'FEC committee ID', value: r => r.fec_id },
  { header: 'Kind', value: r => DONOR_KIND_SINGULAR[r.kind] },
  { header: 'Type', value: r => committeeTypeLabel(r.committee_type) },
  { header: 'Connected organization', value: r => (r.connected_org ? titleCaseName(r.connected_org) : null) },
  { header: 'Registered state', value: r => stateCode(r.state) },
  { header: 'To candidates (USD)', value: ifGiftsOnFile(r => r.direct) },
  { header: 'Gifts', value: ifGiftsOnFile(r => r.direct_count) },
  { header: 'Candidates given to', value: ifGiftsOnFile(r => r.recipients) },
  { header: 'Of gifts: to Democratic candidates (USD)', value: ifGiftsOnFile(r => r.to_dem) },
  { header: 'Of gifts: to Republican candidates (USD)', value: ifGiftsOnFile(r => r.to_rep) },
  { header: 'Of gifts: to other and independent candidates (USD)', value: ifGiftsOnFile(r => r.to_other) },
  ...stampColumns<DonorDirectoryRow>(r => r.direct_as_of, r => filingSource('us', r.direct_filing_id), 'Contributions'),
  { header: 'Spent supporting (USD)', value: ifSpendingOnFile(r => r.supports) },
  { header: 'Spent opposing (USD)', value: ifSpendingOnFile(r => r.opposes) },
  ...stampColumns<DonorDirectoryRow>(r => r.outside_as_of, r => filingSource('us', r.outside_filing_id), 'Outside spending')
]

export function donorsDirectoryFiles(page: ExportPage, total: number, fetchRows: FetchRows<DonorDirectoryRow>): CsvFile[] {
  return listFile(page, { key: 'donors', label: 'Donors', total, noun: ['committee', 'committees'], fetchRows, columns: donorColumns })
}

/** The lobbying list comes back whole, so its rows are already on the page. */
export function lobbyingDirectoryFiles(page: ExportPage, list: LobbyDirectoryResult): CsvFile[] {
  return presentFiles([
    csvFile<LobbyOrgRow>(page, {
      key: 'organizations',
      label: 'Organizations',
      detail: countOf(list.organizations.length, 'organization'),
      rows: list.organizations,
      fecNotice: false,
      columns: [
        { header: 'Organization', value: r => r.name },
        { header: 'State', value: r => (r.state ? stateName(r.state) : null) },
        ...lobbyAmountColumns<LobbyOrgRow>('Own expenses', r => r.own),
        ...lobbyAmountColumns<LobbyOrgRow>('Paid to firms, can already be in own expenses', r => r.firms_paid),
        { header: 'Firms', value: r => r.firms },
        { header: 'Issue areas', value: r => issueAreas(r.issue_codes) },
        ...sampleColumns(list.sample)
      ]
    }),
    csvFile<LobbyFirmRow>(page, {
      key: 'firms',
      label: 'Lobbying firms',
      detail: countOf(list.firms.length, 'firm'),
      rows: list.firms,
      fecNotice: false,
      columns: [
        { header: 'Firm', value: r => filerName(r.name) },
        { header: 'LDA registrant ID', value: r => r.registrant_id },
        ...lobbyAmountColumns<LobbyFirmRow>('Income from clients counted', r => r.income),
        { header: 'Clients', value: r => r.clients },
        { header: 'Issue areas', value: r => issueAreas(r.issue_codes) },
        ...sampleColumns(list.sample)
      ]
    })
  ])
}
