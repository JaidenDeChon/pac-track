// One file out of a large remote zip, fetched with HTTP range requests and
// saved as a .gz file that DuckDB reads directly.
//
// The FEC's indiv{yy}.zip holds the full itcont.txt first and then the same
// rows again, split by date (by_date/*.txt). For 2026 (measured 2026-12-18):
// 2.73 GB zipped, of which itcont.txt is 1.36 GB compressed and 7.39 GB as
// text; for 2024: 4.24 GB zipped, 2.12 GB compressed, 11.04 GB as text.
// Downloading the whole zip and extracting the text needs zip + text on disk
// at once (15.3 GB for 2024, more than a GitHub runner has free). Here only the
// entry's compressed bytes are downloaded, and they are kept compressed: a zip
// entry is a raw deflate stream, so a gzip header in front of it and a trailer
// with the entry's CRC-32 and size make it a valid .gz file without
// recompressing anything. The peak on disk is the compressed entry alone.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'

type Fetch = typeof fetch

export interface RemoteZipOptions {
  fetch?: Fetch
  /** Attempts per request; the body download resumes where it stopped. Default 4. */
  tries?: number
  /** First retry delay in ms, doubled each time. Default 2000. */
  backoffMs?: number
}

export interface RemoteZipEntry {
  name: string
  method: number
  crc32: number
  compressedSize: number
  uncompressedSize: number
  localHeaderOffset: number
}

export interface RemoteZip {
  url: string
  size: number
  etag: string | null
  /** The Last-Modified header as sent. */
  modified: string | null
  entries: RemoteZipEntry[]
}

export interface GzipEntry {
  path: string
  entry: RemoteZipEntry
  /** Last-Modified of the zip as YYYY-MM-DD, or today when the server sends none. */
  asOf: string
  /** The zip's size and Last-Modified, to compare with a later HEAD. */
  remote: { size: number, modified: string | null }
  /** False when the .gz on disk was already built from this version of the zip. */
  fetched: boolean
}

const USER_AGENT = { 'user-agent': 'pac-track-ingest' }
const day = (header: string | null) => (header ? new Date(header) : new Date()).toISOString().slice(0, 10)

async function retry<T>(tries: number, backoffMs: number, attempt: (n: number) => Promise<T>): Promise<T> {
  let lastError: unknown
  for (let n = 1; n <= tries; n++) {
    try {
      return await attempt(n)
    } catch (error) {
      lastError = error
      if (n < tries) await new Promise(r => setTimeout(r, backoffMs * 2 ** (n - 1)))
    }
  }
  throw lastError
}

/** Bytes [start, end] of `url` (inclusive), checked against the ETag seen first. */
async function getRange(f: Fetch, url: string, start: number, end: number, etag: string | null): Promise<Response> {
  const headers: Record<string, string> = { ...USER_AGENT, range: `bytes=${start}-${end}` }
  if (etag) headers['if-match'] = etag
  const res = await f(url, { headers })
  if (res.status === 412) throw new Error(`GET ${url}: the file changed on the server during the download`)
  if (res.status !== 206) {
    await res.body?.cancel()
    throw new Error(`GET ${url} bytes ${start}-${end}: HTTP ${res.status} (range requests unsupported?)`)
  }
  return res
}

async function getRangeBuffer(f: Fetch, url: string, start: number, end: number, etag: string | null): Promise<Buffer> {
  const res = await getRange(f, url, start, end, etag)
  const body = Buffer.from(await res.arrayBuffer())
  if (body.length !== end - start + 1) throw new Error(`GET ${url} bytes ${start}-${end}: got ${body.length} bytes`)
  return body
}

