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
// logs. api.data.gov allows 1,000 requests an hour per key by default and reports
// what is left in X-RateLimit-Remaining.

export const OPENFEC_API = 'https://api.open.fec.gov/v1'

/** Most rows OpenFEC returns per page. */
export const PER_PAGE = 100

/** Thrown when this run's request budget or the hourly-limit floor is reached. */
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
  /** Stop when the hourly limit has this many requests left (X-RateLimit-Remaining). */
  floor?: number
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
  /** X-RateLimit-Remaining from the last response, when sent. */
  remaining: number | null = null
  readonly key?: string
  readonly maxRequests: number
  readonly floor: number
  private readonly fetch: FetchLike
  private readonly sleep: (ms: number) => Promise<void>
  private readonly tries: number

  constructor(opts: OpenFecOptions = {}) {
    this.key = opts.key
    this.maxRequests = opts.maxRequests ?? 900
    this.floor = opts.floor ?? 50
    this.fetch = opts.fetch ?? ((url, init) => fetch(url, init))
    this.sleep = opts.sleep ?? (ms => new Promise(r => setTimeout(r, ms)))
    this.tries = opts.tries ?? 4
  }

  /** Reads API_DATA_GOV_KEY, OPENFEC_MAX_REQUESTS and OPENFEC_RATE_FLOOR. */
  static fromEnv(env = process.env): OpenFecApi {
    const num = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined)
    return new OpenFecApi({
      key: env.API_DATA_GOV_KEY || undefined,
      maxRequests: num(env.OPENFEC_MAX_REQUESTS),
      floor: num(env.OPENFEC_RATE_FLOOR)
    })
  }

  /** True when another request would go over the budget or under the floor. */
  get exhausted(): boolean {
    return this.requests >= this.maxRequests || (this.remaining !== null && this.remaining <= this.floor)
  }

  /** Repeated values (arrays) become repeated parameters, e.g. candidate_office=H&candidate_office=S. */
  url(path: string, params: Record<string, Param> = {}): string {
    const u = new URL(`${OPENFEC_API}/${path.replace(/^\/+/, '')}`)
    for (const [k, v] of Object.entries(params)) {
      for (const one of Array.isArray(v) ? v : [v]) u.searchParams.append(k, String(one))
    }
    return u.toString()
  }

  /** GET one API path. Retries network errors and 5xx. */
  async get<T>(path: string, params: Record<string, Param> = {}): Promise<T> {
    const url = this.url(path, params)
    let lastError: unknown
    for (let attempt = 1; attempt <= this.tries; attempt++) {
      if (this.exhausted) throw new OpenFecBudgetExhausted()
      this.requests++
      let res: Response
      try {
        res = await this.fetch(url, { headers: this.headers() })
      } catch (error) {
        lastError = error
        if (attempt < this.tries) await this.sleep(2 ** attempt * 1000)
        continue
      }
      const remaining = res.headers.get('x-ratelimit-remaining')
      if (remaining !== null && remaining !== '') this.remaining = Number(remaining)
      if (res.ok) return await res.json() as T
      if (res.status === 429) throw new OpenFecBudgetExhausted('OpenFEC hourly limit reached (HTTP 429)')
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
