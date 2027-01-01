import { afterEach, expect, it, vi } from 'vitest'
import type { CoverageResult } from '../shared/types/coverage'
import * as coverage from '../server/utils/coverage'

afterEach(() => vi.unstubAllGlobals())

// server/api/coverage.get.ts uses Nitro's auto-imports.
it('reads the run log only for sources with no expected age, and joins the two', async () => {
  const fresh = { source: 'lda', max_data_age_days: 14, last_succeeded_at: '2026-12-29T07:26:04Z', data_as_of: '2026-12-28', run_stale: false, data_stale: false }
  const restRows = vi.fn(async (_event: unknown, table: string) => table === 'ingest_freshness' ? [fresh, { ...fresh, source: 'legislators' }] : [])
  const restPage = vi.fn(async () => [{ source: 'election-results', finished_at: '2026-12-29T07:25:21Z', data_as_of: '2026-12-04' }])
  const restCount = vi.fn(async (_event: unknown, _table: string, query: Record<string, string>) => query.sponsor_person_id ? 6756 : 20815)
  const setResponseHeader = vi.fn()
  for (const [name, value] of Object.entries({
    ...coverage, restRows, restPage, restCount, setResponseHeader, NIGHTLY_CACHE_CONTROL: 'nightly', defineEventHandler: (handler: unknown) => handler
  })) vi.stubGlobal(name, value)

  const handler = (await import('../server/api/coverage.get')).default as unknown as (event: unknown) => Promise<CoverageResult>
  const result = await handler({})

  expect(restPage).toHaveBeenCalledWith({}, 'ingest_runs', expect.objectContaining({ source: 'not.in.(lda,legislators)' }))
  expect(result.runs.map(r => r.job)).toEqual(['election-results', 'lda', 'legislators'])
  expect(result.bills).toEqual({ total: 20815, detailed: 6756 })
  expect(setResponseHeader).toHaveBeenCalledWith({}, 'Cache-Control', 'nightly')
})
