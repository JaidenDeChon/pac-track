import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { mapFromBlocks, parseRelationshipFile, prepareFor, toShares, fileUrl, type ZctaDistrict } from '../../ingest/jobs/census-zcta-districts.ts'
import { districtBlocksUrl, isNationalFile, ZCTA_BLOCKS_URL, zctaParts } from '../../ingest/lib/district-blocks.ts'
import { headFile, openDuckDb } from '../../ingest/lib/duckdb.ts'
import { download } from '../../ingest/lib/fetch.ts'
import { fetchZipEntryAsGzip, readRemoteZip } from '../../ingest/lib/remote-zip.ts'
import { recordedSkips } from '../../ingest/lib/report.ts'

const LISTED = ['al', 'ca', 'fl', 'la', 'nc', 'oh', 'tn', 'tx', 'ut']
const FIPS: Record<string, string> = { al: '01', ca: '06', fl: '12', la: '22', nc: '37', oh: '39', tn: '47', tx: '48', ut: '49' }
const work = '/tmp/census'
mkdirSync(work, { recursive: true })
const queries: string[] = []
// Stands in for the database: the nine listed states, nothing loaded yet.
const db = { query: async (sql: string) => { queries.push(sql); return { rows: [{ listed: LISTED, loaded: [], as_of: null }] } } } as never
const step = async (name: string, run: () => Promise<void>) => {
  console.log(`\n== ${name}`)
  const t = performance.now()
  try { await run() } catch (e) { console.log(`FAILED ${name}: ${e instanceof Error ? e.stack : e}`); process.exitCode = 1 }
  console.log(`(${((performance.now() - t) / 1000).toFixed(1)} s)`)
}

let zip = false
await step('The files on the server', async () => {
  for (const url of [fileUrl(119), fileUrl(120), fileUrl(121), districtBlocksUrl(120), ZCTA_BLOCKS_URL]) {
    const r = await fetch(url, { method: 'HEAD', headers: { 'user-agent': 'pac-track-ingest' } })
    console.log(r.status, r.headers.get('content-type'), r.headers.get('content-length'), r.headers.get('last-modified'), url)
    if (url === districtBlocksUrl(120)) zip = r.ok
  }
})
if (zip) await step('The zip', async () => {
  const z = await readRemoteZip(districtBlocksUrl(120))
  for (const e of z.entries) console.log(e.name, e.method, e.compressedSize, e.uncompressedSize, isNationalFile(e.name) ? '<- national' : '')
})

let out: Awaited<ReturnType<typeof prepareFor>> | undefined
for (const current of [119, 120]) await step(`The job, with the ${current}th Congress in session`, async () => {
  const r = await prepareFor(current, download, (c, previous) => mapFromBlocks(db, c, previous, work))
  for (const f of r.files) console.log(f.congress, f.asOf, f.rows.length, 'rows', new Set(f.rows.map(x => x.state)).size, 'states', f.url)
  console.log('skips', JSON.stringify(recordedSkips()))
  out ??= r
})
console.log('memory', process.memoryUsage().rss, process.resourceUsage().maxRSS)

