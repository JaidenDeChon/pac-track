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
// a Congress's file months after it starts (the 120th's is planned for 2027).
// Until then the job works the new map out from the file that says which
// district each census block is in, which comes out before the election
// (lib/district-blocks.ts). States that did not redraw keep the rows of the
// previous map; public.district_plan_changes lists the ones that did.
import { join, resolve } from 'node:path'
import { ensureFreeSpace } from '../lib/disk.ts'
import { districtBlocksUrl, isNationalFile, ZCTA_BLOCKS_URL, zctaParts, type ZctaPart } from '../lib/district-blocks.ts'
import { day, downloadFile, headFile, openDuckDb } from '../lib/duckdb.ts'
import { download, isNotFound } from '../lib/fetch.ts'
import { json, type Db, type JobResult } from '../lib/db.ts'
import { fetchZipEntryAsGzip } from '../lib/remote-zip.ts'
import { recordSkip, warn } from '../lib/report.ts'
import { districtFromCensus, FIPS_TO_STATE } from '../../shared/utils/fips.ts'

const SOURCE = 'census-zcta-districts'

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

  return toShares(lines.slice(1).map((line) => {
    const f = line.split(sep)
    return {
      zcta: (f[zctaCol] ?? '').trim(),
      geoid: (f[cdCol] ?? '').trim(),
      land: Number(f[landCol]) || 0,
      water: Number(f[waterCol]) || 0
    }
  }))
}

/** Each district's share of the ZCTAs it reaches into. Parts in no ZCTA or no district are left out. */
export function toShares(rows: Iterable<ZctaPart>): ZctaDistrict[] {
  // zcta -> "state|district" -> [land, water]
  const parts = new Map<string, Map<string, [number, number]>>()
  for (const { zcta, geoid, ...area } of rows) {
    if (!/^\d{5}$/.test(zcta) || !/^\d{2}[0-9A-Z]{2}$/.test(geoid)) continue
    const state = FIPS_TO_STATE[geoid.slice(0, 2)]
    const district = districtFromCensus(geoid.slice(2))
    if (!state || !district) continue
    const key = `${state}|${district}`
    const byDistrict = parts.get(zcta) ?? new Map<string, [number, number]>()
    const [land, water] = byDistrict.get(key) ?? [0, 0]
    byDistrict.set(key, [land + area.land, water + area.water])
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
  return replaceCongress(db, congress, [{ rows, asOf, url: sourceUrl }])
}

async function replaceCongress(db: Db, congress: number, files: Pick<MapFile, 'rows' | 'asOf' | 'url'>[]): Promise<number> {
  await db.query('delete from public.zcta_districts where congress = $1', [congress])
  const BATCH = 5000
  let total = 0
  for (const { rows, asOf, url } of files) {
    for (let i = 0; i < rows.length; i += BATCH) {
      await db.query(`
        insert into public.zcta_districts (congress, zcta, state, district, land_share, as_of, source_url)
        select $2, zcta, state, district, land_share, $3, $4
        from json_to_recordset($1::json) as x(zcta text, state text, district text, land_share numeric)`,
      [json(rows.slice(i, i + BATCH)), congress, asOf, url])
    }
    total += rows.length
  }
  return total
}

// A new map from its blocks -----------------------------------------------------

/** How far two shares of the same ZCTA may be apart and still be the same line. */
const SHARE_TOLERANCE = 0.01
/** Below this part of its ZCTAs unchanged, a state has a new map. */
const SAME_MAP = 0.95
/** More unlisted states than this with a new map means the files were misread. */
const MAX_UNLISTED = 5

const byState = (rows: ZctaDistrict[]) => Map.groupBy(rows, r => r.state)
const districtsOf = (rows: ZctaDistrict[]) => [...new Set(rows.map(r => r.district))].sort().join(' ')

/** The part of a state's ZCTAs that are in the same districts, by about the same shares, on two maps. */
function unchangedPart(before: ZctaDistrict[], after: ZctaDistrict[]): number {
  const seats = (rows: ZctaDistrict[]) => new Map(rows.map(r => [`${r.zcta} ${r.district}`, r.land_share]))
  const [a, b] = [seats(before), seats(after)]
  const all = new Set<string>()
  const changed = new Set<string>()
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const zcta = key.slice(0, key.indexOf(' '))
    all.add(zcta)
    if (Math.abs((a.get(key) ?? 0) - (b.get(key) ?? 0)) > SHARE_TOLERANCE) changed.add(zcta)
  }
  return 1 - changed.size / all.size
}

/**
 * The states whose districts come from the new map: those listed as redrawn, and any other the blocks
 * show to have changed. The states that did not redraw test the method: worked out from their blocks,
 * they have to come out as the Census Bureau published them. Throws when they do not, or when a new map
 * has other district numbers than the old one, since seats only move between states after a census.
 */
export function redrawnRows(previous: ZctaDistrict[], fromBlocks: ZctaDistrict[], listed: ReadonlySet<string>): ZctaDistrict[] {
  const before = byState(previous)
  const after = byState(fromBlocks)
  const unlisted = [...after.keys()].filter(s => !listed.has(s) && unchangedPart(before.get(s) ?? [], after.get(s)!) < SAME_MAP)
  if (unlisted.length > MAX_UNLISTED) {
    throw new Error(`worked out from blocks, ${unlisted.length} states that did not redraw differ from the published file (${unlisted.join(', ')}); not loaded`)
  }
  for (const s of unlisted) warn(SOURCE, `${s} has a new House map in the block file and is not in public.district_plan_changes; add it`)
  return [...listed, ...unlisted].flatMap((s) => {
    const rows = after.get(s) ?? []
    if (districtsOf(rows) !== districtsOf(before.get(s) ?? [])) {
      throw new Error(`the block file has districts ${districtsOf(rows) || 'none'} for ${s}, not ${districtsOf(before.get(s) ?? [])}; not loaded`)
    }
    return rows
  })
}

