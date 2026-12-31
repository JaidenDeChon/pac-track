import { describe, expect, it } from 'vitest'
import { committeeLinks } from '../server/utils/campaignCommittees'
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