const old = parseRelationshipFile((await download(fileUrl(119))).body.toString('utf8'))
const of = (rows: ZctaDistrict[], s: string) => rows.filter(r => r.state === s)
await step('Every state, blocks against the published 119th map', async () => {
  const { duck, close } = await openDuckDb('/tmp/census/duck2')
  const blocks = `${work}/cd120-blocks.csv.gz`
  const reader = await duck.runAndReadAll(`select * from read_csv('${blocks}', header = true, all_varchar = true) limit 3`)
  console.log(JSON.stringify(reader.getRowObjects()))
  const n = await duck.runAndReadAll(`select count(*)::int n, count(distinct columns(*))::int from read_csv('${blocks}', header = true, all_varchar = true)`)
  console.log(JSON.stringify(n.getRowObjects()))
  const parts = await zctaParts(duck, { districts: blocks, zctas: join(work, 'zcta-blocks.txt') })
  const gaps = parts.filter(p => !/^\d{2}[0-9A-Z]{2}$/.test(p.geoid))
  console.log('parts', parts.length, 'without a district', gaps.length, 'with land', gaps.filter(p => p.land > 0).length, JSON.stringify(gaps.filter(p => p.land > 0).slice(0, 10)), JSON.stringify([...new Set(gaps.map(p => p.geoid))]))
  const fresh = toShares(parts)
  for (const s of [...new Set([...old, ...fresh].map(r => r.state))].sort()) {
    const [a, b] = [of(old, s), of(fresh, s)]
    const m = (rows: ZctaDistrict[]) => new Map(rows.map(r => [`${r.zcta} ${r.district}`, r.land_share]))
    const [x, y] = [m(a), m(b)]
    const zctas = new Set([...a, ...b].map(r => r.zcta))
    const diffs = [...new Set([...x.keys(), ...y.keys()])].map(k => [k, Math.abs((x.get(k) ?? 0) - (y.get(k) ?? 0))] as const).filter(d => d[1] > 0)
    const changed = new Set(diffs.filter(d => d[1] > 0.01).map(d => d[0].slice(0, 5)))
    const seats = (rows: ZctaDistrict[]) => new Set(rows.map(r => r.district)).size
    const lost = [...new Set(a.map(r => r.zcta))].filter(z => !b.some(r => r.zcta === z))
    console.log(`${LISTED.includes(s) ? '*' : ' '}${s} zctas ${zctas.size} rows ${a.length}->${b.length} seats ${seats(a)}->${seats(b)} changed ${changed.size} (${(100 * changed.size / zctas.size).toFixed(2)}%) lost ${lost.length} biggest ${JSON.stringify(diffs.sort((p, q) => q[1] - p[1]).slice(0, LISTED.includes(s) ? 0 : 2))}`)
  }
  for (const zcta of ['77002', '78701', '90001', '94105', '84101', '37201', '45202', '27401', '70801', '36104', '33602', '85003'])
    console.log(zcta, 'before', JSON.stringify(old.filter(r => r.zcta === zcta).map(r => [r.state, r.district, r.land_share])), 'after', JSON.stringify(fresh.filter(r => r.zcta === zcta).map(r => [r.state, r.district, r.land_share])))
  // The states' own files in the same zip have to say what the national one does.
  const { entries } = await readRemoteZip(districtBlocksUrl(120))
  for (const s of LISTED) {
    const file = entries.find(e => !isNationalFile(e.name) && !e.name.endsWith('/') && new RegExp(`(^|[/_])(${FIPS[s]}_)?${s}[_.]`, 'i').test(e.name))
    if (!file) { console.log(s, 'has no file of its own'); continue }
    const own = await fetchZipEntryAsGzip(districtBlocksUrl(120), n => n === file.name, `${work}/${s}.csv.gz`)
    const cols = async (p: string) => (await duck.runAndReadAll(`describe select * from read_csv('${p}', header = true, all_varchar = true)`)).getRowObjects().map(r => String(r.column_name))
    const [c, d] = [await cols(own.path), await cols(blocks)]
    const q = await duck.runAndReadAll(`select count(*)::int blocks, count(*) filter (where n."${d[1]}" is distinct from o."${c[1]}")::int differ
      from (select * from read_csv('${blocks}', header = true, all_varchar = true) where left("${d[0]}", 2) = '${FIPS[s]}') n
      full join read_csv('${own.path}', header = true, all_varchar = true) o on o."${c[0]}" = n."${d[0]}"`)
    console.log(s, file.name, c.join(','), JSON.stringify(q.getRowObjects()))
  }
  close()
})
if (out) await step('What would be stored for the 120th', async () => {
  const rows = out!.files.filter(f => f.congress === 120)
  for (const f of rows) console.log(f.url, f.asOf, [...new Set(f.rows.map(r => r.state))].sort().join(' '))
  const sums = new Map<string, number>()
  for (const r of rows.flatMap(f => f.rows)) sums.set(r.zcta, (sums.get(r.zcta) ?? 0) + r.land_share)
  const off = [...sums].filter(([, n]) => Math.abs(n - 1) > 0.01)
  const all = new Set(old.map(r => r.zcta))
  const keys = rows.flatMap(f => f.rows).map(r => `${r.zcta} ${r.state} ${r.district}`)
  console.log('zctas', sums.size, 'of', all.size, 'shares not adding up to 1:', off.length, JSON.stringify(off.slice(0, 20)), 'missing', [...all].filter(z => !sums.has(z)).length, 'repeated rows', keys.length - new Set(keys).size)
})
