// Congress.gov API v3 client, Congress numbering and URL helpers, and a small
// XML reader for the Senate's roll-call files.
//
// API docs: https://github.com/LibraryOfCongress/api.congress.gov (Documentation/*.md)
// and the OpenAPI page at https://api.congress.gov.

import { congressOn } from '../../shared/utils/congress.ts'

export const API_ROOT = 'https://api.congress.gov/v3'

/** Thrown when this run's request budget or the hourly-limit floor is reached. */
export class BudgetExhausted extends Error {
  constructor(message = 'Congress.gov request budget reached') {
    super(message)
    this.name = 'BudgetExhausted'
  }
}

type FetchLike = (url: string, init: { headers: Record<string, string> }) => Promise<Response>

export interface CongressApiOptions {
  /** api.data.gov key, sent as X-Api-Key. Leave unset when a proxy adds the header. */
  key?: string
  /** Most requests this client makes in one run. */
  maxRequests?: number
  /** Stop when the hourly limit has this many requests left (X-RateLimit-Remaining). */
  floor?: number
  fetch?: FetchLike
  sleep?: (ms: number) => Promise<void>
  tries?: number
}

const PAGE = 250

export class CongressApi {
  requests = 0
  /** X-RateLimit-Remaining from the last response, when sent. */
  remaining: number | null = null
  readonly maxRequests: number
  readonly floor: number
  private readonly key?: string
  private readonly fetch: FetchLike
  private readonly sleep: (ms: number) => Promise<void>
  private readonly tries: number

  constructor(opts: CongressApiOptions = {}) {
    this.key = opts.key
    this.maxRequests = opts.maxRequests ?? 2000
    this.floor = opts.floor ?? 500
    this.fetch = opts.fetch ?? ((url, init) => fetch(url, init))
    this.sleep = opts.sleep ?? (ms => new Promise(r => setTimeout(r, ms)))
    this.tries = opts.tries ?? 4
  }

  /** Reads API_DATA_GOV_KEY, CONGRESS_MAX_REQUESTS and CONGRESS_RATE_FLOOR. */
  static fromEnv(env = process.env): CongressApi {
    const num = (v: string | undefined) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined)
    return new CongressApi({
      key: env.API_DATA_GOV_KEY || undefined,
      maxRequests: num(env.CONGRESS_MAX_REQUESTS),
      floor: num(env.CONGRESS_RATE_FLOOR)
    })
  }

  /** True when another request would go over the budget or under the floor. */
  get exhausted(): boolean {
    return this.requests >= this.maxRequests || (this.remaining !== null && this.remaining <= this.floor)
  }

  url(path: string, params: Record<string, string | number> = {}): string {
    const u = new URL(`${API_ROOT}/${path.replace(/^\/+/, '')}`)
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v))
    u.searchParams.set('format', 'json')
    return u.toString()
  }

  /**
   * GET one API path, e.g. 'bill/119/hr/2'. Retries network errors, a connection
   * that closes partway through a response, and 5xx.
   */
  async get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    const url = this.url(path, params)
    let lastError: unknown
    for (let attempt = 1; attempt <= this.tries; attempt++) {
      if (this.exhausted) throw new BudgetExhausted()
      this.requests++
      let res: Response
      try {
        res = await this.fetch(url, { headers: this.headers() })
        const remaining = res.headers.get('x-ratelimit-remaining')
        if (remaining !== null && remaining !== '') this.remaining = Number(remaining)
        // Read here, not after the catch: the connection can close mid-body.
        if (res.ok) return await res.json() as T
      } catch (error) {
        lastError = error
        if (attempt < this.tries) await this.sleep(2 ** attempt * 1000)
        continue
      }
      if (res.status === 429) throw new BudgetExhausted('Congress.gov hourly limit reached (HTTP 429)')
      if (res.status === 403) {
        throw new Error(`GET ${url}: HTTP 403. Set API_DATA_GOV_KEY (sent as X-Api-Key) or have the proxy add it.`)
      }
      lastError = new Error(`GET ${url}: HTTP ${res.status}`)
      if (res.status < 500) throw lastError
      if (attempt < this.tries) await this.sleep(2 ** attempt * 1000)
    }
    throw lastError
  }

  /**
   * Every page of a list endpoint. `key` names the array in each response
   * (e.g. 'bills'). Pages overlap by a few items so that items moving in the
   * list while it is read are not skipped; callers must tolerate repeats.
   */
  async* pages<T>(path: string, key: string, params: Record<string, string | number> = {}, overlap = 5): AsyncGenerator<T[]> {
    let offset = 0
    for (;;) {
      const body = await this.get<Record<string, unknown>>(path, { ...params, offset, limit: PAGE })
      const items = (body[key] ?? []) as T[]
      if (items.length) yield items
      const pagination = body.pagination as { count?: number, next?: string } | undefined
      const total = pagination?.count ?? 0
      if (items.length < PAGE || !pagination?.next || offset + items.length >= total) return
      offset += items.length - overlap
    }
  }

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { 'accept': 'application/json', 'user-agent': 'pac-track-ingest' }
    if (this.key) headers['x-api-key'] = this.key
    return headers
  }
}

