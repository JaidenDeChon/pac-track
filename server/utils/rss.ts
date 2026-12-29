/** Writes RSS 2.0 (https://www.rssboard.org/rss-specification). */

export interface FeedItem {
  /** Never changes for the same vote or filing, so a feed reader shows it once. */
  id: string
  title: string
  link: string
  /** What the reader shows, as HTML. Text from the database must go through escapeMarkup first. */
  html: string
  /** ISO day of the vote, or of the newest payment. Empty when no payment has a date. */
  happenedOn: string
  /**
   * True when the item became public the day it happened, as a vote does, and the feed can date it. A filing cannot
   * be dated: the FEC's files give the day of each payment, not the day the filing arrived. Feed readers date
   * an undated item by when they first saw it, which is right for a filing.
   */
  isPublishedThen?: boolean
}

export interface Feed {
  title: string
  description: string
  /** The page the feed follows. */
  link: string
  /** The feed's own address. */
  self: string
  items: FeedItem[]
}

/** Data loads once a night, so a feed reader has no reason to ask more often than twice a day. */
const MINUTES_BETWEEN_READS = 12 * 60

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }

/** Text for use in HTML or XML. Drops the control characters that XML cannot hold. */
export function escapeMarkup(text: string): string {
  // eslint-disable-next-line no-control-regex -- these characters are what XML 1.0 leaves out
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g, c => ENTITIES[c]!)
}

const element = (name: string, text: string, attributes = '') => `<${name}${attributes}>${escapeMarkup(text)}</${name}>`

function itemXml(item: FeedItem): string {
  return [
    '<item>',
    element('title', item.title),
    element('link', item.link),
    element('guid', item.id, ' isPermaLink="false"'),
    ...(item.isPublishedThen ? [element('pubDate', new Date(`${item.happenedOn}T00:00:00Z`).toUTCString())] : []),
    element('description', item.html),
    '</item>'
  ].join('')
}

export function feedXml(feed: Feed): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    element('title', feed.title),
    element('link', feed.link),
    `<atom:link href="${escapeMarkup(feed.self)}" rel="self" type="${FEED_TYPE}"/>`,
    element('description', feed.description),
    element('language', 'en-us'),
    element('ttl', String(MINUTES_BETWEEN_READS)),
    ...feed.items.map(itemXml),
    '</channel>',
    '</rss>',
    ''
  ].join('\n')
}

export const FEED_TYPE = 'application/rss+xml'
