import type pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { replaceRows } from '../../ingest/lib/replace.ts'
import { createTestDb } from './harness'

let db: pg.Client
let drop: () => Promise<void>

beforeAll(async () => {
  ;({ db, drop } = await createTestDb())
  await db.query(`
    create table public.replace_target (
      id bigint generated always as identity primary key,
      cycle int not null, txn text not null unique, memo text, amount numeric not null default 0, as_of date not null)`)
})

afterAll(async () => {
  await drop?.()
})

const row = (cycle: number, txn: string, memo: string | null, amount: number, as_of = '2026-12-20') => ({ cycle, txn, memo, amount, as_of })
type Row = ReturnType<typeof row>

const insert = (table: string, rows: Row[]) => db.query(`
  insert into ${table} (cycle, txn, memo, amount, as_of)
  select * from json_to_recordset($1::json) as x(cycle int, txn text, memo text, amount numeric, as_of date)`, [JSON.stringify(rows)])

/** Every row with its ID and the transaction that last wrote it. */
const stored = async () => (await db.query<Row & { id: string, xmin: string }>(`
  select id, xmin::text, cycle, txn, memo, amount::float8 as amount, as_of::text from public.replace_target order by txn`)).rows
const values = async () => (await stored()).map(({ id: _id, xmin: _xmin, ...r }) => r)

const TARGET = { table: 'replace_target', scope: `t.cycle = 2026 and t.txn like 'fec-%'`, key: ['txn'] }

async function replace(rows: Row[]) {
  await db.query('begin')
  try {
    const result = await replaceRows(db, TARGET, async (stage) => {
      await insert(stage, rows)
    })
    await db.query('commit')
    return result
  } catch (error) {
    await db.query('rollback')
    throw error
  }
}

const OLDER = row(2024, 'fec-0', 'other cycle', 1)
const OTHER_SOURCE = row(2026, 'az-1', 'other source', 2)

describe('replaceRows', () => {
  beforeEach(async () => {
    await db.query('truncate public.replace_target')
    await insert('public.replace_target', [OLDER, OTHER_SOURCE, row(2026, 'fec-1', 'a', 10), row(2026, 'fec-2', null, 20), row(2026, 'fec-3', 'c', 30)])
  })

  it('ends with exactly the staged rows in its scope, and leaves the rest alone', async () => {
    const staged = [row(2026, 'fec-1', 'a', 10), row(2026, 'fec-2', 'now set', 20), row(2026, 'fec-4', 'new', 40)]
    expect(await replace(staged)).toEqual({ inserted: 2, deleted: 2 })
    expect(await values()).toEqual([OTHER_SOURCE, OLDER, ...staged])
  })

  it('writes nothing when nothing changed', async () => {
    const before = await stored()
    expect(await replace([row(2026, 'fec-1', 'a', 10), row(2026, 'fec-2', null, 20), row(2026, 'fec-3', 'c', 30)])).toEqual({ inserted: 0, deleted: 0 })
    expect(await stored()).toEqual(before)
  })

  it('moves the data date of otherwise unchanged rows', async () => {
    const date = '2026-12-27'
    expect(await replace([row(2026, 'fec-1', 'a', 10, date), row(2026, 'fec-2', null, 20, date), row(2026, 'fec-3', 'c', 30, date)]))
      .toEqual({ inserted: 3, deleted: 3 })
    expect((await values()).filter(r => r.txn.startsWith('fec-') && r.cycle === 2026).map(r => r.as_of)).toEqual([date, date, date])
  })

  it('empties its scope when nothing is staged', async () => {
    expect(await replace([])).toEqual({ inserted: 0, deleted: 3 })
    expect(await values()).toEqual([OTHER_SOURCE, OLDER])
  })

  it('fails on a staged row whose key belongs to a row outside the scope, and leaves everything as it was', async () => {
    const before = await stored()
    await expect(replace([row(2026, 'fec-0', 'taken by 2024', 5)])).rejects.toThrow(/duplicate key/)
    expect(await stored()).toEqual(before)
  })

  it('fills the target directly when its scope is empty', async () => {
    await db.query(`delete from public.replace_target t where ${TARGET.scope}`)
    let given = ''
    await db.query('begin')
    const result = await replaceRows(db, TARGET, async (into) => {
      given = into
      await insert(into, [row(2026, 'fec-9', 'first', 9)])
    })
    await db.query('commit')
    expect(given).toBe('public.replace_target')
    expect(result).toEqual({ inserted: 1, deleted: 0 })
    expect(await values()).toEqual([OTHER_SOURCE, OLDER, row(2026, 'fec-9', 'first', 9)])
  })

  it('never writes more rows in one statement than its limit', async () => {
    // Logs how many rows each statement deletes from or inserts into the target.
    await db.query(`
      create table public.replace_log (id bigint generated always as identity, op text, n int);
      create function public.log_replace() returns trigger language plpgsql as $$
        begin insert into public.replace_log (op, n) select tg_op, count(*) from moved; return null; end $$;
      create trigger log_delete after delete on public.replace_target referencing old table as moved
        for each statement execute function public.log_replace();
      create trigger log_insert after insert on public.replace_target referencing new table as moved
        for each statement execute function public.log_replace()`)
    const limit = 2
    const staged = [1, 2, 3, 4, 5].map(n => row(2026, `fec-${n}`, 'new date', n, '2026-12-27'))
    try {
      await db.query('begin')
      const result = await replaceRows(db, TARGET, async (stage) => {
        await insert(stage, staged)
      }, limit)
      await db.query('commit')
      expect(result).toEqual({ inserted: 5, deleted: 3 })
      expect((await db.query(`select op, n from public.replace_log order by id`)).rows).toEqual([
        { op: 'DELETE', n: 2 }, { op: 'DELETE', n: 1 },
        { op: 'INSERT', n: 2 }, { op: 'INSERT', n: 2 }, { op: 'INSERT', n: 1 }
      ])
      expect(await values()).toEqual([OTHER_SOURCE, OLDER, ...staged])
    } finally {
      await db.query(`
        drop trigger log_delete on public.replace_target;
        drop trigger log_insert on public.replace_target;
        drop function public.log_replace();
        drop table public.replace_log`)
    }
  })

  it('can run twice in one transaction', async () => {
    await db.query('begin')
    for (const amount of [1, 2]) {
      await replaceRows(db, TARGET, async (stage) => {
        await insert(stage, [row(2026, 'fec-1', 'a', amount)])
      })
    }
    await db.query('commit')
    expect(await values()).toEqual([OTHER_SOURCE, OLDER, row(2026, 'fec-1', 'a', 2)])
  })
})
