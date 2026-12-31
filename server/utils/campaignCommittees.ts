import type { H3Event } from 'h3'
import type { LinkedCampaignSummary } from '#shared/types/official'
import type { TableRead } from './tables'

/** Principal (P) and authorized (A) campaign committees: the ones an FEC candidate's report totals cover. */
const CAMPAIGN_DESIGNATIONS = ['P', 'A'] as const

/** Supabase returns at most this many rows. Even a crowded race has far fewer links. */
const MAX_LINKS = 1000

export interface CommitteeLink {
  committee_id: string
  cycle: number
  fec_candidate_ids: string[]
}

interface Campaigner {
  slug: string
  summaries: LinkedCampaignSummary[]
}

/** The campaign committees of these people, with the FEC candidate IDs each one stands behind. */
export const committeeLinks = (slugs: string[]): TableRead => ({
  table: 'committee_candidates',
  columns: ['committee_id', 'cycle', 'fec_candidate_ids'],
  join: { as: 'person', table: 'people', on: 'person_id', columns: ['slug'] },
  where: [
    { column: 'person.slug', op: 'in', value: slugs },
    { column: 'designation', op: 'in', value: CAMPAIGN_DESIGNATIONS }
  ],
  limit: MAX_LINKS
})

/** Whether any cycle has more than one report, so the reports could be one campaign's. */
export function hasRepeatedCycle(summaries: LinkedCampaignSummary[]): boolean {
  return new Set(summaries.map(s => s.cycle)).size < summaries.length
}

export function addCommittees(summaries: LinkedCampaignSummary[], links: CommitteeLink[]): void {
  for (const s of summaries) {
    s.committee_ids = links
      .filter(l => l.cycle === s.cycle && l.fec_candidate_ids.includes(s.fec_candidate_id))
      .map(l => l.committee_id)
  }
}

/**
 * Names the committees behind each report of the people who have more than one in a cycle, so the page can
 * tell one campaign listed twice from two campaigns (campaignReport in app/utils/money.ts). Everyone else is
 * left as is, without a read. When the read fails the page still opens and compares the reports' amounts.
 */
export async function nameCampaignCommittees(event: H3Event, people: Campaigner[]): Promise<void> {
  const repeated = people.filter(p => hasRepeatedCycle(p.summaries))
  if (!repeated.length) return
  try {
    const links = await readTable<CommitteeLink>(event, committeeLinks(repeated.map(p => p.slug)))
    for (const person of repeated) addCommittees(person.summaries, links)
  } catch (error) {
    console.error('Campaign committees could not be read', error)
  }
}
