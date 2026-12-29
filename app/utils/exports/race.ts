/* CSV files for a race page. Candidates are separate rows; nothing adds candidates or kinds of money together. */
import type { InStateMoney, RaceCandidate, RaceRecord, RaceSpender, SharedPac } from '#shared/types/race'
import { stampColumns, type CsvColumn, type CsvFile } from '../csv'
import { committeeTypeLabel } from '../money'
import { COMPARE_KINDS, hasMoney, type CompareKind, type KindValue } from '../race'
import { filingSource, partyInfo, titleCaseName } from '../record'
import { countOf } from '../format'
import { csvFile, presentFiles, type ExportPage } from './common'
import { campaignsOnce } from './official'

interface CandidateKind {
  candidate: RaceCandidate
  kind: CompareKind
  /** Null when this kind is not on file for the candidate. */
  figure: KindValue | null
}

/** One row per committee and candidate. */
interface CommitteeRow<Money> {
  committee: Pick<RaceSpender, 'name' | 'fec_id' | 'committee_type'>
  money: Money
}

const partyName = (c: RaceCandidate | undefined) => (c?.party ? partyInfo(c.party).name : null)

const committeeColumns: CsvColumn<CommitteeRow<unknown>>[] = [
  { header: 'Committee', value: r => titleCaseName(r.committee.name) },
  { header: 'FEC committee ID', value: r => r.committee.fec_id },
  { header: 'Type', value: r => committeeTypeLabel(r.committee.committee_type) }
]

export function raceFiles(page: ExportPage, record: RaceRecord): CsvFile[] {
  const { jurisdiction } = record.race
  const funded = record.candidates.filter(hasMoney)
  const bySlug = new Map(record.candidates.map(c => [c.slug, c]))
  const candidateColumns: CsvColumn<{ money: { slug: string } }>[] = [
    { header: 'Candidate', value: r => bySlug.get(r.money.slug)?.full_name },
    { header: 'Party', value: r => partyName(bySlug.get(r.money.slug)) }
  ]
  const rowStamp = <Money extends { as_of: string, filing_id: string }>() =>
    stampColumns<CommitteeRow<Money>>(r => r.money.as_of, r => filingSource(jurisdiction, r.money.filing_id))

  const kinds: CandidateKind[] = funded.flatMap((candidate) => {
    const counted = { ...candidate, summaries: campaignsOnce(candidate.summaries) }
    return COMPARE_KINDS.map(kind => ({ candidate, kind, figure: kind.value(counted, jurisdiction) }))
  })
  type SpenderMoney = RaceSpender['rows'][number]
  const spending = record.spenders.flatMap(committee => committee.rows.map(money => ({ committee, money })))
  type SharedMoney = SharedPac['rows'][number]
  const shared = record.shared_pacs.flatMap(committee => committee.rows.map(money => ({ committee, money })))
  const home = funded.flatMap(candidate => (candidate.in_state ? [{ candidate, money: candidate.in_state }] : []))

  return presentFiles([
    csvFile<CandidateKind>(page, {
      key: 'candidates-money',
      label: 'Candidates\' money, by kind',
      detail: countOf(funded.length, 'candidate'),
      rows: kinds,
      columns: [
        { header: 'Candidate', value: r => r.candidate.full_name },
        { header: 'Party', value: r => partyName(r.candidate) },
        { header: 'Kind of money', value: r => r.kind.label },
        { header: 'Amount (USD, each row a separate kind)', value: r => r.figure?.amount },
        ...stampColumns<CandidateKind>(r => r.figure?.asOf, r => r.figure?.source),
        { header: 'What it is', value: r => r.kind.note }
      ]
    }),
    csvFile<CommitteeRow<SpenderMoney>>(page, {
      key: 'outside-spending',
      label: 'Outside spending',
      detail: countOf(record.spenders.length, 'spender'),
      rows: spending,
      columns: [
        ...committeeColumns,
        ...candidateColumns,
        { header: 'Supporting (USD)', value: r => r.money.supports },
        { header: 'Supporting: entries', value: r => r.money.supports_count },
        { header: 'Opposing (USD)', value: r => r.money.opposes },
        { header: 'Opposing: entries', value: r => r.money.opposes_count },
        ...rowStamp<SpenderMoney>()
      ]
    }),
    csvFile<CommitteeRow<SharedMoney>>(page, {
      key: 'committees-in-common',
      label: 'Gave to more than one candidate',
      detail: countOf(record.shared_pacs.length, 'committee'),
      rows: shared,
      columns: [
        ...committeeColumns,
        ...candidateColumns,
        { header: 'Direct contributions (USD)', value: r => r.money.direct },
        { header: 'Gifts', value: r => r.money.direct_count },
        ...rowStamp<SharedMoney>()
      ]
    }),
    csvFile<{ candidate: RaceCandidate, money: InStateMoney }>(page, {
      key: 'individuals-in-state',
      label: 'Individuals, in the state and everywhere',
      detail: countOf(home.length, 'candidate'),
      rows: home,
      columns: [
        { header: 'Candidate', value: r => r.candidate.full_name },
        { header: 'Party', value: r => partyName(r.candidate) },
        { header: 'Direct, donors in the state (USD)', value: r => r.money.direct },
        { header: 'Direct, every state (USD)', value: r => r.money.all_direct },
        { header: 'Via conduits, donors in the state (USD)', value: r => r.money.earmarked },
        { header: 'Via conduits, every state (USD)', value: r => r.money.all_earmarked },
        ...stampColumns<{ money: InStateMoney }>(r => r.money.as_of, r => filingSource(jurisdiction, r.money.filing_id))
      ]
    })
  ])
}
