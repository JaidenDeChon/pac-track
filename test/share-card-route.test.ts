import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { NIGHTLY_CACHE_CONTROL } from '../server/utils/cache'
import { CARD_VARIES_BY, readCardQuery } from '../server/utils/shareCardQuery'
import { donor } from './money.fixtures'

// What /api/cards answers for a page's path. Nuxt's server functions are stand-ins that write to the event.

const fetchPage = vi.fn()
const drawCard = vi.fn()
const request = (path: string, query: Record<string, string> = {}) => ({ path, query, status: 200, headers: {} as Record<string, string>, $fetch: fetchPage })
type FakeEvent = ReturnType<typeof request>
let answer: (event: FakeEvent) => Promise<unknown>

beforeAll(async () => {
  const createError = (e: object) => Object.assign(new Error('failed'), e)
  vi.stubGlobal('createError', createError)
  const { readPageCard } = await import('../server/utils/pageCard')
  const fakes = {
    defineEventHandler: (handler: unknown) => handler,
    getRouterParam: (event: FakeEvent) => event.path,
    getQuery: (event: FakeEvent) => event.query,
    useRuntimeConfig: () => ({ public: { siteUrl: 'https://pac-track.com' } }),
    setResponseHeaders: (event: FakeEvent, headers: Record<string, string>) => Object.assign(event.headers, headers),
    sendRedirect: (event: FakeEvent, location: string, status: number) => {
      event.status = status
      event.headers.Location = location
    },
    CARD_VARIES_BY, NIGHTLY_CACHE_CONTROL, readCardQuery, readPageCard, shareCardImage: drawCard
  }
  for (const [name, fake] of Object.entries(fakes)) vi.stubGlobal(name, fake)
  answer = (await import('../server/api/cards/[...path].get')).default as unknown as typeof answer
})
beforeEach(() => {
  fetchPage.mockReset()
  drawCard.mockReset().mockResolvedValue('picture')
})
afterAll(() => vi.unstubAllGlobals())

describe('/api/cards', () => {
  it('draws a page\'s card from the page\'s own data, for the period asked for', async () => {
    fetchPage.mockResolvedValue(donor)
    const event = request('donors/nar-pac', { cycle: '2026', amount: '1' })
    expect(await answer(event)).toBe('picture')
    expect(fetchPage).toHaveBeenCalledWith('/api/donors/nar-pac', { query: { cycle: '2026' } })
    expect(drawCard).toHaveBeenCalledWith(expect.objectContaining({ heading: 'Money, 2026' }), 'pac-track.com')
    expect(event.headers).toEqual({ 'Content-Type': 'image/png', 'Cache-Control': NIGHTLY_CACHE_CONTROL, 'Netlify-Vary': CARD_VARIES_BY })
  })

  it('draws the site\'s own card without reading a page', async () => {
    expect(await answer(request('site'))).toBe('picture')
    expect(drawCard).toHaveBeenCalledWith(null, 'pac-track.com')
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each([
    ['a page without a card', 'settings', {}], ['a path that leaves the page', 'donors/../report', {}], ['a made-up period', 'donors/nar-pac', { cycle: '1' }]
  ])('answers 404 for %s, reading nothing', async (_name, path, query) => {
    await expect(answer(request(path, query))).rejects.toMatchObject({ statusCode: 404 })
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('sends an FEC ID to the page\'s own name, period kept', async () => {
    fetchPage.mockResolvedValue({ redirect: 'nar-pac' })
    const event = request('donors/C00030718', { cycle: 'career' })
    await answer(event)
    expect(event).toMatchObject({ status: 301, headers: { Location: '/api/cards/donors/nar-pac?cycle=career' } })
  })

  it.each([404, 503])('passes on the page data\'s own %i', async (statusCode) => {
    fetchPage.mockRejectedValue({ statusCode })
    await expect(answer(request('donors/nobody'))).rejects.toMatchObject({ statusCode })
  })
})
