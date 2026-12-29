// Temporary (screenshots). PostgREST serves at /, Supabase at /rest/v1: adds the prefix and drops the made-up key.
import http from 'node:http'
http.createServer((req, res) => {
  const headers = { ...req.headers }; delete headers.authorization; delete headers.apikey
  const p = http.request({ host: '127.0.0.1', port: 54321, path: req.url.replace('/rest/v1', ''), method: req.method, headers }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
  req.pipe(p)
}).listen(54322)
