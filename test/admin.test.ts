import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECISION_QUEUES, REVIEW_MOVES, filterParam, matchView, movesFrom, newestFirst, offsetParam, undoMove, MAX_ADMIN_OFFSET } from '../shared/utils/admin'
import { ADMIN_TABS, decisionLabel, isSitePath, signedWeight, statusLabel, tabCount, webUrl } from '../app/utils/admin'
import { FOOTER_LINKS, NAV_ITEMS } from '../app/utils/nav'

describe('review moves', () => {
  it('can each be taken back, except approving, which is undone by retiring', () => {
    for (const queue of DECISION_QUEUES) {
      for (const [from, moves] of Object.entries(REVIEW_MOVES[queue])) {
        for (const m of moves) expect(movesFrom(queue, m.to).length, `${queue} ${from} to ${m.to}`).toBeGreaterThan(0)
      }
    }
    expect(undoMove('suggestions', 'new', 'accepted')?.to).toBe('new')
    expect(undoMove('matches', 'active', 'reverted')?.to).toBe('active')
    expect(undoMove('tag', 'pending', 'approved')).toBeNull()
  })
})

describe('admin list choices from the URL', () => {
  it('keeps plain words and drops anything else', () => {
    expect(filterParam('bad_merge')).toBe('bad_merge')
    expect(filterParam(['housing', 'x'])).toBe('housing')
    for (const v of ['', 'a b', '\'; drop', undefined, 'A']) expect(filterParam(v)).toBeNull()
    expect([offsetParam('25'), offsetParam('-1'), offsetParam('x'), offsetParam('99999999')]).toEqual([25, 0, 0, MAX_ADMIN_OFFSET])
    expect([matchView('reported'), matchView('nope')]).toEqual(['reported', 'proposed'])
    expect([newestFirst('new', false), newestFirst('old', true), newestFirst(undefined, true)]).toEqual([true, false, true])
  })
})

describe('admin labels', () => {
  it('links only to web addresses', () => {
    expect(webUrl('https://example.org/a b')).toBe('https://example.org/a%20b')
    for (const v of ['javascript:alert(1)', 'data:text/html,x', '/officials', '', null]) expect(webUrl(v)).toBeNull()
    expect(['/officials/x', '//example.org', '/\\example.org', 'https://example.org'].map(isSitePath)).toEqual([true, false, false, false])
  })

  it('says what a decision did in its queue', () => {
    expect(decisionLabel({ queue: 'matches', to: 'rejected' })).toBe('Kept apart')
    expect(decisionLabel({ queue: 'positions', to: 'rejected' })).toBe('Rejected')
    expect(decisionLabel({ queue: 'records', to: 'open' })).toBe('Put back in the queue')
    expect([statusLabel('wrong'), statusLabel('source_changed'), signedWeight(-0.1), signedWeight(0.55)]).toEqual(['Different person', 'Source changed', '−0.10', '+0.55'])
  })

  it('counts reports with the donor matches they are about', () => {
    const none = { waiting: 0, oldest: null }
    const overview = { suggestions: { waiting: 2, oldest: null }, records: none, matches: { waiting: 3, oldest: null }, reports: { waiting: 1, oldest: null }, positions: none }
    expect(ADMIN_TABS.map(t => tabCount(overview, t.key))).toEqual([0, 2, 0, 4, 0, 0])
  })

  it('stays out of the reader\'s navigation', () => {
    expect([...NAV_ITEMS, ...FOOTER_LINKS].filter(l => l.to.startsWith('/admin'))).toEqual([])
  })
})

describe('admin server checks', () => {
  const headers: Record<string, string> = {}
  const fetchMock = vi.fn()
  beforeEach(() => {
    for (const k of Object.keys(headers)) headers[k] = ''
    vi.stubGlobal('createError', (e: { statusCode: number, statusMessage: string }) => Object.assign(new Error(e.statusMessage), e))
    vi.stubGlobal('getHeader', (_: unknown, name: string) => headers[name] || undefined)
    vi.stubGlobal('getRequestHost', () => 'pac-track.com')
    vi.stubGlobal('$fetch', fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('refuses a change sent from another site', async () => {
    const { requireSameOrigin } = await import('../server/utils/adminSession')
    const run = (method: string, h: Record<string, string>) => () => {
      Object.assign(headers, { 'sec-fetch-site': '', 'origin': '' }, h)
      requireSameOrigin({ method } as never)
    }
    expect(run('POST', { 'sec-fetch-site': 'same-origin' })).not.toThrow()
    expect(run('POST', { origin: 'https://pac-track.com' })).not.toThrow()
    expect(run('GET', { 'sec-fetch-site': 'cross-site' })).not.toThrow()
    for (const h of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site', 'origin': 'https://pac-track.com' }, { origin: 'https://example.org' }, { origin: 'null' }, {}]) {
      expect(run('POST', h as Record<string, string>), JSON.stringify(h)).toThrow('Cross-site')
    }
  })

  it('never reaches the database for a request that did not pass the admin check', async () => {
    const { adminRpc } = await import('../server/utils/adminSession')
    await expect(adminRpc({ context: {} } as never, 'admin_overview')).rejects.toMatchObject({ statusCode: 401 })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
