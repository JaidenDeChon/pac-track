import { afterEach, describe, expect, it, vi } from 'vitest'
import { download, isNotFound } from '../../ingest/lib/fetch.ts'

const URL = 'https://example.test/data'

const answer = (status: number, headers: Record<string, string> = {}) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status, headers })))

const failure = () => download(URL, 1).then(() => null, (error: Error) => error.message)

afterEach(() => vi.unstubAllGlobals())

describe('download', () => {
  it('names a bot check that refused the request', async () => {
    answer(403, { 'server': 'cloudflare', 'cf-mitigated': 'challenge' })
    expect(await failure()).toBe(`GET ${URL}: HTTP 403 (server: cloudflare, cf-mitigated: challenge)`)
  })

  it('names the server that refused the request', async () => {
    answer(403, { server: 'AmazonS3' })
    expect(await failure()).toBe(`GET ${URL}: HTTP 403 (server: AmazonS3)`)
  })

  it('says so when the refusing server gives no name', async () => {
    answer(403)
    expect(await failure()).toBe(`GET ${URL}: HTTP 403 (server: not named)`)
  })

  it('still recognizes a missing file', async () => {
    answer(404, { server: 'cloudflare' })
    const message = await failure()
    expect(message).toBe(`GET ${URL}: HTTP 404`)
    expect(isNotFound(message)).toBe(true)
  })
})
