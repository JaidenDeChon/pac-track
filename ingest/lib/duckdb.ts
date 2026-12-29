// Large-file helpers for the FEC bulk contribution files: a streaming download
// to disk, a streaming zip extractor (the 2026 individual file is 2.7 GB zipped,
// about 7 GB as text), and a DuckDB instance with the limits the ingest
// runner shares with other jobs.
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { dirname } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createInflateRaw } from 'node:zlib'
import { DuckDBInstance, type DuckDBConnection } from '@duckdb/node-api'
import { isNotFound } from './fetch.ts'

export interface FileDownload {
  path: string
  /** Last-Modified as YYYY-MM-DD, or today when the server sends none. */
  asOf: string
  /** False when the file on disk already matched the server's size and date. */
  fetched: boolean
}

export const day = (header: string | null) => (header ? new Date(header) : new Date()).toISOString().slice(0, 10)

export interface RemoteFile {
  size: number
  /** The Last-Modified header as sent. */
  modified: string | null
}

/** Size and Last-Modified of a remote file, from a HEAD request with retries. */
export async function headFile(url: string, tries = 4): Promise<RemoteFile> {
  let lastError: unknown
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const head = await fetch(url, { method: 'HEAD', headers: { 'user-agent': 'pac-track-ingest' } })
      if (!head.ok) throw new Error(`HEAD ${url}: HTTP ${head.status}`)
      return { size: Number(head.headers.get('content-length') ?? -1), modified: head.headers.get('last-modified') }
    } catch (error) {
      lastError = error
      if (isNotFound(error)) break
      if (attempt < tries) await new Promise(r => setTimeout(r, 2 ** attempt * 1000))
    }
  }
  throw lastError
}

/**
 * Downloads `url` to `path`, streaming to disk. A file already on disk with the
 * same size and Last-Modified as the server's (recorded in `path.meta.json`) is
 * kept, so a rerun on the same day does not fetch 2.7 GB again. Retries with
 * backoff; a partial download never replaces a complete one.
 */
export async function downloadFile(url: string, path: string, tries = 4): Promise<FileDownload> {
  mkdirSync(dirname(path), { recursive: true })
  const metaPath = `${path}.meta.json`
  let lastError: unknown
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const remote = await headFile(url, 1)
      if (existsSync(path) && existsSync(metaPath)) {
        const local = JSON.parse(readFileSync(metaPath, 'utf8')) as RemoteFile
        if (local.modified === remote.modified && local.size === remote.size && statSync(path).size === remote.size) {
          return { path, asOf: day(remote.modified), fetched: false }
        }
      }
      // Uncompressed, so the size on disk can be checked against Content-Length.
      const res = await fetch(url, { headers: { 'user-agent': 'pac-track-ingest', 'accept-encoding': 'identity' } })
      if (!res.ok || !res.body) throw new Error(`GET ${url}: HTTP ${res.status}`)
      const partial = `${path}.partial`
      await pipeline(Readable.fromWeb(res.body as never), createWriteStream(partial))
      const size = statSync(partial).size
      const expected = Number(res.headers.get('content-length') ?? size)
      if (size !== expected) throw new Error(`GET ${url}: got ${size} of ${expected} bytes`)
      renameSync(partial, path)
      const modified = res.headers.get('last-modified')
      writeFileSync(metaPath, JSON.stringify({ size, modified }))
      return { path, asOf: day(modified), fetched: true }
    } catch (error) {
      lastError = error
      if (isNotFound(error)) break
      if (attempt < tries) await new Promise(r => setTimeout(r, 2 ** attempt * 1000))
    }
  }
  throw lastError
}

interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  localHeaderOffset: number
}

/** Reads a zip's central directory (ZIP64 aware). */
export async function zipEntries(path: string): Promise<ZipEntry[]> {
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    const tailSize = Math.min(size, 65_557 + 20)
    const tail = Buffer.alloc(tailSize)
    await file.read(tail, 0, tailSize, size - tailSize)
    const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]))
    if (eocd < 0) throw new Error(`${path}: not a zip file`)
    let count = tail.readUInt16LE(eocd + 10)
    let cdSize = tail.readUInt32LE(eocd + 12)
    let cdOffset = tail.readUInt32LE(eocd + 16)
    if (cdOffset === 0xFFFFFFFF || count === 0xFFFF) {
      // ZIP64 end of central directory locator sits just before the EOCD.
      const locator = eocd - 20
      if (tail.readUInt32LE(locator) !== 0x07064B50) throw new Error(`${path}: missing ZIP64 locator`)
      const eocd64At = Number(tail.readBigUInt64LE(locator + 8))
      const eocd64 = Buffer.alloc(56)
      await file.read(eocd64, 0, 56, eocd64At)
      count = Number(eocd64.readBigUInt64LE(32))
      cdSize = Number(eocd64.readBigUInt64LE(40))
      cdOffset = Number(eocd64.readBigUInt64LE(48))
    }
    const cd = Buffer.alloc(cdSize)
    await file.read(cd, 0, cdSize, cdOffset)
    const entries: ZipEntry[] = []
    let p = 0
    for (let i = 0; i < count; i++) {
      if (cd.readUInt32LE(p) !== 0x02014B50) throw new Error(`${path}: bad central directory`)
      const method = cd.readUInt16LE(p + 10)
      let compressedSize = cd.readUInt32LE(p + 20)
      let uncompressedSize = cd.readUInt32LE(p + 24)
      const nameLength = cd.readUInt16LE(p + 28)
      const extraLength = cd.readUInt16LE(p + 30)
      const commentLength = cd.readUInt16LE(p + 32)
      let localHeaderOffset = cd.readUInt32LE(p + 42)
      const name = cd.toString('latin1', p + 46, p + 46 + nameLength)
      // ZIP64 extra field: only the 0xFFFFFFFF fields are present, in this order.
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
      entries.push({ name, method, compressedSize, localHeaderOffset })
      p = extraEnd + commentLength
    }
    return entries
  } finally {
    await file.close()
  }
}

