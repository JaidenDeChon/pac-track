// Lobbying Disclosure Act (LDA) REST API.
//
// The Senate's lda.senate.gov site and API were retired after 2026-06-30;
// lda.senate.gov answers with a redirect to lda.gov, which serves the same v1
// API and JSON. Reads work without a key; a key (lda.gov/api/register) raises
// the rate limit and is sent as `Authorization: Token <key>`. Limits
// (lda.gov/api/tos): 15 requests a minute without a key, 120 with one. Lists
// use page number pagination (`page`, `page_size`) with absolute `next` links;
// `filing_year`, `filing_dt_posted_after` and `ordering=dt_posted` filter and
// sort as used here (checked against live responses, December 2026).

export const LDA_API = 'https://lda.gov/api/v1'
export const PAGE_SIZE = 25

// Shapes of the documented responses (fields this ingest reads).

export interface Page<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface ApiRegistrant {
  id: number
  house_registrant_id?: number | null
  name: string
  description?: string | null
  city?: string | null
  state?: string | null
  country?: string | null
}

export interface ApiClient {
  id: number
  client_id?: number | null
  name: string
  general_description?: string | null
  client_government_entity?: boolean | null
  state?: string | null
  country?: string | null
  ppb_state?: string | null
  ppb_country?: string | null
  effective_date?: string | null
}

export interface ApiLobbyist {
  id: number
  prefix?: string | null
  first_name?: string | null
  nickname?: string | null
  middle_name?: string | null
  last_name?: string | null
  suffix?: string | null
}

export interface ApiActivity {
  general_issue_code: string | null
  general_issue_code_display?: string | null
  description?: string | null
  foreign_entity_issues?: string | null
  lobbyists?: { lobbyist: ApiLobbyist, covered_position?: string | null, new?: boolean | null }[]
  government_entities?: { id: number, name: string }[]
}

export interface ApiFiling {
  filing_uuid: string
  filing_type: string
  filing_type_display?: string | null
  filing_year: number
  filing_period?: string | null
  filing_period_display?: string | null
  filing_document_url?: string | null
  income?: string | number | null
  expenses?: string | number | null
  expenses_method?: string | null
  posted_by_name?: string | null
  dt_posted: string
  termination_date?: string | null
  registrant: ApiRegistrant
  client: ApiClient
  lobbying_activities?: ApiActivity[]
}

export interface ApiContributionItem {
  contribution_type: string
  contribution_type_display?: string | null
  contributor_name?: string | null
  payee_name?: string | null
  honoree_name?: string | null
  amount: string | number
  date?: string | null
}

export interface ApiContributionReport {
  filing_uuid: string
  filing_type: string
  filing_type_display?: string | null
  filing_year: number
  filing_period?: string | null
  filing_period_display?: string | null
  filing_document_url?: string | null
  filer_type: string
  dt_posted: string
  registrant: ApiRegistrant
  lobbyist?: ApiLobbyist | null
  no_contributions?: boolean | null
  pacs?: string[] | null
  contribution_items?: ApiContributionItem[] | null
}

/** Fetches one URL and returns its parsed JSON. */
export type GetJson = (url: string) => Promise<unknown>

export interface ClientOptions {
  apiKey?: string
  /** Minimum time between requests, ms. */
  intervalMs?: number
  tries?: number
  sleep?: (ms: number) => Promise<void>
  fetch?: typeof fetch
}

const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/**
 * A GET-JSON function for the LDA API: sends the key when there is one, keeps
 * requests at least `intervalMs` apart, waits out 429s (Retry-After) and
 * retries 5xx, network errors and a connection that closes partway through a
 * response with backoff.
 */
export function ldaClient(options: ClientOptions = {}): GetJson {
  const { apiKey, tries = 5, sleep = wait, fetch: doFetch = fetch } = options
  // Without a key the API allows few requests per minute; pace accordingly.
  const intervalMs = options.intervalMs ?? (apiKey ? 600 : 4500)
  let last = 0
  const headers: Record<string, string> = { 'accept': 'application/json', 'user-agent': 'pac-track-ingest' }
  if (apiKey) headers.authorization = `Token ${apiKey}`

  return async (url) => {
    let lastError: unknown
    for (let attempt = 1; attempt <= tries; attempt++) {
      const gap = last + intervalMs - Date.now()
      if (gap > 0) await sleep(gap)
      last = Date.now()
      let res: Response
      try {
        res = await doFetch(url, { headers })
        // Read here, not after the catch: the connection can close mid-body.
        if (res.ok) return await res.json()
      } catch (error) {
        lastError = error
        if (attempt < tries) await sleep(2 ** attempt * 1000)
        continue
      }
      lastError = new Error(`GET ${url}: HTTP ${res.status}`)
      if (res.status === 429) {
        await sleep(retryAfterMs(res.headers.get('retry-after')))
      } else if (res.status >= 500) {
        if (attempt < tries) await sleep(2 ** attempt * 1000)
      } else {
        throw lastError
      }
    }
    throw lastError
  }
}

/** Retry-After in seconds or as an HTTP date, in ms; 60s when absent. */
export function retryAfterMs(value: string | null, now = Date.now()): number {
  if (!value) return 60_000
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const date = Date.parse(value)
  return Number.isNaN(date) ? 60_000 : Math.max(0, date - now)
}

/** Every page of a list endpoint, following `next` links. */
export async function* paginate<T>(get: GetJson, url: string): AsyncGenerator<Page<T>> {
  let next: string | null = url
  while (next) {
    const page = await get(next) as Page<T>
    if (!page || !Array.isArray(page.results)) throw new Error(`GET ${next}: not a page of results`)
    yield page
    next = page.next
  }
}

/** A list URL, e.g. listUrl('filings', { filing_year: 2026 }). Page size is always set. */
export function listUrl(path: 'filings' | 'contributions', params: Record<string, string | number | undefined>, base = LDA_API): string {
  const url = new URL(`${base.replace(/\/+$/, '')}/${path}/`)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }
  url.searchParams.set('page_size', String(PAGE_SIZE))
  return url.toString()
}
