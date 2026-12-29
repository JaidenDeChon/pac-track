// A new House map as ZIP code areas (ZCTAs), worked out block by block.
//
// The Census Bureau publishes which district each census block is in months before it publishes which
// districts each ZCTA is in. Both are made of whole 2020 blocks, so the second follows from the first:
// a district's share of a ZCTA is the land of the ZCTA's blocks that are in the district.
//
//   blocks to districts  https://www.census.gov/geographies/mapping-files/2027/dec/rdo/120-congressional-district-bef.html
//   blocks to ZCTAs      https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/2020-zcta-record-layout.html
import type { DuckDBConnection } from '@duckdb/node-api'
import { sqlString } from './duckdb.ts'

const FIRST_CONGRESS_YEAR = 1789
const YEARS_PER_CONGRESS = 2
const firstYear = (congress: number) => FIRST_CONGRESS_YEAR + YEARS_PER_CONGRESS * (congress - 1)

/** Blocks to districts for one Congress: a zip with a national file and one for each state that redrew. */
export const districtBlocksUrl = (congress: number) =>
  `https://www2.census.gov/programs-surveys/decennial/rdo/mapping-files/${firstYear(congress)}/${congress}-congressional-district-befs/cd${congress}.zip`

/** The national file in that zip. */
export const isNationalFile = (name: string) => /national[^/]*\.(txt|csv)$/i.test(name)

/** Blocks to ZCTAs, about 1 GB. The same for every map until the 2030 census. */
export const ZCTA_BLOCKS_URL = 'https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_tabblock20_natl.txt'

/** The part of one ZCTA inside one district, in square meters. */
export interface ZctaPart {
  zcta: string
  /** State FIPS code and district code, as in '4807'. */
  geoid: string
  land: number
  water: number
}

/** Finds columns by name, so a year or a Congress in the names does not matter. */
async function columnsOf(duck: DuckDBConnection, source: string, wanted: Record<string, RegExp>): Promise<Record<string, string>> {
  const reader = await duck.runAndReadAll(`describe select * from ${source}`)
  const names = reader.getRowObjects().map(r => String(r.column_name))
  return Object.fromEntries(Object.entries(wanted).map(([key, pattern]) => {
    const name = names.find(n => pattern.test(n.trim()))
    if (!name) throw new Error(`${key}: no column matches ${pattern} (columns: ${names.join(', ')})`)
    return [key, `"${name.replaceAll('"', '""')}"`]
  }))
}

/** Adds up the land and water of every ZCTA's blocks by district. Blocks the district file does not list have a state and no district ('48'). */
export async function zctaParts(duck: DuckDBConnection, files: { districts: string, zctas: string }): Promise<ZctaPart[]> {
  const districts = `read_csv(${sqlString(files.districts)}, header = true, all_varchar = true)`
  const zctas = `read_csv(${sqlString(files.zctas)}, header = true, all_varchar = true, delim = '|', quote = '')`
  const d = await columnsOf(duck, districts, { block: /^(GEOID|BLOCKID)(_?20)?$/i, district: /^(CDFP|CD\d+(FP)?|DISTRICT)$/i })
  const z = await columnsOf(duck, zctas, {
    zcta: /^GEOID_ZCTA5_?20$/i, block: /^GEOID_TABBLOCK_?20$/i, land: /^AREALAND_PART$/i, water: /^AREAWATER_PART$/i
  })
  const reader = await duck.runAndReadAll(`
    select z.${z.zcta} as zcta, left(z.${z.block}, 2) || coalesce(d.${d.district}, '') as geoid,
      sum(z.${z.land}::bigint)::double as land, sum(z.${z.water}::bigint)::double as water
    from ${zctas} z left join ${districts} d on d.${d.block} = z.${z.block}
    where z.${z.zcta} <> ''
    group by 1, 2`)
  return reader.getRowObjects().map(r => ({
    zcta: String(r.zcta), geoid: String(r.geoid), land: Number(r.land), water: Number(r.water)
  }))
}
