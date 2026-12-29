import type { H3Event } from 'h3'
import { apiKeyHeaders } from './supabase'

/** Rows Supabase returns per request at most (max_rows in supabase/config.toml). */
export const REST_PAGE_ROWS = 1000

/** PostgREST query parameters, e.g. { select: 'state', year: 'eq.2026' }. */
export type RestQuery = Record<string, string>

function restRequest(event: H3Event, table: string) {
  const { supabaseUrl, supabaseAnonKey } = useRuntimeConfig(event)
  if (!supabaseUrl || !supabaseAnonKey) {
    throw createError({ statusCode: 503, statusMessage: 'Database not configured' })
  }
  return { url: `${supabaseUrl.replace(/\/$/, '')}/rest/v1/${table}`, headers: apiKeyHeaders(supabaseAnonKey) }
}

/** The first page of a table or view the public key can read (at most REST_PAGE_ROWS rows), through Supabase's REST API. */
export async function restPage<T>(event: H3Event, table: string, query: RestQuery & { order: string }, offset = 0): Promise<T[]> {
  const { url, headers } = restRequest(event, table)
  return await $fetch<T[]>(url, { headers, query: { ...query, limit: REST_PAGE_ROWS, offset } })
}

/**
 * Every row, page by page. `order` must name a unique column (or columns), so no row is skipped or
 * repeated between pages.
 */
export async function restRows<T>(event: H3Event, table: string, query: RestQuery & { order: string }): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const page = await restPage<T>(event, table, query, rows.length)
    rows.push(...page)
    if (page.length < REST_PAGE_ROWS) return rows
  }
}

/** How many rows match, without reading them. */
export async function restCount(event: H3Event, table: string, query: RestQuery): Promise<number> {
  const { url, headers } = restRequest(event, table)
  const response = await $fetch.raw(url, { method: 'HEAD', headers: { ...headers, Prefer: 'count=exact' }, query })
  // Content-Range: 0-24/3573, or */0 when nothing matches.
  const count = Number(response.headers.get('content-range')?.split('/')[1])
  if (!Number.isInteger(count)) throw new Error(`No row count for ${table}`)
  return count
}
