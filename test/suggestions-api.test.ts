import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_SUGGESTION_BYTES, TRAP_FIELD } from '../shared/utils/suggestions'
import { senderAddress } from '../server/utils/sender'

// The h3 functions Nuxt imports for the endpoint, reduced to what it uses.
interface FakeEvent { headers: Headers, body?: string, status: number, node: { req: { socket: { remoteAddress?: string } } } }
const h3 = {
  defineEventHandler: (handler: unknown) => handler,
  getRequestHeader: (event: FakeEvent, name: string) => event.headers.get(name) ?? undefined,
  readRawBody: async (event: FakeEvent) => event.body,
  setResponseStatus: (event: FakeEvent, status: number) => {
    event.status = status
  },
  createError: (e: { statusCode: number, message: string }) => Object.assign(new Error(e.message), e)
}
const fakeEvent = (headers: Record<string, string>, remoteAddress?: string, body?: string): FakeEvent =>
  ({ headers: new Headers(headers), body, status: 200, node: { req: { socket: { remoteAddress } } } })

const rpc = vi.fn(async (..._args: unknown[]): Promise<{ status: string }> => ({ status: 'saved' }))
const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)

beforeEach(() => {
  for (const [name, fn] of Object.entries({ ...h3, senderAddress, rpc })) {
    vi.stubGlobal(name, fn)
  }
})
afterEach(() => {
  vi.unstubAllGlobals()
  rpc.mockClear()
  logged.mockClear()
})

const REPORT = { kind: 'error', message: 'The district is wrong.' }

/** Calls the endpoint and returns the status it answers with. */
async function post(body: unknown, headers: Record<string, string> = {}) {
  const event = fakeEvent(
    { 'content-type': 'application/json', 'x-nf-client-connection-ip': '203.0.113.7', ...headers },
    '10.0.0.1',
    typeof body === 'string' ? body : JSON.stringify(body)
  )
  const { default: handler } = await import('../server/api/suggestions.post')
  try {
    await handler(event as never)
    return { status: event.status, data: undefined }
  } catch (error) {
    const e = error as { statusCode: number, data?: { errors: Record<string, string> } }
    return { status: e.statusCode, data: e.data }
  }
}

describe('POST /api/suggestions', () => {
  it('saves a checked suggestion with the reader\'s address', async () => {
    await expect(post({ ...REPORT, status: 'accepted' })).resolves.toEqual({ status: 204, data: undefined })
    expect(rpc).toHaveBeenCalledWith(expect.anything(), 'submit_suggestion', {
      p_suggestion: expect.objectContaining({ kind: 'error', message: 'The district is wrong.' }),
      p_sender: '203.0.113.7'
    })
    expect(rpc.mock.calls[0]![2]).not.toHaveProperty('p_suggestion.status')
  })

  it('answers with a message per field that needs a change', async () => {
    await expect(post({ kind: 'tag' })).resolves.toMatchObject({ status: 400, data: { errors: { stance: expect.any(String), source_url: expect.any(String) } } })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('refuses other sites, other formats, filled traps and oversized requests', async () => {
    expect((await post(REPORT, { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
    expect((await post(REPORT, { 'content-type': 'text/plain' })).status).toBe(415)
    expect((await post('{')).status).toBe(400)
    expect((await post('null')).status).toBe(400)
    expect((await post({ ...REPORT, [TRAP_FIELD]: 'x' })).status).toBe(400)
    expect((await post({ ...REPORT, message: 'a'.repeat(MAX_SUGGESTION_BYTES) })).status).toBe(413)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('answers 429 at a limit, and 503 without logging the text when saving fails', async () => {
    rpc.mockResolvedValueOnce({ status: 'limited' })
    expect((await post(REPORT)).status).toBe(429)
    rpc.mockRejectedValueOnce(Object.assign(new Error('failing row contains (The district is wrong.)'), { statusCode: 404 }))
    expect((await post(REPORT)).status).toBe(503)
    expect(JSON.stringify(logged.mock.calls)).not.toContain('district')
  })
})

describe('senderAddress', () => {
  const sender = (headers: Record<string, string>, remoteAddress?: string) => senderAddress(fakeEvent(headers, remoteAddress) as never)

  it('uses the host\'s header, then the connection, and never X-Forwarded-For', () => {
    expect(sender({ 'x-nf-client-connection-ip': '2001:db8::1' }, '10.0.0.1')).toBe('2001:db8::1')
    expect(sender({ 'x-forwarded-for': '198.51.100.1' }, '::ffff:203.0.113.7')).toBe('203.0.113.7')
    expect(sender({ 'x-nf-client-connection-ip': 'x' })).toBeNull()
  })
})
