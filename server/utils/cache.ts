import { SHARED_FRESH_S, SHARED_STALE_S } from '#shared/utils/cacheTimes'

/** Cache-Control for data that changes once a night, after the ingest. */
export const NIGHTLY_CACHE_CONTROL = `public, max-age=300, s-maxage=${SHARED_FRESH_S}, stale-while-revalidate=${SHARED_STALE_S}`

/**
 * Cache-Control for an answer about one reader's ZIP code or address. Their own browser may keep it;
 * the CDN and other shared caches may not.
 */
export const READER_PLACE_CACHE_CONTROL = 'private, max-age=300'
