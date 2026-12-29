import type { H3Event } from 'h3'
import type { BillPage } from '#shared/types/bill'
import type { DonorProfile } from '#shared/types/donor'
import type { LobbyFirmProfile, LobbyOrgProfile } from '#shared/types/lobbying'
import type { OfficialRecord } from '#shared/types/official'
import type { RaceRecord } from '#shared/types/race'
import { isoToday } from '../../app/utils/record'
import { billCard, donorCard, lobbyFirmCard, lobbyOrganizationCard, officialCard, raceCard, type ShareCard } from '../../app/utils/shareCards'
import { SLUG_PATTERN } from './slug'

/*
 * The card of a page, for its picture (/api/cards) and its embed (/embed). Both take the page's own path, and the
 * numbers come from the page's own data (/api plus the path), so nobody can put other numbers on a card through
 * its address.
 */

const slug = SLUG_PATTERN
/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- each builder takes the type its own API route returns */
const CARDS: { path: RegExp, card: (data: any) => ShareCard }[] = [
  { path: new RegExp(`^officials/${slug}$`, 'i'), card: (data: OfficialRecord) => officialCard(data, isoToday()) },
  { path: new RegExp(`^donors/${slug}$`, 'i'), card: (data: DonorProfile) => donorCard(data) },
  { path: new RegExp(`^races/[a-z]{2}/${slug}/\\d{4}$`), card: (data: RaceRecord) => raceCard(data) },
  { path: new RegExp(`^bills/${slug}(?:/${slug}){1,2}$`), card: (data: BillPage) => billCard(data) },
  { path: new RegExp(`^lobbying/firms/${slug}$`), card: (data: LobbyFirmProfile) => lobbyFirmCard(data) },
  { path: new RegExp(`^lobbying/${slug}$`), card: (data: LobbyOrgProfile) => lobbyOrganizationCard(data) }
]

/**
 * The card for a page's path and query. A path with an FEC or Bioguide ID gives the path to go to instead, as the
 * page itself does. Fails with the page data's own status, 404 for a page that has no card.
 */
export async function readPageCard(event: H3Event, path: string, query: Record<string, string>): Promise<{ card: ShareCard } | { redirect: string }> {
  const kind = CARDS.find(c => c.path.test(path))
  if (!kind) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  const data = await event.$fetch<Record<string, unknown>>(`/api/${path}`, { query }).catch(rethrow)
  if (typeof data.redirect === 'string') return { redirect: `${path.split('/')[0]}/${data.redirect}?${new URLSearchParams(query)}` }
  return { card: kind.card(data) }
}

/** Passes on the page data's own status, such as 404, in place of a server error. */
function rethrow(error: { statusCode?: number, statusMessage?: string }): never {
  throw createError({ statusCode: error.statusCode ?? 500, statusMessage: error.statusMessage })
}
