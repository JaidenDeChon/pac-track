import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { REVIEW_MOVES } from '../../shared/utils/admin'
import { createTestDb } from './harness'

// Made-up people, donors and messages.
const ADMIN = '00000000-0000-4000-8000-000000000001'
const REVIEWER = '00000000-0000-4000-8000-000000000002'
const USER = '00000000-0000-4000-8000-000000000003'
const uuid = (prefix: string, n: number) => `${prefix}000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const PERSON = uuid('30', 1)
const PAC = uuid('40', 1)
const BILL = uuid('50', 1)
const DONOR = (n: number) => uuid('70', n)
const SUGGESTION = (n: number) => uuid('80', n)
const TAG = uuid('60', 1)
const TAG_NO_COPY = uuid('60', 2)
const SUMMARY = uuid('61', 1)
const SUMMARY_NO_COPY = uuid('61', 2)
const DOUBT = 'fec_candidate|H0CA36011|party_differs'

const READS = ['admin_overview', 'admin_suggestions', 'admin_link_doubts', 'admin_donor_matches', 'admin_positions', 'admin_activity']

let db: pg.Client
let drop: () => Promise<void>

type Role = 'anon' | 'authenticated'

async function as<T>(role: Role, sub: string | null, fn: () => Promise<T>, commit = false): Promise<T> {
  await db.query('begin')
  try {
    await db.query(`set local role ${role}`)
    if (sub) await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [sub])
    const out = await fn()
    await db.query(commit ? 'commit' : 'rollback')
    return out
  } catch (error) {
    await db.query('rollback')
    throw error
  }
}
const q = (sql: string, params: unknown[] = []) => db.query(sql, params)
const call = async (fn: string, args = '') => (await q(`select public.${fn}(${args}) as r`)).rows[0].r
const read = (fn: string, args = '', sub = ADMIN) => as('authenticated', sub, () => call(fn, args))
const decide = (queue: string, id: string, from: string, to: string, note: string | null = null, sub = ADMIN) =>
  as('authenticated', sub, async () => (await q(`select public.admin_decide($1, $2, $3, $4, $5) as r`, [queue, id, from, to, note])).rows[0].r, true)
const matchId = async (a: number, b: number) => String((await q(
  `select id from public.donor_matches where donor_a = $1 and donor_b = $2`, [DONOR(a), DONOR(b)])).rows[0].id)

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await q(`insert into auth.users (id) values ($1), ($2), ($3)`, [ADMIN, REVIEWER, USER])
  await q(`insert into public.admins (user_id, display_name, role) values ($1, 'Maintainer', 'maintainer'), ($2, 'Second Reviewer', 'reviewer')`, [ADMIN, REVIEWER])
  await q(`
    insert into public.people (id, slug, full_name, last_name) values ('${PERSON}', 'nora-field', 'Nora Field', 'Field');
    insert into public.person_ids (scheme, value, person_id) values
      ('fec_candidate', 'H2CA36001', '${PERSON}'), ('fec_candidate', 'H0CA36011', '${PERSON}');
    insert into public.terms (person_id, jurisdiction, chamber, state, district, party, start_date, end_date) values
      ('${PERSON}', 'us', 'lower', 'ca', '36', 'DEM', '2023-01-03', '2027-01-03');
    insert into public.link_doubts (scheme, value, person_id, reason, note, source, as_of) values
      ('fec_candidate', 'H0CA36011', '${PERSON}', 'party_differs', 'The filing lists another party.', 'fec-candidates', '2026-12-17');
    insert into public.committees (id, fec_id, slug, name, committee_type, as_of, source_filing_id) values
      ('${PAC}', 'C00000001', 'example-pac', 'Example PAC', 'Q', '2026-10-15', '1849570');
    insert into public.bills (id, jurisdiction, session, bill_type, number, slug, title, source_url, as_of) values
      ('${BILL}', 'us', '119', 'hr', 2, 'hr-2', 'Example Act', 'https://www.congress.gov/bill/119th-congress/house-bill/2', '2026-12-01');
    insert into public.sources (id, url, kind) values ('${uuid('10', 1)}', 'https://example.org/scorecard', 'scorecard');
    insert into public.source_snapshots (id, source_id, archive_path, sha256) values
      ('${uuid('20', 1)}', '${uuid('10', 1)}', 'archives/scorecard.html', repeat('a', 64));
    insert into public.tags (id, issue_slug, holder_committee_id, stance, bill_id, evidence_source_id, evidence_snapshot_id) values
      ('${TAG}', 'housing', '${PAC}', 'supports', '${BILL}', '${uuid('10', 1)}', '${uuid('20', 1)}');
    insert into public.tags (id, issue_slug, holder_committee_id, stance, policy, evidence_source_id) values
      ('${TAG_NO_COPY}', 'gun-policy', '${PAC}', 'opposes', 'Example policy', '${uuid('10', 1)}');
    insert into public.bill_summaries (id, bill_id, does_line, cost_line) values
      ('${SUMMARY}', '${BILL}', 'Would do one thing.', 'No cost estimate.'), ('${SUMMARY_NO_COPY}', '${BILL}', 'Would do another thing.', null);
    insert into public.bill_summary_sources (bill_summary_id, source_id, snapshot_id) values
      ('${SUMMARY}', '${uuid('10', 1)}', '${uuid('20', 1)}'), ('${SUMMARY_NO_COPY}', '${uuid('10', 1)}', null);
    insert into public.suggestions (id, kind, message, contact_email, created_at) values
      ('${SUGGESTION(1)}', 'error', 'The district is out of date.', 'reader@example.org', '2026-12-20'),
      ('${SUGGESTION(2)}', 'bad_merge', 'Two donors are shown as one.', null, '2026-12-21'),
      ('${SUGGESTION(3)}', 'error', 'A second report.', null, '2026-12-22');
    insert into public.donors (id, slug, kind, name, employer, city, state, source_key) values
      ('${DONOR(1)}', 'jane-doe', 'individual', 'DOE, JANE', 'ACME', 'TEMPE', 'az', 'fec-indiv:1'),
      ('${DONOR(2)}', 'jane-doe-2', 'individual', 'DOE, JANE M', 'ACME INC', 'MESA', 'az', 'fec-indiv:2'),
      ('${DONOR(3)}', 'john-roe', 'individual', 'ROE, JOHN', 'GLOBEX', 'RENO', 'nv', 'fec-indiv:3'),
      ('${DONOR(4)}', 'john-roe-jr', 'individual', 'ROE, JOHN JR', 'GLOBEX', 'RENO', 'nv', 'fec-indiv:4');
    insert into public.recipient_donor_totals (person_id, donor_id, cycle, direct, direct_count, earmarked, earmarked_count, first_on, last_on, as_of, source_filing_id) values
      ('${PERSON}', '${DONOR(1)}', 2026, 1500, 2, 0, 0, '2025-03-01', '2025-06-01', '2026-12-14', '1849570'),
      ('${PERSON}', '${DONOR(1)}', 2024, 1000, 1, 250, 1, '2024-03-01', '2024-03-01', '2026-12-14', '1700000');
    insert into public.donor_matches (donor_a, donor_b, confidence, method, status, evidence) values
      ('${DONOR(1)}', '${DONOR(2)}', 0.8, 'rule', 'proposed', '{"score": 0.8, "parts": [{"rule": "first name", "weight": 0.55}]}'),
      ('${DONOR(3)}', '${DONOR(4)}', 0.95, 'rule', 'active', '{"score": 0.95, "parts": []}');
    insert into public.donor_match_reports (match_id, message, contact_email)
      select id, 'These are father and son.', 'son@example.org' from public.donor_matches where status = 'active'`)
})

afterAll(async () => {
  await drop()
})

describe('a visitor who is not signed in', () => {
  it('cannot run any admin function', async () => {
    for (const fn of [...READS, 'admin_session', 'require_admin']) {
      await expect(as('anon', null, () => call(fn)), fn).rejects.toThrow(/permission denied/)
    }
    await expect(as('anon', null, () => call('admin_decide', `'suggestions', '${SUGGESTION(1)}', 'new', 'accepted'`))).rejects.toThrow(/permission denied/)
    await expect(as('anon', null, () => call('admin_donor_record', `'${DONOR(1)}'`))).rejects.toThrow(/permission denied/)
  })

  it('cannot read what only admins see, from the tables either', async () => {
    for (const table of ['suggestions', 'admins', 'review_decisions', 'donor_match_events', 'donor_match_reports', 'donor_match_review']) {
      await expect(as('anon', null, () => q(`select * from public.${table}`)), table).rejects.toThrow(/permission denied/)
    }
    for (const [table, column] of [['donor_matches', 'evidence'], ['donor_matches', 'note'], ['link_doubts', 'review_note'], ['link_doubts', 'reviewed_by']]) {
      await expect(as('anon', null, () => q(`select ${column} from public.${table}`)), `${table}.${column}`).rejects.toThrow(/permission denied/)
    }
  })

  it('still sees the public part of doubts and merges', async () => {
    expect((await as('anon', null, () => q('select value, status from public.link_doubts'))).rows).toEqual([{ value: 'H0CA36011', status: 'open' }])
    expect((await as('anon', null, () => q('select status from public.donor_matches'))).rows).toEqual([{ status: 'active' }])
  })
})

describe('a signed-in account that is not an admin', () => {
  it('is told so by every admin function', async () => {
    expect(await read('admin_session', '', USER)).toBeNull()
    for (const fn of READS) await expect(read(fn, '', USER), fn).rejects.toThrow(/not an admin/)
    await expect(decide('suggestions', SUGGESTION(1), 'new', 'accepted', null, USER)).rejects.toThrow(/not an admin/)
  })

  it('reads no rows and changes none through the tables', async () => {
    for (const table of ['suggestions', 'admins', 'review_decisions', 'donor_match_events', 'donor_match_reports', 'donor_match_review', 'donor_matches', 'link_doubts']) {
      expect((await as('authenticated', USER, () => q(`select * from public.${table}`))).rows, table).toEqual([])
    }
    for (const sql of [
      `update public.suggestions set status = 'accepted'`,
      `update public.link_doubts set status = 'confirmed'`,
      `update public.donor_matches set status = 'reverted'`,
      `update public.donor_match_reports set status = 'declined'`,
      `update public.tags set review_status = 'approved'`
    ]) expect((await as('authenticated', USER, () => q(sql))).rowCount, sql).toBe(0)
    await expect(as('authenticated', USER, () => q(`insert into public.admins (user_id, display_name) values ('${USER}', 'Me')`))).rejects.toThrow(/permission denied/)
  })
})

describe('access to every table', () => {
  it('gives visitors no way to change anything beyond the public forms', async () => {
    const { rows } = await q(`
      select c.relname || ':' || p.privilege as grant from pg_class c
      cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) as p(privilege)
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v')
        and has_table_privilege('anon', c.oid, p.privilege)`)
    expect(rows).toEqual([])
  })

  it('keeps row-level security on for every table', async () => {
    const { rows } = await q(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`)
    expect(rows).toEqual([])
  })

  it('lets no one, admins included, change the log or the list of admins', async () => {
    for (const sql of [
      `insert into public.review_decisions (item_kind, item_key, item_label, from_status, to_status, actor_name) values ('suggestion', 'x', 'x', 'new', 'accepted', 'x')`,
      `update public.review_decisions set actor_name = 'x'`, `delete from public.review_decisions`,
      `update public.donor_match_events set actor_name = 'x'`, `delete from public.review_events`,
      `update public.admins set role = 'maintainer'`, `delete from public.admins`,
      `select public.log_review_decision('suggestion', 'x', 'x', 'new', 'accepted', null)`,
      `select public.acting_admin_name()`,
      `update public.suggestions set message = 'x'`, `update public.link_doubts set note = 'x'`
    ]) await expect(as('authenticated', REVIEWER, () => q(sql)), sql).rejects.toThrow(/permission denied/)
  })
})

