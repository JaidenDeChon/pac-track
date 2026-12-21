import { describe, expect, it } from 'vitest'
import { congressOn, fileUrl, parseRelationshipFile, prepareFor } from '../../ingest/jobs/census-zcta-districts.ts'
import type { download } from '../../ingest/lib/fetch.ts'

// Header as in the Census layout for the 119th Congress; rows made up.
const HEADER = 'OID_CD11920|GEOID_CD11920|NAMELSAD_CD11920|AREALAND_CD11920|AREAWATER_CD11920|MTFCC_CD11920|FUNCSTAT_CD11920|OID_ZCTA520|GEOID_ZCTA520|NAMELSAD_ZCTA520|AREALAND_ZCTA520|AREAWATER_ZCTA520|MTFCC_ZCTA520|CLASSFP_ZCTA520|FUNCSTAT_ZCTA520|AREALAND_PART|AREAWATER_PART'
const row = (cd: string, zcta: string, land: number, water = 0) =>
  `1|${cd}|District|0|0|G5200|N|2|${zcta}|ZCTA5 ${zcta}|0|0|G6350|B5|S|${land}|${water}`
const FILE = '\uFEFF' + [
  HEADER.replace(/CD11920/g, 'CD119_20').replace(/ZCTA520/g, 'ZCTA5_20'),
  row('0403', '85003', 750), // split: 75% / 25%
  row('0404', '85003', 250),
  row('0403', '85003', 0, 10), // a water-only sliver of a part already counted
  row('5600', '82001', 1000), // at-large
  row('1198', '20001', 500), // DC delegate
  row('06ZZ', '90704', 0, 99), // water, no district
  row('0402', '', 300), // part of a district in no ZCTA
  row('1209', '33000', 0, 40), // all water: shared by water area
  row('1210', '33000', 0, 60)
].join('\r\n') + '\r\n'

describe('census-zcta-districts', () => {
  it('turns relationship rows into each district\'s share of a ZCTA\'s land', () => {
    expect(parseRelationshipFile(FILE)).toEqual([
      { zcta: '20001', state: 'dc', district: 'at-large', land_share: 1 },
      { zcta: '33000', state: 'fl', district: '09', land_share: 0.4 },
      { zcta: '33000', state: 'fl', district: '10', land_share: 0.6 },
      { zcta: '82001', state: 'wy', district: 'at-large', land_share: 1 },
      { zcta: '85003', state: 'az', district: '03', land_share: 0.75 },
      { zcta: '85003', state: 'az', district: '04', land_share: 0.25 }
    ])
  })

  it('fails loudly when the columns it needs are missing', () => {
    expect(() => parseRelationshipFile('A|B\n1|2\n')).toThrow(/GEOID_CD/)
    expect(() => parseRelationshipFile('')).toThrow(/empty/)
  })

  it('knows which Congress is in session', () => {
    expect(congressOn('2026-12-20')).toBe(119)
    expect(congressOn('2027-01-02')).toBe(119)
    expect(congressOn('2027-01-03')).toBe(120)
    expect(fileUrl(119)).toBe('https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt')
  })

  const server = (files: Record<string, string>) => {
    const requests: string[] = []
    const get = (async (url: string) => {
      requests.push(url)
      if (!(url in files)) throw new Error(`GET ${url}: HTTP 404`)
      return { body: Buffer.from(files[url]!), asOf: '2024-08-01' }
    }) as typeof download
    return { get, requests }
  }

  it('loads the Congress in session and the next one when both files exist', async () => {
    const { get } = server({ [fileUrl(119)]: FILE, [fileUrl(120)]: FILE })
    const { files } = await prepareFor(119, get)
    expect(files.map(f => [f.congress, f.rows.length, f.asOf])).toEqual([[119, 6, '2024-08-01'], [120, 6, '2024-08-01']])
  })

  it('skips a next Congress with no file yet, and falls back a Congress when the one in session has none', async () => {
    const { get, requests } = server({ [fileUrl(119)]: FILE })
    expect((await prepareFor(119, get)).files.map(f => f.congress)).toEqual([119])
    expect((await prepareFor(120, get)).files.map(f => f.congress)).toEqual([119])
    expect(requests).toEqual([fileUrl(119), fileUrl(120), fileUrl(120), fileUrl(119), fileUrl(121)])
  })

  it('fails when the Congress in session cannot be read for another reason', async () => {
    const get = (async () => {
      throw new Error('GET x: HTTP 500')
    }) as typeof download
    await expect(prepareFor(119, get)).rejects.toThrow(/HTTP 500/)
  })
})
