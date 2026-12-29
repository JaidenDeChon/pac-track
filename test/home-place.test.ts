import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LatestOfficial, LatestResult, ZipSeat } from '../shared/types/latest'
import {
  DEFAULT_SHAPE, HOME_BOOT_SCRIPT, HOME_PLACE_KEY, homeView, memberOffice, needsRecheck, parseHomePlace, shareLabel,
  type HomePlace
} from '../app/utils/homePlace'

const seat = (state: string, district: string, land_share = 1, congress = 119): ZipSeat => ({ congress, state, district, land_share })

const place = (over: Partial<HomePlace> = {}): HomePlace => ({
  zip: '85016',
  picked: null,
  seats: [seat('az', '03', 0.261), seat('az', '01', 0.739)],
  seats_as_of: '2024-10-24',
  seats_source_url: 'https://www2.census.gov/file.txt',
  checked_on: '2026-12-29',
  shape: DEFAULT_SHAPE,
  ...over
})

const none = { rows: [], as_of: '2026-12-20' }
const official = (slug: string, chamber: 'lower' | 'upper', state: string, district: string | null = null): LatestOfficial => ({
  slug, name: slug, photo_path: null, party: 'IND', chamber, state, district, start_date: '2025-01-03', votes: none, contributions: none, outside: none
})
const senators = (state: string) => [official(`${state}-one`, 'upper', state), official(`${state}-two`, 'upper', state)]
const latest = (officials: LatestOfficial[], districts: [string, string][]): LatestResult =>
  ({ officials, districts: districts.map(([state, district]) => ({ state, district })) })
const keys = (view: ReturnType<typeof homeView>) => view.cards.map(c => c.key)

describe('parseHomePlace', () => {
  it('reads back what was saved', () => {
    const saved = place({ picked: 'az-01', shape: { cards: 4, picker: true } })
    expect(parseHomePlace(JSON.stringify(saved))).toEqual(saved)
  })

  it('answers null for nothing, broken text or a malformed place', () => {
    for (const raw of [null, '', '{oops', '42', '{}', JSON.stringify(place({ zip: '8501' })), JSON.stringify(place({ seats: [] })), JSON.stringify({ ...place(), seats: [{ state: 'az' }] })]) {
      expect(parseHomePlace(raw)).toBeNull()
    }
  })

  it('drops a source link that is not https', () => {
    expect(parseHomePlace(JSON.stringify(place({ seats_source_url: 'javascript:alert(1)' })))?.seats_source_url).toBeNull()
  })
})

describe('needsRecheck', () => {
  it('waits a month', () => {
    expect(needsRecheck(place({ checked_on: '2026-06-01' }), new Date('2026-06-30T12:00:00Z'))).toBe(false)
    expect(needsRecheck(place({ checked_on: '2026-06-01' }), new Date('2026-07-02T12:00:00Z'))).toBe(true)
  })

  it('does not wait when a new Congress has started', () => {
    expect(needsRecheck(place(), new Date('2027-01-02T12:00:00Z'))).toBe(false)
    expect(needsRecheck(place(), new Date('2027-01-03T12:00:00Z'))).toBe(true)
  })

  it('looks again the next day while the new Congress has no map', () => {
    const waiting = place({ checked_on: '2027-01-03' })
    expect(needsRecheck(waiting, new Date('2027-01-03T18:00:00Z'))).toBe(false)
    expect(needsRecheck(waiting, new Date('2027-01-04T12:00:00Z'))).toBe(true)
    const mapped = place({ checked_on: '2027-01-03', seats: [seat('az', '03', 1, 120)] })
    expect(needsRecheck(mapped, new Date('2027-01-04T12:00:00Z'))).toBe(false)
  })
})

describe('homeView', () => {
  const two = latest([...senators('az'), official('rep-1', 'lower', 'az', '01'), official('rep-3', 'lower', 'az', '03')], [['az', '01'], ['az', '03']])

  it('shows two senators and the representative, with nothing to pick, for a ZIP code in one district', () => {
    const view = homeView(place({ seats: [seat('az', '07')] }), latest([...senators('az'), official('rep-7', 'lower', 'az', '07')], [['az', '07']]))
    expect(keys(view)).toEqual(['az-one', 'az-two', 'rep-7'])
    expect(view.options).toEqual([])
    expect(view.cards.at(-1)).toMatchObject({ possible: 1, office: 'U.S. Representative, AZ-07' })
  })

  it('shows every possible representative until the reader picks, most land first, and says how many there are', () => {
    const view = homeView(place(), two)
    expect(view.picked).toBeNull()
    expect(view.options.map(o => [o.key, o.land_share])).toEqual([['az-01', 0.739], ['az-03', 0.261]])
    expect(keys(view)).toEqual(['az-one', 'az-two', 'rep-1', 'rep-3'])
    expect(view.cards.slice(2).every(c => c.kind === 'official' && c.possible === 2)).toBe(true)
  })

  it('shows one representative once picked, and forgets a pick that is no longer an option', () => {
    expect(keys(homeView(place({ picked: 'az-03' }), two))).toEqual(['az-one', 'az-two', 'rep-3'])
    expect(homeView(place({ picked: 'az-09' }), two).picked).toBeNull()
  })

  it('shows both states\' senators for a ZIP code across a state line, then only the picked state\'s', () => {
    const across = place({ seats: [seat('va', '06', 0.99), seat('wv', '02', 0.01)] })
    const data = latest([...senators('va'), ...senators('wv'), official('va-rep', 'lower', 'va', '06'), official('wv-rep', 'lower', 'wv', '02')], [['va', '06'], ['wv', '02']])
    expect(keys(homeView(across, data))).toEqual(['va-one', 'va-two', 'wv-one', 'wv-two', 'va-rep', 'wv-rep'])
    expect(keys(homeView({ ...across, picked: 'wv-02' }, data))).toEqual(['wv-one', 'wv-two', 'wv-rep'])
  })

  it('says a place has no senators instead of showing empty Senate seats', () => {
    const dc = homeView(place({ seats: [seat('dc', 'at-large')] }), latest([official('dc-rep', 'lower', 'dc', 'at-large')], [['dc', 'at-large']]))
    expect(dc.cards).toMatchObject([{ key: 'dc-rep', office: 'Delegate, District of Columbia' }])
    expect(dc.notes[0]).toMatch(/^District of Columbia has no senators\. Its delegate can vote in House committees/)
    const pr = homeView(place({ seats: [seat('pr', 'at-large')] }), latest([], [['pr', 'at-large']]))
    expect(pr.notes[0]).toMatch(/Resident Commissioner/)
  })

  it('shows a seat with no one on file, in either chamber', () => {
    const view = homeView(place({ seats: [seat('co', '04')] }), latest([official('co-one', 'upper', 'co')], [['co', '04']]))
    expect(view.cards.map(c => c.kind)).toEqual(['official', 'empty', 'empty'])
    expect(view.cards.at(-1)).toMatchObject({ seat: { office: 'U.S. Representative, CO-04', reason: expect.stringMatching(/may be vacant/) } })
  })

  it('says a state drew new districts when the ZIP code is not on the new map yet', () => {
    const view = homeView(place({ seats: [seat('ca', '12')] }), latest(senators('ca'), []))
    expect(view.cards.at(-1)).toMatchObject({ kind: 'empty', seat: { reason: expect.stringMatching(/^California drew new House districts/) } })
  })
})

