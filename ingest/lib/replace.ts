import type { Db } from './db.ts'

export interface Replacement {
  /** Table in schema public. */
  table: string
  /** SQL condition on the alias `t` for the rows this load owns, e.g. "t.cycle = 2026". Rows outside it are never touched. */
  scope: string
  /** Columns that identify a row within the scope. */
  key: string[]
}

export interface Replaced {
  inserted: number
  deleted: number
}

const STAGE = 'replacement_stage'

/**
 * Makes the rows in `scope` equal to the ones `fill` inserts into the table it
 * is given: a stage, a temporary table with the columns and defaults (without
 * `id`). Only rows that are new, changed or gone are written. The outcome is
 * that of deleting the scope and inserting the stage, but a reload of the same
 * data writes nothing: deleting and inserting every row doubles a table on disk
 * until the space is reused, and fills the write-ahead log. With nothing in the
 * scope yet, `fill` gets the target itself, so a first load is not stored twice.
 *
 * Call it inside a transaction, so a failure leaves the old rows as they were.
 */
export async function replaceRows(db: Db, { table, scope, key }: Replacement, fill: (stage: string) => Promise<void>): Promise<Replaced> {
  const target = `public.${table}`
  const { rows: [current] } = await db.query<{ loaded: boolean }>(`select exists (select 1 from ${target} t where ${scope}) as loaded`)
  if (!current!.loaded) {
    await fill(target)
    const { rows: [filled] } = await db.query<{ n: number }>(`select count(*)::int as n from ${target} t where ${scope}`)
    return { inserted: filled!.n, deleted: 0 }
  }

  await db.query(`create temp table ${STAGE} (like ${target} including defaults) on commit drop`)
  await db.query(`alter table ${STAGE} drop column if exists id`)
  await fill(`pg_temp.${STAGE}`)
  await db.query(`analyze ${STAGE}`)

  const { rows } = await db.query<{ name: string }>(`
    select quote_ident(attname) as name from pg_attribute
    where attrelid = 'pg_temp.${STAGE}'::regclass and attnum > 0 and not attisdropped order by attnum`)
  const columns = rows.map(r => r.name)
  const values = columns.filter(c => !key.includes(c))
  const sameKey = key.map(c => `t.${c} = s.${c}`).join(' and ')
  const list = (alias: string, names: string[]) => names.map(c => `${alias}.${c}`).join(', ')

  // A changed row is deleted and inserted. Both follow the order rows are
  // stored in: when a new data date changes every row, taking them in the
  // order a join returns them wrote five times as much log (measured on the
  // 2026 FEC files), because each table page is then logged again and again.
  const deleted = await db.query(`
    delete from ${target} where ctid = any(array(
      select t.ctid from ${target} t where ${scope} and not exists (
        select 1 from ${STAGE} s where ${sameKey} and (${list('t', values)}) is not distinct from (${list('s', values)}))))`)
  const inserted = await db.query(`
    insert into ${target} (${columns.join(', ')})
    select ${list('s', columns)} from ${STAGE} s
    where not exists (select 1 from ${target} t where ${scope} and ${sameKey})
    order by s.ctid`)
  // A dropped table keeps its disk space until the commit; a truncated one made in this transaction does not.
  await db.query(`truncate ${STAGE}`)
  await db.query(`drop table ${STAGE}`)
  return { inserted: inserted.rowCount ?? 0, deleted: deleted.rowCount ?? 0 }
}