/**
 * Runs `fn` over `items`, `limit` at a time. After a BudgetExhausted no new
 * work starts; results so far are returned with `exhausted` set. Other errors
 * are rethrown.
 */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<{ results: R[], exhausted: boolean }> {
  const results: R[] = []
  let next = 0
  let exhausted = false
  const worker = async () => {
    while (!exhausted && next < items.length) {
      const item = items[next++]!
      try {
        results.push(await fn(item))
      } catch (error) {
        if (error instanceof BudgetExhausted) exhausted = true
        else throw error
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker))
  return { results, exhausted }
}

// Congress numbering --------------------------------------------------------

/** Year the Congress's first session starts. */
export const congressStartYear = (congress: number) => 1789 + 2 * (congress - 1)

/** The first Congress the site carries. Earlier ones load only when CONGRESS_NUMBERS names them. */
const FIRST_CONGRESS = 119

/**
 * The current Congress, the one before it, and any in CONGRESS_NUMBERS
 * (comma-separated), oldest first. The one before stays because its work goes on
 * after it ends: bills still become law and get summaries, and the details of
 * bills listed near its end take weeks of nightly request budgets to read.
 */
export function congressNumbers(env = process.env.CONGRESS_NUMBERS, date = new Date()): number[] {
  const current = congressOn(date)
  const extra = (env ?? '').split(',').map(s => Number(s.trim())).filter(n => Number.isInteger(n) && n >= 93)
  return [...new Set([Math.max(current - 1, FIRST_CONGRESS), current, ...extra])].sort((a, b) => a - b)
}

/** Sessions of a Congress that have started by `date` (1, then 2 in its second year). */
export function sessionsOf(congress: number, date = new Date()): number[] {
  const start = congressStartYear(congress)
  return [1, 2].filter(s => start + s - 1 <= date.getUTCFullYear())
}

export function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

// Bill types ------------------------------------------------------------------

export const BILL_TYPES = ['hr', 's', 'hjres', 'sjres', 'hconres', 'sconres', 'hres', 'sres'] as const
export type BillType = typeof BILL_TYPES[number]

const BILL_PATHS: Record<BillType, string> = {
  hr: 'house-bill',
  s: 'senate-bill',
  hjres: 'house-joint-resolution',
  sjres: 'senate-joint-resolution',
  hconres: 'house-concurrent-resolution',
  sconres: 'senate-concurrent-resolution',
  hres: 'house-resolution',
  sres: 'senate-resolution'
}

const CITATIONS: Record<BillType, string> = {
  hr: 'H.R.', s: 'S.', hjres: 'H.J.Res.', sjres: 'S.J.Res.',
  hconres: 'H.Con.Res.', sconres: 'S.Con.Res.', hres: 'H.Res.', sres: 'S.Res.'
}

/** 'HR', 'H.R.', 'H.J.Res.' -> 'hr', 'hjres'. Null for anything that is not a bill or resolution. */
export function billType(raw: string | null | undefined): BillType | null {
  const t = (raw ?? '').replace(/[.\s]/g, '').toLowerCase()
  return (BILL_TYPES as readonly string[]).includes(t) ? t as BillType : null
}

/** 'H.R. 2' */
export const citation = (type: BillType, number: number) => `${CITATIONS[type]} ${number}`

/** Bill page on Congress.gov, e.g. https://www.congress.gov/bill/119th-congress/house-bill/2 */
export const billPageUrl = (congress: number, type: BillType, number: number) =>
  `https://www.congress.gov/bill/${ordinal(congress)}-congress/${BILL_PATHS[type]}/${number}`

/** Route slug, e.g. 'hr-2' in /bills/119/hr-2. */
export const billSlug = (type: BillType, number: number) => `${type}-${number}`

// Small values -------------------------------------------------------------------

/** Party code (as in terms.party) from a one-letter roll-call party. */
export function partyCode(letter: string | null | undefined): string | null {
  switch ((letter ?? '').trim().toUpperCase()) {
    case 'R': return 'REP'
    case 'D': return 'DEM'
    case 'I': case 'ID': return 'IND'
    case 'L': return 'LIB'
    default: return null
  }
}

export type Position = 'yea' | 'nay' | 'present' | 'not_voting'

/**
 * A member's recorded vote. "Aye"/"No" (House recorded votes) count as yea/nay;
 * on Senate impeachment articles, "Guilty" is the affirmative and "Not Guilty"
 * the negative answer. Anything else (e.g. names in a Speaker election) is null.
 */
export function position(cast: string | null | undefined): Position | null {
  const v = (cast ?? '').trim().toLowerCase()
  if (v === 'yea' || v === 'aye' || v === 'guilty') return 'yea'
  if (v === 'nay' || v === 'no' || v === 'not guilty') return 'nay'
  if (v.startsWith('present')) return 'present'
  if (v === 'not voting') return 'not_voting'
  return null
}

/** YYYY-MM-DD of an API date or timestamp, in the time zone it was written in. */
export const dateOf = (value: string) => value.slice(0, 10)

/** Later of two ISO timestamps or dates (null-safe). */
export function later(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a) return b ?? null
  if (!b) return a
  return new Date(b).getTime() > new Date(a).getTime() ? b : a
}

