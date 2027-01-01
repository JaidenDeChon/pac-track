import type { RaceRecord } from '#shared/types/race'

/**
 * Race page data for one seat and election year: /api/races/az/house-06/2026.
 * Each candidate's money for that year comes back per kind, with its data date and filing.
 */
export default defineEventHandler(async (event) => {
  const state = (getRouterParam(event, 'state') ?? '').toLowerCase()
  const office = (getRouterParam(event, 'office') ?? '').toLowerCase()
  const year = Number(getRouterParam(event, 'year'))
  if (!/^[a-z]{2}$/.test(state) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(office) || office.length > 60
    || !Number.isInteger(year) || year < 1976 || year > 2100) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  const record = await rpc<RaceRecord | null>(event, 'race_record', { p_state: state, p_office: office, p_year: year })
  if (!record) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  await nameCampaignCommittees(event, record.candidates)

  // Data changes once a night, after the ingest.
  setResponseHeader(event, 'Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400')
  return record
})