describe('admins', () => {
  it('see who they are and what waits', async () => {
    expect(await read('admin_session')).toEqual({ display_name: 'Maintainer', role: 'maintainer' })
    const o = await read('admin_overview')
    expect(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (v as { waiting: number }).waiting])))
      .toEqual({ suggestions: 3, records: 1, matches: 1, reports: 1, positions: 4 })
  })

  it('read suggestions oldest first, by kind, a page at a time', async () => {
    const all = await read('admin_suggestions')
    expect(all.total).toBe(3)
    expect(all.rows[0]).toMatchObject({ id: SUGGESTION(1), kind: 'error', contact_email: 'reader@example.org', status: 'new' })
    expect((await read('admin_suggestions', `p_newest => true`)).rows[0].id).toBe(SUGGESTION(3))
    expect((await read('admin_suggestions', `p_kind => 'bad_merge'`)).rows.map((r: { id: string }) => r.id)).toEqual([SUGGESTION(2)])
    const page = await read('admin_suggestions', `p_limit => 1, p_offset => 1`)
    expect([page.total, page.rows.length, page.rows[0].id]).toEqual([3, 1, SUGGESTION(2)])
  })

  it('read a doubtful record with the person\'s other records', async () => {
    const { rows: [d] } = await read('admin_link_doubts')
    expect(d).toMatchObject({
      id: DOUBT, person: { slug: 'nora-field', name: 'Nora Field' }, other_ids: ['H2CA36001'],
      terms: [{ chamber: 'lower', state: 'ca', district: '36', party: 'DEM' }], candidacies: []
    })
  })

  it('read donor matches with each kind of money apart', async () => {
    const { rows: [m] } = await read('admin_donor_matches')
    expect(m.a.giving).toMatchObject({ direct: 2500, direct_count: 3, earmarked: 250, earmarked_count: 1, jfc: 0, recipients: 1, as_of: '2026-12-14', filing_id: '1849570' })
    expect(m.b.giving).toBeNull()
    expect(m.evidence.parts).toHaveLength(1)
    const reported = await read('admin_donor_matches', `p_view => 'reported'`)
    expect(reported.rows[0].reports).toMatchObject([{ message: 'These are father and son.', contact_email: 'son@example.org' }])
    expect((await read('admin_donor_matches', `p_view => 'merged', p_state => 'nv', p_query => 'roe'`)).total).toBe(1)
    expect((await read('admin_donor_matches', `p_view => 'merged', p_query => '%'`)).total).toBe(0)
  })

  it('read positions, summaries and whether each can be approved', async () => {
    const { rows, total } = await read('admin_positions')
    expect(total).toBe(4)
    const by = Object.fromEntries(rows.map((r: { id: string }) => [r.id, r]))
    expect(by[TAG]).toMatchObject({ kind: 'tag', issue: 'Housing & homelessness', stance: 'supports', can_approve: true, holder: { name: 'Example PAC', path: '/donors/example-pac' }, bill: { title: 'Example Act' } })
    expect(by[TAG_NO_COPY]).toMatchObject({ can_approve: false, policy: 'Example policy' })
    expect(by[SUMMARY]).toMatchObject({ kind: 'bill_summary', can_approve: true, does_line: 'Would do one thing.' })
    expect(by[SUMMARY_NO_COPY].can_approve).toBe(false)
    expect((await read('admin_positions', `p_issue => 'gun-policy'`)).rows.map((r: { id: string }) => r.id)).toEqual([TAG_NO_COPY])
  })
})

