import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DuckDBConnection } from '@duckdb/node-api'
import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCommittees, loadLinks, toCommittees, toLinks } from '../../ingest/jobs/fec-committees.ts'
import { INDIV_COLUMNS, ingestCycle, OTH_COLUMNS, PAS2_COLUMNS, textToParquet, type Source } from '../../ingest/jobs/fec-contributions.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { openDuckDb } from '../../ingest/lib/duckdb.ts'
import { CM_EXTRA, INDIV, OTH, PAS2 } from '../ingest/fec-contributions.fixtures'
import { CCL, CM, LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>
let duck: DuckDBConnection
let closeDuck: () => void
let dir: string

const count = async (table: string) => Number((await db.query(`select count(*) from public.${table}`)).rows[0].count)

async function sources(indiv: string, pas2: string, oth: string, asOf = '2026-12-13'): Promise<[Source, Source, Source]> {
  writeFileSync(join(dir, 'indiv.txt'), Buffer.from(indiv, 'latin1'))
  writeFileSync(join(dir, 'pas2.txt'), Buffer.from(pas2, 'latin1'))
  writeFileSync(join(dir, 'oth.txt'), Buffer.from(oth, 'latin1'))
  await textToParquet(duck, join(dir, 'indiv.txt'), join(dir, 'indiv.parquet'), INDIV_COLUMNS)
  await textToParquet(duck, join(dir, 'pas2.txt'), join(dir, 'pas2.parquet'), PAS2_COLUMNS)
  await textToParquet(duck, join(dir, 'oth.txt'), join(dir, 'oth.parquet'), OTH_COLUMNS)
  return [
    { parquet: join(dir, 'indiv.parquet'), asOf },
    { parquet: join(dir, 'pas2.parquet'), asOf: '2026-12-12' },
    { parquet: join(dir, 'oth.parquet'), asOf: '2026-12-14' }
  ]
}

async function ingest(indiv = INDIV, pas2 = PAS2, oth = OTH, cycle = 2026) {
  const [i, p, o] = await sources(indiv, pas2, oth)
  return withRun(db, 'fec-contributions', async (d) => {
    const c = await ingestCycle(d, duck, cycle, i, p, o)
    return { rows: c.contributions + c.earmarks, asOf: i.asOf }
  })
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  dir = mkdtempSync(join(tmpdir(), 'pt-fec-db-'))
  ;({ duck, close: closeDuck } = await openDuckDb(join(dir, 'tmp')))
  const people = toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL))
  await loadPeople(db, people)
  await loadCommittees(db, toCommittees(`${CM}\n${CM_EXTRA}`, '2026-12-16'))
  await loadLinks(db, toLinks(CCL))
  // Smith's earlier campaign committee (rule 12), linked for 2024.
  await db.query(`
    insert into public.committee_candidates (committee_id, person_id, cycle, designation)
    select c.id, cc.person_id, 2024, 'P' from public.committees c, public.committee_candidates cc
    join public.committees s on s.id = cc.committee_id
    where c.fec_id = 'C00100003' and s.fec_id = 'C00100002' and cc.cycle = 2026
    limit 1`)
  // A row the outside spending job owns: its columns must survive this job.
  await db.query(`
    insert into public.recipient_cycle_totals (person_id, cycle, outside_support, outside_support_count, outside_as_of, outside_filing_id)
    select person_id, 2026, 7777, 3, '2026-12-10', 'SE-1' from public.committee_candidates cc
    join public.committees c on c.id = cc.committee_id where c.fec_id = 'C00100002'`)
  await ingest()
})

afterAll(async () => {
  closeDuck?.()
  if (dir) rmSync(dir, { recursive: true, force: true })
  await drop?.()
})

const totals = () => db.query(`
  select p.slug, t.direct_individual::text, t.direct_individual_count, t.direct_pac::text, t.direct_party::text,
    t.earmarked::text, t.earmarked_count, t.direct_as_of::text, t.direct_filing_id, t.earmarked_as_of::text,
    t.earmarked_filing_id, t.outside_support::text, t.outside_as_of::text, t.outside_filing_id
  from public.recipient_cycle_totals t join public.people p on p.id = t.person_id where t.jurisdiction = 'us' order by p.slug`)

