import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { zipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { INDIV_COLUMNS, textToParquet } from '../../ingest/jobs/fec-contributions.ts'
import { openDuckDb, sqlString } from '../../ingest/lib/duckdb.ts'
import { fetchZipEntryAsGzip, gunzippedSize, readRemoteZip } from '../../ingest/lib/remote-zip.ts'

const URL_ = 'https://bulk.example/2026/indiv26.zip'
const ITCONT = Array.from({ length: 4000 }, (_, i) =>
  `C00100001|N|Q3|P|202610159000${i}|15|IND|DOE, JANE ${i}|SEATTLE|WA|98101|ACME|ENGINEER|10012026|${(i % 900) + 100}||T${i}|1849570||Note: Café|${4000000000 + i}`).join('\n') + '\n'
const BY_DATE = 'C00100001|N|Q3|P|1|15|IND|ROE, RAY|TACOMA|WA|98401||||10012026|50||T1|1||| 1\n'

let dir: string

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'pt-zip-'))
})

afterAll(() => {
  rmSync(dir, { recursive: true, force: true })
})

interface Server {
  fetch: typeof fetch
  requests: string[]
  /** Replaces the file and its ETag, as when the FEC publishes a new version. */
  replace: (zip: Uint8Array) => void
}

/** A fake server for one zip that answers HEAD and range GETs like S3. */
function server(zip: Uint8Array, options: { cutFirstBodyAt?: number } = {}): Server {
  let file = Buffer.from(zip)
  let etag = '"v1"'
  let cut = options.cutFirstBodyAt
  const requests: string[] = []
  const f = (async (_url: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers)
    const method = init?.method ?? 'GET'
    const range = headers.get('range')
    requests.push(`${method} ${range ?? ''}`.trim())
    const common = { 'etag': etag, 'last-modified': 'Sun, 13 Dec 2026 18:54:43 GMT' }
    if (method === 'HEAD') return new Response(null, { status: 200, headers: { ...common, 'content-length': String(file.length) } })
    if (headers.get('if-match') && headers.get('if-match') !== etag) return new Response('', { status: 412 })
    const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(range ?? '') ?? []
    if (start === undefined || end === undefined) return new Response(file, { status: 200, headers: common })
    let body = file.subarray(Number(start), Number(end) + 1)
    if (cut !== undefined && body.length > cut && Number(end) < file.length - 1) {
      // The connection drops partway through the body of an entry.
      const part = body.subarray(0, cut)
      cut = undefined
      let sent = false
      const stream = new ReadableStream({
        async pull(controller) {
          if (!sent) {
            sent = true
            controller.enqueue(part)
            return
          }
          await new Promise(r => setTimeout(r, 20))
          controller.error(new Error('socket hang up'))
        }
      })
      return new Response(stream, { status: 206, headers: common })
    }
    body = Buffer.from(body)
    return new Response(body, { status: 206, headers: { ...common, 'content-length': String(body.length) } })
  }) as typeof fetch
  return {
    fetch: f,
    requests,
    replace: (next) => {
      file = Buffer.from(next)
      etag = '"v2"'
    }
  }
}

const fecZip = (level: 0 | 6 = 6) => zipSync({
  'itcont.txt': [Buffer.from(ITCONT, 'latin1'), { level }],
  'by_date/itcont_2026_20250101_20250301.txt': [Buffer.from(BY_DATE, 'latin1'), { level }]
})

