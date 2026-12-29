import type { H3Event } from 'h3'

/**
 * Reads of the tables the public key may read, for pages that need a few rows and no new database function.
 * Written once and run two ways, like rpc(): through Supabase's REST API in production, and as SQL over
 * NUXT_DATABASE_URL in development.
 */

export type FilterValue = string | number

export type TableFilter
  = | { column: string, op: 'eq', value: FilterValue }
    | { column: string, op: 'in', value: readonly FilterValue[] }
    | { column: string, op: 'startsWith', value: string }
    | { column: string, op: 'upTo', value: FilterValue }
    | { column: string, op: 'isNull' }

export interface TableRead {
  table: string
  columns: readonly string[]
  /** The row that column `on` points at (by its id), returned as an object named `as`. A row that points at nothing is left out. */
  join?: { as: string, table: string, on: string, columns: readonly string[] }
  /** Columns are the table's own, or the joined row's written `as.column`. */
  where: readonly TableFilter[]
  order?: readonly { column: string, desc?: boolean }[]
  limit: number
}

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/

function identifier(name: string): string {
  if (!IDENTIFIER.test(name)) throw new Error(`Invalid name: ${name}`)
  return name
}

/** Splits `as.column` into its parts; a column of the table itself has no `as`. */
function splitColumn(read: TableRead, column: string): { joined: boolean, name: string } {
  const [head, tail] = column.split('.')
  if (tail === undefined) return { joined: false, name: identifier(column) }
  if (head !== read.join?.as) throw new Error(`Unknown join: ${column}`)
  return { joined: true, name: identifier(tail) }
}

/** In double quotes, so commas and brackets inside a value are read as part of it. */
function quoted(value: FilterValue): string {
  return JSON.stringify(String(value))
}

/** The query string of a read for Supabase's REST API (PostgREST). */
export function restQuery(read: TableRead): Record<string, string> {
  const { join } = read
  const select = read.columns.map(identifier)
  if (join) {
    const target = [identifier(join.table), identifier(join.on), 'inner'].join('!')
    select.push(`${identifier(join.as)}:${target}(${join.columns.map(identifier).join(',')})`)
  }

  const query: Record<string, string> = { select: select.join(','), limit: String(read.limit) }
  for (const filter of read.where) {
    const { joined, name } = splitColumn(read, filter.column)
    const key = joined ? `${join!.as}.${name}` : name
    if (filter.op === 'in') query[key] = `in.(${filter.value.map(quoted).join(',')})`
    else if (filter.op === 'startsWith') query[key] = `like.${filter.value}*`
    else if (filter.op === 'upTo') query[key] = `lte.${filter.value}`
    else if (filter.op === 'isNull') query[key] = 'is.null'
    else query[key] = `eq.${filter.value}`
  }
  if (read.order?.length) {
    query.order = read.order.map(({ column, desc }) => {
      const { joined, name } = splitColumn(read, column)
      return `${joined ? `${join!.as}(${name})` : name}.${desc ? 'desc' : 'asc'}.nullslast`
    }).join(',')
  }
  return query
}

/** The same read as SQL. Each result row holds one JSON object, `row`. */
export function sqlQuery(read: TableRead): { text: string, values: unknown[] } {
  const { join } = read
  const values: unknown[] = []
  const param = (value: unknown) => `$${values.push(value)}`
  const reference = (column: string) => {
    const { joined, name } = splitColumn(read, column)
    return `${joined ? 'j' : 't'}.${name}`
  }

  const select = read.columns.map(c => `t.${identifier(c)}`)
  let from = `public.${identifier(read.table)} t`
  if (join) {
    const fields = join.columns.map(c => `'${identifier(c)}', j.${c}`).join(', ')
    select.push(`jsonb_build_object(${fields}) as ${identifier(join.as)}`)
    from += ` join public.${identifier(join.table)} j on j.id = t.${identifier(join.on)}`
  }
  const where = read.where.map((filter) => {
    const column = reference(filter.column)
    if (filter.op === 'in') return `${column}::text = any(${param(filter.value.map(String))})`
    if (filter.op === 'startsWith') return `starts_with(${column}, ${param(filter.value)})`
    if (filter.op === 'upTo') return `${column} <= ${param(filter.value)}`
    if (filter.op === 'isNull') return `${column} is null`
    return `${column}::text = ${param(String(filter.value))}`
  })
  const order = (read.order ?? []).map(o => `${reference(o.column)} ${o.desc ? 'desc' : 'asc'} nulls last`)

  const clauses = [`select ${select.join(', ')} from ${from}`]
  if (where.length) clauses.push(`where ${where.join(' and ')}`)
  if (order.length) clauses.push(`order by ${order.join(', ')}`)
  clauses.push(`limit ${param(read.limit)}`)
  return { text: `select to_jsonb(q) as row from (${clauses.join(' ')}) q`, values }
}

/** The rows of a read. Nothing is asked for when it filters on an empty list. */
export async function readTable<T>(event: H3Event, read: TableRead): Promise<T[]> {
  if (read.where.some(f => f.op === 'in' && !f.value.length)) return []
  const config = useRuntimeConfig(event)

  if (import.meta.dev && config.databaseUrl) {
    const { text, values } = sqlQuery(read)
    return await asAnon(config.databaseUrl, async (client) => {
      const { rows } = await client.query(text, values)
      return rows.map(r => r.row as T)
    })
  }
  return await $fetch<T[]>(`${restUrl(config)}/${identifier(read.table)}`, {
    query: restQuery(read),
    headers: apiKeyHeaders(config.supabaseAnonKey)
  })
}
