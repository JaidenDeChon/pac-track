// Temporary (officials list fit screenshots). Local stand-in for Supabase's /rest/v1/rpc/<name>:
// runs the function as anon on a scratch database.
import http from 'node:http'
import pg from 'pg'

const url = process.env.DB_URL
const NAME = /^[a-z_][a-z0-9_]*$/

http.createServer(async (req, res) => {
  const m = req.url.match(/^\/rest\/v1\/rpc\/([a-z_][a-z0-9_]*)$/)
  if (!m || req.method !== 'POST') {
    res.writeHead(404)
    return res.end()
  }
  let body = ''
  for await (const c of req) body += c
  const c = new pg.Client({ connectionString: url })
  try {
    const args = body ? JSON.parse(body) : {}
    const keys = Object.keys(args)
    if (!keys.every(k => NAME.test(k))) {
      res.writeHead(400)
      return res.end()
    }
    await c.connect()
    await c.query('begin')
    await c.query('set local role anon')
    const sql = `select public.${m[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`
    const { rows } = await c.query(sql, keys.map(k => args[k]))
    await c.query('commit')
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(rows[0].r))
  } catch (e) {
    res.writeHead(500)
    res.end(String(e.message))
  } finally {
    await c.end()
  }
}).listen(Number(process.env.PORT), '127.0.0.1')
