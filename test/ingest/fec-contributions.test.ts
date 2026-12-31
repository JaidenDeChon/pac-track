import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateRawSync } from 'node:zlib'
import type { DuckDBConnection } from '@duckdb/node-api'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { computeCycle, INDIV_COLUMNS, OTH_COLUMNS, PAS2_COLUMNS, textToParquet, type Reference } from '../../ingest/jobs/fec-contributions.ts'
import { donorKey, donorKeySql, employerKey, employerKeySql, firstLast, nameKey } from '../../ingest/lib/donor-key.ts'
import { extractZipEntry, openDuckDb } from '../../ingest/lib/duckdb.ts'
import { ACME_PAC, ACTBLUE, CANTWELL, CONDUIT_PAC, INDIV, JFC, OLD_SMITH, OTH, PARTY, PAS2, SMITH, WINRED } from './fec-contributions.fixtures'

let dir: string
let duck: DuckDBConnection
let close: () => void

const query = async (sql: string) => (await duck.runAndReadAll(sql)).getRowObjectsJson()

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'pt-fec-'))
  ;({ duck, close } = await openDuckDb(join(dir, 'tmp')))
})

afterAll(() => {
  close?.()
  rmSync(dir, { recursive: true, force: true })
})

describe('donor keys', () => {
  const names = [
    'DOE, JANE', 'Doe, Jane Mrs.', 'DOE, JANE  MRS', 'DOE , JANE', 'SMITH-JONES, JOSÉ A. MR.',
    'O\'BRIEN, PAT DR', 'MR. JOHN SMITH', 'SMITH, JOHN JR.', ',SMITH, JOHN,', '', 'MSMITH, MRSA'
  ]

  it('normalizes names', () => {
    expect(nameKey('Doe, Jane Mrs.')).toBe('DOE, JANE')
    expect(nameKey('DOE , JANE')).toBe('DOE, JANE')
    expect(nameKey('SMITH-JONES, JOSÉ A. MR.')).toBe('SMITH JONES, JOSE A')
    expect(nameKey('SMITH, JOHN JR.')).toBe('SMITH, JOHN JR')
    expect(nameKey('MSMITH, MRSA')).toBe('MSMITH, MRSA')
    expect(nameKey(',SMITH, JOHN,')).toBe('SMITH, JOHN')
    expect(donorKey('DOE, JANE', '850011234')).toBe('DOE, JANE|85001')
    expect(donorKey('DOE, JANE', '8500')).toBe('DOE, JANE|')
  })

  it('normalizes employers', () => {
    expect(employerKey('Acme, Inc.')).toBe('ACME INC')
    expect(employerKey('Self Employed')).toBe('SELF-EMPLOYED')
    expect(employerKey('INFORMATION REQUESTED PER BEST EFFORTS')).toBe('INFORMATION REQUESTED')
    expect(employerKey('N/A')).toBe('')
    expect(employerKey(null)).toBe('')
  })

  it('gives the same keys in DuckDB as in TypeScript', async () => {
    const employers = ['Acme, Inc.', 'SELF', ' self-employed ', 'INFORMATION REQUESTED', 'N/A', '', 'Müller  GmbH']
    const values = names.flatMap(n => ['85001', '850011234', '8500', ''].map(z => `(${lit(n)}, ${lit(z)})`)).join(', ')
    const rows = await query(`select n, z, ${donorKeySql('n', 'z')} as k from (values ${values}) t(n, z)`)
    for (const r of rows) expect(r.k).toBe(donorKey(r.n as string, r.z as string))
    const emp = await query(`select e, ${employerKeySql('e')} as k from (values ${employers.map(e => `(${lit(e)})`).join(', ')}) t(e)`)
    for (const r of emp) expect(r.k).toBe(employerKey(r.e as string))
  })

  it('orders names first-last for slugs', () => {
    expect(firstLast('DOE, JANE A')).toBe('JANE A DOE')
    expect(firstLast('ACME LLC')).toBe('ACME LLC')
  })
})

const lit = (s: string) => `'${s.replaceAll('\'', '\'\'')}'`

describe('zip extraction', () => {
  it('streams the named entry out of a zip', async () => {
    const zip = join(dir, 'test.zip')
    writeFileSync(zip, makeZip([['by_date/a.txt', 'part'], ['itcont.txt', 'A|B\nC|D\n']]))
    const out = join(dir, 'out.txt')
    await extractZipEntry(zip, n => n === 'itcont.txt', out)
    expect(readFileSync(out, 'utf8')).toBe('A|B\nC|D\n')
  })
})

