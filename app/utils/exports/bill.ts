/* CSV files for a bill page: how each member voted, and the lobbying filings that name the bill. */
import type { BillMember, BillPage, LobbyingFiling, LobbyingVersion, RollCall } from '#shared/types/bill'
import { chamberName, ldaTypeLabel, POSITION_LABEL, rollCallSource } from '../bill'
import { stampColumns, type CsvFile } from '../csv'
import { filerName, lobbySource, NO_AMOUNT } from '../lobbying'
import { partyInfo } from '../record'
import { countOf } from '../format'
import { csvFile, presentFiles, stateCode, type ExportPage } from './common'
import { issueAreas } from './lobbying'

interface MemberVote {
  rollCall: RollCall
  member: BillMember
}

/** The page keeps these in separate tabs and never adds them (LobbyingVersion). */
const VERSION_LABEL: Record<LobbyingVersion, string> = {
  current: 'This bill',
  earlier: 'An earlier version',
  after: 'After it became law'
}

export function billFiles(page: ExportPage, bill: BillPage): CsvFile[] {
  const votes: MemberVote[] = bill.roll_calls.flatMap(rollCall => rollCall.members.map(member => ({ rollCall, member })))
  const rollCallsWithMembers = bill.roll_calls.filter(r => r.members.length).length

  return presentFiles([
    csvFile<MemberVote>(page, {
      key: 'votes',
      label: 'How each member voted',
      detail: countOf(rollCallsWithMembers, 'roll call'),
      rows: votes,
      fecNotice: false,
      columns: [
        { header: 'Chamber', value: r => chamberName(r.rollCall.chamber, bill.jurisdiction) },
        { header: 'Roll call', value: r => r.rollCall.roll_number },
        { header: 'Voted on', value: r => r.rollCall.voted_on },
        { header: 'Question', value: r => r.rollCall.question },
        { header: 'Member', value: r => r.member.name },
        { header: 'Party', value: r => (r.member.party ? partyInfo(r.member.party).name : null) },
        { header: 'State', value: r => stateCode(r.member.state) },
        { header: 'Vote', value: r => POSITION_LABEL[r.member.position] },
        ...stampColumns<MemberVote>(r => r.rollCall.as_of, r => rollCallSource(r.rollCall))
      ]
    }),
    csvFile<LobbyingFiling>(page, {
      key: 'lobbying-filings',
      label: 'Lobbying filings that name it',
      detail: countOf(bill.lobbying.list.length, 'filing'),
      rows: bill.lobbying.list,
      fecNotice: false,
      columns: [
        { header: 'Names', value: r => VERSION_LABEL[r.version] },
        { header: 'Filed by', value: r => filerName(r.registrant) },
        { header: 'Client', value: r => filerName(r.client) },
        { header: 'Filing type', value: r => ldaTypeLabel(r.filing_type) },
        { header: 'Year', value: r => r.filing_year },
        { header: 'Amount for every issue on the filing (USD)', value: r => r.income ?? r.expenses ?? NO_AMOUNT },
        { header: 'Issue areas', value: r => issueAreas(r.issue_codes) },
        { header: 'Replaced by a later filing', value: r => (r.superseded ? 'Yes' : 'No') },
        ...stampColumns<LobbyingFiling>(r => r.posted_on, r => lobbySource(r.filing_uuid))
      ]
    })
  ])
}
