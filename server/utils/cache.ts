/** Cache-Control for data that changes once a night, after the ingest. */
export const NIGHTLY_CACHE_CONTROL = 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400'