describe('FEC contributions rules', () => {
  const ref: Reference = {
    recipients: [
      { fec_id: SMITH, committee_id: 'cmte-smith', person_id: 'smith' },
      { fec_id: CANTWELL, committee_id: 'cmte-cantwell', person_id: 'cantwell' }
    ],
    committees: [
      { fec_id: SMITH, committee_id: 'cmte-smith', committee_type: 'H', designation: 'P' },
      { fec_id: CANTWELL, committee_id: 'cmte-cantwell', committee_type: 'S', designation: 'P' },
      { fec_id: 'C00000059', committee_id: 'cmte-hallmark', committee_type: 'Q', designation: 'B' },
      { fec_id: 'C00000060', committee_id: 'cmte-hallmark-2', committee_type: 'N', designation: 'U' },
      { fec_id: ACTBLUE, committee_id: 'cmte-actblue', committee_type: 'V', designation: 'U' },
      { fec_id: WINRED, committee_id: 'cmte-winred', committee_type: 'V', designation: 'U' },
      { fec_id: PARTY, committee_id: 'cmte-party', committee_type: 'Y', designation: 'U' },
      { fec_id: CONDUIT_PAC, committee_id: 'cmte-conduit-pac', committee_type: 'Q', designation: 'U' },
      { fec_id: ACME_PAC, committee_id: 'cmte-acme', committee_type: 'Q', designation: 'B' },
      { fec_id: JFC, committee_id: 'cmte-jfc', committee_type: 'N', designation: 'J' },
      { fec_id: OLD_SMITH, committee_id: 'cmte-old-smith', committee_type: 'H', designation: 'P' }
    ],
    candidates: [
      { cand_id: 'H6AZ07001', person_id: 'smith' },
      { cand_id: 'S8WA00194', person_id: 'cantwell' }
    ],
    ownCommittees: [
      { fec_id: SMITH, person_id: 'smith' },
      { fec_id: OLD_SMITH, person_id: 'smith' },
      { fec_id: CANTWELL, person_id: 'cantwell' }
    ]
  }

  beforeAll(async () => {
    writeFileSync(join(dir, 'indiv.txt'), Buffer.from(INDIV, 'latin1'))
    writeFileSync(join(dir, 'pas2.txt'), Buffer.from(PAS2, 'latin1'))
    writeFileSync(join(dir, 'oth.txt'), Buffer.from(OTH, 'latin1'))
    await textToParquet(duck, join(dir, 'indiv.txt'), join(dir, 'indiv.parquet'), INDIV_COLUMNS)
    await textToParquet(duck, join(dir, 'pas2.txt'), join(dir, 'pas2.parquet'), PAS2_COLUMNS)
    await textToParquet(duck, join(dir, 'oth.txt'), join(dir, 'oth.parquet'), OTH_COLUMNS)
    await computeCycle(duck, join(dir, 'indiv.parquet'), join(dir, 'pas2.parquet'), join(dir, 'oth.parquet'), ref)
  })

  it('converts text to typed Parquet, keeping every row', async () => {
    const [row] = await query(`select count(*)::int as n, sum(transaction_amt)::varchar as amt, min(transaction_dt)::varchar as first,
      max(file_num)::int as file from '${join(dir, 'indiv.parquet')}'`)
    expect(row).toEqual({ n: INDIV.split('\n').length, amt: '23100.00', first: '2026-01-01', file: 200 })
  })

  it('keeps the four kinds separate per recipient', async () => {
    const rows = await query(`select person_id, direct_individual::varchar as di, direct_individual_count as dic,
      direct_pac::varchar as pac, direct_pac_count as pacc, direct_party::varchar as party, direct_party_count as partyc,
      earmarked::varchar as em, earmarked_count as emc, direct_file::varchar as df, earmarked_file::varchar as ef
      from person_totals order by person_id`)
    expect(rows).toEqual([
      { person_id: 'cantwell', di: '3250.00', dic: 2, pac: '0.00', pacc: 0, party: '0.00', partyc: 0, em: '1500.00', emc: 2, df: '112', ef: '113' },
      { person_id: 'smith', di: '1850.00', dic: 5, pac: '4750.00', pacc: 3, party: '5000.00', partyc: 1, em: '1100.00', emc: 3, df: '302', ef: '105' }
    ])
  })

  it('names donors at $1,000 or more to one recipient, net of refunds', async () => {
    const rows = await query(`select person_id, donor_key, direct::varchar as direct, direct_count, earmarked::varchar as earmarked,
      earmarked_count, first_on::varchar as first_on, last_on::varchar as last_on, max_file::varchar as filing
      from pairs where named order by person_id, donor_key`)
    expect(rows).toEqual([
      { person_id: 'cantwell', donor_key: 'KIM, YU|98402', direct: '250.00', direct_count: 1, earmarked: '1000.00', earmarked_count: 1, first_on: '2026-08-01', last_on: '2026-08-02', filing: '113' },
      { person_id: 'cantwell', donor_key: 'PUBLIC, JOHN Q|98101', direct: '3000.00', direct_count: 1, earmarked: '500.00', earmarked_count: 1, first_on: '2026-06-01', last_on: '2026-07-01', filing: '111' },
      { person_id: 'smith', donor_key: 'DOE, JANE|85001', direct: '1100.00', direct_count: 2, earmarked: '200.00', earmarked_count: 1, first_on: '2026-01-15', last_on: '2026-04-01', filing: '102' }
    ])
    const donors = await query(`select donor_key, name, employer, entity_tp from named_donors order by donor_key`)
    expect(donors).toEqual([
      { donor_key: 'DOE, JANE|85001', name: 'DOE, JANE', employer: 'ACME, INC.', entity_tp: 'IND' },
      { donor_key: 'KIM, YU|98402', name: 'KIM, YU', employer: 'CITY OF TACOMA', entity_tp: 'IND' },
      { donor_key: 'PUBLIC, JOHN Q|98101', name: 'PUBLIC, JOHN Q', employer: 'RETIRED', entity_tp: 'IND' }
    ])
    const aliases = await query(`select raw_name, raw_employer from donor_aliases order by all`)
    expect(aliases).toEqual([
      { raw_name: 'DOE, JANE', raw_employer: 'ACME, INC.' },
      { raw_name: 'Doe, Jane Mrs.', raw_employer: 'ACME CORP' },
      { raw_name: 'KIM, YU', raw_employer: 'CITY OF TACOMA' },
      { raw_name: 'PUBLIC, JOHN Q', raw_employer: 'RETIRED' }
    ])
  })

  it('counts each earmark once, from the recipient, with its conduit', async () => {
    const rows = await query(`select person_id, name, amount::varchar as amount, other_id, row_kind from receipt_rows
      where row_kind = 'earmarked' order by sub_id`)
    expect(rows).toEqual([
      { person_id: 'smith', name: 'DOE, JANE', amount: '200.00', other_id: ACTBLUE, row_kind: 'earmarked' },
      { person_id: 'smith', name: 'ROE, RICHARD', amount: '800.00', other_id: WINRED, row_kind: 'earmarked' },
      { person_id: 'smith', name: 'ROE, RICHARD', amount: '400.00', other_id: WINRED, row_kind: 'earmarked' },
      { person_id: 'smith', name: 'ROE, RICHARD', amount: '-300.00', other_id: null, row_kind: 'earmarked' },
      { person_id: 'cantwell', name: 'PUBLIC, JOHN Q', amount: '500.00', other_id: null, row_kind: 'earmarked' },
      { person_id: 'cantwell', name: 'KIM, YU', amount: '2000.00', other_id: ACTBLUE, row_kind: 'earmarked' },
      { person_id: 'cantwell', name: 'KIM, YU', amount: '-1000.00', other_id: null, row_kind: 'earmarked' }
    ])
  })

  it('skips memo entries, duplicates, conduit-side rows and money that is not from others', async () => {
    const subs = (await query(`select sub_id::int as s from receipts order by sub_id`)).map(r => r.s)
    expect(subs).toEqual([2, 3, 4, 7, 8, 9, 10, 11, 14, 15, 16, 17, 19, 20, 21, 22])
    const pas2 = await query(`select donor_fec_id, kind, amount::varchar as amount, donor_committee_id from committee_rows order by sub_id`)
    expect(pas2).toEqual([
      { donor_fec_id: 'C00000059', kind: 'pac', amount: '5000.00', donor_committee_id: 'cmte-hallmark' },
      { donor_fec_id: 'C00000059', kind: 'pac', amount: '-1000.00', donor_committee_id: 'cmte-hallmark' },
      { donor_fec_id: PARTY, kind: 'party', amount: '5000.00', donor_committee_id: 'cmte-party' },
      { donor_fec_id: ACME_PAC, kind: 'pac', amount: '1000.00', donor_committee_id: 'cmte-acme' },
      { donor_fec_id: ACME_PAC, kind: 'pac', amount: '500.00', donor_committee_id: 'cmte-acme' },
      { donor_fec_id: 'C00000060', kind: 'pac', amount: '-750.00', donor_committee_id: 'cmte-hallmark-2' }
    ])
  })

  it('leaves gifts to a joint fundraising committee out of direct PAC money', async () => {
    const routed = await query(`select sub_id::int as sub, jfc_sub_id::int as jfc_sub, jfc from jfc_routed order by sub_id`)
    expect(routed).toEqual([{ sub: 108, jfc_sub: 201, jfc: JFC }, { sub: 114, jfc_sub: null, jfc: JFC }])
    const donors = await query(`select person_id, donor_committee_id, direct::varchar as direct, direct_count, jfc::varchar as jfc,
      jfc_count, first_on::varchar as first_on, last_on::varchar as last_on, max_file::varchar as filing
      from committee_donor_totals order by all`)
    expect(donors).toEqual([
      { person_id: 'smith', donor_committee_id: 'cmte-acme', direct: '1500.00', direct_count: 2, jfc: '1800.00', jfc_count: 1, first_on: '2026-06-10', last_on: '2026-10-05', filing: '291' },
      { person_id: 'smith', donor_committee_id: 'cmte-hallmark', direct: '4000.00', direct_count: 1, jfc: '0.00', jfc_count: 0, first_on: '2026-03-01', last_on: '2026-03-15', filing: '301' },
      { person_id: 'smith', donor_committee_id: 'cmte-hallmark-2', direct: '-750.00', direct_count: 0, jfc: '0.00', jfc_count: 0, first_on: '2026-02-01', last_on: '2026-02-01', filing: '292' },
      { person_id: 'smith', donor_committee_id: 'cmte-party', direct: '5000.00', direct_count: 1, jfc: '0.00', jfc_count: 0, first_on: '2026-04-01', last_on: '2026-04-01', filing: '302' }
    ])
  })

  it('keeps self-funding, JFC transfers and coordinated party spending as their own figures', async () => {
    const rows = await query(`select person_id, candidate_contributions::varchar as cc, candidate_contributions_count as ccn,
      candidate_loans::varchar as loans, candidate_loans_count as loansn, candidate_loan_repayments::varchar as repaid,
      candidate_loan_repayments_count as repaidn, self_file::varchar as self_file, jfc_transfers::varchar as jfc,
      jfc_transfers_count as jfcn, jfc_file::varchar as jfc_file, coordinated_party::varchar as coord,
      coordinated_party_count as coordn, coordinated_file::varchar as coord_file
      from person_totals order by person_id`)
    expect(rows).toEqual([
      { person_id: 'cantwell', cc: '0.00', ccn: 0, loans: '0.00', loansn: 0, repaid: '0.00', repaidn: 0, self_file: null, jfc: '0.00', jfcn: 0, jfc_file: null, coord: '0.00', coordn: 0, coord_file: null },
      { person_id: 'smith', cc: '5000.00', ccn: 1, loans: '10000.00', loansn: 1, repaid: '4000.00', repaidn: 1, self_file: '107', jfc: '3000.00', jfcn: 1, jfc_file: '106', coord: '10000.00', coordn: 1, coord_file: '307' }
    ])
  })

  it('keeps money from the candidate\'s own other campaign committee out of PAC money (rule 12)', async () => {
    const rows = await query(`select person_id, own_committee_transfers::varchar as own, own_committee_transfers_count as ownn,
      own_file::varchar as own_file, direct_pac::varchar as pac from person_totals order by person_id`)
    expect(rows).toEqual([
      { person_id: 'cantwell', own: '0.00', ownn: 0, own_file: null, pac: '0.00' },
      { person_id: 'smith', own: '2500.00', ownn: 1, own_file: '308', pac: '4750.00' }
    ])
    expect(await query(`select * from committee_rows where donor_fec_id = '${OLD_SMITH}'`)).toEqual([])
    expect(await query(`select * from committee_donor_totals where donor_committee_id = 'cmte-old-smith'`)).toEqual([])
  })

  it('sums below-threshold money by employer', async () => {
    const rows = await query(`select person_id, employer, direct::varchar as direct, direct_count, earmarked::varchar as earmarked,
      earmarked_count, max_file::varchar as filing from employer_totals order by all`)
    expect(rows).toEqual([
      { person_id: 'smith', employer: 'ACME INC', direct: '0.00', direct_count: 0, earmarked: '900.00', earmarked_count: 2, filing: '105' },
      { person_id: 'smith', employer: 'RETIRED', direct: '200.00', direct_count: 1, earmarked: '0.00', earmarked_count: 0, filing: '101' },
      { person_id: 'smith', employer: 'SELF-EMPLOYED', direct: '550.00', direct_count: 2, earmarked: '0.00', earmarked_count: 0, filing: '101' }
    ])
  })
})

/** A minimal zip (deflate, no ZIP64) for the extractor test. */
function makeZip(files: [string, string][]): Buffer {
  const locals: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const [name, text] of files) {
    const data = deflateRawSync(Buffer.from(text))
    const nameBuf = Buffer.from(name)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034B50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(text.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    const cd = Buffer.alloc(46)
    cd.writeUInt32LE(0x02014B50, 0)
    cd.writeUInt16LE(8, 10)
    cd.writeUInt32LE(data.length, 20)
    cd.writeUInt32LE(text.length, 24)
    cd.writeUInt16LE(nameBuf.length, 28)
    cd.writeUInt32LE(offset, 42)
    locals.push(local, nameBuf, data)
    central.push(cd, nameBuf)
    offset += 30 + nameBuf.length + data.length
  }
  const cdBuf = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054B50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(cdBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cdBuf, end])
}
