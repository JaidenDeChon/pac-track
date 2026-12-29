import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { recordedWarnings } from '../../ingest/lib/report.ts'
import { CHUNK_SIZE, Storage, uploadToStorage } from '../../ingest/lib/storage.ts'

const URL_ = 'https://proj.supabase.co'
const KEY = 'service-role-key'

let dir: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pt-storage-'))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

interface Call {
  method: string
  path: string
  headers: Headers
  size: number
}

/** A fake Supabase Storage API: buckets, objects, and TUS resumable uploads. */
function fakeStorage(options: { failPatchOnce?: boolean, rejectUploads?: number } = {}) {
  const buckets = new Set<string>()
  const objects = new Map<string, { body: Buffer, contentType: string | null }>()
  const uploads = new Map<string, { bucket: string, name: string, length: number, parts: Buffer[], offset: number }>()
  const calls: Call[] = []
  let failPatch = options.failPatchOnce ?? false
  let nextId = 1
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input))
    const method = init?.method ?? 'GET'
    const headers = new Headers(init?.headers)
    const body = init?.body ? Buffer.from(init.body as Uint8Array) : Buffer.alloc(0)
    calls.push({ method, path: url.pathname, headers, size: body.length })
    if (headers.get('authorization') !== `Bearer ${KEY}`) return json({ message: 'unauthorized' }, 401)
    const path = decodeURIComponent(url.pathname)

    let m = /^\/storage\/v1\/bucket\/(.+)$/.exec(path)
    if (m && method === 'GET') return buckets.has(m[1]!) ? json({ id: m[1] }) : json({ statusCode: '404', error: 'Bucket not found' }, 400)
    if (path === '/storage/v1/bucket' && method === 'POST') {
      const { id, public: isPublic } = JSON.parse(body.toString()) as { id: string, public: boolean }
      if (isPublic) return json({ message: 'expected a private bucket' }, 400)
      buckets.add(id)
      return json({ name: id })
    }
    m = /^\/storage\/v1\/object\/([^/]+)\/(.+)$/.exec(path)
    if (m) {
      const key = `${m[1]}/${m[2]}`
      if (method === 'GET') {
        const object = objects.get(key)
        return object ? new Response(object.body) : json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 400)
      }
      if (method === 'POST') {
        if (!buckets.has(m[1]!)) return json({ message: 'Bucket not found' }, 400)
        if (objects.has(key) && headers.get('x-upsert') !== 'true') return json({ message: 'Duplicate' }, 409)
        objects.set(key, { body, contentType: headers.get('content-type') })
        return json({ Key: key })
      }
    }
    if (path === '/storage/v1/upload/resumable' && method === 'POST') {
      if (options.rejectUploads) return json({ message: 'The object exceeded the maximum allowed size' }, options.rejectUploads)
      const meta = Object.fromEntries((headers.get('upload-metadata') ?? '').split(',').map((kv) => {
        const [k, v] = kv.split(' ')
        return [k!, Buffer.from(v ?? '', 'base64').toString()]
      }))
      const id = String(nextId++)
      uploads.set(id, { bucket: meta.bucketName!, name: meta.objectName!, length: Number(headers.get('upload-length')), parts: [], offset: 0 })
      return new Response(null, { status: 201, headers: { 'location': `${URL_}/storage/v1/upload/resumable/${id}`, 'tus-resumable': '1.0.0' } })
    }
    m = /^\/storage\/v1\/upload\/resumable\/(\d+)$/.exec(path)
    if (m) {
      const upload = uploads.get(m[1]!)
      if (!upload) return new Response(null, { status: 404 })
      if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'upload-offset': String(upload.offset) } })
      if (method === 'PATCH') {
        if (objects.has(`${upload.bucket}/${upload.name}`) && headers.get('x-upsert') !== 'true') return json({ message: 'The resource already exists' }, 409)
        if (Number(headers.get('upload-offset')) !== upload.offset) return new Response(null, { status: 409 })
        if (headers.get('content-type') !== 'application/offset+octet-stream') return new Response(null, { status: 415 })
        const last = upload.offset + body.length === upload.length
        if (body.length !== CHUNK_SIZE && !last) return json({ message: 'chunk must be 6 MB' }, 400)
        upload.parts.push(body)
        upload.offset += body.length
        if (failPatch) {
          // The server stored the chunk but the response was lost.
          failPatch = false
          throw new Error('fetch failed')
        }
        if (last) objects.set(`${upload.bucket}/${upload.name}`, { body: Buffer.concat(upload.parts), contentType: 'tus' })
        return new Response(null, { status: 204, headers: { 'upload-offset': String(upload.offset) } })
      }
    }
    return json({ message: `unexpected ${method} ${path}` }, 500)
  }) as typeof fetch
  return { fetch: f, buckets, objects, calls }
}

function file(name: string, size: number): { path: string, bytes: Buffer } {
  const bytes = Buffer.alloc(size)
  for (let i = 0; i < size; i++) bytes[i] = (i * 31 + (i >> 12)) & 0xFF
  const path = join(dir, name)
  writeFileSync(path, bytes)
  return { path, bytes }
}

const storage = (s: ReturnType<typeof fakeStorage>) => new Storage({ url: `${URL_}/`, key: KEY, fetch: s.fetch, backoffMs: 1 })

