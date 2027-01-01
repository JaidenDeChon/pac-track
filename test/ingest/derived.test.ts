import { readdirSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { DERIVED, derivedToRefresh, refreshDerived, type Derived } from '../../ingest/lib/derived.ts'
import type { Db } from '../../ingest/lib/db.ts'
import { CURRENT_CYCLE } from '../../shared/utils/period'

const JOBS = readdirSync(new URL('../../ingest/jobs/', import.meta.url)).filter(f => f.endsWith('.ts')).map(f => f.replace(/\.ts$/, ''))
const SAMPLE: Derived = { name: 'sample', refresh: 'select 1', sources: ['fec-contributions'] }

describe('derived tables', () => {
  it('names only real jobs as sources', () => {
    for (const d of DERIVED) expect(JOBS).toEqual(expect.arrayContaining([...d.sources]))
  })

  it('rebuilds each directory after the jobs that feed it, and not after others', () => {
    expect(derivedToRefresh(['fec-committees']).map(d => d.name)).toEqual(['donor-directory'])
    expect(derivedToRefresh(['fec-contributions']).map(d => d.name)).toEqual(['donor-directory', 'officials-directory'])
    expect(derivedToRefresh(['congress-votes']).map(d => d.name)).toEqual(['officials-directory'])
    expect(derivedToRefresh(['congress-bills', 'lda'])).toEqual([])
    expect(derivedToRefresh([])).toEqual([])
  })

  it('rebuilds the officials directory for the cycle the site shows', () => {
    expect(DERIVED.find(d => d.name === 'officials-directory')!.refresh).toContain(`p_current_cycle => ${CURRENT_CYCLE}::`)
  })

  it('reports a failed rebuild like a failed job', async () => {
    const failing = { query: vi.fn().mockRejectedValue(new Error('lock timeout')) } as unknown as Db
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const outcomes = await refreshDerived(failing, ['fec-contributions'], [SAMPLE])
    expect(outcomes).toMatchObject([{ name: 'sample', status: 'failed' }])
  })

  it('runs the rebuild SQL when a source job succeeded', async () => {
    const db = { query: vi.fn().mockResolvedValue({ rows: [] }) } as unknown as Db
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const outcomes = await refreshDerived(db, ['fec-contributions'], [SAMPLE])
    expect(db.query).toHaveBeenCalledWith('select 1')
    expect(outcomes).toMatchObject([{ name: 'sample', status: 'succeeded' }])
    expect(await refreshDerived(db, ['lda'], [SAMPLE])).toEqual([])
  })
})
