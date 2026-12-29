import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DuckDBConnection } from '@duckdb/node-api'
import type pg from 'pg'
import { parse } from 'yaml'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadCommittees, loadLinks, toCommittees, toLinks } from '../../ingest/jobs/fec-committees.ts'
import { ingestFunding, ROWS_PER_LIST } from '../../ingest/jobs/fec-committee-funding.ts'
import { INDIV_COLUMNS, OTH_COLUMNS, textToParquet, type Source } from '../../ingest/jobs/fec-contributions.ts'
import { loadCommitteeSummaries, toCommitteeSummaries } from '../../ingest/jobs/fec-summaries.ts'
import { loadPeople, toPeople } from '../../ingest/jobs/legislators.ts'
import { withRun } from '../../ingest/lib/db.ts'
import { openDuckDb } from '../../ingest/lib/duckdb.ts'
import type { DonorFunding, FundingGiver, FundingMoney } from '../../shared/types/donor'
import { CM_FUNDING, FUNDING_INDIV, FUNDING_OTH } from '../ingest/fec-committee-funding.fixtures'
import { CM_EXTRA } from '../ingest/fec-contributions.fixtures'
import { WEBK } from '../ingest/fec-summaries.fixtures'
import { CCL, CM, LEGISLATORS_CURRENT, LEGISLATORS_HISTORICAL } from '../ingest/fixtures'
import { createTestDb } from './harness'

const CYCLE = 2026
const INDIV_DATE = '2026-12-27'
const OTH_DATE = '2026-12-26'

let db: pg.Client
let drop: () => Promise<void>
let duck: DuckDBConnection
let closeDuck: () => void
let dir: string

async function source(name: string, text: string, columns: readonly string[], asOf: string): Promise<Source> {
  writeFileSync(join(dir, `${name}.txt`), Buffer.from(text, 'latin1'))
  await textToParquet(duck, join(dir, `${name}.txt`), join(dir, `${name}.parquet`), columns)
  return { parquet: join(dir, `${name}.parquet`), asOf }
}

async function ingest(indiv = FUNDING_INDIV, indivDate = INDIV_DATE) {
  const i = await source('indiv', indiv, INDIV_COLUMNS, indivDate)
  const o = await source('oth', FUNDING_OTH, OTH_COLUMNS, OTH_DATE)
  let counts: Awaited<ReturnType<typeof ingestFunding>>
  await withRun(db, 'fec-committee-funding', async (d) => {
    counts = await ingestFunding(d, duck, CYCLE, i, o)
    return { rows: counts.rows, asOf: i.asOf }
  })
  return counts!
}

/** Calls the function as the site does, as anon. */
async function funding(slug: string, cycle: number | null = CYCLE): Promise<DonorFunding> {
  await db.query('begin')
  try {
    await db.query('set local role anon')
    return (await db.query('select public.donor_funding($1, $2::smallint) as r', [slug, cycle])).rows[0].r
  } finally {
    await db.query('rollback')
  }
}
const list = (f: DonorFunding, giver: FundingGiver, money: FundingMoney = 'direct') => f.lists.find(l => l.giver === giver && l.money === money)

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  dir = mkdtempSync(join(tmpdir(), 'pt-funding-'))
  ;({ duck, close: closeDuck } = await openDuckDb(join(dir, 'tmp')))
  await loadPeople(db, toPeople(parse(LEGISLATORS_CURRENT), parse(LEGISLATORS_HISTORICAL)))
  await loadCommittees(db, toCommittees([CM, CM_EXTRA, CM_FUNDING].join('\n'), '2026-12-16'))
  await loadLinks(db, toLinks(CCL))
  await loadCommitteeSummaries(db, CYCLE, toCommitteeSummaries(WEBK, '2026-12-29', 'webk26'))
})

afterAll(async () => {
  closeDuck?.()
  if (dir) rmSync(dir, { recursive: true, force: true })
  await drop?.()
})

