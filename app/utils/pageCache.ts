/*
 * Pages of public records come from the server as finished HTML that is the same for every reader, so the CDN
 * keeps that HTML between nightly loads, as it already keeps the API answers behind it.
 *
 * Only the sections listed here are kept. Everything tied to one reader stays out: a ZIP code or address is
 * looked up in the browser (pages/index.vue), and saved choices are read there too (useSettings, useHomePlace).
 */
const SHARED_SECTIONS = ['officials', 'races', 'donors', 'bills', 'lobbying']

/** True for a path whose HTML is the same for every reader who opens the same address. */
export function isSharedPage(path: string): boolean {
  return SHARED_SECTIONS.includes(path.split('/')[1] ?? '')
}

const HOUR_S = 3600
const DAY_S = 24 * HOUR_S

/** Browsers ask again each time, so a reader never keeps an old page. */
const BROWSER = 'public, max-age=0, must-revalidate'
/**
 * Netlify answers from its copy for an hour. For a day after that it still answers at once, and fetches a new
 * copy behind the scenes. `durable` shares one copy between its locations. A deploy clears every copy.
 */
const CDN = `public, s-maxage=${HOUR_S}, stale-while-revalidate=${DAY_S}, durable`

export const SHARED_PAGE_HEADERS = {
  'Cache-Control': BROWSER,
  'Netlify-CDN-Cache-Control': CDN
}