/**
 * Streams one entry of a zip to `out` without holding it in memory. `pick`
 * chooses the entry by name (FEC zips can hold the full file plus copies split
 * by date; only the full file is wanted).
 */
export async function extractZipEntry(zipPath: string, pick: (name: string) => boolean, out: string): Promise<string> {
  const matches = (await zipEntries(zipPath)).filter(e => !e.name.endsWith('/') && pick(e.name))
  if (matches.length !== 1) throw new Error(`${zipPath}: expected one matching entry, found ${matches.map(e => e.name).join(', ') || 'none'}`)
  const entry = matches[0]!
  if (entry.method !== 8 && entry.method !== 0) throw new Error(`${zipPath}: unsupported compression method ${entry.method}`)
  const file = await open(zipPath, 'r')
  const header = Buffer.alloc(30)
  try {
    await file.read(header, 0, 30, entry.localHeaderOffset)
  } finally {
    await file.close()
  }
  if (header.readUInt32LE(0) !== 0x04034B50) throw new Error(`${zipPath}: bad local header`)
  const start = entry.localHeaderOffset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28)
  const source = entry.compressedSize > 0
    ? createReadStream(zipPath, { start, end: start + entry.compressedSize - 1, highWaterMark: 1 << 20 })
    : createReadStream(zipPath, { start, highWaterMark: 1 << 20 })
  mkdirSync(dirname(out), { recursive: true })
  const partial = `${out}.partial`
  try {
    if (entry.method === 8) await pipeline(source, createInflateRaw({ chunkSize: 1 << 20 }), createWriteStream(partial))
    else await pipeline(source, createWriteStream(partial))
  } catch (error) {
    rmSync(partial, { force: true })
    throw error
  }
  renameSync(partial, out)
  return entry.name
}

/**
 * A DuckDB database for one job run, in memory or in the file `path` (which is
 * deleted on close). Limits keep it inside the share of the runner it is given:
 * 2 threads and 3 GB of memory, spilling to `tempDir`.
 */
export async function openDuckDb(tempDir: string, path = ':memory:'): Promise<{ duck: DuckDBConnection, close: () => void }> {
  mkdirSync(tempDir, { recursive: true })
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true })
    rmSync(path, { force: true })
    rmSync(`${path}.wal`, { force: true })
  }
  const instance = await DuckDBInstance.create(path, {
    threads: '2',
    memory_limit: '3GB',
    temp_directory: tempDir,
    preserve_insertion_order: 'false'
  })
  const duck = await instance.connect()
  return {
    duck,
    close: () => {
      duck.closeSync()
      instance.closeSync()
      if (path !== ':memory:') {
        rmSync(path, { force: true })
        rmSync(`${path}.wal`, { force: true })
      }
    }
  }
}

/** Creates `table` with text columns and fills it with `rows`. */
export async function createTextTable(duck: DuckDBConnection, table: string, columns: readonly string[], rows: readonly Record<string, string | null>[]): Promise<void> {
  await duck.run(`create or replace table ${table} (${columns.map(c => `${c} varchar`).join(', ')})`)
  const appender = await duck.createAppender(table)
  for (const row of rows) {
    for (const c of columns) {
      const v = row[c]
      if (v == null) appender.appendNull()
      else appender.appendVarchar(v)
    }
    appender.endRow()
  }
  appender.closeSync()
}

/**
 * Runs `sql` and hands its rows to `load` in batches of `size`, streaming so a
 * large result is never held in memory at once. Values come back as JSON
 * (decimals and big integers as strings). Returns the number of rows.
 */
export async function forEachBatch<T = Record<string, unknown>>(
  duck: DuckDBConnection, sql: string, size: number, load: (rows: T[]) => Promise<void>
): Promise<number> {
  const result = await duck.stream(sql)
  let batch: T[] = []
  let total = 0
  for await (const rows of result.yieldRowObjectJson()) {
    for (const row of rows) {
      batch.push(row as T)
      if (batch.length >= size) {
        await load(batch)
        total += batch.length
        batch = []
      }
    }
  }
  if (batch.length) {
    await load(batch)
    total += batch.length
  }
  return total
}

/** A string as a SQL literal, for paths and other values DuckDB cannot bind (e.g. in COPY). */
export const sqlString = (s: string) => `'${s.replaceAll('\'', '\'\'')}'`
