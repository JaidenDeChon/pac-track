// OpenFEC API client (api.open.fec.gov), for the itemized Schedule E endpoint.
//
// Docs: https://api.open.fec.gov/developers/ and the API's source,
// https://github.com/fecgov/openFEC (webservices/resources/sched_e.py,
// webservices/args.py, webservices/common/models/itemized.py).
//
// Itemized schedules use keyset pagination, not page numbers. Each response has
// `pagination.last_indexes`, e.g. { "last_index": "4123", "last_expenditure_date":
// "2026-10-02" }, or { "last_index": "4123", "sort_null_only": true } once the
// sort column is null. The next page is the same request with those values added.
// The last page is shorter than `per_page` or empty.
//
// The key is an api.data.gov key, sent as X-Api-Key so it stays out of URLs and
// logs. OpenFEC allows a key 60 requests in any minute (X-RateLimit-Limit, seen
// December 2026; it was 1,000 an hour before), so requests are spaced to stay
// under that and an HTTP 429 is waited out.
import { retryAfterMs } from './lda.ts'

export const OPENFEC_API = 'https://api.open.fec.gov/v1'

/** Most rows OpenFEC returns per page. */
export const PER_PAGE = 100

/** Least time between requests, ms: about 54 a minute, under OpenFEC's 60. */
const MIN_INTERVAL_MS = 1100

/** Thrown when this run's request budget is spent or OpenFEC keeps answering HTTP 429. */
export class OpenFecBudgetExhausted extends Error {
  constructor(message = 'OpenFEC request budget reached') {
    super(message)
    this.name = 'OpenFecBudgetExhausted'
  }
}

type FetchLike = (url: string, init: { headers: Record<string, string> }) => Promise<Response>

export interface OpenFecOptions {
  /** api.data.gov key, sent as X-Api-Key. */
  key?: string
  /** Most requests this client makes in one run. */
  maxRequests?: number
  /** Least time between requests, ms. */
  intervalMs?: number
  fetch?: FetchLike
  sleep?: (ms: number) => Promise<void>
  tries?: number
}

export interface SeekPage<T> {
  results: T[]
  pagination?: {
    count?: number
    per_page?: number
    last_indexes?: Record<string, string | number | boolean | null> | null
  }
}

/** Fields of a /schedules/schedule_e/ result that this ingest reads. */
export interface ApiScheduleE {
  sub_id: string
  committee_id: string | null
  candidate_id: string | null
  support_oppose_indicator: string | null
  expenditure_amount: number | null
  expenditure_date: string | null
  dissemination_date: string | null
  expenditure_description: string | null
  payee_name: string | null
  file_number: number | null
  transaction_id: string | null
  image_number: string | null
  filing_date: string | null
  is_notice: boolean | null
  memo_code: string | null
  amendment_indicator: string | null
  previous_file_number: number | null
  most_recent: boolean | null
  report_type?: string | null
  filing_form?: string | null
}

export class OpenFecApi {
  requests = 0
  readonly key?: string
  readonly maxRequests: number
  private readonly fetch: FetchLike
  private readonly sleep: (ms: number) => Promise<void>
  private readonly tries: number
  private readonly intervalMs: number
  private nextAt = 0

  constructor(opts: OpenFecOptions = {}) {
    this.key = opts.key
    this.maxRequests = opts.maxRequests ?? 900
    this.intervalMs = opts.intervalMs ?? MIN_INTERVAL_MS
    this.fetch = opts.fetch ?? ((url, init) => fetch(url, init))
    this.sleep = opts.sleep ?? (ms => new Promise(r => setTimeout(r, ms)))
    this.tries = opts.tries ?? 4
  }

  /** Reads API_DATA_GOV_KEY and OPENFEC_MAX_REQUESTS. */
  static fromEnv(env = process.env): OpenFecApi {
    const num = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined)
    return new OpenFecApi({
      key: env.API_DATA_GOV_KEY || undefined,
      maxRequests: num(env.OPENFEC_MAX_REQUESTS)
    })
  }

  /** True when another request would go over the budget. */
  get exhausted(): boolean {
    return this.requests >= this.maxRequests
  }

  /** Waits until the next request may start. */
  private async pace(): Promise<void> {
    const start = Math.max(Date.now(), this.nextAt)
    this.nextAt = start + this.intervalMs
    const gap = start - Date.now()
    if (gap > 0) await this.sleep(gap)
  }

  /** Repeated values (arrays) become repeated parameters, e.g. candidate_office=H&candidate_office=S. */
  url(path: string, params: Record<string, Param> = {}): string {
    const u = new URL(`${OPENFEC_API}/${path.replace(/^\/+/, '')}`)
    for (const [k, v] of Object.entries(params)) {
      for (const one of Array.isArray(v) ? v : [v]) u.searchParams.append(k, String(one))
    }
    return u.toString()
  }

  /**
   * GET one API path. Retries network errors, a connection that closes partway
   * through a response, and 5xx; waits out 429 (Retry-After, else a minute).
   */
  async get<T>(path: string, params: Record<string, Param> = {}): Promise<T> {
    const url = this.url(path, params)
    let lastError: unknown
    for (let attempt = 1; attempt <= this.tries; attempt++) {
      if (this.exhausted) throw new OpenFecBudgetExhausted()
      await this.pace()
      this.requests++
      let res: Response
      try {
        res = await this.fetch(url, { headers: this.headers() })
        // Read here, not after the catch: the connection can close mid-body.
        if (res.ok) return await res.json() as T
      } catch (error) {
        lastError = error
        if (attempt < this.tries) await this.sleep(2 ** attempt * 1000)
        continue
      }
      if (res.status === 429) {
        lastError = new OpenFecBudgetExhausted('OpenFEC kept answering that its request limit is reached (HTTP 429)')
        if (attempt < this.tries) await this.sleep(retryAfterMs(res.headers.get('retry-after')))
        continue
      }
      if (res.status === 403) throw new Error(`GET ${url}: HTTP 403. Check API_DATA_GOV_KEY (sent as X-Api-Key).`)
      lastError = new Error(`GET ${url}: HTTP ${res.status}`)
      if (res.status < 500) throw lastError
      if (attempt < this.tries) await this.sleep(2 ** attempt * 1000)
    }
    throw lastError
  }

  /**
   * Every page of a keyset-paginated endpoint, following `pagination.last_indexes`.
   * Throws if the API hands back the same cursor twice.
   */
  async* seek<T>(path: string, params: Record<string, Param> = {}): AsyncGenerator<T[]> {
    let cursor: Record<string, Param> = {}
    let previous = ''
    for (;;) {
      const body = await this.get<SeekPage<T>>(path, { ...params, per_page: PER_PAGE, ...cursor })
      const results = body.results ?? []
      if (results.length) yield results
      const last = body.pagination?.last_indexes
      if (results.length < PER_PAGE || !last) return
      const next = Object.fromEntries(Object.entries(last).filter((e): e is [string, string | number | boolean] => e[1] !== null))
      const key = JSON.stringify(next)
      if (key === previous) throw new Error(`OpenFEC ${path}: pagination did not advance (${key})`)
      previous = key
      cursor = next
    }
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { 'accept': 'application/json', 'user-agent': 'pac-track-ingest' }
    if (this.key) headers['x-api-key'] = this.key
    return headers
  }
}

type Param = string | number | boolean | (string | number | boolean)[]
