import pg from 'pg'

export type Db = pg.Client

/**
 * Connects with DATABASE_URL. Use the Supabase session pooler URL from GitHub
 * Actions (the direct host is IPv6 only). Set DATABASE_CA_CERT to the Supabase
 * root certificate (PEM) to verify TLS.
 */
export async function connect(url = process.env.DATABASE_URL): Promise<Db> {
  if (!url) throw new Error('Set DATABASE_URL')
  const ca = process.env.DATABASE_CA_CERT
  const client = ca
    ? new pg.Client({ connectionString: stripSslMode(url), ssl: { ca, rejectUnauthorized: true } })
    : new pg.Client({ connectionString: url })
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

/**
 * Runs one job in a transaction and records it in ingest_runs. A failed job
 * rolls back and is recorded with its error, then rethrown.
 */
export async function withRun(db: Db, source: string, job: (db: Db) => Promise<JobResult>): Promise<JobResult> {
  const { rows } = await db.query<{ id: string }>(
    `insert into public.ingest_runs (source) values ($1) returning id`, [source])
  const runId = rows[0]!.id
  try {
    await db.query('begin')
    const result = await job(db)
    await db.query('commit')
    await db.query(
      `update public.ingest_runs set status = 'succeeded', finished_at = now(), rows_written = $2, data_as_of = $3 where id = $1`,
      [runId, result.rows, result.asOf])
    return result
  } catch (error) {
    await db.query('rollback')
    await db.query(
      `update public.ingest_runs set status = 'failed', finished_at = now(), error = $2 where id = $1`,
      [runId, String(error instanceof Error ? error.message : error).slice(0, 2000)])
    throw error
  }
}

/** Passes rows to SQL as one JSON parameter, for use with json_to_recordset($1::json). */
export const json = (rows: unknown[]) => JSON.stringify(rows)
