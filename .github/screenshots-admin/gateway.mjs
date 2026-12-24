// Stand-in for Supabase's API gateway: /rest/v1 -> PostgREST, /auth/v1 -> Auth, publishable key -> anon role.
import http from 'node:http'
import { createHmac } from 'node:crypto'
const { PORT = 54321, JWT_SECRET, REST = 'http://127.0.0.1:3000', AUTH = 'http://127.0.0.1:9999' } = process.env
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url')
export const sign = (role) => {
  const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, iss: 'local', exp: 4102444800 })}`
  return `${body}.${createHmac('sha256', JWT_SECRET).update(body).digest('base64url')}`
}
http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const m = req.url.match(/^\/(rest|auth)\/v1(\/.*)$/)
  if (!m || req.headers.apikey !== 'sb_publishable_local') { res.writeHead(m ? 401 : 404).end(); return }
  const headers = { ...req.headers }
  delete headers.host; delete headers['content-length']; delete headers.connection
  if (!headers.authorization) headers.authorization = `Bearer ${sign('anon')}`
  const r = await fetch((m[1] === 'rest' ? REST : AUTH) + m[2], { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined })
  const out = Buffer.from(await r.arrayBuffer())
  res.writeHead(r.status, { 'content-type': r.headers.get('content-type') ?? 'application/json' }).end(out)
}).listen(Number(PORT))
