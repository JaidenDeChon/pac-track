import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ingest, JOB } from '../../ingest/jobs/az-contributions.ts'
import { loadCommittees, loadLinks, toCommittees, toLinks } from '../../ingest/jobs/fec-committees.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { BREWER, BREWER_MASTER, FONTES, fixtureApi, OFFICEHOLDER, Q1, Q2, Q3, Q4_2024, SMITH, TRANSACTIONS_2024, TRANSACTIONS_2026 } from '../ingest/az-contributions.fixtures'
import { CCL, CM, LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>
let firstRun: { rows: number, asOf: string | null }

const AS_OF = '2026-12-18'
const TABLES = [
  'committees', 'people', 'person_ids', 'committee_candidates', 'state_filings', 'donors', 'donor_aliases', 'contributions',
  'recipient_donor_totals', 'recipient_employer_totals', 'recipient_state_totals', 'recipient_cycle_totals'
]

async function run(transactions?: Parameters<typeof fixtureApi>[0], asOf = AS_OF) {
  const { get } = fixtureApi(transactions)
  return withRun(db, JOB, d => ingest(d, get, { asOf, pageSize: 4, concurrency: 2 }))
}

async function counts(): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (const t of TABLES) out[t] = Number((await db.query(`select count(*) from public.${t}`)).rows[0].count)
  return out
}

/** Every federal row of the shared tables, to check the job leaves them alone. */
async function federal() {
  const q = async (sql: string) => (await db.query(sql)).rows
  return {
    committees: await q(`select id, slug, name, as_of::text from public.committees where jurisdiction = 'us' order by id`),
    donors: await q(`select id, slug, name from public.donors where source_key like 'fec-%' or committee_id in (select id from public.committees where jurisdiction = 'us') order by id`),
    contributions: await q(`select source_txn_id, amount::text from public.contributions where source_txn_id like 'fec-%' order by 1`),
    cycle: await q(`select person_id, direct_individual::text, direct_filing_id from public.recipient_cycle_totals where jurisdiction = 'us' order by 1`),
    donorTotals: await q(`select person_id, donor_id, direct::text from public.recipient_donor_totals where jurisdiction = 'us' order by 1, 2`),
    employers: await q(`select person_id, employer, direct::text from public.recipient_employer_totals where jurisdiction = 'us' order by 1, 2`),
    states: await q(`select person_id, state, direct::text from public.recipient_state_totals where jurisdiction = 'us' order by 1, 2`)
  }
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await loadPeople(db, toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL)))
  await loadCommittees(db, toCommittees(CM, '2026-12-16'))
  await loadLinks(db, toLinks(CCL))
  // Federal money for the federal John Smith, as the FEC jobs would leave it.
  // The donor's slug is the one the Arizona Jane Doe would want.
  await db.query(`
    with smith as (select id from public.people where slug = 'john-smith'),
      cmte as (select id from public.committees where fec_id = 'C00100002'),
      donor as (insert into public.donors (source_key, slug, kind, name, state) values ('fec-indiv:abc', 'jane-doe', 'individual', 'DOE, JANE', 'az') returning id),
      c as (insert into public.contributions (cycle, recipient_committee_id, recipient_person_id, donor_id, amount, filing_id, source_txn_id, as_of)
        select 2026, cmte.id, smith.id, donor.id, 1500, '101', 'fec-1', '2026-12-13' from smith, cmte, donor returning 1),
      t as (insert into public.recipient_donor_totals (person_id, donor_id, cycle, direct, direct_count, as_of, source_filing_id)
        select smith.id, donor.id, 2026, 1500, 1, '2026-12-13', '101' from smith, donor returning 1),
      e as (insert into public.recipient_employer_totals (person_id, cycle, employer, direct, direct_count, as_of, source_filing_id)
        select id, 2026, 'NOT EMPLOYED', 40, 1, '2026-12-13', '101' from smith returning 1),
      s as (insert into public.recipient_state_totals (person_id, cycle, state, direct, direct_count, as_of, source_filing_id)
        select id, 2026, 'az', 1540, 2, '2026-12-13', '101' from smith returning 1)
    insert into public.recipient_cycle_totals (person_id, cycle, direct_individual, direct_individual_count, direct_as_of, direct_filing_id)
    select id, 2026, 1540, 2, '2026-12-13', '101' from smith`)
})

afterAll(async () => {
  await drop?.()
})