/** Room for both files: about 1 GB for the blocks in ZCTAs and 0.1 GB for the districts. */
const BLOCK_FILES_BYTES = 1.2e9
const WORK_DIR = join(resolve(import.meta.dirname, '../..'), '.cache', 'census')

/**
 * A Congress's map worked out from its blocks: the redrawn states' rows, and the previous map's for the
 * rest. Empty when the Census Bureau has no block file for it yet, or when the one it has is loaded.
 */
export async function mapFromBlocks(db: Db, congress: number, previous: MapFile, work = WORK_DIR): Promise<MapFile[]> {
  const url = districtBlocksUrl(congress)
  const asOf = day((await headFile(url)).modified)
  const { rows: [on] } = await db.query<{ listed: string[], loaded: string[], as_of: string | null }>(`
    select
      array(select state::text from public.district_plan_changes where congress = $1) as listed,
      array(select distinct state::text from public.zcta_districts where congress = $1 and source_url = $2) as loaded,
      (select max(as_of)::text from public.zcta_districts where congress = $1 and source_url = $2) as as_of`, [congress, url])
  const { listed, loaded, as_of } = on!
  if (as_of === asOf && listed.every(s => loaded.includes(s))) {
    console.log(`${SOURCE}: the ${congress}th Congress map of ${asOf} is loaded`)
    return []
  }

  ensureFreeSpace(work, BLOCK_FILES_BYTES, 'The new House map')
  const districts = await fetchZipEntryAsGzip(url, isNationalFile, join(work, `cd${congress}-blocks.csv.gz`))
  const zctas = await downloadFile(ZCTA_BLOCKS_URL, join(work, 'zcta-blocks.txt'))
  const { duck, close } = await openDuckDb(join(work, 'duckdb-tmp'))
  try {
    const parts = await zctaParts(duck, { districts: districts.path, zctas: zctas.path })
    const gap = parts.find(p => p.land > 0 && listed.includes(FIPS_TO_STATE[p.geoid] ?? ''))
    if (gap) throw new Error(`the block file has no district for some land in ZIP code area ${gap.zcta}; not loaded`)
    const rows = redrawnRows(previous.rows, toShares(parts), new Set(listed))
    const redrawn = new Set(rows.map(r => r.state))
    return [
      { congress, url, rows, asOf },
      { ...previous, congress, rows: previous.rows.filter(r => !redrawn.has(r.state)) }
    ]
  } finally {
    close()
  }
}

/** Run order: see ingest/run.ts. Nothing depends on it. */
export const order = 5

/** Rows of one Congress's map from one file. A map can come from two. */
export interface MapFile {
  congress: number
  url: string
  rows: ZctaDistrict[]
  asOf: string
}

export interface Prepared {
  files: MapFile[]
}

/** Downloads and parses, with no transaction open (see PhasedJob in lib/db.ts). */
export async function prepare(db: Db): Promise<Prepared> {
  return prepareFor(congressOn(new Date().toISOString().slice(0, 10)), download, (congress, previous) => mapFromBlocks(db, congress, previous))
}

/**
 * The maps for the Congress in session and the next one. While the Census Bureau has no ZCTA file for
 * one of them, `fromBlocks` works it out from the map before it.
 */
export async function prepareFor(
  current: number, get: typeof download, fromBlocks: (congress: number, previous: MapFile) => Promise<MapFile[]> = async () => []
): Promise<Prepared> {
  const read = async (congress: number): Promise<MapFile> => {
    const url = fileUrl(congress)
    const file = await get(url)
    return { congress, url, rows: parseRelationshipFile(file.body.toString('utf8')), asOf: file.asOf }
  }
  const skip = (congress: number, error: unknown) =>
    recordSkip(SOURCE, `could not read the ${congress}th Congress map: ${error instanceof Error ? error.message : String(error)}`)
  const workOut = async (congress: number, previous: MapFile): Promise<MapFile[]> => {
    console.log(`${SOURCE}: no ZCTA file for the ${congress}th Congress yet`)
    try {
      return await fromBlocks(congress, previous)
    } catch (error) {
      if (!isNotFound(error)) skip(congress, error)
      return []
    }
  }

  const files: MapFile[] = []
  try {
    files.push(await read(current))
  } catch (error) {
    if (!isNotFound(error)) throw error
    const previous = await read(current - 1)
    files.push(previous, ...await workOut(current, previous))
  }
  const [published] = files
  try {
    files.push(await read(current + 1))
  } catch (error) {
    if (!isNotFound(error)) skip(current + 1, error)
    // A map is worked out from the published one before it.
    else if (published!.congress === current) files.push(...await workOut(current + 1, published!))
  }
  return { files }
}

export async function load(db: Db, { files }: Prepared): Promise<JobResult> {
  let rows = 0
  for (const [congress, parts] of Map.groupBy(files, f => f.congress)) rows += await replaceCongress(db, congress, parts)
  const asOf = files.map(f => f.asOf).sort().at(-1) ?? null
  return { rows, asOf }
}
