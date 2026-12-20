// ZIP Code Tabulation Areas (ZCTAs) to congressional districts, for the ZIP
// code lookup (public.lookup_zip). Source: the Census Bureau's 2020 relationship
// files, one per Congress, e.g.
//   https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd11920_zcta520_natl.txt
// Layout: https://www.census.gov/programs-surveys/geography/technical-documentation/records-layout/2020-CD-SLD-record-layout.html
//
// Each row is the part of one ZCTA inside one district, with that part's land
// and water area. A ZCTA that crosses a district line has a row per district;
// land_share is the part's share of the ZCTA's land.
//
// Loads the Congress in session and the next one. The Census Bureau publishes
// a Congress's file some time after its districts are drawn; until then the
// lookup carries the previous map forward for states that did not redraw
// (public.district_plan_changes).
import { download } from '../lib/fetch.ts'
import { json, type Db, type JobResult } from '../lib/db.ts'
import { warn } from '../lib/report.ts'
import { districtFromCensus, FIPS_TO_STATE } from '../../shared/utils/fips.ts'

export const fileUrl = (congress: number) =>
  `https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd${congress}20_zcta520_natl.txt`

export interface ZctaDistrict {
  zcta: string
  state: string
  /** '07' or 'at-large'. */
  district: string
  land_share: number
}

/** The Congress in session on a date (YYYY-MM-DD); each starts on January 3 of an odd year. */
export function congressOn(iso: string): number {
  const year = Number(iso.slice(0, 4))
  const before = year % 2 === 1 && iso.slice(5) < '01-03'
  return Math.floor((year - (before ? 1 : 0) - 1789) / 2) + 1
}

/**
 * Parses a CD-to-ZCTA relationship file (pipe-delimited, with a header row).
 * Columns are found by name, so the Congress in the names (GEOID_CD119_20)
 * does not matter.
 */
export function parseRelationshipFile(text: string): ZctaDistrict[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim() !== '')
  if (!lines.length) throw new Error('relationship file is empty')
  const sep = lines[0]!.includes('|') ? '|' : ','
  const header = lines[0]!.split(sep).map(h => h.trim().toUpperCase())
  const col = (re: RegExp) => {
    const i = header.findIndex(h => re.test(h))
    if (i < 0) throw new Error(`relationship file has no column matching ${re} (columns: ${header.join(', ')})`)
    return i
  }
  const cdCol = col(/^GEOID_CD\d+(?:_\d+)?$/)
  const zctaCol = col(/^GEOID_ZCTA5(?:_?\d+)?$/)
  const landCol = col(/^AREALAND_PART$/)
  const waterCol = col(/^AREAWATER_PART$/)

  // zcta -> "state|district" -> [land, water]
  const parts = new Map<string, Map<string, [number, number]>>()
  for (const line of lines.slice(1)) {
    const f = line.split(sep)
    const zcta = (f[zctaCol] ?? '').trim()
    const geoid = (f[cdCol] ?? '').trim()
    if (!/^\d{5}$/.test(zcta) || !/^\d{2}[0-9A-Z]{2}$/.test(geoid)) continue
    const state = FIPS_TO_STATE[geoid.slice(0, 2)]
    const district = districtFromCensus(geoid.slice(2))
    if (!state || !district) continue
    const key = `${state}|${district}`
    const byDistrict = parts.get(zcta) ?? new Map<string, [number, number]>()
    const [land, water] = byDistrict.get(key) ?? [0, 0]
    byDistrict.set(key, [land + (Number(f[landCol]) || 0), water + (Number(f[waterCol]) || 0)])
    parts.set(zcta, byDistrict)
  }

  const out: ZctaDistrict[] = []
  for (const [zcta, byDistrict] of parts) {
    const entries = [...byDistrict]
    const totalLand = entries.reduce((s, [, [land]]) => s + land, 0)
    // A ZCTA with no land in any district (all water) is shared by water area.
    const index = totalLand > 0 ? 0 : 1
    const total = totalLand > 0 ? totalLand : entries.reduce((s, [, a]) => s + a[1], 0)
    for (const [key, areas] of entries) {
      const share = total > 0 ? Math.round((areas[index] / total) * 10_000) / 10_000 : Math.round(10_000 / entries.length) / 10_000
      if (share <= 0) continue
      const [state, district] = key.split('|') as [string, string]
      out.push({ zcta, state, district, land_share: Math.min(share, 1) })
    }
  }
  return out.sort((a, b) => a.zcta.localeCompare(b.zcta) || a.state.localeCompare(b.state) || a.district.localeCompare(b.district))
}

/** Replaces one Congress's rows. */
export async function loadZctaDistricts(db: Db, congress: number, rows: ZctaDistrict[], asOf: string, sourceUrl: string): Promise<number> {
  await db.query('delete from public.zcta_districts where congress = $1', [congress])
  const BATCH = 5000
  for (let i = 0; i < rows.length; i += BATCH) {
    await db.query(`
      insert into public.zcta_districts (congress, zcta, state, district, land_share, as_of, source_url)
      select $2, zcta, state, district, land_share, $3, $4
      from json_to_recordset($1::json) as x(zcta text, state text, district text, land_share numeric)`,
    [json(rows.slice(i, i + BATCH)), congress, asOf, sourceUrl])
  }
  return rows.length
}

/** Run order: see ingest/run.ts. Nothing depends on it. */
export const order = 5

export interface Prepared {
  files: { congress: number, url: string, rows: ZctaDistrict[], asOf: string }[]
}

/** Downloads and parses, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare(): Promise<Prepared> {
  return prepareFor(congressOn(new Date().toISOString().slice(0, 10)), download)
}

/**
 * The files for the Congress in session and the next one. A Congress's file
 * is published months after it starts, so when the one in session has none
 * yet, the previous Congress's file is loaded in its place.
 */
export async function prepareFor(current: number, get: typeof download): Promise<Prepared> {
  const files: Prepared['files'] = []
  const missing = (error: unknown) => /HTTP 404/.test(error instanceof Error ? error.message : String(error))
  const fetchOne = async (congress: number, tries: number) => {
    const url = fileUrl(congress)
    const file = await get(url, tries)
    files.push({ congress, url, rows: parseRelationshipFile(file.body.toString('utf8')), asOf: file.asOf })
  }

  try {
    await fetchOne(current, 4)
  } catch (error) {
    if (!missing(error)) throw error
    console.log(`census-zcta-districts: no file for the ${current}th Congress yet; loading the ${current - 1}th`)
    await fetchOne(current - 1, 4)
  }
  try {
    await fetchOne(current + 1, 1)
  } catch (error) {
    if (missing(error)) console.log(`census-zcta-districts: no file for the ${current + 1}th Congress yet`)
    else warn('census-zcta-districts', `could not read the ${current + 1}th Congress file: ${error instanceof Error ? error.message : String(error)}`)
  }
  return { files }
}

export async function load(db: Db, { files }: Prepared): Promise<JobResult> {
  let rows = 0
  for (const f of files) rows += await loadZctaDistricts(db, f.congress, f.rows, f.asOf, f.url)
  const asOf = files.map(f => f.asOf).sort().at(-1) ?? null
  return { rows, asOf }
}