describe('labels', () => {
  it('names each kind of member', () => {
    expect(memberOffice({ chamber: 'upper', state: 'az', district: null })).toBe('U.S. Senator, Arizona')
    expect(memberOffice({ chamber: 'lower', state: 'wy', district: 'at-large' })).toBe('U.S. Representative, Wyoming')
    expect(memberOffice({ chamber: 'lower', state: 'pr', district: 'at-large' })).toBe('Resident Commissioner, Puerto Rico')
  })

  it('never rounds a sliver of land to zero', () => {
    expect(shareLabel(0.739)).toBe('74% of its land')
    expect(shareLabel(0.0024)).toBe('Under 1% of its land')
    expect(shareLabel(null)).toBe('Share unavailable')
  })
})

describe('HOME_BOOT_SCRIPT', () => {
  function boot(saved: string | null, search = '') {
    const root = { dataset: {} as Record<string, unknown> }
    new Function('document', 'localStorage', 'location', HOME_BOOT_SCRIPT)(
      { documentElement: root }, { getItem: (key: string) => key === HOME_PLACE_KEY ? saved : null }, { search })
    return root.dataset
  }

  it('marks the officials view and its shape for a saved place', () => {
    expect(boot(JSON.stringify(place({ shape: { cards: 4, picker: true } })))).toEqual({ home: 'officials', homeCards: 4, homePicker: true })
  })

  it('holds the usual space for a place saved without a shape', () => {
    expect(boot(JSON.stringify({ zip: '85016' }))).toEqual({ home: 'officials', homeCards: 3, homePicker: false })
  })

  it('marks nothing on a first visit or with broken storage, and leaves a search as a search', () => {
    expect(boot(null)).toEqual({})
    expect(boot('{oops')).toEqual({})
    expect(boot(JSON.stringify(place()), '?q=nar')).toEqual({ home: 'results' })
  })
})

describe('useHomePlace', () => {
  const store = new Map<string, string>()
  const fetchMock = vi.fn(async (_url: string) => ({
    zips: { 85016: [seat('az', '01', 0.739), seat('az', '03', 0.261)] }, as_of: '2024-10-24', source_url: 'https://www2.census.gov/file.txt'
  }))

  beforeEach(() => {
    store.clear()
    fetchMock.mockClear()
    vi.stubGlobal('useState', (_key: string, init: () => unknown) => ({ value: init() }))
    vi.stubGlobal('readonly', (x: unknown) => x)
    vi.stubGlobal('$fetch', fetchMock)
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k)
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sends only the first three digits, and keeps the ZIP code in the browser', async () => {
    const { useHomePlace } = await import('../app/composables/useHomePlace')
    const { save, place: saved } = useHomePlace()
    expect(await save('85016')).toBe('saved')
    expect(fetchMock.mock.calls).toEqual([['/api/zips/850']])
    expect(saved.value).toMatchObject({ zip: '85016', picked: null })
    expect(parseHomePlace(store.get(HOME_PLACE_KEY))).toEqual(saved.value)
  })

  it('saves nothing for an unknown ZIP code or a failed request', async () => {
    const { useHomePlace } = await import('../app/composables/useHomePlace')
    const { save } = useHomePlace()
    expect(await save('85099')).toBe('unknown')
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    expect(await save('85016')).toBe('failed')
    expect(store.size).toBe(0)
  })

  it('removes the saved place', async () => {
    const { useHomePlace } = await import('../app/composables/useHomePlace')
    const { save, clear, pick, place: saved } = useHomePlace()
    await save('85016')
    pick('az-03')
    expect(parseHomePlace(store.get(HOME_PLACE_KEY))?.picked).toBe('az-03')
    clear()
    expect(saved.value).toBeNull()
    expect(store.size).toBe(0)
  })
})
