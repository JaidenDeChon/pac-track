// Temporary (screenshots). Stands in for Supabase's /rest/v1/rpc/<name> with saved results of the
// same functions from the live database, without named individual donors.
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
const dir = process.env.DATA
const read = f => JSON.parse(gunzipSync(readFileSync(`${dir}/${f}.json.gz`)))
const officials = read('officials')
const donors = read('donors')
const race = read('race')
const lists = read('lists')
for (const [slug, o] of Object.entries(officials)) {
  Object.assign(o, { ids: [], committees: [] })
  const own = slug === 'ruben-gallego'
  for (const m of o.money) Object.assign(m, { individuals: [], employers: own ? lists.employers : [], spenders: own ? lists.spenders : [] })
}
const career = r => r && { ...r, cycle: null }
const page = (list, a) => ({ ...list, rows: list.rows.slice(a.p_offset, a.p_offset + a.p_limit) })
// Any other candidate gets the same record: this run checks how pages load, not what they say.
const anyone = officials['ruben-gallego']
let delay = Number(process.env.DELAY ?? 0)
const rpc = {
  official_record: a => a.p_slug === 'S4AZ00139' ? { redirect: 'ruben-gallego' } : a.p_slug === 'nobody' ? null : a.p_slug === 'broken' ? undefined : (a.p_cycle ? officials[a.p_slug] ?? anyone : career(officials[a.p_slug] ?? anyone)),
  donor_profile: a => (a.p_cycle ? donors[a.p_slug] : career(donors[a.p_slug])) ?? null,
  race_record: a => (a.p_state === 'az' && a.p_office === 'house-06' ? race : null),
  officials_directory: a => page(lists.officials, a),
  donor_directory: a => page(lists.donors, a),
  race_list: () => JSON.parse(readFileSync(`${dir}/races.json`)),
  donor_funding: a => { const r = read('funding')[a.p_slug]?.funding; return r ? (a.p_cycle ? r : career(r)) : null },
  search_all: () => ({ people: [], donors: [], committees: [], bills: [] })
}
const tables = read('tables')
/* Made-up rows for the coverage page, and the newest-activity reads of the home page. */
const STATES = 'al ak az ar ca co ct de fl ga hi id il in ia ks ky la me md ma mi mn ms mo mt ne nv nh nj nm ny nc nd oh ok or pa ri sc sd tn tx ut vt va wa wv wi wy'.split(' ')
const counts = n => ({ direct_individual_count: n, direct_pac_count: n, direct_party_count: 0, earmarked_count: 0, outside_support_count: n % 3, outside_oppose_count: 0 })
const freshness = ['fec-candidates', 'fec-committees', 'fec-contributions', 'fec-committee-funding', 'fec-summaries', 'fec-outside-spending', 'legislators', 'congress-bills', 'congress-votes', 'lda'].map((source, i) => ({ source, max_data_age_days: 10, last_succeeded_at: '2026-12-31T07:40:00Z', data_as_of: '2026-12-27', run_stale: false, data_stale: i === 2 }))
Object.assign(tables, {
  ingest_freshness: freshness,
  ingest_runs: [{ source: 'election-results', finished_at: '2026-12-31T07:41:00Z', data_as_of: null }, { source: 'census-zcta-districts', finished_at: '2026-12-31T07:42:00Z', data_as_of: '2024-10-24' }],
  races: STATES.flatMap((state, i) => Array.from({ length: 1 + i % 9 }, (_, k) => ({ state, race_results: [{ confirmed: k % 4 !== 1 }], candidacies: [0, 1].map(c => ({ person_id: `${state}${k}${c}`, people: { fec_candidate_summaries: [{ fec_candidate_id: 'x' }], recipient_cycle_totals: [counts(i + c)] } })) }))),
  terms: STATES.flatMap((state, i) => Array.from({ length: 2 + i % 7 }, (_, k) => ({ state, person_id: `${state}m${k}`, people: { person_vote_stats: [{ votes_cast: 100 }] } }))),
  committee_candidates: []
})
const req0 = u => u.pathname + u.search
/** The table reads of the RSS feeds (server/utils/feedItems.ts), told apart by the column each one filters on. */
function tableRows(url) {
  const table = url.pathname.split('/').pop()
  const has = key => url.searchParams.has(key)
  if (table === 'contributions') return has('recipient_person_id') ? tables.to : tables.from
  if (table === 'outside_spending') return has('candidate_person_id') ? tables.on : tables.by
  if (table === 'votes' || table === 'roll_calls') return tables[table] ?? []
  if (!tables[table]) { console.log('NO TABLE', req0(url)); return [] }
  const slug = url.searchParams.get('slug')?.replace('eq.', '')
  return slug ? tables[table].filter(r => r.slug === slug) : tables[table]
}
http.createServer(async (req, res) => {
  if (req.method === 'HEAD') { res.writeHead(200, { 'content-range': req.url.includes('sponsor') ? '0-24/2100' : '0-24/18631' }); return res.end() }
  if (req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify(tableRows(new URL(req.url, 'http://localhost'))))
  }
  let body = ''
  for await (const c of req) body += c
  const fn = rpc[req.url.split('/').pop()]
  if (!fn) console.log('NO RPC', req.url)
  if (!fn) return res.writeHead(404).end()
  if (delay) await new Promise(r => setTimeout(r, delay))
  console.log(req.url, body)
  const args = JSON.parse(body || '{}')
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(fn(args)))
}).listen(Number(process.env.PORT))
