import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REST_PAGE_ROWS, restCount, restRows } from '../server/utils/rest'

// server/utils/rest.ts uses Nuxt's auto-imported useRuntimeConfig, $fetch and createError.
const config = { supabaseUrl: 'https://example.supabase.co/', supabaseAnonKey: 'sb_publishable_abc' }
const event = {} as never
const raw = vi.fn()
const fetchMock = Object.assign(vi.fn(), { raw })

beforeEach(() => {
  vi.stubGlobal('useRuntimeConfig', () => config)
  vi.stubGlobal('$fetch', fetchMock)
  vi.stubGlobal('createError', (e: { statusCode: number, statusMessage: string }) => Object.assign(new Error(e.statusMessage), e))
})
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
  raw.mockReset()
})

describe('restRows', () => {
  it('reads page after page until one is short', async () => {
    fetchMock.mockResolvedValueOnce(Array(REST_PAGE_ROWS).fill({ id: 1 })).mockResolvedValueOnce([{ id: 2 }])
    await expect(restRows(event, 'races', { select: 'id', order: 'id' })).resolves.toHaveLength(REST_PAGE_ROWS + 1)
    expect(fetchMock.mock.calls.map(([url, o]) => [url, o.query.offset])).toEqual([
      ['https://example.supabase.co/rest/v1/races', 0], ['https://example.supabase.co/rest/v1/races', REST_PAGE_ROWS]
    ])
    expect(fetchMock.mock.calls[0]![1].headers.apikey).toBe('sb_publishable_abc')
  })

  it('answers 503 when the database is not configured', async () => {
    vi.stubGlobal('useRuntimeConfig', () => ({ ...config, supabaseUrl: '' }))
    await expect(restRows(event, 'races', { order: 'id' })).rejects.toMatchObject({ statusCode: 503 })
  })
})

describe('restCount', () => {
  it('reads the count from the range header, with no rows', async () => {
    raw.mockResolvedValue({ headers: new Headers({ 'content-range': '0-24/3573' }) })
    await expect(restCount(event, 'bills', { select: 'id' })).resolves.toBe(3573)
    expect(raw.mock.calls[0]![1]).toMatchObject({ method: 'HEAD', headers: { Prefer: 'count=exact' } })
  })

  it('takes no count for an error, not for zero', async () => {
    raw.mockResolvedValue({ headers: new Headers({ 'content-range': '0-24/*' }) })
    await expect(restCount(event, 'bills', {})).rejects.toThrow('No row count for bills')
    raw.mockResolvedValue({ headers: new Headers() })
    await expect(restCount(event, 'bills', {})).rejects.toThrow('No row count for bills')
  })
})