describe('Arizona contributions ingest', () => {
  let fecBefore: Awaited<ReturnType<typeof federal>>

  beforeAll(async () => {
    fecBefore = await federal()
    firstRun = await run()
  })

  it('records the run', async () => {
    expect(firstRun.asOf).toBe(AS_OF)
    expect(firstRun.rows).toBeGreaterThan(0)
    const { rows } = await db.query(`select status, data_as_of::text from public.ingest_runs where source = $1`, [JOB])
    expect(rows).toEqual([{ status: 'succeeded', data_as_of: AS_OF }])
  })

  it('loads candidate committees by Secretary of State ID, and PACs and parties by name', async () => {
    const { rows } = await db.query(`
      select state_filer_id, source_key, filer_type, slug, name, office_name, party, state, as_of::text, fec_id
      from public.committees where jurisdiction = 'az' order by slug`)
    expect(rows).toEqual([
      { state_filer_id: String(FONTES), source_key: null, filer_type: 'candidate', slug: 'fontes-for-az', name: 'Fontes for AZ', office_name: 'Secretary of State', party: 'DEM', state: 'az', as_of: AS_OF, fec_id: null },
      { state_filer_id: String(SMITH), source_key: null, filer_type: 'candidate', slug: 'john-smith-for-state-senate', name: 'John Smith For State Senate', office_name: 'State Senator - District No. 7', party: 'UNK', state: 'az', as_of: AS_OF, fec_id: null },
      {
        state_filer_id: null, source_key: 'az-name:NATIONAL FEDERATION OF INDEPENDENT BUSINESS ARIZONA POLITICAL ACTION COMMITTEE', filer_type: 'pac',
        slug: 'national-federation-of-independent-business-arizona-political-action-committee',
        name: 'National Federation of Independent Business Arizona Political Action Committee', office_name: null, party: null, state: null, as_of: AS_OF, fec_id: null
      },
      { state_filer_id: null, source_key: 'az-name:REPUBLICAN LEGISLATIVE DISTRICT 4', filer_type: 'party', slug: 'republican-legislative-district-4', name: 'Republican Legislative District 4', office_name: null, party: null, state: null, as_of: AS_OF, fec_id: null },
      { state_filer_id: String(BREWER), source_key: null, filer_type: 'candidate', slug: 'river-brewer-for-state-representative-district-1', name: 'River Brewer For State Representative - District 1', office_name: 'State Representative - District 1', party: 'REP', state: 'az', as_of: AS_OF, fec_id: null }
    ])
    const skipped = await db.query(`select 1 from public.committees where state_filer_id = $1`, [String(OFFICEHOLDER)])
    expect(skipped.rows).toEqual([])
  })

  it('creates a person per candidate, keyed by master committee ID, never matched to federal people by name', async () => {
    const { rows } = await db.query(`
      select pi.value, p.slug, p.full_name, p.first_name, p.last_name,
        (select count(*)::int from public.person_ids o where o.person_id = p.id) as ids,
        array(select c.state_filer_id || ':' || cc.cycle || ':' || cc.designation from public.committee_candidates cc
          join public.committees c on c.id = cc.committee_id where cc.person_id = p.id order by 1) as committees
      from public.person_ids pi join public.people p on p.id = pi.person_id
      where pi.scheme = 'az_sos' order by pi.value`)
    expect(rows).toEqual([
      { value: String(FONTES), slug: 'adrian-fontes', full_name: 'Adrian Fontes', first_name: 'Adrian', last_name: 'Fontes', ids: 1, committees: [`${FONTES}:2024:P`, `${FONTES}:2026:P`] },
      { value: String(SMITH), slug: 'john-smith-az', full_name: 'John Smith', first_name: 'John', last_name: 'Smith', ids: 1, committees: [`${SMITH}:2026:P`] },
      { value: String(BREWER_MASTER), slug: 'river-brewer', full_name: 'River Brewer', first_name: 'River', last_name: 'Brewer', ids: 1, committees: [`${BREWER}:2026:P`] }
    ])
    const terms = await db.query(`select count(*)::int as n from public.terms where jurisdiction = 'az'`)
    expect(terms.rows).toEqual([{ n: 0 }])
  })

  it('keeps the reports it credits money to', async () => {
    const { rows } = await db.query(`
      select f.filing_id, c.state_filer_id, f.name, f.period_end::text, f.filed_on::text, f.url, f.as_of::text
      from public.state_filings f join public.committees c on c.id = f.committee_id order by f.period_end`)
    expect(rows).toEqual([
      { filing_id: `az:${Q4_2024}`, state_filer_id: String(FONTES), name: '2024 - Quarter 4', period_end: '2025-01-15', filed_on: '2025-01-15', url: `https://seethemoney.az.gov/PublicReports/2025/${Q4_2024}.pdf`, as_of: AS_OF },
      { filing_id: `az:${Q1}`, state_filer_id: String(FONTES), name: '2026 - Quarter 1', period_end: '2026-04-15', filed_on: '2026-04-15', url: `https://seethemoney.az.gov/PublicReports/2026/${Q1}.pdf`, as_of: AS_OF },
      { filing_id: `az:${Q2}`, state_filer_id: String(FONTES), name: '2026 - Quarter 2', period_end: '2026-07-15', filed_on: '2026-07-15', url: `https://seethemoney.az.gov/PublicReports/2026/${Q2}.pdf`, as_of: AS_OF },
      { filing_id: `az:${Q3}`, state_filer_id: String(FONTES), name: '2026 - Quarter 3', period_end: '2026-10-15', filed_on: '2026-10-15', url: `https://seethemoney.az.gov/PublicReports/2026/${Q3}.pdf`, as_of: AS_OF }
    ])
  })

  it('writes cycle totals with direct kinds apart and nothing else', async () => {
    const { rows } = await db.query(`
      select p.slug, t.cycle, t.direct_individual::text, t.direct_individual_count, t.direct_pac::text, t.direct_pac_count,
        t.direct_party::text, t.direct_party_count, t.direct_as_of::text, t.direct_filing_id,
        t.earmarked::text, t.earmarked_as_of, t.outside_support::text, t.outside_oppose::text, t.outside_as_of
      from public.recipient_cycle_totals t join public.people p on p.id = t.person_id
      where t.jurisdiction = 'az' order by t.cycle, p.slug`)
    const rest = { earmarked: '0.00', earmarked_as_of: null, outside_support: '0.00', outside_oppose: '0.00', outside_as_of: null, direct_as_of: AS_OF }
    expect(rows).toEqual([
      { slug: 'adrian-fontes', cycle: 2024, direct_individual: '300.00', direct_individual_count: 1, direct_pac: '0.00', direct_pac_count: 0, direct_party: '0.00', direct_party_count: 0, direct_filing_id: `az:${Q4_2024}`, ...rest },
      { slug: 'adrian-fontes', cycle: 2026, direct_individual: '3370.00', direct_individual_count: 7, direct_pac: '2300.00', direct_pac_count: 2, direct_party: '0.00', direct_party_count: 0, direct_filing_id: `az:${Q3}`, ...rest },
      { slug: 'john-smith-az', cycle: 2026, direct_individual: '100.00', direct_individual_count: 1, direct_pac: '0.00', direct_pac_count: 0, direct_party: '0.00', direct_party_count: 0, direct_filing_id: `az:committee:${SMITH}`, ...rest },
      { slug: 'river-brewer', cycle: 2026, direct_individual: '1250.00', direct_individual_count: 2, direct_pac: '0.00', direct_pac_count: 0, direct_party: '7500.00', direct_party_count: 1, direct_filing_id: `az:committee:${BREWER}`, ...rest }
    ])
  })

  it('names donors at the threshold and every PAC and party, with rows and totals', async () => {
    const donors = await db.query(`
      select d.kind, d.slug, d.name, d.employer, d.city, d.state, coalesce(d.source_key like 'az-indiv:%', false) as keyed, c.source_key as committee
      from public.donors d left join public.committees c on c.id = d.committee_id
      where d.source_key like 'az-%' or c.jurisdiction = 'az' order by d.slug`)
    expect(donors.rows).toEqual([
      { kind: 'individual', slug: 'jane-doe-az', name: 'Doe, Jane', employer: 'Acme Corp', city: 'Phoenix', state: 'az', keyed: true, committee: null },
      { kind: 'committee', slug: 'national-federation-of-independent-business-arizona-political-action-committee', name: 'National Federation of Independent Business Arizona Political Action Committee', employer: null, city: null, state: null, keyed: false, committee: 'az-name:NATIONAL FEDERATION OF INDEPENDENT BUSINESS ARIZONA POLITICAL ACTION COMMITTEE' },
      { kind: 'committee', slug: 'republican-legislative-district-4', name: 'Republican Legislative District 4', employer: null, city: null, state: null, keyed: false, committee: 'az-name:REPUBLICAN LEGISLATIVE DISTRICT 4' },
      { kind: 'individual', slug: 'yu-kim', name: 'Kim, Yu', employer: 'City of Tempe', city: 'Tempe', state: 'az', keyed: true, committee: null }
    ])
    const contributions = await db.query(`
      select d.slug as donor, p.slug as recipient, c.cycle, c.amount::text, c.contributed_on::text, c.filing_id, c.memo, c.as_of::text,
        c.source_txn_id ~ '^az:2026:[0-9]+:[0-9a-f]{12}:1$' as txn
      from public.contributions c join public.donors d on d.id = c.donor_id join public.people p on p.id = c.recipient_person_id
      where c.source_txn_id like 'az:%' order by c.contributed_on, d.slug`)
    expect(contributions.rows).toEqual([
      { donor: 'jane-doe-az', recipient: 'adrian-fontes', cycle: 2026, amount: '600.00', contributed_on: '2026-01-15', filing_id: `az:${Q1}`, memo: null, as_of: AS_OF, txn: true },
      { donor: 'jane-doe-az', recipient: 'adrian-fontes', cycle: 2026, amount: '500.00', contributed_on: '2026-05-01', filing_id: `az:${Q2}`, memo: null, as_of: AS_OF, txn: true },
      { donor: 'jane-doe-az', recipient: 'adrian-fontes', cycle: 2026, amount: '-100.00', contributed_on: '2026-06-01', filing_id: `az:${Q2}`, memo: null, as_of: AS_OF, txn: true },
      { donor: 'jane-doe-az', recipient: 'river-brewer', cycle: 2026, amount: '1200.00', contributed_on: '2026-08-01', filing_id: `az:committee:${BREWER}`, memo: null, as_of: AS_OF, txn: true },
      { donor: 'national-federation-of-independent-business-arizona-political-action-committee', recipient: 'adrian-fontes', cycle: 2026, amount: '300.00', contributed_on: '2026-09-15', filing_id: `az:${Q3}`, memo: 'Event space', as_of: AS_OF, txn: true },
      { donor: 'national-federation-of-independent-business-arizona-political-action-committee', recipient: 'adrian-fontes', cycle: 2026, amount: '2000.00', contributed_on: '2026-09-30', filing_id: `az:${Q3}`, memo: null, as_of: AS_OF, txn: true },
      { donor: 'republican-legislative-district-4', recipient: 'river-brewer', cycle: 2026, amount: '7500.00', contributed_on: '2026-09-30', filing_id: `az:committee:${BREWER}`, memo: null, as_of: AS_OF, txn: true },
      { donor: 'yu-kim', recipient: 'adrian-fontes', cycle: 2026, amount: '1500.00', contributed_on: '2026-11-01', filing_id: `az:${Q3}`, memo: null, as_of: AS_OF, txn: true }
    ])
    const totals = await db.query(`
      select d.slug as donor, p.slug as recipient, t.direct::text, t.direct_count, t.earmarked::text, t.first_on::text, t.last_on::text, t.source_filing_id
      from public.recipient_donor_totals t join public.donors d on d.id = t.donor_id join public.people p on p.id = t.person_id
      where t.jurisdiction = 'az' order by d.slug, p.slug`)
    expect(totals.rows).toEqual([
      { donor: 'jane-doe-az', recipient: 'adrian-fontes', direct: '1000.00', direct_count: 2, earmarked: '0.00', first_on: '2026-01-15', last_on: '2026-05-01', source_filing_id: `az:${Q2}` },
      { donor: 'jane-doe-az', recipient: 'river-brewer', direct: '1200.00', direct_count: 1, earmarked: '0.00', first_on: '2026-08-01', last_on: '2026-08-01', source_filing_id: `az:committee:${BREWER}` },
      { donor: 'national-federation-of-independent-business-arizona-political-action-committee', recipient: 'adrian-fontes', direct: '2300.00', direct_count: 2, earmarked: '0.00', first_on: '2026-09-15', last_on: '2026-09-30', source_filing_id: `az:${Q3}` },
      { donor: 'republican-legislative-district-4', recipient: 'river-brewer', direct: '7500.00', direct_count: 1, earmarked: '0.00', first_on: '2026-09-30', last_on: '2026-09-30', source_filing_id: `az:committee:${BREWER}` },
      { donor: 'yu-kim', recipient: 'adrian-fontes', direct: '1500.00', direct_count: 1, earmarked: '0.00', first_on: '2026-11-01', last_on: '2026-11-01', source_filing_id: `az:${Q3}` }
    ])
    const aliases = await db.query(`
      select a.raw_name, a.raw_employer from public.donor_aliases a join public.donors d on d.id = a.donor_id
      where d.source_key like 'az-indiv:%' order by a.raw_name collate "C", a.raw_employer collate "C"`)
    expect(aliases.rows).toEqual([
      { raw_name: 'Doe, Jane', raw_employer: 'ACME, INC.' },
      { raw_name: 'Doe, Jane', raw_employer: 'Acme Corp' },
      { raw_name: 'Kim, Yu', raw_employer: 'City of Tempe' }
    ])
  })

  it('sums smaller donors by employer and all itemized individual money by state', async () => {
    const employers = await db.query(`
      select p.slug, t.cycle, t.employer, t.direct::text, t.direct_count, t.source_filing_id
      from public.recipient_employer_totals t join public.people p on p.id = t.person_id
      where t.jurisdiction = 'az' order by t.cycle, p.slug, t.employer`)
    expect(employers.rows).toEqual([
      { slug: 'adrian-fontes', cycle: 2024, employer: '', direct: '300.00', direct_count: 1, source_filing_id: `az:${Q4_2024}` },
      { slug: 'adrian-fontes', cycle: 2026, employer: 'NOT EMPLOYED', direct: '270.00', direct_count: 3, source_filing_id: `az:${Q3}` },
      { slug: 'adrian-fontes', cycle: 2026, employer: 'SELF-EMPLOYED', direct: '600.00', direct_count: 1, source_filing_id: `az:${Q3}` },
      { slug: 'john-smith-az', cycle: 2026, employer: '', direct: '100.00', direct_count: 1, source_filing_id: `az:committee:${SMITH}` },
      { slug: 'river-brewer', cycle: 2026, employer: '', direct: '50.00', direct_count: 1, source_filing_id: `az:committee:${BREWER}` }
    ])
    const states = await db.query(`
      select p.slug, t.cycle, t.state, t.direct::text, t.direct_count
      from public.recipient_state_totals t join public.people p on p.id = t.person_id
      where t.jurisdiction = 'az' order by t.cycle, p.slug, t.state`)
    expect(states.rows).toEqual([
      { slug: 'adrian-fontes', cycle: 2024, state: 'az', direct: '300.00', direct_count: 1 },
      { slug: 'adrian-fontes', cycle: 2026, state: 'az', direct: '2770.00', direct_count: 6 },
      { slug: 'adrian-fontes', cycle: 2026, state: 'ca', direct: '600.00', direct_count: 1 },
      { slug: 'john-smith-az', cycle: 2026, state: 'az', direct: '100.00', direct_count: 1 },
      { slug: 'river-brewer', cycle: 2026, state: '', direct: '50.00', direct_count: 1 },
      { slug: 'river-brewer', cycle: 2026, state: 'az', direct: '1200.00', direct_count: 1 }
    ])
  })

  it('leaves federal rows alone', async () => {
    expect(await federal()).toEqual(fecBefore)
    expect(fecBefore.contributions).toHaveLength(1)
    expect(fecBefore.cycle).toHaveLength(1)
  })

  it('is idempotent and keeps IDs and slugs', async () => {
    const snapshot = async () => (await db.query(`
      select 'd' as t, id::text, slug from public.donors union all
      select 'p', id::text, slug from public.people union all
      select 'c', id::text, slug from public.committees order by 1, 2`)).rows
    const before = { counts: await counts(), ids: await snapshot() }
    await db.query(`update public.people set slug = 'adrian-fontes-az' where slug = 'adrian-fontes'`)
    await run(undefined, '2026-12-19')
    expect(await counts()).toEqual(before.counts)
    const after = await snapshot()
    expect(after.map(r => r.id)).toEqual(before.ids.map(r => r.id))
    expect(after.map(r => r.slug)).toContain('adrian-fontes-az')
    const dates = await db.query(`select distinct as_of::text from public.contributions where source_txn_id like 'az:%'`)
    expect(dates.rows).toEqual([{ as_of: '2026-12-19' }])
    expect(await federal()).toEqual(fecBefore)
  })

  it('removes a donor who falls below the threshold and replaces the cycle\'s rows', async () => {
    await run({ 44: TRANSACTIONS_2026.filter(t => t.transactionLastName !== 'Kim'), 43: TRANSACTIONS_2024 })
    const { rows } = await db.query(`select slug from public.donors where source_key like 'az-indiv:%' order by slug`)
    expect(rows).toEqual([{ slug: 'jane-doe-az' }])
    const contributions = await db.query(`select count(*)::int as n from public.contributions where source_txn_id like 'az:%'`)
    expect(contributions.rows).toEqual([{ n: 7 }])
    const fontes = await db.query(`
      select t.direct_individual::text from public.recipient_cycle_totals t join public.person_ids pi on pi.person_id = t.person_id
      where pi.scheme = 'az_sos' and pi.value = $1 and t.cycle = 2026 and t.jurisdiction = 'az'`, [String(FONTES)])
    expect(fontes.rows).toEqual([{ direct_individual: '1870.00' }])
    expect(await federal()).toEqual(fecBefore)
  })
})
