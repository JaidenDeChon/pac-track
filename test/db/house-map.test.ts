import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import type pg from 'pg'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fileUrl, load, mapFromBlocks, prepareFor } from '../../ingest/jobs/census-zcta-districts.ts'
import { districtBlocksUrl, ZCTA_BLOCKS_URL } from '../../ingest/lib/district-blocks.ts'
import { download } from '../../ingest/lib/fetch.ts'
import { recordedSkips } from '../../ingest/lib/report.ts'
import { createTestDb } from './harness'

// A made-up corner of the country: Texas redrew for the 120th Congress, Arizona did not.
const PUBLISHED = [
  'GEOID_CD119_20|GEOID_ZCTA5_20|AREALAND_PART|AREAWATER_PART',
  '4807|77002|1000|0', '4818|77003|1000|0', '0403|85003|750|0', '0404|85003|250|0'
].join('\n')
const ZCTA_BLOCKS = [
  'GEOID_ZCTA5_20|GEOID_TABBLOCK_20|AREALAND_PART|AREAWATER_PART',
  '77002|482010001001000|600|0', '77002|482010001001001|400|0', '77003|482010001001002|1000|0',
  '85003|040130001001000|750|0', '85003|040130001001001|250|0'
].join('\n')
const districtBlocks = (tx: string[]) => [
  'GEOID,CDFP',
  ...tx.map((d, i) => `48201000100100${i},${d}`),
  '040130001001000,03', '040130001001001,04'
].join('\n')
/** 77002 moves from the 7th district to both, 77003 from the 18th to the 7th. */
const NEW_TEXAS = ['18', '07', '07']

let db: pg.Client
let drop: () => Promise<void>
let work: string
let files: Record<string, Uint8Array>
let requests: string[]

const zipOf = (text: string) => zipSync({ 'NationalCD120.txt': Buffer.from(text), '48_TX_CD120.txt': Buffer.from('x') })

/** Answers HEAD, whole and range requests for `files`, as the Census Bureau's server does. */
const server = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input)
  const method = init?.method ?? 'GET'
  const file = files[url]
  requests.push(`${method} ${url}`)
  if (!file) return new Response(null, { status: 404 })
  const headers = { 'last-modified': 'Wed, 07 Oct 2026 12:00:00 GMT' }
  if (method === 'HEAD') return new Response(null, { headers: { ...headers, 'content-length': String(file.length) } })
  const range = /^bytes=(\d+)-(\d+)$/.exec(new Headers(init?.headers).get('range') ?? '')
  const body = Buffer.from(range ? file.subarray(Number(range[1]), Number(range[2]) + 1) : file)
  return new Response(body, { status: range ? 206 : 200, headers: { ...headers, 'content-length': String(body.length) } })
}) as typeof fetch

const run = async (current: number) => load(db, await prepareFor(current, download, (c, previous) => mapFromBlocks(db, c, previous, work)))
const lookup = async (zip: string, on: string) => {
  const { rows } = await db.query('select public.lookup_zip($1, $2) as r', [zip, on])
  return rows[0].r as { districts: { state: string, district: string }[], zcta_districts: { congress: number, district: string, land_share: number }[], source_url: string, as_of: string, unmapped_states: string[] }
}
const districts = async (zip: string, on: string) => (await lookup(zip, on)).districts.map(d => `${d.state}-${d.district}`)

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`delete from public.district_plan_changes where state <> 'tx'`)
  vi.stubGlobal('fetch', server)
})
beforeEach(async () => {
  work = mkdtempSync(join(tmpdir(), 'pt-map-'))
  requests = []
  files = {
    [fileUrl(119)]: Buffer.from(PUBLISHED),
    [districtBlocksUrl(120)]: zipOf(districtBlocks(NEW_TEXAS)),
    [ZCTA_BLOCKS_URL]: Buffer.from(ZCTA_BLOCKS)
  }
  await db.query('truncate public.zcta_districts')
})
afterEach(() => rmSync(work, { recursive: true, force: true }))
afterAll(async () => {
  vi.unstubAllGlobals()
  await drop()
})

describe('the House map of the next Congress', () => {
  it('shows each Congress its own districts, on both sides of January 3', async () => {
    await run(119)
    for (const day of ['2026-12-29', '2027-01-02']) {
      expect(await districts('77002', day)).toEqual(['tx-07'])
      expect(await districts('77003', day)).toEqual(['tx-18'])
      expect(await districts('85003', day)).toEqual(['az-03', 'az-04'])
    }
    expect(await districts('77002', '2027-01-03')).toEqual(['tx-07', 'tx-18'])
    expect(await districts('77003', '2027-01-03')).toEqual(['tx-07'])
    expect(await districts('85003', '2027-01-03')).toEqual(['az-03', 'az-04'])
  })

  it('gives the share of land, the data date and the file each state came from', async () => {
    await run(119)
    const texas = await lookup('77002', '2027-01-03')
    expect(texas).toMatchObject({ as_of: '2026-10-07', source_url: districtBlocksUrl(120), unmapped_states: [] })
    expect(texas.zcta_districts.map(d => [d.congress, d.district, d.land_share])).toEqual([[120, '18', 0.6], [120, '07', 0.4]])
    expect(await lookup('85003', '2027-01-03')).toMatchObject({ source_url: fileUrl(119), unmapped_states: [] })
  })

  it('is kept while the block file is the same, also once its Congress is in session', async () => {
    await run(119)
    for (const current of [119, 120]) {
      requests = []
      expect((await run(current)).asOf).toBe('2026-10-07')
      expect(requests).not.toContain(`GET ${ZCTA_BLOCKS_URL}`)
      expect(await districts('77003', '2027-01-03')).toEqual(['tx-07'])
    }
  })

  it('gives way to the published file when it comes out', async () => {
    await run(119)
    files[fileUrl(120)] = Buffer.from(PUBLISHED.replace('4818|77003', '4807|77003').replaceAll('CD119', 'CD120'))
    await run(120)
    expect(await lookup('77003', '2027-01-03')).toMatchObject({ source_url: fileUrl(120), districts: [{ state: 'tx', district: '07' }] })
  })

  it.each([
    ['blocks with no district', NEW_TEXAS.slice(0, 2), /no district for some land in ZIP code area 77003/],
    ['a district missing from the state', ['07', '07', '07'], /districts 07 for tx, not 07 18/]
  ])('is not loaded, and fails the run, with %s', async (_, texas, reason) => {
    files[districtBlocksUrl(120)] = zipOf(districtBlocks(texas))
    const before = recordedSkips().length
    await run(119)
    expect(recordedSkips().slice(before)).toEqual([{ source: 'census-zcta-districts', reason: expect.stringMatching(reason) }])
    expect(await districts('77003', '2026-12-29')).toEqual(['tx-18'])
    expect(await districts('77003', '2027-01-03')).toEqual([])
  })
})
