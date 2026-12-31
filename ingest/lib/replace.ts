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
 * Rows one statement deletes or inserts. The database ends any statement after
 * two minutes (Supabase's default), and a weekly FEC file with a new data date
 * changes every row: 2.2 million in conduit_earmarks, each checked against four
 * other tables. In one statement that ran out of time (December 28, 2026).
 */
export const ROWS_PER_STATEMENT = 50_000

/**
 * Makes the rows in `scope` equal to the ones `fill` inserts into the table it
 * is given: a stage, a temporary table with the columns and defaults (without
 * `id`). Only rows that are new, changed or gone are written. The outcome is
 * that of deleting the scope and inserting the stage, but a reload of the same
 * data writes nothing: deleting and inserting every row doubles a table on disk
 * until the space is reused, and fills the write-ahead log. With nothing in the
 * scope yet, `fill` gets the target itself, so a first load is not stored twice.
 *
 * It writes `rowsPerStatement` rows at a time, so no statement grows with the
 * table. Call it inside a transaction, so a failure leaves the old rows as they
 * were.
 */
export async function replaceRows(
  db: Db, { table, scope, key }: Replacement, fill: (stage: string) => Promise<void>, rowsPerStatement = ROWS_PER_STATEMENT
): Promise<Replaced> {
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
  const list = (alias: string, names: string[]) => names.map(c => `${alias}.${c}`).join(', ')
  const same = `${key.map(c => `t.${c} = s.${c}`).join(' and ')} and (${list('t', values)}) is not distinct from (${list('s', values)})`

  // A changed row is deleted and inserted. Both lists are made before either
  // is acted on. Both follow the order rows are stored in: when a new data date
  // changes every row, taking them in the order a join returns them wrote five
  // times as much log (measured on the 2026 FEC files), because each table page
  // is then logged again and again.
  const gone = await listRows(db, 'replacement_gone', rowsPerStatement,
    `select t.ctid as at from ${target} t where ${scope} and not exists (select 1 from ${STAGE} s where ${same})`)
  const fresh = await listRows(db, 'replacement_fresh', rowsPerStatement,
    `select s.ctid as at from ${STAGE} s where not exists (select 1 from ${target} t where ${scope} and ${same})`)
  const deleted = await gone.each(rows => `delete from ${target} where ctid = any(${rows})`)
  const inserted = await fresh.each(rows => `
    insert into ${target} (${columns.join(', ')})
    select ${list('s', columns)} from ${STAGE} s where s.ctid = any(${rows}) order by s.ctid`)
  // A dropped table keeps its disk space until the commit; a truncated one made in this transaction does not.
  await db.query(`truncate ${STAGE}`)
  await db.query(`drop table ${STAGE}`)
  return { inserted, deleted }
}

/**
 * Keeps the row addresses `sql` selects (as `at`) in a temporary table, in
 * storage order and numbered in batches of `size`. `each` runs one statement
 * per batch, given the batch's addresses as a SQL array, then drops the list;
 * it returns how many rows the statements wrote.
 */
async function listRows(db: Db, name: string, size: number, sql: string) {
  await db.query(`
    create temp table ${name} on commit drop as
    select at, ((row_number() over (order by at) - 1) / ${size})::int as batch from (${sql}) found`)
  await db.query(`create index on ${name} (batch)`)
  await db.query(`analyze ${name}`)
  const { rows: [last] } = await db.query<{ batches: number }>(`select coalesce(max(batch) + 1, 0)::int as batches from ${name}`)
  return {
    each: async (statement: (rows: string) => string): Promise<number> => {
      let written = 0
      for (let batch = 0; batch < last!.batches; batch++) {
        const { rowCount } = await db.query(statement(`array(select at from ${name} where batch = ${batch})`))
        written += rowCount ?? 0
      }
      await db.query(`drop table ${name}`)
      return written
    }
  }
}
