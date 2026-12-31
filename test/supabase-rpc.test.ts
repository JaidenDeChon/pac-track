import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// server/utils/supabase.ts uses Nuxt's auto-imported useRuntimeConfig, $fetch and createError.
const config = { supabaseUrl: 'https://example.supabase.co/', supabaseAnonKey: 'sb_publishable_abc', databaseUrl: '' }
const fetchMock = vi.fn(async () => ({ ok: true }))

beforeEach(() => {
  vi.stubGlobal('useRuntimeConfig', () => config)
  vi.stubGlobal('$fetch', fetchMock)
  vi.stubGlobal('createError', (e: { statusCode: number, statusMessage: string }) => Object.assign(new Error(e.statusMessage), e))
})
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockClear()
})

describe('rpc', () => {
  it('calls the function through Supabase\'s REST API with the publishable key on the apikey header only', async () => {
    const { rpc } = await import('../server/utils/supabase')
    await expect(rpc({} as never, 'official_record', { p_slug: 'x', p_cycle: 2026 })).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledWith('https://example.supabase.co/rest/v1/rpc/official_record', expect.objectContaining({
      method: 'POST',
      body: { p_slug: 'x', p_cycle: 2026 },
      headers: { 'apikey': 'sb_publishable_abc', 'Content-Type': 'application/json' }
    }))
  })

  it('also sends a legacy anon key, which is a JWT, as a bearer token', async () => {
    const { apiKeyHeaders } = await import('../server/utils/supabase')
    expect(apiKeyHeaders('eyJhbGciOi.legacy.anon')).toEqual({ 'apikey': 'eyJhbGciOi.legacy.anon', 'Authorization': 'Bearer eyJhbGciOi.legacy.anon', 'Content-Type': 'application/json' })
  })

  it('refuses function names that are not plain identifiers', async () => {
    const { rpc } = await import('../server/utils/supabase')
    await expect(rpc({} as never, 'x; drop table people')).rejects.toThrow('Invalid function name')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers 503 when the database is not configured', async () => {
    vi.stubGlobal('useRuntimeConfig', () => ({ ...config, supabaseUrl: '' }))
    const { rpc } = await import('../server/utils/supabase')
    await expect(rpc({} as never, 'official_record')).rejects.toMatchObject({ statusCode: 503 })
  })
})
