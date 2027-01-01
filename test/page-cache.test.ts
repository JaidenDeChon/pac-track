import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSharedPage, pageCacheHeaders, SHARED_PAGE_HEADERS } from '../app/utils/pageCache'
import { NIGHTLY_CACHE_CONTROL, READER_PLACE_CACHE_CONTROL } from '../server/utils/cache'
import { statesWithoutDistrict } from '../server/utils/place'

const APP = join(import.meta.dirname, '../app')

describe('isSharedPage', () => {
  it('covers the public-record sections, lists and pages', () => {
    for (const path of ['/officials', '/officials/ruben-gallego/pac-money', '/donors/x', '/races/az/house-07/2026', '/bills/119/hr-2', '/lobbying/firms/x', '/coverage']) {
      expect(isSharedPage(path), path).toBe(true)
    }
  })

  it('leaves out every page that can hold something of one reader\'s', () => {
    // The home page takes a ZIP code or address in ?q=, and the report form a page address that can hold one.
    for (const path of ['/', '/settings', '/report', '/compare', '/officials-x', '']) {
      expect(isSharedPage(path), path).toBe(false)
    }
  })

  it('keeps pages in the CDN only, not in browsers', () => {
    expect(SHARED_PAGE_HEADERS['Cache-Control']).toContain('max-age=0')
    expect(SHARED_PAGE_HEADERS['Netlify-CDN-Cache-Control']).toContain('s-maxage=3600, stale-while-revalidate=86400')
    expect(NIGHTLY_CACHE_CONTROL).toBe('public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  })
})

describe('pageCacheHeaders', () => {
  const drawn = { path: '/donors', status: 200, errors: [undefined, null] }

  it('keeps a shared page that loaded whole', () => {
    expect(pageCacheHeaders(drawn)).toEqual(SHARED_PAGE_HEADERS)
  })

  it('does not keep a page that failed, whole or in part, or one tied to a reader', () => {
    expect(pageCacheHeaders({ ...drawn, errors: [undefined, new Error('The directory could not be loaded')] })).toBeNull()
    expect(pageCacheHeaders({ ...drawn, status: 404 })).toBeNull()
    expect(pageCacheHeaders({ ...drawn, status: 500 })).toBeNull()
    expect(pageCacheHeaders({ ...drawn, path: '/report' })).toBeNull()
  })
})

describe('server HTML', () => {
  it('is drawn without reading who the reader is', () => {
    // A cookie or request header in a page's HTML would reach the next reader through the CDN.
    const reads = readdirSync(APP, { recursive: true, encoding: 'utf8' })
      .filter(f => /\.(vue|ts)$/.test(f))
      .filter(f => /\b(useCookie|useRequestHeaders?|useRequestFetch|getCookie|parseCookies|getRequestIP|getHeaders?|getRequestHeaders?)\b/.test(readFileSync(join(APP, f), 'utf8')))
    expect(reads).toEqual([])
  })
})

describe('/api/place', () => {
  afterEach(() => vi.unstubAllGlobals())

  /** The Cache-Control of an answer for `q`. */
  async function cacheControl(q: string): Promise<unknown> {
    const headers: Record<string, unknown> = {}
    const seats = { districts: [], officials: [], races: [], unmapped_states: [], cycle: 2026 }
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('getQuery', () => ({ q }))
    vi.stubGlobal('rpc', async () => ({ ...seats, zcta_districts: [], as_of: null, source_url: null }))
    vi.stubGlobal('$fetch', async () => ({ result: { addressMatches: [] } }))
    vi.stubGlobal('setResponseHeader', (_event: unknown, name: string, value: unknown) => {
      headers[name] = value
    })
    vi.stubGlobal('READER_PLACE_CACHE_CONTROL', READER_PLACE_CACHE_CONTROL)
    vi.stubGlobal('statesWithoutDistrict', statesWithoutDistrict)
    vi.resetModules()
    const { default: handler } = await import('../server/api/place.get')
    await (handler as unknown as (event: unknown) => Promise<unknown>)({})
    return headers['Cache-Control']
  }

  it('keeps a ZIP code\'s and an address\'s answer out of shared caches', async () => {
    for (const q of ['85007', '1700 W Washington St, Phoenix, AZ']) {
      const value = await cacheControl(q)
      expect(value, q).toMatch(/^private/)
      expect(value, q).not.toMatch(/public|s-maxage/)
    }
  })
})
