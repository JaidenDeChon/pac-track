// Temporary (screenshots). Stands in for Supabase's /rest/v1/rpc/<name> with saved results of the
// same functions, without named individual donors.
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
const donors = JSON.parse(gunzipSync(readFileSync(`${process.env.DATA}/donors.json.gz`)))
const career = r => r && { ...r, cycle: null }
const pick = (a, key) => (a.p_cycle ? donors[a.p_slug]?.[key] : career(donors[a.p_slug]?.[key])) ?? null
const rpc = { donor_profile: a => pick(a, 'profile'), donor_funding: a => pick(a, 'funding') }
http.createServer(async (req, res) => {
  let body = ''
  for await (const c of req) body += c
  const fn = rpc[req.url.split('/').pop()]
  if (!fn) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(fn(JSON.parse(body || '{}'))))
}).listen(Number(process.env.PORT))
