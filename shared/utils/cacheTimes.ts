const HOUR_S = 3600

/** How long the CDN answers from its copy of nightly data, for pages and API answers alike, in seconds. */
export const SHARED_FRESH_S = HOUR_S
/** How long after that it still answers with the copy while it fetches a new one, in seconds. */
export const SHARED_STALE_S = 24 * HOUR_S