// XML -----------------------------------------------------------------------------

export interface XmlNode {
  name: string
  attrs: Record<string, string>
  children: XmlNode[]
  text: string
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00A0' }

function decode(s: string): string {
  if (!s.includes('&')) return s
  let out = ''
  let i = 0
  while (i < s.length) {
    const amp = s.indexOf('&', i)
    const semi = amp === -1 ? -1 : s.indexOf(';', amp)
    if (amp === -1 || semi === -1) {
      out += s.slice(i)
      break
    }
    out += s.slice(i, amp)
    const name = s.slice(amp + 1, semi)
    let ch: string | undefined
    if (name.length <= 10) {
      if (name.startsWith('#x') || name.startsWith('#X')) ch = String.fromCodePoint(parseInt(name.slice(2), 16))
      else if (name.startsWith('#')) ch = String.fromCodePoint(parseInt(name.slice(1), 10))
      else ch = ENTITIES[name]
    }
    if (ch === undefined) {
      out += '&'
      i = amp + 1
    } else {
      out += ch
      i = semi + 1
    }
  }
  return out
}

/**
 * Parses well-formed XML into a tree: elements, attributes and text (entities
 * and CDATA decoded). Declarations, comments, processing instructions and
 * DOCTYPEs are skipped. Enough for the Senate's roll-call files; not a
 * validating parser.
 */
export function parseXml(xml: string): XmlNode {
  const root: XmlNode = { name: '#document', attrs: {}, children: [], text: '' }
  const stack: XmlNode[] = [root]
  let i = 0
  const top = () => stack[stack.length - 1]!
  const skipTo = (marker: string, from: number, what: string) => {
    const end = xml.indexOf(marker, from)
    if (end === -1) throw new Error(`XML: unclosed ${what} at offset ${i}`)
    return end
  }

  while (i < xml.length) {
    const lt = xml.indexOf('<', i)
    if (lt === -1) {
      top().text += decode(xml.slice(i))
      break
    }
    if (lt > i) top().text += decode(xml.slice(i, lt))
    i = lt
    if (xml.startsWith('<!--', i)) {
      i = skipTo('-->', i + 4, 'comment') + 3
    } else if (xml.startsWith('<![CDATA[', i)) {
      const end = skipTo(']]>', i + 9, 'CDATA')
      top().text += xml.slice(i + 9, end)
      i = end + 3
    } else if (xml.startsWith('<?', i)) {
      i = skipTo('?>', i + 2, 'declaration') + 2
    } else if (xml.startsWith('<!', i)) {
      i = skipTo('>', i + 2, 'DOCTYPE') + 1
    } else if (xml.startsWith('</', i)) {
      const end = skipTo('>', i + 2, 'end tag')
      const name = xml.slice(i + 2, end).trim()
      if (stack.length === 1 || top().name !== name) {
        throw new Error(`XML: </${name}> does not close <${top().name}> at offset ${i}`)
      }
      stack.pop()
      i = end + 1
    } else {
      const { node, end, selfClosing } = readStartTag(xml, i)
      top().children.push(node)
      if (!selfClosing) stack.push(node)
      i = end
    }
  }
  if (stack.length > 1) throw new Error(`XML: <${top().name}> is not closed`)
  return root
}

const isSpace = (c: string | undefined) => c === ' ' || c === '\n' || c === '\r' || c === '\t'

function readStartTag(xml: string, start: number): { node: XmlNode, end: number, selfClosing: boolean } {
  let i = start + 1
  let name = ''
  while (i < xml.length && !isSpace(xml[i]) && xml[i] !== '>' && xml[i] !== '/') name += xml[i++]
  if (!name) throw new Error(`XML: empty tag name at offset ${start}`)
  const attrs: Record<string, string> = {}
  for (;;) {
    while (isSpace(xml[i])) i++
    const c = xml[i]
    if (c === undefined) throw new Error(`XML: unclosed <${name}>`)
    if (c === '>') return { node: { name, attrs, children: [], text: '' }, end: i + 1, selfClosing: false }
    if (c === '/' && xml[i + 1] === '>') return { node: { name, attrs, children: [], text: '' }, end: i + 2, selfClosing: true }
    let attr = ''
    while (i < xml.length && !isSpace(xml[i]) && xml[i] !== '=' && xml[i] !== '>' && xml[i] !== '/') attr += xml[i++]
    if (!attr) throw new Error(`XML: bad attribute in <${name}>`)
    while (isSpace(xml[i])) i++
    if (xml[i] !== '=') {
      attrs[attr] = ''
      continue
    }
    i++
    while (isSpace(xml[i])) i++
    const quote = xml[i]
    if (quote !== '"' && quote !== '\'') throw new Error(`XML: unquoted attribute in <${name}>`)
    const close = xml.indexOf(quote, i + 1)
    if (close === -1) throw new Error(`XML: unclosed attribute in <${name}>`)
    attrs[attr] = decode(xml.slice(i + 1, close))
    i = close + 1
  }
}

/** First child element with this name. */
export const child = (node: XmlNode | undefined, name: string): XmlNode | undefined =>
  node?.children.find(c => c.name === name)

/** Every child element with this name. */
export const childrenNamed = (node: XmlNode | undefined, name: string): XmlNode[] =>
  node?.children.filter(c => c.name === name) ?? []

/** Trimmed text of the element at this path below `node`, or null when missing or empty. */
export function textAt(node: XmlNode | undefined, ...path: string[]): string | null {
  let n = node
  for (const name of path) n = child(n, name)
  const t = n?.text.trim()
  return t ? t : null
}
