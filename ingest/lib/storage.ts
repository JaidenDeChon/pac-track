// Supabase Storage, for the Parquet files the ingest builds (docs/PLAN.md:
// "Storage holds Parquet files"). Plain fetch against the Storage REST API.
//
// Limits (Supabase docs, December 2026):
// - Standard uploads (one POST) are meant for files up to 6 MB; larger files
//   use resumable uploads (the TUS protocol) in 6 MB chunks, which is what
//   upload() does above CHUNK_SIZE. A TUS upload URL is valid for 24 hours.
// - The project's global file size limit applies to both. It is 50 MB on the
//   Free plan and can be raised on Pro (Dashboard > Storage > Settings). The
//   2026 indiv Parquet file is about 1.05 GB, the 2024 one larger, so the
//   limit must be raised to at least 5 GB before uploads succeed.
//
// The bucket is private: only the service role reads it. FEC donor data is
// never used for solicitation or commercial purposes (52 U.S.C. § 30111(a)(4)),
// so the raw files are not published.
import { open, stat } from 'node:fs/promises'
import { warn } from './report.ts'

type Fetch = typeof fetch

/** Supabase Storage needs every TUS chunk but the last to be exactly 6 MB. */
export const CHUNK_SIZE = 6 * 1024 * 1024

export const DEFAULT_BUCKET = 'parquet'

export interface StorageConfig {
  /** Project URL, e.g. https://abcd.supabase.co */
  url: string
  /** Service role key (or a secret key). */
  key: string
  bucket?: string
  fetch?: Fetch
  /** Attempts per request. Default 4. */
  tries?: number
  /** First retry delay in ms, doubled each time. Default 2000. */
  backoffMs?: number
}

/** A JSON object stored next to a file, e.g. the FEC file's size and date it was built from. */
export type Meta = Record<string, string | number | boolean | null>

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/')
const b64 = (s: string) => Buffer.from(s).toString('base64')

export class Storage {
  readonly url: string
  readonly bucket: string
  private readonly key: string
  private readonly f: Fetch
  private readonly tries: number
  private readonly backoffMs: number
  private bucketReady?: Promise<void>

  constructor(config: StorageConfig) {
    this.url = config.url.replace(/\/+$/, '')
    this.key = config.key
    this.bucket = config.bucket ?? DEFAULT_BUCKET
    this.f = config.fetch ?? fetch
    this.tries = config.tries ?? 4
    this.backoffMs = config.backoffMs ?? 2000
  }

  /** From SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (bucket: SUPABASE_STORAGE_BUCKET), or null when either is unset. */
  static fromEnv(env: NodeJS.ProcessEnv = process.env, f?: Fetch): Storage | null {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null
    return new Storage({ url: env.SUPABASE_URL, key: env.SUPABASE_SERVICE_ROLE_KEY, bucket: env.SUPABASE_STORAGE_BUCKET || undefined, fetch: f })
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return { authorization: `Bearer ${this.key}`, apikey: this.key, ...extra }
  }

