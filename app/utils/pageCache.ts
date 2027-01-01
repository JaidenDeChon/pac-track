import { SHARED_FRESH_S, SHARED_STALE_S } from '#shared/utils/cacheTimes'

/*
 * Pages of public records come from the server as finished HTML that is the same for every reader, so the CDN
 * keeps that HTML between nightly loads, as it already keeps the API answers behind it.
 *
 * Only the sections listed here are kept. Everything tied to one reader stays out: a ZIP code or address is
 * looked up in the browser (pages/index.vue), and saved choices are read there too (useSettings, useHomePlace).
 */
const SHARED_SECTIONS = ['officials', 'races', 'donors', 'bills', 'lobbying', 'coverage']

/** True for a path whose HTML is the same for every reader who opens the same address. */
export function isSharedPage(path: string): boolean {
  return SHARED_SECTIONS.includes(path.split('/')[1] ?? '')
}

/** Browsers ask again each time, so a reader never keeps an old page. */
const BROWSER = 'public, max-age=0, must-revalidate'
/**
 * Netlify answers from its copy for an hour. For a day after that it still answers at once, and fetches a new
 * copy behind the scenes. `durable` shares one copy between its locations. A deploy clears every copy.
 */
const CDN = `public, s-maxage=${SHARED_FRESH_S}, stale-while-revalidate=${SHARED_STALE_S}, durable`

export const SHARED_PAGE_HEADERS = {
  'Cache-Control': BROWSER,
  'Netlify-CDN-Cache-Control': CDN
}

const OK = 200

export interface DrawnPage {
  path: string
  status: number
  /** What went wrong while the page was drawn, by request; undefined or null for the ones that worked. */
  errors: readonly unknown[]
}

/**
 * The headers for a page the server has drawn, or null for one the CDN must not keep: a page tied to one reader,
 * or one that failed. A page can load with one section failed and still answer 200.
 */
export function pageCacheHeaders({ path, status, errors }: DrawnPage): typeof SHARED_PAGE_HEADERS | null {
  return isSharedPage(path) && status === OK && !errors.some(Boolean) ? SHARED_PAGE_HEADERS : null
}
