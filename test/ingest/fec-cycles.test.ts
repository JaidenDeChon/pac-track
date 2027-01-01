import { zipSync, strToU8 } from 'fflate'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { prepare as prepareCandidates } from '../../ingest/jobs/fec-candidates.ts'
import { prepare as prepareCommittees } from '../../ingest/jobs/fec-committees.ts'
import { prepare as prepareOutside } from '../../ingest/jobs/fec-outside-spending.ts'
import { prepare as prepareSummaries } from '../../ingest/jobs/fec-summaries.ts'
import type { Db } from '../../ingest/lib/db.ts'
import { bulkUrl } from '../../ingest/lib/fec.ts'
import { cycles, missingFile, readCycles } from '../../ingest/lib/fec-cycles.ts'
import { recordedSkips, recordedWarnings } from '../../ingest/lib/report.ts'
import { CURRENT_CYCLE } from '../../shared/utils/period.ts'
import { IE_CSV } from './fec-outside-spending.fixtures'
import { CCL, CM } from './fixtures'

const NEXT = CURRENT_CYCLE + 2
const YEAR_TURNED = new Date(Date.UTC(CURRENT_CYCLE + 1, 0, 1))

/** A database where this job has stored rows for `loaded` cycles. */
const dbWith = (...loaded: number[]) => ({
  query: async (_sql: string, [cycle]: number[]) => ({ rows: loaded.includes(cycle!) ? [{}] : [] })
}) as unknown as Db

const failWith = (status: number, file = 'cn') => async (cycle: number) => {
  if (cycle === NEXT) throw new Error(`GET ${bulkUrl(cycle, file)}: HTTP ${status}`)
  return cycle
}
const read = (db: Db, reader: (cycle: number) => Promise<number>, wanted = [CURRENT_CYCLE, NEXT]) =>
  readCycles(db, { source: 'job', stored: 'select', read: reader }, wanted)

/** Warnings recorded while `fn` ran. */
async function warningsFrom(fn: () => Promise<unknown>) {
  const before = recordedWarnings().length
  await fn()
  return recordedWarnings().slice(before)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('cycles', () => {
  it('is the cycle the site shows while it runs', () => {
    expect(cycles('', new Date(Date.UTC(CURRENT_CYCLE, 11, 31)))).toEqual([CURRENT_CYCLE])
  })

  it('keeps the site\'s cycle when the next one begins', () => {
    expect(cycles('', YEAR_TURNED)).toEqual([CURRENT_CYCLE, NEXT])
  })
})

describe('a file missing from a new cycle', () => {
  it('leaves that cycle for later, with a warning that names it, and loads the other', async () => {
    const skips = recordedSkips().length
    let out: number[] = []
    const warnings = await warningsFrom(async () => {
      out = await read(dbWith(CURRENT_CYCLE), failWith(404))
    })
    expect(out).toEqual([CURRENT_CYCLE])
    expect(warnings).toEqual([{ source: 'job', message: `${NEXT} not loaded: the FEC has not published cn${String(NEXT).slice(2)}.zip yet` }])
    expect(recordedSkips().length).toBe(skips)
  })

  it('loads both cycles on the day the files appear', async () => {
    expect(await warningsFrom(async () => {
      expect(await read(dbWith(CURRENT_CYCLE), async cycle => cycle)).toEqual([CURRENT_CYCLE, NEXT])
    })).toEqual([])
  })

  it('fails once the job has loaded that cycle', async () => {
    await expect(read(dbWith(CURRENT_CYCLE, NEXT), failWith(404))).rejects.toThrow('HTTP 404')
  })

  it('fails when no other cycle is loaded', async () => {
    await expect(read(dbWith(), failWith(404), [NEXT])).rejects.toThrow('HTTP 404')
  })

  it('fails for the cycle the site shows, even on an empty database', async () => {
    await expect(read(dbWith(), async (cycle) => {
      if (cycle === CURRENT_CYCLE) throw new Error(`GET ${bulkUrl(cycle, 'cn')}: HTTP 404`)
      return cycle
    })).rejects.toThrow('HTTP 404')
  })

  it.each([403, 500, 503])('fails on HTTP %i', async (status) => {
    await expect(read(dbWith(), failWith(status))).rejects.toThrow(`HTTP ${status}`)
  })

  it('fails on a download cut off partway, and on a 404 from another address', async () => {
    const throwing = (message: string) => read(dbWith(), async (cycle) => {
      if (cycle === NEXT) throw new TypeError(message)
      return cycle
    })
    await expect(throwing('terminated')).rejects.toThrow('terminated')
    await expect(throwing('GET https://api.open.fec.gov/v1/schedules/schedule_e/: HTTP 404')).rejects.toThrow('HTTP 404')
  })

  it('names the file, for a download and for a HEAD request', () => {
    expect(missingFile(new Error(`HEAD ${bulkUrl(NEXT, 'indiv')}: HTTP 404`), NEXT)).toBe(`indiv${String(NEXT).slice(2)}.zip`)
    expect(missingFile(new Error(`GET ${bulkUrl(NEXT, 'indiv')}: HTTP 404`), CURRENT_CYCLE)).toBeNull()
  })
})

describe('the jobs at the turn of the year', () => {
  /** The FEC server on January 1: every file of the site's cycle, and of the next one only the empty summaries. */
  function fecServer(published: (url: string) => boolean) {
    const text: Record<string, string> = { cm: CM, ccl: CCL }
    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      const url = String(input)
      if (url.includes(`/${NEXT}/`) && !published(url)) return new Response('', { status: 404 })
      if (url.endsWith('.csv')) return new Response(url.includes(`/${NEXT}/`) ? IE_CSV.split('\n')[0] : IE_CSV)
      const name = /\/([a-z]+)\d\d\.zip$/.exec(url)![1]!
      return new Response(zipSync({ [`${name}.txt`]: strToU8(url.includes(`/${NEXT}/`) ? '' : text[name] ?? '') }))
    })
    vi.stubEnv('FEC_CYCLES', '')
    vi.stubEnv('API_DATA_GOV_KEY', '')
    vi.useFakeTimers({ now: YEAR_TURNED, toFake: ['Date'] })
  }
  const summaries = (url: string) => /\/web(all|k)\d\d\.zip$/.test(url)

  it('load the site\'s cycle and say the next one is not out', async () => {
    fecServer(summaries)
    const warnings = await warningsFrom(async () => {
      expect((await prepareCandidates(dbWith())).files.map(f => f.cycle)).toEqual([CURRENT_CYCLE])
      expect(await prepareCommittees(dbWith())).toHaveLength(1)
      expect((await prepareOutside(dbWith())).map(p => p.cycle)).toEqual([CURRENT_CYCLE])
      expect((await prepareSummaries(dbWith())).map(p => p.cycle)).toEqual([CURRENT_CYCLE, NEXT])
    })
    expect(warnings.map(w => w.source)).toEqual(['fec-candidates', 'fec-committees', 'fec-outside-spending'])
  })

  it('load both once the next cycle\'s files are out, empty ones included', async () => {
    fecServer(() => true)
    expect(await warningsFrom(async () => {
      expect((await prepareCandidates(dbWith())).files.map(f => f.cycle)).toEqual([CURRENT_CYCLE, NEXT])
      expect(await prepareCommittees(dbWith())).toHaveLength(2)
      expect((await prepareOutside(dbWith())).map(p => p.cycle)).toEqual([CURRENT_CYCLE, NEXT])
    })).toEqual([])
  })
})
