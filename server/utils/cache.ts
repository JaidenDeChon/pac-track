/** Cache-Control for data that changes once a night, after the ingest. */
export const NIGHTLY_CACHE_CONTROL = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'

/**
 * Cache-Control for an answer about one reader's ZIP code or address. Their own browser may keep it;
 * the CDN and other shared caches may not.
 */
export const READER_PLACE_CACHE_CONTROL = 'private, max-age=300'
