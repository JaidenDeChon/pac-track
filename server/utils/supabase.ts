import type { H3Event } from 'h3'
import type { Client as PgClient } from 'pg'

/**
 * Calls a Postgres function in the public schema and returns its result.
 *
 * Production: Supabase's REST API (PostgREST, /rest/v1/rpc/<name>) with the
 * anon key, so the tables' row-level security applies (public read).
 * Development: when NUXT_DATABASE_URL is set, the function runs over a direct
 * Postgres connection as the anon role instead, so a local database works
 * without the Supabase stack.
 *
 * Arguments are passed by name, as PostgREST does: rpc('official_record', { p_slug: 'x' }).
 * Functions called this way return jsonb and are granted execute to anon.
 */
export async function rpc<T>(event: H3Event, name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Invalid function name: ${name}`)
  const config = useRuntimeConfig(event)

  if (import.meta.dev && config.databaseUrl) {
    return await rpcOverPostgres<T>(config.databaseUrl, name, args)
  }

  return await $fetch<T>(`${restUrl(config)}/rpc/${name}`, {
    method: 'POST',
    body: args,
    headers: apiKeyHeaders(config.supabaseAnonKey)
  })
}

/** Address of Supabase's REST API, without a trailing slash. Answers 503 when the database is not configured. */
export function restUrl(config: { supabaseUrl: string, supabaseAnonKey: string }): string {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    throw createError({ statusCode: 503, statusMessage: 'Database not configured' })
  }
  return `${config.supabaseUrl.replace(/\/$/, '')}/rest/v1`
}

/** Legacy anon keys are JWTs; publishable keys (sb_publishable_...) are not. */
const LEGACY_JWT_PREFIX = 'eyJ'

/**
 * Headers for Supabase's REST API. A publishable key goes on the apikey header only: it is not a JWT,
 * so sending it as a bearer token gets the request rejected. A legacy anon key also goes on
 * Authorization, as Supabase's clients send it.
 */
export function apiKeyHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { 'apikey': key, 'Content-Type': 'application/json' }
  if (key.startsWith(LEGACY_JWT_PREFIX)) headers.Authorization = `Bearer ${key}`
  return headers
}

async function rpcOverPostgres<T>(url: string, name: string, args: Record<string, unknown>): Promise<T> {
  const keys = Object.keys(args)
  for (const k of keys) if (!/^[a-z_][a-z0-9_]*$/.test(k)) throw new Error(`Invalid argument name: ${k}`)
  const params = keys.map((k, i) => `${k} => $${i + 1}`).join(', ')
  return await asAnon(url, async (client) => {
    const { rows } = await client.query(`select public.${name}(${params}) as result`, keys.map(k => args[k]))
    return rows[0]?.result as T
  })
}

/** Development only: runs `work` over a direct connection, in one transaction with the anon role's access. */
export async function asAnon<T>(url: string, work: (client: PgClient) => Promise<T>): Promise<T> {
  // Imported by name at run time so the production build does not bundle pg (a dev dependency).
  const pgModule = 'pg'
  const { default: pg } = await import(/* @vite-ignore */ pgModule) as typeof import('pg')
  const client = new pg.Client({ connectionString: url })
  await client.connect()
  try {
    await client.query('begin')
    await client.query('set local role anon')
    const result = await work(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback').catch(() => undefined)
    throw error
  } finally {
    await client.end()
  }
}