describe('FEC contributions ingest', () => {
  it('loads money from the candidate\'s own other campaign committee as its own figure (rule 12)', async () => {
    const { rows } = await db.query(`
      select p.slug, t.own_committee_transfers::text as own, t.own_committee_transfers_count as n,
        t.own_transfers_as_of::text as as_of, t.own_transfers_filing_id as filing, t.direct_pac::text as pac
      from public.recipient_cycle_totals t join public.people p on p.id = t.person_id
      where t.jurisdiction = 'us' and p.slug = 'john-smith'`)
    expect(rows).toEqual([{ slug: 'john-smith', own: '2500.00', n: 1, as_of: '2026-12-12', filing: '308', pac: '4750.00' }])
    const donors = await db.query(`
      select count(*)::int as n from public.recipient_donor_totals t
      join public.donors d on d.id = t.donor_id join public.committees c on c.id = d.committee_id
      where c.fec_id = 'C00100003'`)
    expect(donors.rows[0].n).toBe(0)
  })

  it('writes the direct and earmarked columns of cycle totals, leaving outside spending alone', async () => {
    expect((await totals()).rows).toEqual([
      {
        slug: 'john-smith', direct_individual: '1850.00', direct_individual_count: 5, direct_pac: '4750.00', direct_party: '5000.00',
        earmarked: '1100.00', earmarked_count: 3, direct_as_of: '2026-12-12', direct_filing_id: '302',
        earmarked_as_of: '2026-12-13', earmarked_filing_id: '105',
        outside_support: '7777.00', outside_as_of: '2026-12-10', outside_filing_id: 'SE-1'
      },
      {
        slug: 'maria-cantwell', direct_individual: '3250.00', direct_individual_count: 2, direct_pac: '0.00', direct_party: '0.00',
        earmarked: '1500.00', earmarked_count: 2, direct_as_of: '2026-12-12', direct_filing_id: '112',
        earmarked_as_of: '2026-12-13', earmarked_filing_id: '113',
        outside_support: '0.00', outside_as_of: null, outside_filing_id: null
      }
    ])
  })

  it('keeps self-funding, JFC transfers and coordinated party spending as separate figures', async () => {
    const { rows } = await db.query(`
      select p.slug, t.candidate_contributions::text, t.candidate_contributions_count, t.candidate_loans::text,
        t.candidate_loan_repayments::text, t.self_as_of::text, t.self_filing_id, t.jfc_transfers::text, t.jfc_transfers_count,
        t.jfc_as_of::text, t.jfc_filing_id, t.coordinated_party::text, t.coordinated_as_of::text, t.coordinated_filing_id
      from public.recipient_cycle_totals t join public.people p on p.id = t.person_id where t.jurisdiction = 'us' order by p.slug`)
    expect(rows).toEqual([
      {
        slug: 'john-smith', candidate_contributions: '5000.00', candidate_contributions_count: 1, candidate_loans: '10000.00',
        candidate_loan_repayments: '4000.00', self_as_of: '2026-12-13', self_filing_id: '107', jfc_transfers: '3000.00',
        jfc_transfers_count: 1, jfc_as_of: '2026-12-14', jfc_filing_id: '106', coordinated_party: '10000.00',
        coordinated_as_of: '2026-12-12', coordinated_filing_id: '307'
      },
      {
        slug: 'maria-cantwell', candidate_contributions: '0.00', candidate_contributions_count: 0, candidate_loans: '0.00',
        candidate_loan_repayments: '0.00', self_as_of: '2026-12-13', self_filing_id: null, jfc_transfers: '0.00',
        jfc_transfers_count: 0, jfc_as_of: '2026-12-14', jfc_filing_id: null, coordinated_party: '0.00',
        coordinated_as_of: '2026-12-12', coordinated_filing_id: null
      }
    ])
  })

  it('names individual donors above the threshold and committee donors', async () => {
    const { rows } = await db.query(`select kind, slug, name, employer, city, state, source_key is not null as keyed from public.donors order by slug`)
    expect(rows).toEqual([
      { kind: 'committee', slug: 'acme-corp-pac', name: 'ACME CORP PAC', employer: null, city: null, state: null, keyed: false },
      { kind: 'committee', slug: 'hallmark-cards-inc-pac-hallpac', name: 'HALLMARK CARDS, INC. PAC (HALLPAC)', employer: null, city: null, state: null, keyed: false },
      { kind: 'committee', slug: 'hallmark-cards-inc-pac-hallpac-c00000060', name: 'HALLMARK CARDS, INC. PAC (HALLPAC)', employer: null, city: null, state: null, keyed: false },
      { kind: 'individual', slug: 'jane-doe', name: 'DOE, JANE', employer: 'ACME, INC.', city: 'PHOENIX', state: 'az', keyed: true },
      { kind: 'individual', slug: 'john-q-public', name: 'PUBLIC, JOHN Q', employer: 'RETIRED', city: 'SEATTLE', state: 'wa', keyed: true },
      { kind: 'committee', slug: 'republican-national-committee', name: 'REPUBLICAN NATIONAL COMMITTEE', employer: null, city: null, state: null, keyed: false },
      { kind: 'individual', slug: 'yu-kim', name: 'KIM, YU', employer: 'CITY OF TACOMA', city: 'TACOMA', state: 'wa', keyed: true }
    ])
    const aliases = await db.query(`select raw_name, method, confidence::text from public.donor_aliases order by raw_name`)
    expect(aliases.rows).toEqual([
      { raw_name: 'DOE, JANE', method: 'exact', confidence: '1.000' },
      { raw_name: 'Doe, Jane Mrs.', method: 'exact', confidence: '1.000' },
      { raw_name: 'KIM, YU', method: 'exact', confidence: '1.000' },
      { raw_name: 'PUBLIC, JOHN Q', method: 'exact', confidence: '1.000' }
    ])
  })

  it('stores rows only for named donor and recipient pairs, with filing and date', async () => {
    const { rows } = await db.query(`
      select d.slug as donor, p.slug as recipient, c.amount::text, c.contributed_on::text, c.filing_id, c.source_txn_id, c.as_of::text
      from public.contributions c join public.donors d on d.id = c.donor_id join public.people p on p.id = c.recipient_person_id
      order by c.source_txn_id`)
    expect(rows).toEqual([
      { donor: 'hallmark-cards-inc-pac-hallpac', recipient: 'john-smith', amount: '5000.00', contributed_on: '2026-03-01', filing_id: '300', source_txn_id: 'fec-101', as_of: '2026-12-12' },
      { donor: 'hallmark-cards-inc-pac-hallpac', recipient: 'john-smith', amount: '-1000.00', contributed_on: '2026-03-15', filing_id: '301', source_txn_id: 'fec-102', as_of: '2026-12-12' },
      { donor: 'republican-national-committee', recipient: 'john-smith', amount: '5000.00', contributed_on: '2026-04-01', filing_id: '302', source_txn_id: 'fec-103', as_of: '2026-12-12' },
      { donor: 'acme-corp-pac', recipient: 'john-smith', amount: '1000.00', contributed_on: '2026-06-10', filing_id: '290', source_txn_id: 'fec-109', as_of: '2026-12-12' },
      { donor: 'acme-corp-pac', recipient: 'john-smith', amount: '500.00', contributed_on: '2026-07-01', filing_id: '291', source_txn_id: 'fec-110', as_of: '2026-12-12' },
      { donor: 'hallmark-cards-inc-pac-hallpac-c00000060', recipient: 'john-smith', amount: '-750.00', contributed_on: '2026-02-01', filing_id: '292', source_txn_id: 'fec-113', as_of: '2026-12-12' },
      { donor: 'john-q-public', recipient: 'maria-cantwell', amount: '3300.00', contributed_on: '2026-06-01', filing_id: '110', source_txn_id: 'fec-14', as_of: '2026-12-13' },
      { donor: 'john-q-public', recipient: 'maria-cantwell', amount: '-300.00', contributed_on: '2026-06-15', filing_id: '111', source_txn_id: 'fec-15', as_of: '2026-12-13' },
      { donor: 'jane-doe', recipient: 'john-smith', amount: '600.00', contributed_on: '2026-01-15', filing_id: '102', source_txn_id: 'fec-2', as_of: '2026-12-13' },
      { donor: 'yu-kim', recipient: 'maria-cantwell', amount: '250.00', contributed_on: '2026-08-01', filing_id: '112', source_txn_id: 'fec-20', as_of: '2026-12-13' },
      { donor: 'jane-doe', recipient: 'john-smith', amount: '500.00', contributed_on: '2026-03-01', filing_id: '101', source_txn_id: 'fec-3', as_of: '2026-12-13' }
    ])
    const earmarks = await db.query(`
      select d.slug as donor, c.fec_id as conduit, e.amount::text, e.filing_id, e.memo
      from public.conduit_earmarks e join public.donors d on d.id = e.donor_id left join public.committees c on c.id = e.conduit_committee_id
      order by e.source_txn_id`)
    expect(earmarks.rows).toEqual([
      { donor: 'john-q-public', conduit: null, amount: '500.00', filing_id: '111', memo: 'EARMARK VIA FOURTHWALL, INC. ON 2026-07-01' },
      { donor: 'yu-kim', conduit: 'C00401224', amount: '2000.00', filing_id: '112', memo: null },
      { donor: 'yu-kim', conduit: null, amount: '-1000.00', filing_id: '113', memo: null },
      { donor: 'jane-doe', conduit: 'C00401224', amount: '200.00', filing_id: '101', memo: '* EARMARKED CONTRIBUTION: SEE BELOW' }
    ])
  })

  it('keeps per-donor and per-employer totals with direct and earmarked apart', async () => {
    const donors = await db.query(`
      select d.slug as donor, p.slug as recipient, t.direct::text, t.direct_count, t.earmarked::text, t.earmarked_count,
        t.jfc::text, t.jfc_count, t.first_on::text, t.last_on::text, t.as_of::text, t.source_filing_id
      from public.recipient_donor_totals t join public.donors d on d.id = t.donor_id join public.people p on p.id = t.person_id
      order by d.slug`)
    const none = { earmarked: '0.00', earmarked_count: 0, jfc: '0.00', jfc_count: 0 }
    expect(donors.rows).toEqual([
      { donor: 'acme-corp-pac', recipient: 'john-smith', direct: '1500.00', direct_count: 2, ...none, jfc: '1800.00', jfc_count: 1, first_on: '2026-06-10', last_on: '2026-10-05', as_of: '2026-12-12', source_filing_id: '291' },
      { donor: 'hallmark-cards-inc-pac-hallpac', recipient: 'john-smith', direct: '4000.00', direct_count: 1, ...none, first_on: '2026-03-01', last_on: '2026-03-15', as_of: '2026-12-12', source_filing_id: '301' },
      { donor: 'hallmark-cards-inc-pac-hallpac-c00000060', recipient: 'john-smith', direct: '-750.00', direct_count: 0, ...none, first_on: '2026-02-01', last_on: '2026-02-01', as_of: '2026-12-12', source_filing_id: '292' },
      { donor: 'jane-doe', recipient: 'john-smith', direct: '1100.00', direct_count: 2, earmarked: '200.00', earmarked_count: 1, jfc: '0.00', jfc_count: 0, first_on: '2026-01-15', last_on: '2026-04-01', as_of: '2026-12-13', source_filing_id: '102' },
      { donor: 'john-q-public', recipient: 'maria-cantwell', direct: '3000.00', direct_count: 1, earmarked: '500.00', earmarked_count: 1, jfc: '0.00', jfc_count: 0, first_on: '2026-06-01', last_on: '2026-07-01', as_of: '2026-12-13', source_filing_id: '111' },
      { donor: 'republican-national-committee', recipient: 'john-smith', direct: '5000.00', direct_count: 1, ...none, first_on: '2026-04-01', last_on: '2026-04-01', as_of: '2026-12-12', source_filing_id: '302' },
      { donor: 'yu-kim', recipient: 'maria-cantwell', direct: '250.00', direct_count: 1, earmarked: '1000.00', earmarked_count: 1, jfc: '0.00', jfc_count: 0, first_on: '2026-08-01', last_on: '2026-08-02', as_of: '2026-12-13', source_filing_id: '113' }
    ])
    // Committee rows add up to the cycle's direct PAC and party money, the negative void included.
    const sums = await db.query(`
      select sum(t.direct)::text as direct from public.recipient_donor_totals t join public.donors d on d.id = t.donor_id
      where d.kind = 'committee' and t.person_id = (select id from public.people where slug = 'john-smith')`)
    expect(sums.rows).toEqual([{ direct: '9750.00' }])
    const employers = await db.query(`
      select employer, direct::text, direct_count, earmarked::text, earmarked_count, source_filing_id
      from public.recipient_employer_totals order by employer`)
    expect(employers.rows).toEqual([
      { employer: 'ACME INC', direct: '0.00', direct_count: 0, earmarked: '900.00', earmarked_count: 2, source_filing_id: '105' },
      { employer: 'RETIRED', direct: '200.00', direct_count: 1, earmarked: '0.00', earmarked_count: 0, source_filing_id: '101' },
      { employer: 'SELF-EMPLOYED', direct: '550.00', direct_count: 2, earmarked: '0.00', earmarked_count: 0, source_filing_id: '101' }
    ])
  })

  it('sums itemized individual money by state, named and unnamed donors alike', async () => {
    const states = await db.query(`
      select p.slug as recipient, t.state, t.direct::text, t.earmarked::text
      from public.recipient_state_totals t join public.people p on p.id = t.person_id
      where t.jurisdiction = 'us' order by p.slug, t.state`)
    const byPerson = new Map<string, { direct: number, earmarked: number }>()
    for (const r of states.rows) {
      const t = byPerson.get(r.recipient) ?? { direct: 0, earmarked: 0 }
      t.direct += Number(r.direct)
      t.earmarked += Number(r.earmarked)
      byPerson.set(r.recipient, t)
    }
    const cycle = (await totals()).rows
    for (const t of cycle) {
      const s = byPerson.get(t.slug) ?? { direct: 0, earmarked: 0 }
      expect(s.direct.toFixed(2)).toBe(Number(t.direct_individual).toFixed(2))
      expect(s.earmarked.toFixed(2)).toBe(Number(t.earmarked).toFixed(2))
    }
    expect(states.rows.every(r => r.state === '' || /^[a-z]{2}$/.test(r.state))).toBe(true)
  })

  it('leaves another jurisdiction\'s rows alone', async () => {
    await db.query(`
      insert into public.recipient_state_totals (person_id, cycle, jurisdiction, state, direct, direct_count, as_of, source_filing_id)
      select id, 2026, 'az', 'az', 10, 1, '2026-12-17', 'az:x' from public.people order by slug limit 1`)
    await db.query(`
      insert into public.recipient_cycle_totals (person_id, cycle, jurisdiction, direct_individual, direct_individual_count, direct_as_of, direct_filing_id)
      select id, 2026, 'az', 10, 1, '2026-12-17', 'az:x' from public.people order by slug limit 1`)
    await ingest()
    expect(Number((await db.query(`select count(*) from public.recipient_state_totals where jurisdiction = 'az'`)).rows[0].count)).toBe(1)
    const az = await db.query(`select direct_individual::text from public.recipient_cycle_totals where jurisdiction = 'az'`)
    expect(az.rows).toEqual([{ direct_individual: '10.00' }])
    await db.query(`delete from public.recipient_state_totals where jurisdiction = 'az'`)
    await db.query(`delete from public.recipient_cycle_totals where jurisdiction = 'az'`)
  })

  it('is idempotent and keeps donor IDs and slugs', async () => {
    const before = await db.query(`select id, slug from public.donors order by id`)
    const snapshot = async () => {
      const counts: number[] = []
      for (const t of ['contributions', 'conduit_earmarks', 'recipient_donor_totals', 'recipient_employer_totals', 'donor_aliases', 'recipient_cycle_totals']) {
        counts.push(await count(t))
      }
      return counts
    }
    const counts = await snapshot()
    await db.query(`update public.donors set slug = 'jane-doe-az' where slug = 'jane-doe'`)
    await ingest()
    expect(await snapshot()).toEqual(counts)
    const after = await db.query(`select id, slug from public.donors order by id`)
    expect(after.rows.map(r => r.id)).toEqual(before.rows.map(r => r.id))
    expect(after.rows.map(r => r.slug)).toContain('jane-doe-az')
    expect((await totals()).rows[0].direct_individual).toBe('1850.00')
  })

  it('loads a new cycle\'s first, empty files without touching the cycle before it', async () => {
    const money = () => db.query(`select id, cycle, as_of::text from public.contributions order by id`)
    const before = (await money()).rows
    expect(before.length).toBeGreaterThan(0)
    expect(await ingest('', '', '', 2028)).toMatchObject({ rows: 0 })
    expect((await money()).rows).toEqual(before)
  })

  it('removes a donor who falls below the threshold', async () => {
    // Without the 500 receipt, Jane Doe gave Smith 600 direct + 200 earmarked.
    await ingest(INDIV.split('\n').filter(l => !l.includes('|A2|')).join('\n'))
    const { rows } = await db.query(`select slug from public.donors where kind <> 'committee' order by slug`)
    expect(rows).toEqual([{ slug: 'john-q-public' }, { slug: 'yu-kim' }])
    expect(await count('donor_aliases')).toBe(2)
    const employers = await db.query(`select employer, direct::text, earmarked::text from public.recipient_employer_totals where employer = 'ACME INC'`)
    expect(employers.rows).toEqual([{ employer: 'ACME INC', direct: '600.00', earmarked: '1100.00' }])
  })
})