describe('remote zip entries', () => {
  it('reads the central directory with range requests', async () => {
    const s = server(fecZip())
    const zip = await readRemoteZip(URL_, { fetch: s.fetch })
    expect(zip.entries.map(e => [e.name, e.method, e.uncompressedSize])).toEqual([
      ['itcont.txt', 8, Buffer.byteLength(ITCONT, 'latin1')],
      ['by_date/itcont_2026_20250101_20250301.txt', 8, BY_DATE.length]
    ])
    expect(zip.modified).toBe('Sun, 13 Dec 2026 18:54:43 GMT')
    expect(s.requests.every(r => r === 'HEAD' || r.startsWith('GET bytes='))).toBe(true)
  })

  it('saves one entry as gzip without downloading the rest of the zip', async () => {
    const zip = fecZip()
    const s = server(zip)
    const out = join(dir, 'a', 'indiv.txt.gz')
    const got = await fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: s.fetch })
    expect(got).toMatchObject({ path: out, asOf: '2026-12-13', fetched: true, remote: { size: zip.length } })
    expect(gunzipSync(readFileSync(out)).toString('latin1')).toBe(ITCONT)
    // Besides the directory at the end, only the local header and itcont.txt's own bytes are fetched.
    const ranges = s.requests.map(r => /bytes=(\d+)-(\d+)/.exec(r)).filter(m => m && Number(m[2]) < zip.length - 1)
      .map(m => Number(m![2]) - Number(m![1]) + 1)
    expect(ranges).toEqual([30, got.entry.compressedSize])
    expect(readdirSync(join(dir, 'a')).sort()).toEqual(['indiv.txt.gz', 'indiv.txt.gz.meta.json'])
  })

  it('reuses the file when the zip has not changed, and refetches when it has', async () => {
    const s = server(fecZip())
    const out = join(dir, 'b', 'indiv.txt.gz')
    await fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: s.fetch })
    const again = await fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: s.fetch })
    expect(again.fetched).toBe(false)
    s.replace(zipSync({ 'itcont.txt': Buffer.from('NEW|ROW\n') }))
    const changed = await fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: s.fetch })
    expect(changed.fetched).toBe(true)
    expect(gunzipSync(readFileSync(out)).toString()).toBe('NEW|ROW\n')
  })

  it('resumes a dropped download where it stopped', async () => {
    const s = server(fecZip(), { cutFirstBodyAt: 1000 })
    const out = join(dir, 'c', 'indiv.txt.gz')
    await fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: s.fetch, backoffMs: 1 })
    expect(gunzipSync(readFileSync(out)).toString('latin1')).toBe(ITCONT)
    const bodies = s.requests.filter(r => r.startsWith('GET')).slice(-2)
    const [first, second] = bodies.map(r => Number(/bytes=(\d+)-/.exec(r)![1]))
    expect(second! - first!).toBe(1000)
  })

  it('fails when the zip changes during the download', async () => {
    const s = server(fecZip())
    const f = (async (url: string | URL | Request, init?: RequestInit) => {
      const res = await s.fetch(url, init)
      if ((init?.method ?? 'GET') === 'GET' && new Headers(init?.headers).get('range')?.startsWith('bytes=0-')) s.replace(fecZip(0))
      return res
    }) as typeof fetch
    const out = join(dir, 'd', 'indiv.txt.gz')
    await expect(fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: f, tries: 1 })).rejects.toThrow(/changed on the server/)
    expect(existsSync(out)).toBe(false)
  })

  it('compresses a stored entry', async () => {
    const s = server(fecZip(0))
    const out = join(dir, 'e', 'indiv.txt.gz')
    const got = await fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: s.fetch })
    expect(got.entry.method).toBe(0)
    expect(gunzipSync(readFileSync(out)).toString('latin1')).toBe(ITCONT)
  })

  it('saves an empty stored entry, as the FEC publishes for a cycle with no filings yet, and DuckDB reads no rows', async () => {
    const s = server(zipSync({ 'itcont.txt': [new Uint8Array(0), { level: 0 }] }))
    const out = join(dir, 'empty', 'indiv.txt.gz')
    await fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: s.fetch })
    const { duck, close } = await openDuckDb(join(dir, 'empty-tmp'))
    try {
      const parquet = join(dir, 'empty', 'indiv.parquet')
      await textToParquet(duck, out, parquet, INDIV_COLUMNS)
      const rows = await duck.runAndReadAll(`select count(*)::int as n from read_parquet(${sqlString(parquet)})`)
      expect(rows.getRowObjectsJson()).toEqual([{ n: 0 }])
    } finally {
      close()
    }
  })

  it('rejects a corrupt entry', async () => {
    const zip = Buffer.from(fecZip())
    const entry = (await readRemoteZip(URL_, { fetch: server(zip).fetch })).entries[0]!
    // Flip bytes in the middle of the compressed data; the CRC-32 check catches it.
    zip[entry.localHeaderOffset + 30 + 'itcont.txt'.length + Math.floor(entry.compressedSize / 2)]! ^= 0xFF
    const out = join(dir, 'f', 'indiv.txt.gz')
    await expect(fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', out, { fetch: server(zip).fetch, tries: 1 })).rejects.toThrow()
    expect(readdirSync(join(dir, 'f'))).toEqual([])
  })

  it('needs exactly one matching entry and reports the bytes it will write', async () => {
    const s = server(fecZip())
    await expect(fetchZipEntryAsGzip(URL_, n => n.endsWith('.txt'), join(dir, 'g.gz'), { fetch: s.fetch })).rejects.toThrow(/expected one matching entry/)
    let planned = 0
    await expect(fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', join(dir, 'g.gz'), {
      fetch: s.fetch,
      beforeDownload: (bytes) => {
        planned = bytes
        throw new Error('not enough space')
      }
    })).rejects.toThrow('not enough space')
    expect(planned).toBeGreaterThan(0)
    expect(existsSync(join(dir, 'g.gz'))).toBe(false)
  })

  it('gives DuckDB a file it reads like the text', async () => {
    const s = server(fecZip())
    const gz = join(dir, 'h', 'indiv.txt.gz')
    await fetchZipEntryAsGzip(URL_, n => n === 'itcont.txt', gz, { fetch: s.fetch })
    const text = join(dir, 'h', 'indiv.txt')
    writeFileSync(text, ITCONT, 'latin1')
    const { duck, close } = await openDuckDb(join(dir, 'h', 'tmp'))
    try {
      // The read_csv options fec-contributions uses for the bulk files.
      const toParquet = (from: string, to: string) => duck.run(`
        copy (select * from read_csv(${sqlString(from)}, delim = '|', quote = '', escape = '', header = false,
          encoding = 'latin-1', all_varchar = true, null_padding = true, strict_mode = false))
        to ${sqlString(to)} (format parquet)`)
      await toParquet(gz, join(dir, 'h', 'from-gz.parquet'))
      await toParquet(text, join(dir, 'h', 'from-text.parquet'))
      const rows = (sql: string) => duck.runAndReadAll(sql).then(r => r.getRowObjectsJson())
      const diff = await rows(`
        select count(*)::int as n from (
          (select * from read_parquet('${join(dir, 'h', 'from-gz.parquet')}') except all select * from read_parquet('${join(dir, 'h', 'from-text.parquet')}'))
          union all
          (select * from read_parquet('${join(dir, 'h', 'from-text.parquet')}') except all select * from read_parquet('${join(dir, 'h', 'from-gz.parquet')}')))`)
      expect(diff).toEqual([{ n: 0 }])
      expect(await rows(`select count(*)::int as n, max(column19) as memo from read_parquet('${join(dir, 'h', 'from-gz.parquet')}')`))
        .toEqual([{ n: 4000, memo: 'Note: Café' }])
    } finally {
      close()
    }
  })

  it('measures a gzip file', async () => {
    const gz = join(dir, 'a', 'indiv.txt.gz')
    expect(await gunzippedSize(gz)).toBe(Buffer.byteLength(ITCONT, 'latin1'))
  })
})
