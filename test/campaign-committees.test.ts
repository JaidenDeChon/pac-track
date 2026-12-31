import type { H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LinkedCampaignSummary } from '../shared/types/official'
import { committeeLinks, nameCampaignCommittees } from '../server/utils/campaignCommittees'
import { restQuery } from '../server/utils/tables'

describe('committeeLinks', () => {
  it('asks Supabase for principal and authorized committees of the people named', () => {
    expect(restQuery(committeeLinks(['ruben-gallego', 'colin-allred']))).toMatchObject({
      'select': 'committee_id,cycle,fec_candidate_ids,person:people!person_id!inner(slug)',
      'person.slug': 'in.("ruben-gallego","colin-allred")',
      'designation': 'in.("P","A")'
    })
  })
})

describe('nameCampaignCommittees', () => {
  const event = {} as H3Event
  const report = (fec_candidate_id: string, cycle = 2026) => ({ fec_candidate_id, cycle }) as LinkedCampaignSummary
  const twoReports = () => ({ slug: 'ruben-gallego', summaries: [report('H4AZ07043'), report('S4AZ00139')] })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('names the committees of a person with two reports in a cycle', async () => {
    vi.stubGlobal('readTable', async () => [{ committee_id: 'gallego', cycle: 2026, fec_candidate_ids: ['S4AZ00139'] }])
    const person = twoReports()
    await nameCampaignCommittees(event, [person])
    expect(person.summaries.map(s => s.committee_ids)).toEqual([[], ['gallego']])
  })

  it('reads nothing when no one has two reports in a cycle', async () => {
    const readTable = vi.fn()
    vi.stubGlobal('readTable', readTable)
    await nameCampaignCommittees(event, [{ slug: 'mark-kelly', summaries: [report('S0AZ00350', 2024), report('S0AZ00350')] }])
    expect(readTable).not.toHaveBeenCalled()
  })

  it('leaves the reports as they are when the read fails', async () => {
    vi.stubGlobal('readTable', () => Promise.reject(new Error('timed out')))
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const person = twoReports()
    await nameCampaignCommittees(event, [person])
    expect(person.summaries.some(s => 'committee_ids' in s)).toBe(false)
    expect(logged).toHaveBeenCalledOnce()
  })
})
