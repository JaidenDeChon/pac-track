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
/** The table reads of the RSS feeds (server/utils/feedItems.ts), told apart by the column each one filters on. */
function tableRows(url) {
  const table = url.pathname.split('/').pop()
  const has = key => url.searchParams.has(key)
  if (table === 'contributions') return has('recipient_person_id') ? tables.to : tables.from
  if (table === 'outside_spending') return has('candidate_person_id') ? tables.on : tables.by
  const slug = url.searchParams.get('slug')?.replace('eq.', '')
  return slug ? tables[table].filter(r => r.slug === slug) : tables[table]
}
http.createServer(async (req, res) => {
  if (req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify(tableRows(new URL(req.url, 'http://localhost'))))
  }
  let body = ''
  for await (const c of req) body += c
  const fn = rpc[req.url.split('/').pop()]
  if (!fn) return res.writeHead(404).end()
  if (delay) await new Promise(r => setTimeout(r, delay))
  console.log(req.url, body)
  const args = JSON.parse(body || '{}')
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(fn(args)))
}).listen(Number(process.env.PORT))
