import type { DirectoryRow } from '#shared/types/directory'
import type { DirectorySort } from '#shared/utils/directory'

/** Letter and name for an FEC party code. The letter is always shown with the party color. */
export function partyLabel(code: string | null): { letter: string, name: string } {
  switch (code) {
    case 'DEM': return { letter: 'D', name: 'Democratic' }
    case 'DFL': return { letter: 'D', name: 'Democratic-Farmer-Labor' }
    case 'REP': return { letter: 'R', name: 'Republican' }
    case 'IND': return { letter: 'I', name: 'Independent' }
    case 'LIB': return { letter: 'L', name: 'Libertarian' }
    case 'GRE': return { letter: 'G', name: 'Green' }
    case null: return { letter: '–', name: 'No party on file' }
    default: return { letter: code.charAt(0), name: code }
  }
}

/** "U.S. Senate · AZ", "U.S. House · AZ-07", "U.S. House · AK at-large". */
export function directoryOffice(row: Pick<DirectoryRow, 'chamber' | 'state' | 'district'>): string {
  const st = row.state.toUpperCase()
  if (row.chamber === 'senate') return `U.S. Senate · ${st}`
  if (row.district === 'at-large') return `U.S. House · ${st} at-large`
  return row.district ? `U.S. House · ${st}-${row.district}` : `U.S. House · ${st}`
}

export const DIRECTORY_STATUS_LABELS: Record<DirectoryRow['status'], string> = {
  incumbent: 'Incumbent',
  challenger: 'Challenger',
  former: 'Former'
}

/** Initials for the portrait tile when no photo is on file. */
export function directoryInitials(row: Pick<DirectoryRow, 'first_name' | 'last_name'>): string {
  return `${row.first_name?.charAt(0) ?? ''}${row.last_name.charAt(0)}`.toUpperCase()
}

/** Whole-number share of votes cast with the party, or null when there are none to compare. */
export function votesWithPartyShare(row: Pick<DirectoryRow, 'votes_cast' | 'votes_with_party'>): number | null {
  if (!row.votes_cast || row.votes_with_party == null) return null
  return Math.round((row.votes_with_party / row.votes_cast) * 100)
}

/** Labels for the sort menu, in menu order. */
export const SORT_OPTIONS: { value: DirectorySort, label: string }[] = [
  { value: 'state', label: 'State' },
  { value: 'name', label: 'Name' },
  { value: 'pacs', label: 'From PACs' },
  { value: 'individuals', label: 'From individuals' },
  { value: 'outside-for', label: 'Outside spending for' },
  { value: 'outside-against', label: 'Outside spending against' },
  { value: 'votes-with-party', label: 'Votes with party' },
  { value: 'years', label: 'Years in office' }
]

/** Which figure column a phone shows beside the name for a sort. */
export function shownColumn(sort: DirectorySort): 'pacs' | 'individuals' | 'outside' | 'votes' {
  if (sort === 'individuals') return 'individuals'
  if (sort === 'outside-for' || sort === 'outside-against') return 'outside'
  if (sort === 'votes-with-party') return 'votes'
  return 'pacs'
}
