import { describe, expect, it } from 'vitest'
import { congressOn, fileUrl, parseRelationshipFile, prepareFor, redrawnRows, type MapFile, type ZctaDistrict } from '../../ingest/jobs/census-zcta-districts.ts'
import type { download } from '../../ingest/lib/fetch.ts'
import { recordedSkips, recordedWarnings } from '../../ingest/lib/report.ts'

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

  describe('a map worked out from its blocks', () => {
    const worked: MapFile = { congress: 120, url: 'https://example.gov/blocks.zip', rows: [], asOf: '2026-10-07' }

    it('stands in for the Congress in session or the next one while it has no file', async () => {
      const { get } = server({ [fileUrl(119)]: FILE })
      const asked: [number, number][] = []
      const fromBlocks = async (congress: number, previous: MapFile) => {
        asked.push([congress, previous.congress])
        return [worked]
      }
      expect((await prepareFor(119, get, fromBlocks)).files.map(f => f.congress)).toEqual([119, 120])
      expect((await prepareFor(120, get, fromBlocks)).files.map(f => f.congress)).toEqual([119, 120])
      expect(asked).toEqual([[120, 119], [120, 119]])
    })

    it('gives way to the published file', async () => {
      const { get } = server({ [fileUrl(119)]: FILE, [fileUrl(120)]: FILE })
      const fromBlocks = async () => {
        throw new Error('not needed')
      }
      expect((await prepareFor(119, get, fromBlocks)).files.map(f => f.url)).toEqual([fileUrl(119), fileUrl(120)])
    })

    it('fails the run, and keeps the published map, when it cannot be read', async () => {
      const { get } = server({ [fileUrl(119)]: FILE })
      const failing = (message: string) => async () => {
        throw new Error(message)
      }
      const before = recordedSkips().length
      expect((await prepareFor(119, get, failing('HEAD x: HTTP 404'))).files.map(f => f.congress)).toEqual([119])
      expect(recordedSkips()).toHaveLength(before)
      expect((await prepareFor(119, get, failing('HEAD x: HTTP 503'))).files.map(f => f.congress)).toEqual([119])
      expect(recordedSkips().slice(before)).toEqual([{ source: 'census-zcta-districts', reason: 'could not read the 120th Congress map: HEAD x: HTTP 503' }])
    })
  })
})

describe('redrawnRows', () => {
  const row = (zcta: string, state: string, district: string, land_share = 1): ZctaDistrict => ({ zcta, state, district, land_share })
  /** One state's two districts, the line after the first `inFirst` of its 40 ZCTAs. */
  const state = (name: string, inFirst: number) =>
    Array.from({ length: 40 }, (_, i) => row(`${name === 'tx' ? '77' : '85'}${String(i).padStart(3, '0')}`, name, i < inFirst ? '01' : '02'))

  it('takes the listed states from the blocks, and leaves the rest to the previous map', () => {
    const rows = redrawnRows([...state('tx', 20), ...state('az', 20)], [...state('tx', 5), ...state('az', 20)], new Set(['tx']))
    expect(rows).toEqual(state('tx', 5))
  })

  it('ignores rounding between two files', () => {
    const before = [row('85003', 'az', '03', 0.75), row('85003', 'az', '04', 0.25)]
    const after = [row('85003', 'az', '03', 0.7496), row('85003', 'az', '04', 0.2504)]
    expect(redrawnRows(before, after, new Set())).toEqual([])
  })

  it('takes a redrawn state that is not listed too, and says so', () => {
    const before = recordedWarnings().length
    expect(redrawnRows([...state('tx', 20), ...state('az', 20)], [...state('tx', 20), ...state('az', 5)], new Set())).toEqual(state('az', 5))
    expect(recordedWarnings().slice(before).map(w => w.message)).toEqual([expect.stringContaining('az has a new House map')])
  })

  it('refuses a map that disagrees with the published one in many states', () => {
    const states = ['al', 'ak', 'ar', 'az', 'ca', 'co']
    expect(() => redrawnRows(states.flatMap(s => state(s, 20)), states.flatMap(s => state(s, 5)), new Set())).toThrow(/6 states that did not redraw differ/)
  })

  it('refuses a listed state whose districts are missing or have new numbers', () => {
    expect(() => redrawnRows(state('tx', 20), state('tx', 40), new Set(['tx']))).toThrow(/districts 01 for tx, not 01 02/)
    expect(() => redrawnRows(state('tx', 20), [], new Set(['tx']))).toThrow(/districts none for tx/)
  })
})