describe('Supabase Storage', () => {
  it('reads its settings from the environment, or is off', () => {
    expect(Storage.fromEnv({})).toBeNull()
    expect(Storage.fromEnv({ SUPABASE_URL: URL_ })).toBeNull()
    const s = Storage.fromEnv({ SUPABASE_URL: URL_, SUPABASE_SERVICE_ROLE_KEY: KEY, SUPABASE_STORAGE_BUCKET: 'raw' })
    expect(s).toMatchObject({ url: URL_, bucket: 'raw' })
    expect(Storage.fromEnv({ SUPABASE_URL: URL_, SUPABASE_SERVICE_ROLE_KEY: KEY })?.bucket).toBe('parquet')
  })

  it('creates a private bucket once', async () => {
    const s = fakeStorage()
    const st = storage(s)
    await st.ensureBucket()
    await st.ensureBucket()
    expect([...s.buckets]).toEqual(['parquet'])
    expect(s.calls.filter(c => c.method === 'POST').length).toBe(1)
  })

  it('uploads a small file in one request', async () => {
    const s = fakeStorage()
    const { path, bytes } = file('small.parquet', 1000)
    await storage(s).upload(path, 'fec/2026/pas2.parquet', 'application/vnd.apache.parquet')
    expect(s.objects.get('parquet/fec/2026/pas2.parquet')).toEqual({ body: bytes, contentType: 'application/vnd.apache.parquet' })
    expect(s.calls.some(c => c.path.includes('resumable'))).toBe(false)
  })

  it('uploads a large file in 6 MB chunks', async () => {
    const s = fakeStorage()
    const { path, bytes } = file('large.parquet', 2 * CHUNK_SIZE + 12345)
    await storage(s).upload(path, 'fec/2026/indiv.parquet')
    expect(s.objects.get('parquet/fec/2026/indiv.parquet')?.body.equals(bytes)).toBe(true)
    const patches = s.calls.filter(c => c.method === 'PATCH')
    expect(patches.map(c => c.size)).toEqual([CHUNK_SIZE, CHUNK_SIZE, 12345])
    const create = s.calls.find(c => c.path.endsWith('/upload/resumable'))!
    expect(create.headers.get('x-upsert')).toBe('true')
    expect(create.headers.get('upload-length')).toBe(String(bytes.length))
  })

  it('resumes from the server offset after a lost response', async () => {
    const s = fakeStorage({ failPatchOnce: true })
    const { path, bytes } = file('resume.parquet', CHUNK_SIZE + 10)
    await storage(s).upload(path, 'fec/2026/indiv.parquet')
    expect(s.objects.get('parquet/fec/2026/indiv.parquet')?.body.equals(bytes)).toBe(true)
    expect(s.calls.filter(c => c.method === 'HEAD').length).toBe(1)
    expect(s.calls.filter(c => c.method === 'PATCH').map(c => c.size)).toEqual([CHUNK_SIZE, 10])
  })
})

describe('uploadToStorage', () => {
  const meta = { size: 2726375020, modified: 'Sun, 13 Dec 2026 18:54:43 GMT', asOf: '2026-12-13' }

  it('skips with a log line when Storage is not configured', async () => {
    const { path } = file('skip.parquet', 10)
    expect(await uploadToStorage(path, 'fec/2026/indiv.parquet', meta, { storage: null })).toBe('skipped')
  })

  it('uploads the file, then its meta, and skips it when the meta is unchanged', async () => {
    const s = fakeStorage()
    const st = storage(s)
    const { path, bytes } = file('indiv.parquet', CHUNK_SIZE + 1)
    expect(await uploadToStorage(path, 'fec/2026/indiv.parquet', meta, { storage: st })).toBe('uploaded')
    expect(s.objects.get('parquet/fec/2026/indiv.parquet')?.body.equals(bytes)).toBe(true)
    expect(JSON.parse(s.objects.get('parquet/fec/2026/indiv.parquet.meta.json')!.body.toString())).toEqual(meta)
    const before = s.calls.length
    expect(await uploadToStorage(path, 'fec/2026/indiv.parquet', meta, { storage: st })).toBe('unchanged')
    expect(s.calls.slice(before).every(c => c.method === 'GET')).toBe(true)
    expect(await uploadToStorage(path, 'fec/2026/indiv.parquet', { ...meta, asOf: '2026-12-20' }, { storage: st })).toBe('uploaded')
  })

  it('turns a failed upload into a warning without the key', async () => {
    const s = fakeStorage({ rejectUploads: 413 })
    const { path } = file('big.parquet', CHUNK_SIZE + 1)
    const outcome = await uploadToStorage(path, 'fec/2026/indiv.parquet', meta, { storage: storage(s), source: 'fec-contributions' })
    expect(outcome).toBe('failed')
    const warning = recordedWarnings().at(-1)!
    expect(warning.source).toBe('fec-contributions')
    expect(warning.message).toMatch(/fec\/2026\/indiv\.parquet.*HTTP 413/)
    expect(warning.message).not.toContain(KEY)
    // A 4xx answer is not retried.
    expect(s.calls.filter(c => c.path.endsWith('/upload/resumable')).length).toBe(1)
    expect(s.objects.has('parquet/fec/2026/indiv.parquet.meta.json')).toBe(false)
  })
})
