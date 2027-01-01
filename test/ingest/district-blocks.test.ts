import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { DuckDBConnection } from '@duckdb/node-api'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { toShares } from '../../ingest/jobs/census-zcta-districts.ts'
import { districtBlocksUrl, isNationalFile, zctaParts } from '../../ingest/lib/district-blocks.ts'
import { openDuckDb } from '../../ingest/lib/duckdb.ts'

// Columns as in the Census record layout; blocks made up.
const ZCTA_HEADER = 'OID_ZCTA5_20|GEOID_ZCTA5_20|NAMELSAD_ZCTA5_20|AREALAND_ZCTA5_20|AREAWATER_ZCTA5_20|MTFCC_ZCTA5_20|CLASSFP_ZCTA5_20|FUNCSTAT_ZCTA5_20|OID_TABBLOCK_20|GEOID_TABBLOCK_20|NAMELSAD_TABBLOCK_20|AREALAND_TABBLOCK_20|AREAWATER_TABBLOCK_20|MTFCC_TABBLOCK_20|FUNCSTAT_TABBLOCK_20|AREALAND_PART|AREAWATER_PART'
const part = (zcta: string, block: string, land: number, water = 0) =>
  `1|${zcta}|${zcta && `ZCTA5 ${zcta}`}|0|0|G6350|B5|S|2|${block}|Block 1|${land}|${water}|G5040|S|${land}|${water}`
const ZCTAS = '\uFEFF' + [
  ZCTA_HEADER,
  part('77002', '482010001001000', 600),
  part('77002', '482010001001001', 150),
  part('77002', '482010001001002', 250, 40), // across the line
  part('36101', '010010201001000', 500), // the state code starts with a zero
  part('90704', '060375991000001', 0, 90), // water, no district
  part('', '482010001001003', 900) // in no ZCTA
].join('\r\n') + '\r\n'
const DISTRICTS = [
  'GEOID,CDFP',
  '482010001001000,07', '482010001001001,07', '482010001001002,18', '482010001001003,18',
  '010010201001000,02', '060375991000001,ZZ'
].join('\r\n') + '\r\n'

let dir: string
let duck: DuckDBConnection
let close: () => void
const file = (name: string, text: string) => {
  const path = join(dir, name)
  writeFileSync(path, name.endsWith('.gz') ? gzipSync(text) : text)
  return path
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'pt-blocks-'))
  ;({ duck, close } = await openDuckDb(join(dir, 'tmp')))
})
afterAll(() => {
  close()
  rmSync(dir, { recursive: true, force: true })
})

describe('district-blocks', () => {
  it('adds up the blocks of each ZIP code area by district', async () => {
    const parts = await zctaParts(duck, { districts: file('cd.csv.gz', DISTRICTS), zctas: file('zcta.txt', ZCTAS) })
    expect(toShares(parts)).toEqual([
      { zcta: '36101', state: 'al', district: '02', land_share: 1 },
      { zcta: '77002', state: 'tx', district: '07', land_share: 0.75 },
      { zcta: '77002', state: 'tx', district: '18', land_share: 0.25 }
    ])
  })

  it('fails loudly when a column it needs is missing', async () => {
    const zctas = file('zcta.txt', ZCTAS)
    await expect(zctaParts(duck, { districts: file('bad.csv.gz', 'A,B\n1,2\n'), zctas })).rejects.toThrow(/block: no column matches/)
  })

  it('knows where the files are', () => {
    expect(districtBlocksUrl(119)).toMatch(/\/2025\/119-congressional-district-befs\/cd119\.zip$/)
    expect(districtBlocksUrl(120)).toMatch(/\/2027\/120-congressional-district-befs\/cd120\.zip$/)
    expect(['NationalCD120.txt', 'cd120/National_CD120.csv', '48_TX_CD120.txt', 'readme.txt'].filter(isNationalFile))
      .toEqual(['NationalCD120.txt', 'cd120/National_CD120.csv'])
  })
})