/** Reads a remote zip's central directory (ZIP64 aware) with two or three small range requests. */
export async function readRemoteZip(url: string, options: RemoteZipOptions = {}): Promise<RemoteZip> {
  const f = options.fetch ?? fetch
  const tries = options.tries ?? 4
  const backoffMs = options.backoffMs ?? 2000
  return retry(tries, backoffMs, async () => {
    const head = await f(url, { method: 'HEAD', headers: USER_AGENT })
    if (!head.ok) throw new Error(`HEAD ${url}: HTTP ${head.status}`)
    const size = Number(head.headers.get('content-length') ?? NaN)
    if (!Number.isFinite(size) || size < 22) throw new Error(`HEAD ${url}: no usable Content-Length`)
    const etag = head.headers.get('etag')
    const modified = head.headers.get('last-modified')

    const tailStart = Math.max(0, size - (65_535 + 22 + 20))
    const tail = await getRangeBuffer(f, url, tailStart, size - 1, etag)
    const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]))
    if (eocd < 0) throw new Error(`${url}: not a zip file`)
    let count = tail.readUInt16LE(eocd + 10)
    let cdSize = tail.readUInt32LE(eocd + 12)
    let cdOffset = tail.readUInt32LE(eocd + 16)
    if (cdOffset === 0xFFFFFFFF || count === 0xFFFF || cdSize === 0xFFFFFFFF) {
      const locator = eocd - 20
      if (locator < 0 || tail.readUInt32LE(locator) !== 0x07064B50) throw new Error(`${url}: missing ZIP64 locator`)
      const at = Number(tail.readBigUInt64LE(locator + 8))
      const eocd64 = at >= tailStart ? tail.subarray(at - tailStart, at - tailStart + 56) : await getRangeBuffer(f, url, at, at + 55, etag)
      count = Number(eocd64.readBigUInt64LE(32))
      cdSize = Number(eocd64.readBigUInt64LE(40))
      cdOffset = Number(eocd64.readBigUInt64LE(48))
    }
    const cd = cdOffset >= tailStart && cdOffset + cdSize <= size
      ? tail.subarray(cdOffset - tailStart, cdOffset - tailStart + cdSize)
      : await getRangeBuffer(f, url, cdOffset, cdOffset + cdSize - 1, etag)
    return { url, size, etag, modified, entries: parseCentralDirectory(cd, count, url) }
  })
}

function parseCentralDirectory(cd: Buffer, count: number, url: string): RemoteZipEntry[] {
  const entries: RemoteZipEntry[] = []
  let p = 0
  for (let i = 0; i < count; i++) {
    if (cd.readUInt32LE(p) !== 0x02014B50) throw new Error(`${url}: bad central directory`)
    const method = cd.readUInt16LE(p + 10)
    const crc32 = cd.readUInt32LE(p + 16)
    let compressedSize = cd.readUInt32LE(p + 20)
    let uncompressedSize = cd.readUInt32LE(p + 24)
    const nameLength = cd.readUInt16LE(p + 28)
    const extraLength = cd.readUInt16LE(p + 30)
    const commentLength = cd.readUInt16LE(p + 32)
    let localHeaderOffset = cd.readUInt32LE(p + 42)
    const name = cd.toString('latin1', p + 46, p + 46 + nameLength)
    // ZIP64 extra field: only the fields that read 0xFFFFFFFF above, in this order.
    let e = p + 46 + nameLength
    const extraEnd = e + extraLength
    while (e + 4 <= extraEnd) {
      const id = cd.readUInt16LE(e)
      const len = cd.readUInt16LE(e + 2)
      if (id === 0x0001) {
        let q = e + 4
        const next = () => {
          const value = Number(cd.readBigUInt64LE(q))
          q += 8
          return value
        }
        if (uncompressedSize === 0xFFFFFFFF) uncompressedSize = next()
        if (compressedSize === 0xFFFFFFFF) compressedSize = next()
        if (localHeaderOffset === 0xFFFFFFFF) localHeaderOffset = next()
      }
      e += 4 + len
    }
    entries.push({ name, method, crc32, compressedSize, uncompressedSize, localHeaderOffset })
    p = extraEnd + commentLength
  }
  return entries
}

// Gzip member header: magic, deflate, no flags, no mtime, no extra flags, OS unknown.
const GZIP_HEADER = Buffer.from([0x1F, 0x8B, 0x08, 0x00, 0, 0, 0, 0, 0x00, 0xFF])

function gzipTrailer(entry: RemoteZipEntry): Buffer {
  const trailer = Buffer.alloc(8)
  trailer.writeUInt32LE(entry.crc32 >>> 0, 0)
  trailer.writeUInt32LE(Number(BigInt(entry.uncompressedSize) & 0xFFFFFFFFn), 4)
  return trailer
}

/**
 * Saves one entry of the remote zip at `url` as the gzip file `out`, which
 * DuckDB's read_csv reads directly (compression is detected from `.gz`).
 * `pick` chooses the entry by name and must match exactly one.
 *
 * Only that entry's bytes are downloaded. A dropped connection resumes with a
 * range request where it stopped; every request carries the ETag seen first,
 * so a file replaced on the server mid-download fails instead of mixing two
 * versions. The result is checked by decompressing it (gzip verifies the
 * CRC-32 and size from the zip) before it replaces `out`. A .gz already on disk
 * that was built from the same version of the zip (size and Last-Modified,
 * kept in `out.meta.json`) is reused.
 */
