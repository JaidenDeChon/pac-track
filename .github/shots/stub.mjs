// Temporary (screenshots). Stands in for Supabase's REST API with one candidate's saved public data,
// without named individual donors.
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
const { record, links } = JSON.parse(gunzipSync(readFileSync('/tmp/purves.json.gz')))
http.createServer((req, res) => {
  const path = new URL(req.url, 'http://stub').pathname.split('/').pop()
  const body = { official_record: record, committee_candidates: links }[path]
  if (!body) return res.writeHead(404).end()
  req.resume()
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body))
}).listen(54321)
