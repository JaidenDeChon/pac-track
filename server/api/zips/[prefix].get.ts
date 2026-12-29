import type { ZipDistricts, ZipSeat } from '#shared/types/latest'

/** More than the ZIP codes under any three digits, on two maps. */
const MAX_ROWS = 1000

/** The Census files change only when districts are redrawn: kept an hour in the browser, a day at the host. */
const CENSUS_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400'

/**
 * House districts for every ZIP code that starts with the given three digits. The home page asks for
 * the whole group and finds the reader's ZIP code in the browser, so the ZIP code itself is never sent.
 */
export default defineEventHandler(async (event): Promise<ZipDistricts> => {
  const prefix = getRouterParam(event, 'prefix') ?? ''
  if (!/^\d{3}$/.test(prefix)) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  const rows = await readTable<ZipSeat & { zcta: string, as_of: string, source_url: string }>(event, {
    table: 'zcta_districts',
    columns: ['zcta', 'congress', 'state', 'district', 'land_share', 'as_of', 'source_url'],
    where: [{ column: 'zcta', op: 'startsWith', value: prefix }],
    order: [{ column: 'zcta' }, { column: 'congress', desc: true }, { column: 'land_share', desc: true }],
    limit: MAX_ROWS
  })
  const zips: ZipDistricts['zips'] = {}
  let newest: { as_of: string, source_url: string } | null = null
  for (const { zcta, as_of, source_url, ...seat } of rows) {
    (zips[zcta] ??= []).push(seat)
    if (!newest || as_of > newest.as_of) newest = { as_of, source_url }
  }

  setResponseHeader(event, 'Cache-Control', CENSUS_CACHE_CONTROL)
  return { zips, as_of: newest?.as_of ?? null, source_url: newest?.source_url ?? null }
})