  private async retry<T>(what: string, attempt: (n: number) => Promise<T>): Promise<T> {
    let lastError: unknown
    for (let n = 1; n <= this.tries; n++) {
      try {
        return await attempt(n)
      } catch (error) {
        if (error instanceof PermanentError) throw error
        lastError = error
        if (n < this.tries) await new Promise(r => setTimeout(r, this.backoffMs * 2 ** (n - 1)))
      }
    }
    throw new Error(`${what}: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
  }

  /** Creates the private bucket if it does not exist. */
  ensureBucket(): Promise<void> {
    this.bucketReady ??= this.retry(`bucket ${this.bucket}`, async () => {
      const get = await this.f(`${this.url}/storage/v1/bucket/${encodeURIComponent(this.bucket)}`, { headers: this.headers() })
      await get.body?.cancel()
      if (get.ok) return
      const res = await this.f(`${this.url}/storage/v1/bucket`, {
        method: 'POST',
        headers: this.headers({ 'content-type': 'application/json' }),
        body: JSON.stringify({ id: this.bucket, name: this.bucket, public: false })
      })
      const text = await res.text()
      if (res.ok || /already exists/i.test(text)) return
      throw httpError(`create bucket ${this.bucket}`, res.status, text)
    }).catch((error: unknown) => {
      this.bucketReady = undefined
      throw error
    })
    return this.bucketReady
  }

  /** A stored JSON object, or null when there is none. */
  async readJson<T>(path: string): Promise<T | null> {
    return this.retry(`read ${path}`, async () => {
      const res = await this.f(`${this.url}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodePath(path)}`, { headers: this.headers() })
      const text = await res.text()
      if (res.ok) return JSON.parse(text) as T
      // Storage answers 400 with statusCode 404 in the body for a missing object.
      if (res.status === 404 || /not.?found/i.test(text)) return null
      throw httpError(`read ${path}`, res.status, text)
    })
  }

  /** Stores small bytes in one request, replacing any object at `path`. */
  async put(path: string, body: Uint8Array<ArrayBuffer>, contentType: string): Promise<void> {
    await this.retry(`upload ${path}`, async () => {
      const res = await this.f(`${this.url}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodePath(path)}`, {
        method: 'POST',
        headers: this.headers({ 'content-type': contentType, 'x-upsert': 'true' }),
        body
      })
      const text = await res.text()
      if (!res.ok) throw httpError(`upload ${path}`, res.status, text)
    })
  }

  /**
   * Uploads the file at `local` to `path`, replacing any object there. Files
   * up to 6 MB go in one request; larger ones go through a resumable upload,
   * read from disk one 6 MB chunk at a time, so memory stays flat. A failed
   * chunk is retried from the offset the server reports.
   */
  async upload(local: string, path: string, contentType = 'application/octet-stream'): Promise<void> {
    await this.ensureBucket()
    const { size } = await stat(local)
    // Every request of a resumable upload says it may replace the object: the
    // server checks each one, and refuses a chunk without it when one is stored.
    const replacing = { 'tus-resumable': '1.0.0', 'x-upsert': 'true' }
    const file = await open(local, 'r')
    try {
      if (size <= CHUNK_SIZE) {
        const body = Buffer.alloc(size)
        await file.read(body, 0, size, 0)
        await this.put(path, body, contentType)
        return
      }
      const location = await this.retry(`start upload of ${path}`, async () => {
        const res = await this.f(`${this.url}/storage/v1/upload/resumable`, {
          method: 'POST',
          headers: this.headers({
            ...replacing,
            'upload-length': String(size),
            'upload-metadata': [
              `bucketName ${b64(this.bucket)}`, `objectName ${b64(path)}`,
              `contentType ${b64(contentType)}`, `cacheControl ${b64('3600')}`
            ].join(',')
          })
        })
        const text = await res.text()
        const at = res.headers.get('location')
        if (res.status !== 201 || !at) throw httpError(`start upload of ${path}`, res.status, text)
        return new URL(at, this.url).toString()
      })
      const chunk = Buffer.alloc(CHUNK_SIZE)
      let offset = 0
      while (offset < size) {
        const sent = offset
        offset = await this.retry(`upload ${path} at byte ${sent}`, async (n) => {
          // After a failure, ask the server where to continue.
          const at = n === 1 ? sent : await this.offset(location)
          const length = Math.min(CHUNK_SIZE, size - at)
          const { bytesRead } = await file.read(chunk, 0, length, at)
          const res = await this.f(location, {
            method: 'PATCH',
            headers: this.headers({
              ...replacing,
              'upload-offset': String(at),
              'content-type': 'application/offset+octet-stream'
            }),
            body: chunk.subarray(0, bytesRead)
          })
          const text = await res.text()
          if (res.status !== 204 && res.status !== 200) throw httpError(`upload ${path}`, res.status, text)
          const next = Number(res.headers.get('upload-offset'))
          if (!Number.isFinite(next) || next <= at) throw new Error(`upload ${path}: server offset ${res.headers.get('upload-offset')} after ${at}`)
          return next
        })
      }
    } finally {
      await file.close()
    }
  }

  /** How many bytes of a resumable upload the server has. */
  private async offset(location: string): Promise<number> {
    const res = await this.f(location, { method: 'HEAD', headers: this.headers({ 'tus-resumable': '1.0.0' }) })
    await res.body?.cancel()
    if (res.status === 404 || res.status === 410) throw new PermanentError(`upload expired (HTTP ${res.status})`)
    if (!res.ok) throw new Error(`HEAD upload: HTTP ${res.status}`)
    const at = Number(res.headers.get('upload-offset'))
    if (!Number.isFinite(at)) throw new Error('HEAD upload: no Upload-Offset')
    return at
  }
}

class PermanentError extends Error {}

function httpError(what: string, status: number, body: string): Error {
  const message = `${what}: HTTP ${status} ${body.slice(0, 300)}`
  // Client errors other than timeouts and rate limits will not pass on a retry.
  return status >= 400 && status < 500 && status !== 408 && status !== 429 ? new PermanentError(message) : new Error(message)
}

export type UploadOutcome = 'uploaded' | 'unchanged' | 'skipped' | 'failed'

const sameMeta = (a: Meta | null, b: Meta) => a != null
  && Object.keys(a).length === Object.keys(b).length
  && Object.entries(b).every(([k, v]) => a[k] === v)

/**
 * Copies a file the ingest built (e.g. a Parquet file) to Storage at
 * `objectPath`, with `meta` stored next to it as `objectPath.meta.json`. When
 * the stored meta already equals `meta`, the upload is skipped: the file was
 * built from the same source. The meta is written last, so it only ever
 * describes a complete upload.
 *
 * Never throws: without SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY it logs and
 * returns 'skipped'; an upload error becomes a warning in the run report and
 * 'failed', because the database load does not depend on it.
 */
export async function uploadToStorage(local: string, objectPath: string, meta: Meta, options: {
  storage?: Storage | null
  source?: string
  contentType?: string
} = {}): Promise<UploadOutcome> {
  const source = options.source ?? 'storage'
  const storage = options.storage === undefined ? Storage.fromEnv() : options.storage
  if (!storage) {
    console.log(`${source}: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not set; ${objectPath} not uploaded`)
    return 'skipped'
  }
  const metaPath = `${objectPath}.meta.json`
  try {
    await storage.ensureBucket()
    if (sameMeta(await storage.readJson<Meta>(metaPath), meta)) {
      console.log(`${source}: ${storage.bucket}/${objectPath} is current`)
      return 'unchanged'
    }
    const started = Date.now()
    await storage.upload(local, objectPath, options.contentType ?? contentTypeOf(objectPath))
    await storage.put(metaPath, Buffer.from(JSON.stringify(meta)), 'application/json')
    console.log(`${source}: uploaded ${storage.bucket}/${objectPath} in ${((Date.now() - started) / 1000).toFixed(1)}s`)
    return 'uploaded'
  } catch (error) {
    warn(source, `upload of ${objectPath} to Storage failed: ${error instanceof Error ? error.message : String(error)}`)
    return 'failed'
  }
}

const contentTypeOf = (path: string) => (path.endsWith('.parquet')
  ? 'application/vnd.apache.parquet'
  : path.endsWith('.json') ? 'application/json' : 'application/octet-stream')
