import type { BillPage } from '#shared/types/bill'
import type { DonorProfile } from '#shared/types/donor'
import type { LobbyFirmProfile, LobbyOrgProfile } from '#shared/types/lobbying'
import type { OfficialRecord } from '#shared/types/official'
import type { RaceRecord } from '#shared/types/race'
import { isoToday } from '../../../app/utils/record'
import { billCard, donorCard, lobbyFirmCard, lobbyOrganizationCard, officialCard, raceCard, type ShareCard } from '../../../app/utils/shareCards'

/*
 * Share card pictures. A page's card is at /api/cards plus the page's own path, and reads its numbers from
 * the page's own data (/api plus the path), so nobody can put other numbers on a card through its address.
 * /api/cards/site is the card for every other page.
 */

const SITE_CARD = 'site'

const slug = '[a-z0-9]+(?:-[a-z0-9]+)*'
/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- each builder takes the type its own API route returns */
const CARDS: { path: RegExp, card: (data: any) => ShareCard }[] = [
  { path: new RegExp(`^officials/${slug}$`, 'i'), card: (data: OfficialRecord) => officialCard(data, isoToday()) },
  { path: new RegExp(`^donors/${slug}$`, 'i'), card: (data: DonorProfile) => donorCard(data) },
  { path: new RegExp(`^races/[a-z]{2}/${slug}/\\d{4}$`), card: (data: RaceRecord) => raceCard(data) },
  { path: new RegExp(`^bills/${slug}(?:/${slug}){1,2}$`), card: (data: BillPage) => billCard(data) },
  { path: new RegExp(`^lobbying/firms/${slug}$`), card: (data: LobbyFirmProfile) => lobbyFirmCard(data) },
  { path: new RegExp(`^lobbying/${slug}$`), card: (data: LobbyOrgProfile) => lobbyOrganizationCard(data) }
]

const MINUTE = 60
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** Data changes once a night, after the ingest: the host asks again within the hour, and shows the old card meanwhile. */
const CARD_CACHE = `public, max-age=${5 * MINUTE}, s-maxage=${HOUR}, stale-while-revalidate=${DAY}`

export default defineEventHandler(async (event) => {
  const path = getRouterParam(event, 'path') ?? ''
  const { host } = new URL(useRuntimeConfig(event).public.siteUrl)
  const kind = CARDS.find(c => c.path.test(path))
  const asked = readCardQuery(getQuery(event))
  if ((!kind && path !== SITE_CARD) || !asked) throw createError({ statusCode: 404, statusMessage: 'Not found' })

  const data = kind ? await event.$fetch<Record<string, unknown>>(`/api/${path}`, { query: asked }).catch(rethrow) : null
  // An FEC or Bioguide ID in the path: the page redirects to the person's slug, and so does the card.
  if (typeof data?.redirect === 'string') {
    const query = new URLSearchParams(asked)
    return await sendRedirect(event, `/api/cards/${path.split('/')[0]}/${data.redirect}?${query}`, 301)
  }

  const image = await shareCardImage(kind ? kind.card(data) : null, host)
  setResponseHeaders(event, {
    'Content-Type': 'image/png',
    'Cache-Control': CARD_CACHE,
    'Netlify-Vary': CARD_VARIES_BY
  })
  return image
})

/** Passes on the page data's own status, such as 404, in place of a server error. */
function rethrow(error: { statusCode?: number, statusMessage?: string }): never {
  throw createError({ statusCode: error.statusCode ?? 500, statusMessage: error.statusMessage })
}
