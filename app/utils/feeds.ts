/*
 * RSS feeds (DESIGN.md, RSS feeds): one per official and one per donor. The server builds them
 * (server/utils/feedItems.ts); pages link to them from the Follow dialog and from their head.
 */

export interface PageFeed {
  /** Path of the feed, e.g. "/officials/ruben-gallego/feed.xml". */
  path: string
  title: string
  /** What the feed lists. */
  about: string
}

const PACS_ONLY = 'Individual donors are not listed.'

export const officialFeed = (slug: string, name: string): PageFeed => ({
  path: `/officials/${slug}/feed.xml`,
  title: name,
  about: `Roll-call votes by ${name}, contributions from PACs and other committees, and outside spending. ${PACS_ONLY}`
})

export const donorFeed = (slug: string, name: string): PageFeed => ({
  path: `/donors/${slug}/feed.xml`,
  title: name,
  about: `Contributions to candidates by ${name}, and its outside spending. ${PACS_ONLY}`
})
