/** Cache-Control for public data. Browsers ask again soon; the host's CDN keeps the answer longer. */

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Data that changes once a night, after the ingest. */
export const NIGHTLY_CACHE = `public, max-age=${5 * MINUTE}, s-maxage=${HOUR}, stale-while-revalidate=${DAY}`

/** Data that changes a few times a year at most. */
export const DAILY_CACHE = `public, max-age=${HOUR}, s-maxage=${DAY}`
