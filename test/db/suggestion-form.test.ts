import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { parseSuggestion, SUGGESTION_LIMITS } from '../../shared/utils/suggestions'
import type { Suggestion } from '../../shared/types/suggestion'
import { tidySuggestions } from '../../ingest/lib/suggestions.ts'
import { createTestDb } from './harness'

const SENDER_LIMIT = 3
const TOTAL_LIMIT = 5

let db: pg.Client
let drop: () => Promise<void>

/** Runs statements as a role, as Supabase's API does, and keeps what they change. */
async function as<T>(role: string, fn: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    await db.query(`set local role ${role}`)
    const out = await fn()
    await db.query('commit')
    return out
  } catch (error) {
    await db.query('rollback')
    throw error
  }
}
const submit = async (suggestion: object, sender: string | null = '203.0.113.7'): Promise<string> =>
  as('anon', async () => (await db.query('select public.submit_suggestion(p_suggestion => $1, p_sender => $2) as r', [suggestion, sender])).rows[0].r.status)
const saved = async () => (await db.query('select * from public.suggestions order by created_at, message')).rows

function parsed(input: object): Suggestion {
  const { value, errors } = parseSuggestion(input)
  if (errors) throw new Error(JSON.stringify(errors))
  return value
}
const report = (message: string) => parsed({ kind: 'error', message })
const POSITION = {
  kind: 'tag', holder_name: 'Example PAC', stance: 'supports', policy: 'H.R. 2 · Example Act',
  issue_slug: 'housing', source_url: 'https://example.org/scorecard'
}

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    insert into public.people (id, slug, full_name, last_name) values ('20000000-0000-4000-8000-000000000001', 'nora-field', 'Nora Field', 'Field');
    insert into public.committees (id, fec_id, slug, name, as_of, source_filing_id) values
      ('40000000-0000-4000-8000-000000000001', 'C00000001', 'example-pac', 'Example PAC', '2026-12-01', 'FEC-1'),
      ('40000000-0000-4000-8000-000000000002', 'C00000002', 'new-pac', 'New PAC', '2026-12-01', 'FEC-2');
    insert into public.donors (id, slug, kind, name, committee_id) values
      ('30000000-0000-4000-8000-000000000001', 'example-pac-donor', 'committee', 'Example PAC', '40000000-0000-4000-8000-000000000001'),
      ('30000000-0000-4000-8000-000000000002', 'example-union', 'organization', 'Example Union', null),
      ('30000000-0000-4000-8000-000000000003', 'pat-doe', 'individual', 'Pat Doe', null);
    insert into public.bills (id, jurisdiction, session, bill_type, number, slug, title, source_url, as_of) values
      ('50000000-0000-4000-8000-000000000001', 'us', '119', 'hr', 2, 'hr-2', 'Example Act', 'https://www.congress.gov', '2026-12-01');
    insert into auth.users (id) values ('90000000-0000-4000-8000-000000000001');
  `)
  await db.query('update public.suggestion_settings set sender_limit = $1, total_limit = $2', [SENDER_LIMIT, TOTAL_LIMIT])
})
afterAll(async () => {
  await drop?.()
})
beforeEach(async () => {
  await db.query('delete from public.suggestions; delete from public.suggestion_senders; update public.suggestion_settings set email_retention = null')
})

describe('submit_suggestion', () => {
  it('saves a report and returns nothing but whether it was saved', async () => {
    await expect(submit(parsed({ kind: 'wrong_person', message: 'Not the same person', page_url: '/officials/nora-field', contact_email: 'reader@example.org' }))).resolves.toBe('saved')
    expect(await saved()).toEqual([expect.objectContaining({
      kind: 'wrong_person', message: 'Not the same person', page_url: '/officials/nora-field', contact_email: 'reader@example.org',
      status: 'new', reviewed_at: null, reviewed_by: null, holder_name: null
    })])
  })

  it('links the records a reader picked', async () => {
    const bill = { jurisdiction: 'us', session: '119', slug: 'hr-2' }
    await submit(parsed({ ...POSITION, holder: { type: 'donor', slug: 'example-pac-donor' }, bill }), '203.0.113.1')
    await submit(parsed({ ...POSITION, holder_name: 'New PAC', holder: { type: 'donor', slug: 'new-pac' } }), '203.0.113.1')
    await submit(parsed({ ...POSITION, holder_name: 'Example Union', holder: { type: 'donor', slug: 'example-union' } }), '203.0.113.1')
    await submit(parsed({ ...POSITION, holder_name: 'Nora Field', holder: { type: 'person', slug: 'nora-field' } }), '203.0.113.2')
    await submit(parsed({ ...POSITION, holder_name: 'Pat Doe', holder: { type: 'donor', slug: 'pat-doe' }, issue_slug: null, issue_other: 'Tipping' }), '203.0.113.2')
    const rows = Object.fromEntries((await saved()).map(r => [r.holder_name, r]))
    const none = { holder_person_id: null, holder_committee_id: null, holder_donor_id: null }
    expect(rows['Example PAC']).toMatchObject({ ...none, holder_committee_id: '40000000-0000-4000-8000-000000000001', bill_id: '50000000-0000-4000-8000-000000000001', issue_slug: 'housing', stance: 'supports', message: null })
    expect(rows['New PAC']).toMatchObject({ ...none, holder_committee_id: '40000000-0000-4000-8000-000000000002', bill_id: null })
    expect(rows['Example Union']).toMatchObject({ ...none, holder_donor_id: '30000000-0000-4000-8000-000000000002' })
    expect(rows['Nora Field']).toMatchObject({ ...none, holder_person_id: '20000000-0000-4000-8000-000000000001' })
    // Individual donors are not offered as holders, so their slug links nothing.
    expect(rows['Pat Doe']).toMatchObject({ ...none, issue_slug: null, issue_other: 'Tipping' })
  })

  it('ignores review fields, and position fields on a report', async () => {
    await submit({ ...report('Wrong date'), status: 'accepted', reviewed_by: '90000000-0000-4000-8000-000000000001', id: '10000000-0000-4000-8000-000000000001', stance: 'supports' })
    expect(await saved()).toEqual([expect.objectContaining({ status: 'new', reviewed_by: null, stance: null })])
    expect((await saved())[0].id).not.toBe('10000000-0000-4000-8000-000000000001')
  })

  it('takes the longest text the form allows', async () => {
    const fill = (field: keyof typeof SUGGESTION_LIMITS, start = '', end = '') => start + 'a'.repeat(SUGGESTION_LIMITS[field] - start.length - end.length) + end
    await expect(submit(parsed({
      ...POSITION, holder_name: fill('holder_name'), policy: fill('policy'), issue_other: fill('issue_other'), message: fill('message'),
      source_url: fill('source_url', 'https://example.org/'), page_url: fill('page_url', '/'), contact_email: fill('contact_email', '', '@example.org')
    }))).resolves.toBe('saved')
  })

  it('checks what it is sent, for callers that skip the site', async () => {
    const bad = [
      { ...report('x'), kind: 'accepted' }, { ...report('x'), message: null }, { ...report('x'), page_url: '//example.org' },
      { ...report('x'), page_url: '/\\example.org' }, { ...report('x'), source_url: 'javascript:alert(1)' }, { ...report('x'), contact_email: 'x' },
      { ...POSITION, source_url: null }, { ...POSITION, holder_name: ' ' }, { ...POSITION, stance: null }, { ...POSITION, issue_slug: 'no-such-issue' }, {}
    ]
    for (const s of bad) await expect(submit(s), JSON.stringify(s)).rejects.toThrow()
    expect(await saved()).toEqual([])
    expect((await db.query('select * from public.suggestion_senders')).rows).toEqual([])
  })

  it('saves the same suggestion once per window', async () => {
    await submit(report('Same'))
    await expect(submit(report('Same'))).resolves.toBe('saved')
    expect(await saved()).toHaveLength(1)
  })
})

describe('limits', () => {
  it('stops one sender, then everyone, until the window ends', async () => {
    for (let i = 0; i < SENDER_LIMIT; i++) await expect(submit(report(`a${i}`), '2001:db8:0:1::1')).resolves.toBe('saved')
    // The same network counts as one sender.
    await expect(submit(report('b'), '2001:db8:0:1:ffff::2')).resolves.toBe('limited')
    for (let i = SENDER_LIMIT; i < TOTAL_LIMIT; i++) await expect(submit(report(`c${i}`), null)).resolves.toBe('saved')
    await expect(submit(report('d'), '198.51.100.1')).resolves.toBe('limited')
    expect(await saved()).toHaveLength(TOTAL_LIMIT)

    const salt = (await db.query('select salt from public.suggestion_window')).rows[0].salt
    await db.query(`update public.suggestion_window set started_at = now() - (select rate_window from public.suggestion_settings)`)
    await expect(submit(report('e'), '2001:db8:0:1::1')).resolves.toBe('saved')
    expect((await db.query('select salt from public.suggestion_window')).rows[0].salt).not.toBe(salt)
    expect((await db.query('select saved from public.suggestion_senders')).rows).toEqual([{ saved: 1 }])
  })

  it('stores no address', async () => {
    await submit(report('x'), '203.0.113.7')
    const { rows } = await db.query(`select encode(code, 'escape') as code from public.suggestion_senders`)
    expect(rows).toHaveLength(1)
    expect(rows[0].code).not.toContain('203.0.113')
    const { rows: columns } = await db.query(`select column_name from information_schema.columns where table_schema = 'public' and table_name = 'suggestions'`)
    expect(columns.map(c => c.column_name)).not.toContain('sender')
  })
})

describe('access', () => {
  it('lets readers send but never read, change or add rows directly', async () => {
    await submit(report('Private'))
    for (const role of ['anon', 'authenticated']) {
      for (const sql of [
        'select * from public.suggestion_settings', 'select * from public.suggestion_window', 'select * from public.suggestion_senders',
        'update public.suggestion_settings set total_limit = 100000', 'select public.tidy_suggestions()'
      ]) {
        await expect(as(role, () => db.query(sql)), `${role}: ${sql}`).rejects.toThrow(/permission denied/)
      }
    }
    for (const sql of ['select id from public.suggestions', `insert into public.suggestions (kind, message) values ('error', 'x')`, `update public.suggestions set status = 'accepted'`, 'delete from public.suggestions']) {
      await expect(as('anon', () => db.query(sql)), sql).rejects.toThrow(/permission denied/)
    }
    // Signed in without being an admin: the row rules hide every row and refuse new ones.
    expect((await as('authenticated', () => db.query('select id from public.suggestions'))).rows).toEqual([])
    await expect(as('authenticated', () => db.query(`insert into public.suggestions (kind, message) values ('error', 'x')`))).rejects.toThrow(/row-level security/)
  })
})

describe('contact emails', () => {
  const emails = async () => (await saved()).map(r => r.contact_email)

  it('are kept until a retention period is set, then deleted that long after review', async () => {
    await submit(parsed({ kind: 'error', message: 'a reviewed', contact_email: 'a@example.org' }))
    await submit(parsed({ kind: 'error', message: 'b not reviewed', contact_email: 'b@example.org' }))
    await db.query(`update public.suggestions set status = 'accepted', reviewed_at = now() - interval '2 days' where message = 'a reviewed'`)
    await tidySuggestions(db)
    expect((await emails()).sort()).toEqual(['a@example.org', 'b@example.org'])
    await db.query(`update public.suggestion_settings set email_retention = '3 days'`)
    await tidySuggestions(db)
    expect((await emails()).sort()).toEqual(['a@example.org', 'b@example.org'])
    await db.query(`update public.suggestion_settings set email_retention = '1 day'`)
    await tidySuggestions(db)
    expect((await emails()).filter(Boolean)).toEqual(['b@example.org'])
    expect(await saved()).toHaveLength(2)
  })
})
