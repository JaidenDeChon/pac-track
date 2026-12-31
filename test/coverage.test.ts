import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COVERAGE_SOURCES, FRESHNESS, dataAgeLabel } from '../app/utils/coverage'

const MIGRATIONS = ['20261219040000_ingest_freshness.sql', '20261229190000_committee_funding.sql']

/** Rows of the inserts into public.ingest_expectations: (source, run hours, data days). */
function expectations() {
  return MIGRATIONS
    .map(file => readFileSync(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'))
    .flatMap(sql => sql.split('insert into public.ingest_expectations').slice(1))
    .flatMap(rest => [...rest.split('\');')[0]!.matchAll(/\('([a-z-]+)',\s*(\d+),\s*(\d+|null),/g)])
    .map(m => ({
      source: m[1],
      maxRunAgeHours: Number(m[2]),
      maxDataAgeDays: m[3] === 'null' ? null : Number(m[3])
    }))
}

describe('coverage content', () => {
  it('mirrors public.ingest_expectations', () => {
    const rows = expectations()
    expect(rows.length).toBeGreaterThan(0)
    expect([...FRESHNESS].sort((a, b) => a.source.localeCompare(b.source)))
      .toEqual(rows.sort((a, b) => a.source!.localeCompare(b.source!)))
  })

  it('lists every ingest source exactly once', () => {
    const jobs = COVERAGE_SOURCES.flatMap(s => s.jobs)
    expect(new Set(jobs).size).toBe(jobs.length)
    expect([...jobs].sort()).toEqual(FRESHNESS.map(f => f.source).sort())
  })

  it('labels data age by the longest allowed across a source\'s jobs', () => {
    const fec = COVERAGE_SOURCES.find(s => s.jobs.includes('fec-candidates'))!
    expect(dataAgeLabel(fec)).toBe('Up to 10 days')
    const az = COVERAGE_SOURCES.find(s => s.jobs.includes('az-contributions'))!
    expect(dataAgeLabel(az)).toBe('Last load date')
  })
})
