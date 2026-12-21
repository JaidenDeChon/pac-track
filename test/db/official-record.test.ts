import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDb } from './harness'

// One made-up member with federal money in two cycles and Arizona money in one,
// so the record function can be checked for: per-kind figures that are never
// added together, career sums within one kind, separate jurisdictions, named
// donor lists, open doubts only, and access as the anon role.

let db: pg.Client
let drop: () => Promise<void>

/** Calls public.official_record the way the app does: as anon, which public read must allow. */
async function record(slug: string, cycle: number | null) {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    const { rows } = await db.query('select public.official_record($1, $2::smallint) as r', [slug, cycle])
    return rows[0].r
  } finally {
    await db.query('rollback')
  }
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.people (id, slug, full_name, first_name, last_name) values
      ('00000000-0000-0000-0000-000000000001', 'avery-lane', 'Avery Lane', 'Avery', 'Lane');
    insert into public.person_ids (scheme, value, person_id) values
      ('fec_candidate', 'H6ZZ01001', '00000000-0000-0000-0000-000000000001'),
      ('fec_candidate', 'H0ZZ01002', '00000000-0000-0000-0000-000000000001'),
      ('bioguide', 'L000999', '00000000-0000-0000-0000-000000000001');
    insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
      ('00000000-0000-0000-0000-000000000001', 'us', 'lower', 'az', '01', 'DEM', '2025-01-03', '2027-01-03');
    insert into public.link_doubts (scheme, value, person_id, reason, note, source, as_of, status) values
      ('fec_candidate', 'H6ZZ01001', '00000000-0000-0000-0000-000000000001', 'party_differs', 'Open doubt.', 'fec', '2026-12-01', 'open'),
      ('fec_candidate', 'H0ZZ01002', '00000000-0000-0000-0000-000000000001', 'party_differs', 'Settled doubt.', 'fec', '2026-12-01', 'confirmed');

    insert into public.committees (id, fec_id, slug, name, committee_type, state, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-0000000000c1', 'C00000001', 'lane-for-congress', 'LANE FOR CONGRESS', 'H', 'az', '2026-12-01', '1'),
      ('00000000-0000-0000-0000-0000000000c2', 'C00000002', 'widget-pac', 'WIDGET WORKERS PAC', 'Q', 'dc', '2026-12-01', '1'),
      ('00000000-0000-0000-0000-0000000000c3', 'C00000003', 'state-party', 'STATE PARTY', 'Y', 'az', '2026-12-01', '1'),
      ('00000000-0000-0000-0000-0000000000c4', 'C00000004', 'outside-group', 'OUTSIDE GROUP', 'O', 'dc', '2026-12-01', '1');
    insert into public.committees (id, jurisdiction, slug, name, filer_type, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-0000000000c5', 'az', 'az-builders', 'AZ BUILDERS PAC', 'pac', '2026-12-01', '1');
    insert into public.committee_candidates (committee_id, person_id, cycle, designation) values
      ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000001', 2026, 'P'),
      ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000001', 2024, 'P');

    insert into public.donors (id, slug, kind, name, committee_id) values
      ('00000000-0000-0000-0000-0000000000d1', 'widget-pac', 'committee', 'WIDGET WORKERS PAC', '00000000-0000-0000-0000-0000000000c2'),
      ('00000000-0000-0000-0000-0000000000d2', 'state-party', 'committee', 'STATE PARTY', '00000000-0000-0000-0000-0000000000c3'),
      ('00000000-0000-0000-0000-0000000000d5', 'az-builders', 'committee', 'AZ BUILDERS PAC', '00000000-0000-0000-0000-0000000000c5');
    insert into public.donors (id, slug, kind, name, employer, state) values
      ('00000000-0000-0000-0000-0000000000d3', 'jo-direct', 'individual', 'DIRECT, JO', 'ACME', 'az'),
      ('00000000-0000-0000-0000-0000000000d4', 'kim-conduit', 'individual', 'CONDUIT, KIM', 'NONE', 'ca');

    insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction,
        direct_individual, direct_individual_count, direct_pac, direct_pac_count, direct_party, direct_party_count,
        direct_as_of, direct_filing_id, earmarked, earmarked_count, earmarked_as_of, earmarked_filing_id,
        outside_support, outside_support_count, outside_oppose, outside_oppose_count, outside_as_of, outside_filing_id) values
      ('00000000-0000-0000-0000-000000000001', 2024, 'us', 1000, 1, 5000, 1, 0, 0, '2024-12-31', '900', 0, 0, null, null, 0, 0, 0, 0, null, null),
      ('00000000-0000-0000-0000-000000000001', 2026, 'us', 4000, 3, 10000, 2, 2500, 1, '2026-12-13', '1200', 2000, 2, '2026-12-13', '1201',
        7000, 2, 3000, 1, '2026-12-19', '1300');
    insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction, direct_pac, direct_pac_count, direct_as_of, direct_filing_id) values
      ('00000000-0000-0000-0000-000000000001', 2026, 'az', 800, 1, '2026-12-18', 'az-7');

    insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 2024, 'us', 5000, 1, 0, 0, '2024-12-31', '900'),
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d1', 2026, 'us', 10000, 2, 0, 0, '2026-12-13', '1200'),
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d2', 2026, 'us', 2500, 1, 0, 0, '2026-12-13', '1199'),
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d3', 2026, 'us', 1500, 1, 0, 0, '2026-12-13', '1150'),
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d4', 2026, 'us', 0, 0, 1200, 1, '2026-12-13', '1201'),
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d5', 2026, 'az', 800, 1, 0, 0, '2026-12-18', 'az-7');
    insert into public.recipient_employer_totals (person_id, cycle, jurisdiction, employer, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-000000000001', 2026, 'us', 'ACME', 1500, 1, 0, 0, '2026-12-13', '1200'),
      ('00000000-0000-0000-0000-000000000001', 2026, 'us', '', 1000, 1, 800, 1, '2026-12-13', '1201');
    insert into public.recipient_state_totals (person_id, cycle, jurisdiction, state, direct, direct_count, earmarked, earmarked_count, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-000000000001', 2026, 'us', 'az', 4000, 3, 0, 0, '2026-12-13', '1200'),
      ('00000000-0000-0000-0000-000000000001', 2026, 'us', 'ca', 0, 0, 2000, 2, '2026-12-13', '1201');
    insert into public.recipient_spender_totals (person_id, committee_id, cycle, jurisdiction, supports, supports_count, opposes, opposes_count, as_of, source_filing_id) values
      ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c4', 2026, 'us', 7000, 2, 3000, 1, '2026-12-19', '1300');
    insert into public.fec_candidate_summaries (person_id, cycle, fec_candidate_id, coverage_end_on, receipts, individual_contributions, committee_contributions, as_of, source_file) values
      ('00000000-0000-0000-0000-000000000001', 2026, 'H6ZZ01001', '2026-09-30', 20000, 15000, 5000, '2026-12-19', 'weball26');
  `)
})

afterAll(async () => {
  await drop()
})

describe('official_record', () => {
  it('returns null for an unknown slug and a redirect for an FEC or Bioguide ID', async () => {
    expect(await record('nobody', 2026)).toBeNull()
    expect(await record('h6zz01001', 2026)).toEqual({ redirect: 'avery-lane' })
    expect(await record('L000999', null)).toEqual({ redirect: 'avery-lane' })
  })

  it('gives each kind of money its own figure, data date and filing for one cycle', async () => {
    const r = await record('avery-lane', 2026)
    expect(r.cycle).toBe(2026)
    expect(r.cycles).toEqual([2026, 2024])
    expect(r.money.map((m: { jurisdiction: string }) => m.jurisdiction)).toEqual(['us', 'az'])
    const t = r.money[0].totals
    expect(t).toMatchObject({
      direct_individual: 4000, direct_pac: 10000, direct_party: 2500, direct_as_of: '2026-12-13', direct_filing_id: '1200',
      earmarked: 2000, earmarked_as_of: '2026-12-13', earmarked_filing_id: '1201',
      outside_support: 7000, outside_oppose: 3000, outside_filing_id: '1300'
    })
    // No field of the result is a total across kinds.
    expect(Object.keys(t).filter(k => /total|receipts|sum/.test(k))).toEqual([])
  })

  it('adds one kind across cycles for career and keeps the newest cycle\'s filing', async () => {
    const t = (await record('avery-lane', null)).money[0].totals
    expect(t).toMatchObject({ direct_pac: 15000, direct_pac_count: 3, direct_individual: 5000, direct_as_of: '2026-12-13', direct_filing_id: '1200' })
    const pac = (await record('avery-lane', null)).money[0].pacs.find((p: { slug: string }) => p.slug === 'widget-pac')
    expect(pac).toMatchObject({ direct: 15000, direct_count: 3, filing_id: '1200' })
  })

  it('keeps state money in its own entry, never added to federal money', async () => {
    const [us, az] = (await record('avery-lane', 2026)).money
    expect(az.totals.direct_pac).toBe(800)
    expect(az.pacs.map((p: { slug: string }) => p.slug)).toEqual(['az-builders'])
    expect(us.totals.direct_pac).toBe(10000)
    expect(us.pacs.map((p: { slug: string }) => p.slug)).not.toContain('az-builders')
  })

  it('marks party committees, and lists named donors by direct and by conduit money', async () => {
    const m = (await record('avery-lane', 2026)).money[0]
    expect(m.pacs.map((p: { slug: string, is_party: boolean }) => [p.slug, p.is_party])).toEqual([['widget-pac', false], ['state-party', true]])
    expect(m.individuals.map((d: { slug: string }) => d.slug)).toEqual(['jo-direct', 'kim-conduit'])
    expect(m.individual_stats).toEqual({ count: 2, direct: 1500, direct_donors: 1, earmarked: 1200, earmarked_donors: 1 })
    expect(m.employer_stats).toMatchObject({ count: 2, direct: 2500, earmarked: 800 })
    expect(m.states).toHaveLength(2)
    expect(m.spenders[0]).toMatchObject({ slug: 'outside-group', supports: 7000, opposes: 3000 })
  })

  it('shows donor records merged by donor matching as one donor', async () => {
    await db.query(`
      insert into public.donors (id, slug, kind, name, employer, state, created_at) values
        ('00000000-0000-0000-0000-0000000000d6', 'jo-direct-2', 'individual', 'DIRECT, JOANNA', 'ACME CORP', 'az', now() + interval '1 day');
      insert into public.recipient_donor_totals (person_id, donor_id, cycle, jurisdiction, direct, direct_count, as_of, source_filing_id) values
        ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000d6', 2026, 'us', 1000, 1, '2026-12-13', '1210');
      insert into public.donor_canonical (donor_id, canonical_id) values
        ('00000000-0000-0000-0000-0000000000d6', '00000000-0000-0000-0000-0000000000d3');
    `)
    try {
      const m = (await record('avery-lane', 2026)).money[0]
      expect(m.individuals.map((d: { slug: string, direct: number }) => [d.slug, d.direct])).toEqual([['jo-direct', 2500], ['kim-conduit', 0]])
      expect(m.individual_stats.count).toBe(2)
    } finally {
      await db.query(`delete from public.donor_canonical where donor_id = '00000000-0000-0000-0000-0000000000d6';
        delete from public.recipient_donor_totals where donor_id = '00000000-0000-0000-0000-0000000000d6';
        delete from public.donors where id = '00000000-0000-0000-0000-0000000000d6'`)
    }
  })

  it('shows open doubts only, with the profile, terms, IDs, committees and campaign report', async () => {
    const r = await record('avery-lane', 2026)
    expect(r.doubts.map((d: { note: string }) => d.note)).toEqual(['Open doubt.'])
    expect(r.person).toMatchObject({ slug: 'avery-lane', full_name: 'Avery Lane' })
    expect(r.terms).toHaveLength(1)
    expect(r.ids).toHaveLength(3)
    expect(r.committees).toEqual([expect.objectContaining({ fec_id: 'C00000001', cycle: 2026, designation: 'P' })])
    expect(r.summaries).toEqual([expect.objectContaining({ receipts: 20000, source_file: 'weball26' })])
  })
})
