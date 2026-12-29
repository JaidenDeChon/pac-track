/*
 * CSV files for a committee's donor page. Contributions and outside spending are separate files. Who funded
 * the committee is one row per giver and kind of money; named individual donors are left out.
 */
import type { DonorFunding, DonorProfile, DonorRecipient, FunderRow, FundingGiver, FundingList, GiftMonth, SpendMonth } from '#shared/types/donor'
import { stampColumns, type CsvColumn, type CsvFile } from '../csv'
import { seatLabel } from '../donor'
import { donorFigures, donorJointFundraising } from '../figures'
import { funderName, fundingFigures, MONEY, shownLists } from '../funding'
import { filingSource, partyInfo } from '../record'
import { countOf } from '../format'
import { csvFile, figureColumns, presentFiles, type ExportPage } from './common'

const candidateColumns: CsvColumn<DonorRecipient>[] = [
  { header: 'Candidate', value: r => r.full_name },
  { header: 'Party', value: r => (r.party ? partyInfo(r.party).name : null) },
  { header: 'Office', value: r => seatLabel(r) }
]

/** Who gave, for the givers a file may list. Employers stand for people who gave less than $1,000, unnamed. */
const LISTED_GIVERS: Partial<Record<FundingGiver, string>> = {
  employer: 'Individuals under $1,000, by reported employer',
  organization: 'Organization',
  committee: 'Committee'
}

interface ListedFunder extends FunderRow { list: FundingList }

function fundersFile(page: ExportPage, { jurisdiction, lists }: DonorFunding): CsvFile | null {
  const listed = lists.filter(l => l.giver in LISTED_GIVERS)
  const rows = listed.flatMap(list => list.rows.map((row): ListedFunder => ({ ...row, list })))
  const isWhole = listed.every(l => l.funders === l.rows.length)
  return csvFile<ListedFunder>(page, {
    key: 'funded-by',
    label: 'Funded by',
    detail: isWhole ? countOf(rows.length, 'giver') : `Largest ${countOf(rows.length, 'giver')}`,
    rows,
    columns: [
      { header: 'Giver', value: r => funderName(r, r.list.giver) },
      { header: 'Kind of giver', value: r => LISTED_GIVERS[r.list.giver] },
      { header: 'FEC committee ID', value: r => (r.list.giver === 'committee' ? r.fec_id : 'Not a committee') },
      { header: 'Committee matched by name only', value: r => (r.linked_by_name ? 'Yes' : 'No') },
      { header: 'Kind of money', value: r => MONEY[r.list.money].noun },
      { header: 'Amount (USD, each kind of money separate)', value: r => r.amount },
      { header: 'Gifts', value: r => r.gifts },
      { header: 'First gift', value: r => r.first_on },
      { header: 'Last gift', value: r => r.last_on },
      ...stampColumns<ListedFunder>(r => r.list.as_of, r => filingSource(jurisdiction, r.filing_id ?? null))
    ]
  })
}

function moneyReceivedFile(page: ExportPage, { jurisdiction, lists }: DonorFunding): CsvFile | null {
  if (!shownLists(lists).length) return null
  return csvFile(page, {
    key: 'money-received',
    label: 'Money received, by kind',
    detail: 'Each kind on its own row',
    rows: fundingFigures(lists).map(f => ({ ...f, amount: f.amount ?? 0, count: f.gifts })),
    columns: figureColumns(jurisdiction)
  })
}

/** `funding` is null until it loads, and when it fails; its files are then left out. */
export function donorFiles(page: ExportPage, profile: DonorProfile, funding: DonorFunding | null): CsvFile[] {
  const { jurisdiction } = profile.committee
  const given = profile.recipients.filter(r => r.direct !== 0)
  const spentOn = profile.recipients.filter(r => r.supports !== 0 || r.opposes !== 0)
  const monthStamp = <Row extends GiftMonth | SpendMonth>() => stampColumns<Row>(m => m.as_of, m => filingSource(jurisdiction, m.filing_id))

  return presentFiles([
    csvFile(page, {
      key: 'money-by-kind',
      label: 'Money, by kind',
      detail: 'Each kind on its own row',
      rows: [...donorFigures(profile.totals), donorJointFundraising(profile.totals)],
      columns: figureColumns(jurisdiction)
    }),
    csvFile<DonorRecipient>(page, {
      key: 'candidates-given-to',
      label: 'Candidates given to',
      detail: countOf(given.length, 'candidate'),
      rows: given,
      columns: [
        ...candidateColumns,
        { header: 'Direct contributions (USD)', value: r => r.direct },
        { header: 'Gifts', value: r => r.direct_count },
        { header: 'Through joint fundraising (USD, separate from direct)', value: r => r.jfc },
        { header: 'First gift', value: r => r.first_on },
        { header: 'Last gift', value: r => r.last_on },
        ...stampColumns<DonorRecipient>(r => r.gift_as_of, r => filingSource(jurisdiction, r.gift_filing_id))
      ]
    }),
    csvFile<DonorRecipient>(page, {
      key: 'outside-spending',
      label: 'Outside spending, by candidate',
      detail: countOf(spentOn.length, 'candidate'),
      rows: spentOn,
      columns: [
        ...candidateColumns,
        { header: 'Supporting (USD)', value: r => r.supports },
        { header: 'Supporting: entries', value: r => r.supports_count },
        { header: 'Opposing (USD)', value: r => r.opposes },
        { header: 'Opposing: entries', value: r => r.opposes_count },
        ...stampColumns<DonorRecipient>(r => r.spend_as_of, r => filingSource(jurisdiction, r.spend_filing_id))
      ]
    }),
    csvFile<GiftMonth>(page, {
      key: 'contributions-by-month',
      label: 'Contributions, by month',
      detail: countOf(profile.gift_months.length, 'month'),
      rows: profile.gift_months,
      columns: [
        { header: 'Month', value: m => m.month },
        { header: 'Direct contributions (USD)', value: m => m.amount },
        { header: 'Gifts', value: m => m.count },
        ...monthStamp<GiftMonth>()
      ]
    }),
    csvFile<SpendMonth>(page, {
      key: 'outside-spending-by-month',
      label: 'Outside spending, by month',
      detail: countOf(profile.spend_months.length, 'month'),
      rows: profile.spend_months,
      columns: [
        { header: 'Month', value: m => m.month },
        { header: 'Supporting (USD)', value: m => m.supports },
        { header: 'Opposing (USD)', value: m => m.opposes },
        { header: 'Entries', value: m => m.count },
        ...monthStamp<SpendMonth>()
      ]
    }),
    funding && moneyReceivedFile(page, funding),
    funding && fundersFile(page, funding)
  ])
}
