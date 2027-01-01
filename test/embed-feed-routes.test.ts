import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { donorFeed } from '../app/utils/feeds'
import type { ShareCard } from '../app/utils/shareCards'
import { NIGHTLY_CACHE_CONTROL } from '../server/utils/cache'
import { embedMessage, embedPage } from '../server/utils/embedPage'
import { feedResponse } from '../server/utils/feedResponse'
import { EMBED_POLICY } from '../server/utils/framing'
import { CARD_VARIES_BY, readCardQuery } from '../server/utils/shareCardQuery'

// What the embed and feed routes answer: status, headers and body. Nuxt's server functions are stand-ins that
// write to the event.

interface FakeEvent { params: Record<string, string>, query: Record<string, string>, status: number, headers: Record<string, string> }
type Handler = (event: FakeEvent) => Promise<unknown>

const request = (params: Record<string, string>, query: Record<string, string> = {}): FakeEvent => ({ params, query, status: 200, headers: {} })
const card: ShareCard = { eyebrow: 'PAC', title: 'Widget PAC', tile: 'WI', pills: [], heading: 'Money, 2026', figures: [], note: 'Nothing on file.' }
const readPageCard = vi.fn()
let embed: Handler

beforeAll(async () => {
  const fakes = {
    defineEventHandler: (handler: Handler) => handler,
    getRouterParam: (event: FakeEvent, name: string) => event.params[name],
    getQuery: (event: FakeEvent) => event.query,
    useRuntimeConfig: () => ({ public: { siteUrl: 'https://pac-track.com' } }),
    createError: (e: object) => Object.assign(new Error('failed'), e),
    setResponseHeader: (event: FakeEvent, name: string, value: string) => (event.headers[name] = value),
    setResponseHeaders: (event: FakeEvent, headers: Record<string, string>) => Object.assign(event.headers, headers),
    setResponseStatus: (event: FakeEvent, status: number) => (event.status = status),
    sendRedirect: (event: FakeEvent, location: string, status: number) => {
      event.status = status
      event.headers.Location = location
    },
    CARD_VARIES_BY, EMBED_POLICY, NIGHTLY_CACHE_CONTROL, embedMessage, embedPage, readCardQuery, readPageCard
  }
  for (const [name, fake] of Object.entries(fakes)) vi.stubGlobal(name, fake)
  embed = (await import('../server/routes/embed/[...path].get')).default as unknown as Handler
})
beforeEach(() => {
  readPageCard.mockReset()
})
afterAll(() => vi.unstubAllGlobals())

describe('/embed', () => {
  it('answers with the card, its own policy, and links to the period asked for', async () => {
    readPageCard.mockResolvedValue({ card })
    const event = request({ path: 'donors/widget-pac' }, { cycle: '2026', theme: 'dark', x: '1' })
    const html = await embed(event)
    expect(html).toContain('data-theme="dark"')
    expect(html).toContain('href="https://pac-track.com/donors/widget-pac?cycle=2026"')
    expect(readPageCard).toHaveBeenCalledWith(event, 'donors/widget-pac', { cycle: '2026' })
    expect(event.headers).toMatchObject({ 'Content-Security-Policy': EMBED_POLICY, 'Cache-Control': NIGHTLY_CACHE_CONTROL, 'Netlify-Vary': 'query=cycle|quarter|theme' })
  })

  it('keeps the theme when an ID goes to the page\'s own name', async () => {
    readPageCard.mockResolvedValue({ redirect: 'donors/widget-pac?cycle=2026' })
    const event = request({ path: 'donors/C00000001' }, { cycle: '2026', theme: 'light' })
    await embed(event)
    expect(event.status).toBe(301)
    expect(event.headers.Location).toBe('/embed/donors/widget-pac?cycle=2026&theme=light')
  })

  it('says in the frame when there is no such card, and does not store it', async () => {
    readPageCard.mockRejectedValue(Object.assign(new Error(), { statusCode: 404 }))
    for (const event of [request({ path: 'donors/nobody' }), request({ path: 'donors/widget-pac' }, { cycle: 'x1' })]) {
      expect(await embed(event)).toContain('This card is not on pac-track.')
      expect(event.status).toBe(404)
      expect(event.headers).toMatchObject({ 'Content-Security-Policy': EMBED_POLICY, 'Cache-Control': 'no-store' })
    }
  })

  it('says a failed read is a failure, not a missing card', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    readPageCard.mockRejectedValue(new Error('database down'))
    const event = request({ path: 'donors/widget-pac' })
    expect(await embed(event)).toContain('This card could not be loaded.')
    expect(event.status).toBe(503)
    expect(event.headers['Cache-Control']).toBe('no-store')
    expect(log).toHaveBeenCalledOnce()
    log.mockRestore()
  })
})

describe('feedResponse', () => {
  const respond = (event: FakeEvent, read: Parameters<typeof feedResponse>[2]) => feedResponse(event as never, donorFeed, read)

  it('answers with the page\'s feed, its address and the FEC notice', async () => {
    const event = request({ slug: 'Widget-PAC' })
    const xml = await respond(event, async () => ({ name: 'Widget PAC', items: [] }))
    expect(xml).toContain('<link>https://pac-track.com/donors/widget-pac</link>')
    expect(xml).toContain('href="https://pac-track.com/donors/widget-pac/feed.xml"')
    expect(xml).toContain('Federal law prohibits using the names and addresses of contributors')
    expect(event.headers).toMatchObject({ 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': NIGHTLY_CACHE_CONTROL })
  })

  it('answers 404 for an unknown slug, and reads nothing for one that can\'t exist', async () => {
    const read = vi.fn(async () => null)
    await expect(respond(request({ slug: 'nobody' }), read)).rejects.toMatchObject({ statusCode: 404 })
    expect(read).toHaveBeenCalledOnce()
    for (const slug of ['bad_slug', '-x', 'a'.repeat(161), '']) await expect(respond(request({ slug }), read)).rejects.toMatchObject({ statusCode: 404 })
    expect(read).toHaveBeenCalledOnce()
  })
})