describe('decisions', () => {
  it('are saved with the account that made them, logged by name, and can be taken back', async () => {
    expect(await decide('suggestions', SUGGESTION(1), 'new', 'accepted', '  Checked against the filing.  ')).toEqual({ status: 'accepted' })
    const { rows: [s] } = await q(`select status, reviewed_by, review_note, reviewed_at is not null as dated from public.suggestions where id = $1`, [SUGGESTION(1)])
    expect(s).toEqual({ status: 'accepted', reviewed_by: ADMIN, review_note: 'Checked against the filing.', dated: true })
    await decide('suggestions', SUGGESTION(1), 'accepted', 'new', null, REVIEWER)
    expect((await q(`select reviewed_by, reviewed_at from public.suggestions where id = $1`, [SUGGESTION(1)])).rows[0]).toEqual({ reviewed_by: null, reviewed_at: null })
    const { rows } = await q(`select item_label, from_status, to_status, note, actor_name from public.review_decisions where item_key = $1 order by id`, [SUGGESTION(1)])
    expect(rows).toEqual([
      { item_label: 'error', from_status: 'new', to_status: 'accepted', note: 'Checked against the filing.', actor_name: 'Maintainer' },
      { item_label: 'error', from_status: 'accepted', to_status: 'new', note: null, actor_name: 'Second Reviewer' }
    ])
  })

  it('log the signed-in account even when the tables are changed directly', async () => {
    await as('authenticated', REVIEWER, () => q(`update public.suggestions set status = 'duplicate' where id = $1`, [SUGGESTION(3)]), true)
    expect((await q(`select reviewed_by from public.suggestions where id = $1`, [SUGGESTION(3)])).rows[0].reviewed_by).toBe(REVIEWER)
    expect((await q(`select actor_name from public.review_decisions where item_key = $1`, [SUGGESTION(3)])).rows).toEqual([{ actor_name: 'Second Reviewer' }])
    const { rows: [e] } = await as('authenticated', REVIEWER, () => q(`
      insert into public.review_events (tag_id, event, actor_kind, actor_admin_id, actor_name) values ($1, 'edited', 'admin', $2, 'Maintainer') returning actor_name`, [TAG, REVIEWER]))
    expect(e.actor_name).toBe('Second Reviewer')
    await expect(as('authenticated', REVIEWER, () => q(`
      insert into public.review_events (tag_id, event, actor_kind, actor_admin_id, actor_name) values ($1, 'approved', 'admin', $2, 'x')`, [TAG, REVIEWER]))).rejects.toThrow(/row-level security/)
  })

  it('change nothing when someone else decided first', async () => {
    await expect(decide('suggestions', SUGGESTION(3), 'new', 'accepted')).rejects.toMatchObject({ code: 'PT409' })
  })

  it('allow only the moves the screens offer', async () => {
    const statuses = ['new', 'accepted', 'declined', 'duplicate', 'open', 'confirmed', 'wrong', 'proposed', 'active', 'rejected', 'reverted', 'withdrawn', 'pending', 'approved', 'retired']
    for (const [queue, moves] of Object.entries(REVIEW_MOVES)) {
      for (const from of statuses) {
        const { rows } = await q(`select t from unnest($3::text[]) t where public.review_move_allowed($1, $2, t) order by t`, [queue, from, statuses])
        expect(rows.map(r => r.t), `${queue} from ${from}`).toEqual((moves[from] ?? []).map(m => m.to).sort())
      }
    }
    await expect(decide('suggestions', SUGGESTION(2), 'new', 'approved')).rejects.toThrow(/cannot change/)
    await expect(decide('admins', ADMIN, 'reviewer', 'maintainer')).rejects.toThrow(/cannot change/)
    await expect(decide('suggestions', SUGGESTION(2), 'new', 'accepted', 'x'.repeat(2001))).rejects.toThrow(/up to 2000/)
  })

  it('keep a record marked wrong on the person\'s public page, and take a confirmed one off', async () => {
    const shown = async () => (await as('anon', null, () => call('official_record', `'nora-field'`))).doubts.map((d: { status: string }) => d.status)
    await decide('records', DOUBT, 'open', 'wrong', 'Different middle name on the statement of candidacy.')
    expect(await shown()).toEqual(['wrong'])
    expect((await q(`select item_label, note from public.review_decisions where item_kind = 'link_doubt'`)).rows)
      .toEqual([{ item_label: 'Nora Field · H0CA36011', note: 'Different middle name on the statement of candidacy.' }])
    expect((await read('admin_link_doubts', 'p_decided => true')).rows[0]).toMatchObject({ status: 'wrong', reviewed_by: 'Maintainer' })
    await decide('records', DOUBT, 'wrong', 'open')
    await decide('records', DOUBT, 'open', 'confirmed')
    expect(await shown()).toEqual([])
  })

  it('merge two donor records, undo it, and put the pair back in the queue', async () => {
    const id = await matchId(1, 2)
    const merged = async () => (await q(`select count(*)::int as n from public.donor_canonical where donor_id = $1`, [DONOR(2)])).rows[0].n
    await decide('matches', id, 'proposed', 'active')
    expect(await merged()).toBe(1)
    await decide('matches', id, 'active', 'reverted', 'Two people.')
    expect(await merged()).toBe(0)
    expect((await read('admin_donor_matches', `p_view => 'decided'`)).rows[0]).toMatchObject({ status: 'reverted', review_note: 'Two people.', reviewed_by: 'Maintainer' })
    await decide('matches', id, 'reverted', 'proposed')
    expect((await q(`select status, decided_by, note from public.donor_matches where id = $1`, [id])).rows[0]).toEqual({ status: 'proposed', decided_by: null, note: null })
  })

  it('accept a report of a bad merge by undoing the merge', async () => {
    await decide('matches', await matchId(3, 4), 'active', 'reverted')
    expect((await q(`select status, reviewed_by from public.donor_match_reports`)).rows).toEqual([{ status: 'accepted', reviewed_by: ADMIN }])
    expect((await q(`select item_label, to_status from public.review_decisions where item_kind = 'donor_match_report'`)).rows)
      .toEqual([{ item_label: 'ROE, JOHN / ROE, JOHN JR', to_status: 'accepted' }])
  })

  it('approve a position only with an archived copy, and write its public history', async () => {
    const visible = async () => (await as('anon', null, () => q('select id from public.tags'))).rows.map(r => r.id)
    await expect(decide('tag', TAG_NO_COPY, 'pending', 'approved')).rejects.toThrow(/check constraint/)
    await expect(decide('bill_summary', SUMMARY_NO_COPY, 'pending', 'approved')).rejects.toThrow(/archived copy/)
    expect(await visible()).toEqual([])
    await decide('tag', TAG, 'pending', 'approved', 'Item 4 of the scorecard.')
    await decide('bill_summary', SUMMARY, 'pending', 'approved')
    expect(await visible()).toEqual([TAG])
    expect((await as('anon', null, () => q('select event, actor_name, notes from public.review_events where tag_id = $1', [TAG]))).rows)
      .toEqual([{ event: 'approved', actor_name: 'Maintainer', notes: 'Item 4 of the scorecard.' }])
    await decide('tag', TAG, 'approved', 'retired')
    await decide('tag', TAG, 'retired', 'pending')
    expect(await visible()).toEqual([])
  })

  it('all show in the activity list, by name', async () => {
    const all = await read('admin_activity', 'p_limit => 100')
    expect(new Set(all.rows.map((r: { queue: string }) => r.queue))).toEqual(new Set(['suggestions', 'records', 'matches', 'reports', 'positions']))
    expect(all.rows.every((r: { actor: string }) => ['Maintainer', 'Second Reviewer'].includes(r.actor))).toBe(true)
    expect(all.total).toBe(all.rows.length)
    expect((await read('admin_activity', `p_queue => 'records'`)).total).toBe(3)
  })

  it('stop as soon as the account is taken off the list of admins', async () => {
    await q('delete from public.admins where user_id = $1', [REVIEWER])
    await expect(read('admin_overview', '', REVIEWER)).rejects.toThrow(/not an admin/)
    expect((await q(`select actor_name from public.review_decisions where actor_admin_id is null`)).rows.length).toBeGreaterThan(0)
  })
})