export async function fetchZipEntryAsGzip(url: string, pick: (name: string) => boolean, out: string, options: RemoteZipOptions & {
  /** Decompress the result once to check it. Default true. */
  verify?: boolean
  /** Called before the download with the bytes it will write, e.g. to check free disk space. */
  beforeDownload?: (bytes: number) => void
} = {}): Promise<GzipEntry> {
  const f = options.fetch ?? fetch
  const tries = options.tries ?? 4
  const backoffMs = options.backoffMs ?? 2000
  const zip = await readRemoteZip(url, options)
  const matches = zip.entries.filter(e => !e.name.endsWith('/') && pick(e.name))
  if (matches.length !== 1) throw new Error(`${url}: expected one matching entry, found ${matches.map(e => e.name).join(', ') || 'none'}`)
  const entry = matches[0]!
  if (entry.method !== 8 && entry.method !== 0) throw new Error(`${url}: unsupported compression method ${entry.method}`)
  const remote = { size: zip.size, modified: zip.modified }
  const result = { path: out, entry, asOf: day(zip.modified), remote }

  const metaPath = `${out}.meta.json`
  if (existsSync(out) && existsSync(metaPath)) {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as { size: number, modified: string | null, entry: string, crc32: number }
    if (meta.size === zip.size && meta.modified === zip.modified && meta.entry === entry.name && meta.crc32 === entry.crc32) {
      return { ...result, fetched: false }
    }
  }
  rmSync(metaPath, { force: true })
  options.beforeDownload?.(entry.compressedSize + 18)

  const header = await retry(tries, backoffMs, () => getRangeBuffer(f, url, entry.localHeaderOffset, entry.localHeaderOffset + 29, zip.etag))
  if (header.readUInt32LE(0) !== 0x04034B50) throw new Error(`${url}: bad local header for ${entry.name}`)
  const dataStart = entry.localHeaderOffset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28)

  mkdirSync(dirname(out), { recursive: true })
  const partial = `${out}.partial`
  // A deflate entry's bytes go straight after a gzip header; a stored one is
  // downloaded first and then compressed.
  const download = entry.method === 8 ? partial : `${out}.stored.partial`
  const prefix = entry.method === 8 ? GZIP_HEADER.length : 0
  try {
    // 1. The entry's compressed bytes, resuming after a dropped connection.
    writeFileSync(download, entry.method === 8 ? GZIP_HEADER : '')
    const total = entry.compressedSize
    await retry(tries, backoffMs, async () => {
      const have = statSync(download).size - prefix
      if (have >= total) return
      const res = await getRange(f, url, dataStart + have, dataStart + total - 1, zip.etag)
      if (!res.body) throw new Error(`GET ${url}: empty body`)
      await pipeline(Readable.fromWeb(res.body as never), createWriteStream(download, { flags: 'a' }))
      const now = statSync(download).size - prefix
      if (now !== total) throw new Error(`GET ${url}: got ${now} of ${total} bytes of ${entry.name}`)
    })

    // 2. The gzip trailer (CRC-32 and size from the zip), or a stored entry compressed.
    if (entry.method === 8) {
      writeFileSync(partial, gzipTrailer(entry), { flag: 'a' })
    } else {
      await pipeline(createReadStream(download, { highWaterMark: 1 << 20 }), createGzip({ level: 1 }), createWriteStream(partial))
      rmSync(download, { force: true })
    }

    // 3. Check it: gunzip fails on a wrong CRC-32 or size.
    if (options.verify !== false) {
      const size = await gunzippedSize(partial)
      if (size !== entry.uncompressedSize) throw new Error(`${url}: ${entry.name} is ${size} bytes, expected ${entry.uncompressedSize}`)
    }
    renameSync(partial, out)
    writeFileSync(metaPath, JSON.stringify({ size: zip.size, modified: zip.modified, entry: entry.name, crc32: entry.crc32 }))
  } finally {
    rmSync(download, { force: true })
    rmSync(partial, { force: true })
  }
  return { ...result, fetched: true }
}

/** The decompressed size of a gzip file, read without keeping it. Throws on a bad CRC-32 or length. */
export async function gunzippedSize(path: string): Promise<number> {
  let size = 0
  await pipeline(createReadStream(path, { highWaterMark: 1 << 20 }), createGunzip({ chunkSize: 1 << 20 }), new Writable({
    write(chunk: Buffer, _encoding, done) {
      size += chunk.length
      done()
    }
  }))
  return size
}
