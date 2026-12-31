import pg from 'pg'

export type Db = pg.Client

/**
 * Connects with DATABASE_URL. Use the Supabase session pooler URL from GitHub
 * Actions (the direct host is IPv6 only). Set DATABASE_CA_CERT to the Supabase
 * root certificate (PEM) to verify TLS. TCP keepalive stays on so the
 * connection survives the long downloads jobs make between queries.
 */
export async function connect(url = process.env.DATABASE_URL): Promise<Db> {
  if (!url) throw new Error('Set DATABASE_URL')
  const ca = process.env.DATABASE_CA_CERT
  const client = ca
    ? new pg.Client({ connectionString: stripSslMode(url), ssl: { ca, rejectUnauthorized: true }, keepAlive: true })
    : new pg.Client({ connectionString: url, keepAlive: true })
  // Without a listener, a connection lost between queries ends the process with
  // no report. With one, the next query fails and the run reports it.
  client.on('error', error => console.error(`database: connection lost: ${error.message}`))
  await client.connect()
  return client
}

function stripSslMode(url: string): string {
  const u = new URL(url)
  u.searchParams.delete('sslmode')
  return u.toString()
}

export interface JobResult {
  rows: number
  /** Date of the newest data loaded, YYYY-MM-DD. */
  asOf: string | null
}

/** A job that does all its work, downloads included, inside the run's transaction. */
export type JobFn = (db: Db) => Promise<JobResult>

/**
 * A job in two phases. `prepare` downloads, parses and converts with no
 * transaction open; it may read the database (each query commits on its own)
 * but must not write to it. `load` writes inside the run's transaction, so a
 * failure leaves the database as it was. Nothing is held open while files
 * download.
 */
export interface PhasedJob<T> {
  prepare: (db: Db) => Promise<T>
  load: (db: Db, prepared: T) => Promise<JobResult>
}

/**
 * Runs one job and records it in ingest_runs. A plain function runs entirely
 * in one transaction; a PhasedJob runs `prepare` first, outside it. A failed
 * job rolls back, is recorded with its error, and is rethrown.
 */
export async function withRun<T>(db: Db, source: string, job: JobFn | PhasedJob<T>): Promise<JobResult> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.ingest_runs (source) values ($1) returning id`, [source])
  const runId = rows[0]!.id
  let open = false
  try {
    let load: JobFn
    if (typeof job === 'function') {
      load = job
    } else {
      const prepared = await job.prepare(db)
      load = d => job.load(d, prepared)
    }
    await db.query('begin')
    open = true
    const result = await load(db)
    await db.query('commit')
    open = false
    await db.query(
      `update public.ingest_runs set status = 'succeeded', finished_at = now(), rows_written = $2, data_as_of = $3 where id = $1`,
      [runId, result.rows, result.asOf])
    return result
  } catch (error) {
    // Record the failure without hiding the job's own error if the connection is gone too.
    try {
      if (open) await db.query('rollback')
      await db.query(
        `update public.ingest_runs set status = 'failed', finished_at = now(), error = $2 where id = $1`,
        [runId, errorText(error)])
    } catch (recordError) {
      console.error(`${source}: could not record the failure`, recordError)
    }
    throw error
  }
}

/** Wraps the writes of one batch, e.g. in a transaction of its own. */
export type Write = <T>(work: () => Promise<T>) => Promise<T>
export const plainWrite: Write = work => work()

/** Runs `work` in a transaction of its own: committed when it returns, rolled back when it throws. */
export async function inTransaction<T>(db: Db, work: () => Promise<T>): Promise<T> {
  await db.query('begin')
  try {
    const result = await work()
    await db.query('commit')
    return result
  } catch (error) {
    // Keep the work's own error if the connection is gone too.
    await db.query('rollback').catch(() => undefined)
    throw error
  }
}

/** An error's message for ingest_runs.error (not public), at most 2,000 characters. */
export const errorText = (error: unknown) => String(error instanceof Error ? error.message : error).slice(0, 2000)

/**
 * Marks runs still 'running' after `hours` as failed: their runner was
 * stopped (timeout, cancel) before it could record the end. Returns how many.
 */
export async function closeAbandonedRuns(db: Db, hours = 6): Promise<number> {
  const { rowCount } = await db.query(`
    update public.ingest_runs set status = 'failed', finished_at = now(), error = 'Run did not finish; its runner stopped.'
    where status = 'running' and started_at < now() - make_interval(hours => $1)`, [hours])
  return rowCount ?? 0
}

/** Passes rows to SQL as one JSON parameter, for use with json_to_recordset($1::json). */
export const json = (rows: unknown[]) => JSON.stringify(rows)

/** What a module in ingest/jobs/ may export. */
export interface JobModule {
  order?: unknown
  run?: unknown
  prepare?: unknown
  load?: unknown
}

/**
 * The work a job module exports: `load(db, prepared)` with an optional
 * `prepare(db)` (a PhasedJob), or else `run(db)`. Throws when it has neither.
 */
export function jobWork(file: string, mod: JobModule): JobFn | PhasedJob<unknown> {
  if (typeof mod.order !== 'number') throw new Error(`ingest/jobs/${file} must export order`)
  if (typeof mod.load === 'function') {
    const load = mod.load as PhasedJob<unknown>['load']
    const prepare = typeof mod.prepare === 'function' ? mod.prepare as PhasedJob<unknown>['prepare'] : async () => undefined
    return { prepare, load }
  }
  if (typeof mod.prepare === 'function') throw new Error(`ingest/jobs/${file} exports prepare(db) without load(db, prepared)`)
  if (typeof mod.run === 'function') return mod.run as JobFn
  throw new Error(`ingest/jobs/${file} must export run(db), or prepare(db) and load(db, prepared)`)
}
