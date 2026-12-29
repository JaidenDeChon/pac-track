import type { H3Event } from 'h3'
import { FEC_NOTICE, FEC_NOTICE_CITATION } from '../../app/utils/fecNotice'
import type { PageFeed } from '../../app/utils/feeds'
import { FEED_TYPE, feedXml, type FeedItem } from './rss'

const FEED_FILE = '/feed.xml'
const NOT_FOUND = 404

/** Answers with a page's feed as RSS. `read` gets the site's address and the page's slug. */
export async function feedResponse(
  event: H3Event,
  describe: (slug: string, name: string) => PageFeed,
  read: (event: H3Event, site: string, slug: string) => Promise<{ name: string, items: FeedItem[] } | null>
): Promise<string> {
  const site = new URL(useRuntimeConfig(event).public.siteUrl).origin
  const slug = (getRouterParam(event, 'slug') ?? '').toLowerCase()
  const found = isSlug(slug) ? await read(event, site, slug) : null
  if (!found) throw createError({ statusCode: NOT_FOUND, statusMessage: 'Not found' })

  const feed = describe(slug, found.name)
  setResponseHeaders(event, { 'Content-Type': `${FEED_TYPE}; charset=utf-8`, 'Cache-Control': NIGHTLY_CACHE_CONTROL })
  return feedXml({
    title: `${feed.title} · pac-track`,
    description: `${feed.about} Every amount has its data date and filing. ${FEC_NOTICE} (${FEC_NOTICE_CITATION}).`,
    link: site + feed.path.slice(0, -FEED_FILE.length),
    self: site + feed.path,
    items: found.items
  })
}

const MAX_SLUG_LENGTH = 160
const isSlug = (text: string) => text.length <= MAX_SLUG_LENGTH && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(text)
