export interface Download {
  body: Buffer
  /** Last-Modified as YYYY-MM-DD, or today when the server sends none. */
  asOf: string
}

const today = () => new Date().toISOString().slice(0, 10)

/** True for an error from `download` that says the file does not exist. */
export const isNotFound = (error: unknown) => /HTTP 404$/.test(error instanceof Error ? error.message : String(error))

const FORBIDDEN = 403

/**
 * What answered a forbidden (403) request, for the run report: the server's name
 * and, from Cloudflare, whether it was a bot check ("cf-mitigated: challenge").
 * It tells a site that turns the ingest away apart from a wrong address.
 */
export function refusedBy(res: Response): string {
  if (res.status !== FORBIDDEN) return ''
  const check = res.headers.get('cf-mitigated')
  const server = `server: ${res.headers.get('server') ?? 'not named'}`
  return ` (${check ? `${server}, cf-mitigated: ${check}` : server})`
}

/** GET with retries and backoff. Throws on a non-2xx response after the last try; a file that does not exist (404) is not retried. */
export async function download(url: string, tries = 4): Promise<Download> {
  let lastError: unknown
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'pac-track-ingest' } })
      if (!res.ok) throw new Error(`GET ${url}: HTTP ${res.status}${refusedBy(res)}`)
      const modified = res.headers.get('last-modified')
      return {
        body: Buffer.from(await res.arrayBuffer()),
        asOf: modified ? new Date(modified).toISOString().slice(0, 10) : today()
      }
    } catch (error) {
      lastError = error
      if (isNotFound(error)) break
      if (attempt < tries) await new Promise(r => setTimeout(r, 2 ** attempt * 1000))
    }
  }
  throw lastError
}
