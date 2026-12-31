// Temporary (screenshots). Stands in for Supabase's /rest/v1/rpc/<name> with saved results of the
// same functions from the live database, without named individual donors.
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
const dir = process.env.DATA
const read = f => JSON.parse(gunzipSync(readFileSync(`${dir}/${f}.json.gz`)))
const officials = read('officials')
const donors = read('donors')
for (const o of Object.values(officials)) {
  Object.assign(o, { ids: [], committees: [] })
  for (const m of o.money) Object.assign(m, { individuals: [], employers: [], spenders: [] })
}
const career = r => r && { ...r, cycle: null }
const search = ({ p_q }) => {
  const q = p_q.toLowerCase()
  const people = Object.values(officials).filter(o => o.person.full_name.toLowerCase().includes(q)).map(o => ({
    slug: o.person.slug, name: o.person.full_name, photo_path: null, status: 'office', party: o.terms[0]?.party ?? 'DEM',
    jurisdiction: 'us', chamber: 'upper', state: o.terms[0]?.state ?? null, district: null, race_year: null
  }))
  const committees = Object.values(donors).filter(d => d.committee.name.toLowerCase().includes(q)).map(d => d.committee)
  return { people, donors: [], committees, bills: [] }
}
const rpc = {
  official_record: a => (a.p_cycle ? officials[a.p_slug] : career(officials[a.p_slug])) ?? null,
  donor_profile: a => (a.p_cycle ? donors[a.p_slug] : career(donors[a.p_slug])) ?? null,
  // Below the part of the donor page that is pictured.
  donor_funding: a => ({ cycle: a.p_cycle, jurisdiction: 'us', loaded_as_of: null, candidate: null, reported: null, lists: [] }),
  search_all: search
}
http.createServer(async (req, res) => {
  let body = ''
  for await (const c of req) body += c
  const fn = rpc[req.url.split('/').pop()]
  if (!fn) return res.writeHead(404).end()
  const args = JSON.parse(body || '{}')
  if (args.p_slug === 'server-down') return res.writeHead(500).end()
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(fn(args)))
}).listen(Number(process.env.PORT))