describe('committee funding', () => {
  it('is not loaded, rather than empty, before the first run', async () => {
    expect(await funding('acme-corp-pac')).toMatchObject({ loaded_as_of: null, lists: [] })
  })

  it('names people at $1,000 or more, keeping direct and earmarked gifts in separate lists', async () => {
    await ingest()
    const f = await funding('acme-corp-pac')
    expect(f.loaded_as_of).toBe(INDIV_DATE)
    expect(list(f, 'individual')).toEqual({
      giver: 'individual', money: 'direct', amount: 2500, gifts: 3, funders: 2, last_on: '2026-05-01', as_of: INDIV_DATE, filing_id: '510',
      rows: [
        { name: 'LEE, ANA', employer: 'RETIRED', occupation: 'RETIRED', amount: 1500, gifts: 1, first_on: '2026-03-01', last_on: '2026-03-01', filing_id: '500' },
        { name: 'Lee, Ana Ms.', employer: 'ACME CORP', occupation: 'CHIEF ENGINEER', amount: 1000, gifts: 2, first_on: '2026-03-01', last_on: '2026-05-01', filing_id: '510' }
      ]
    })
    expect(list(f, 'individual', 'earmarked')).toMatchObject({ amount: 200, gifts: 1, funders: 1 })
  })

  it('groups everyone else by employer and never adds a negative refund to a gift', async () => {
    const employers = list(await funding('acme-corp-pac'), 'employer')!
    expect(employers).toMatchObject({ amount: 2750, gifts: 4, funders: 3 })
    expect(employers.rows.map(r => [r.name, r.amount])).toEqual([['', 2000], ['RIVER CO', 700], ['NONE', 50]])
    expect(JSON.stringify(employers.rows)).not.toMatch(/FINN|SAWYER|GAAL/)
  })

  it('counts a super PAC\'s type 10 gifts with an earmark memo as earmarked', async () => {
    const f = await funding('big-river-pac')
    expect(list(f, 'individual')).toMatchObject({ amount: 5000, gifts: 1 })
    expect(list(f, 'individual', 'earmarked')).toMatchObject({ amount: 2000, gifts: 1 })
  })

  it('lists organizations by name, and links a committee by name only when one committee has it', async () => {
    const f = await funding('big-river-pac')
    expect(list(f, 'organization')!.rows).toMatchObject([{ amount: 70000, gifts: 2 }])
    const committees = list(f, 'committee')!.rows
    expect(committees).toMatchObject([
      { name: 'ACME CORP PAC', slug: 'acme-corp-pac', fec_id: 'C00000061', amount: 9000, gifts: 2 },
      { name: 'TWIN PAC', amount: 6000 }
    ])
    // One of Acme's two gifts carried its ID, so the row does not rest on the name.
    expect(committees[0]).not.toHaveProperty('linked_by_name')
    expect(committees[1]).not.toHaveProperty('slug')
  })

  it('marks a link that rests on the name alone', async () => {
    await db.query(`update public.committees set name = 'ONLY BY NAME PAC' where fec_id = 'C00900011'`)
    await ingest(FUNDING_INDIV.replace('TWIN PAC', 'ONLY BY NAME PAC'))
    expect(list(await funding('big-river-pac'), 'committee')!.rows[1]).toMatchObject({ slug: 'twin-pac', linked_by_name: true })
    await db.query(`update public.committees set name = 'TWIN PAC' where fec_id = 'C00900011'`)
    await ingest()
  })

  it('keeps transfers in apart from contributions, dated by the older of the two files', async () => {
    const f = await funding('republican-national-committee')
    expect(list(f, 'committee')).toMatchObject({ amount: 7000, gifts: 2, funders: 1, as_of: OTH_DATE })
    expect(list(f, 'committee', 'transfer')).toMatchObject({ amount: 30000, gifts: 1, filing_id: '520', rows: [{ fec_id: 'C00900001' }] })
    expect(f.lists).toHaveLength(2)
  })

  it('points a campaign committee to the candidate, whose page has its receipts', async () => {
    expect(await funding('smith-for-congress')).toMatchObject({ candidate: { slug: 'john-smith', full_name: 'John Smith' }, lists: [] })
    expect((await funding('acme-corp-pac')).candidate).toBeNull()
  })

  it('gives the reported total receipts as their own figure', async () => {
    expect((await funding('hallmark-cards-inc-pac-hallpac')).reported)
      .toEqual({ receipts: 80018.15, coverage_end_on: '2026-11-23', as_of: '2026-12-29', source_file: 'webk26' })
    expect((await funding('acme-corp-pac')).reported).toBeNull()
  })

  it('writes nothing when only the data date moves, except the totals', async () => {
    const { funders, totals } = await ingest(FUNDING_INDIV, '2027-01-03')
    expect(funders).toEqual({ inserted: 0, deleted: 0 })
    expect(totals.inserted).toBeGreaterThan(0)
    await ingest()
  })

  it('adds one kind of money across cycles for career, without a count of givers', async () => {
    await db.query(`
      insert into public.committee_funders (committee_id, cycle, giver, money, funder_key, name, amount, gifts, first_on, last_on, source_filing_id)
        select committee_id, 2024, giver, money, funder_key, 'OLD NAME', 4000, 2, '2024-01-01', '2024-02-01', '90'
        from public.committee_funders where giver = 'individual' and money = 'direct' and name = 'Lee, Ana Ms.';
      insert into public.committee_funding_totals (committee_id, cycle, giver, money, amount, gifts, funders, last_on, as_of, source_filing_id)
        select id, 2024, 'individual', 'direct', 4000, 2, 1, '2024-02-01', '2024-12-31', '90' from public.committees where slug = 'acme-corp-pac'`)
    const career = list(await funding('acme-corp-pac', null), 'individual')!
    expect(career).toMatchObject({ amount: 6500, gifts: 5, funders: null, as_of: INDIV_DATE, filing_id: '510' })
    expect(career.rows[0]).toMatchObject({ name: 'Lee, Ana Ms.', amount: 5000, gifts: 4, first_on: '2024-01-01', last_on: '2026-05-01', filing_id: '510' })
    expect(list(await funding('acme-corp-pac'), 'individual')!.amount).toBe(2500)
    await ingest()
    expect(list(await funding('acme-corp-pac', null), 'individual')!.amount).toBe(6500)
  })

  it('stores the largest rows of a long list and totals over all of it', async () => {
    const many = Array.from({ length: ROWS_PER_LIST + 5 }, (_, n) => FUNDING_INDIV.split('\n').find(l => l.includes('ONE RIVER, INC.'))!
      .replace('ONE RIVER, INC.', `RIVER ORG ${n}`).replace(/\|T\d+\|/, `|M${n}|`)).join('\n')
    await ingest(many)
    const organizations = list(await funding('big-river-pac'), 'organization')!
    expect(organizations.rows).toHaveLength(ROWS_PER_LIST)
    expect(organizations).toMatchObject({ funders: ROWS_PER_LIST + 5, amount: 50000 * (ROWS_PER_LIST + 5) })
    await ingest()
  })

  it('keeps the rows, and the key made from name and ZIP code, closed to the public key', async () => {
    await db.query('begin')
    await db.query('set local role anon')
    await expect(db.query('select funder_key from public.committee_funders')).rejects.toThrow(/permission denied/)
    await db.query('rollback')
    expect(JSON.stringify(await funding('acme-corp-pac'))).not.toMatch(/funder_key|75001|98101|DALLAS/)
  })

  it('answers null for an unknown slug', async () => {
    expect(await funding('nobody')).toBeNull()
  })
})
