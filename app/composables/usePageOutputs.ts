import type { CsvFile } from '~/utils/csv'
import { pageEmbed, type PageEmbed } from '~/utils/embeds'
import { exportPage, type ExportPage } from '~/utils/exports/common'
import type { PageFeed } from '~/utils/feeds'
import { CARD_SIZE, shareCardText, SITE_CARD_ALT, SITE_CARD_PATH, type ShareCard } from '~/utils/shareCards'

/** Where the site is served, for addresses that leave it: share card images and the Page column of CSV files. */
export const useSiteUrl = () => useRuntimeConfig().public.siteUrl

/** What a page offers to take away: its share card, its embed, its CSV files and, for some pages, its RSS feed. */
export interface PageOutputs {
  card: {
    /** Address of the card's picture. */
    image: string
    alt: string
    /** The view the card shows, added to a shared link so it opens the same one. */
    query: Record<string, string>
  }
  embed: PageEmbed
  files: CsvFile[]
  feed: PageFeed | null
}

export interface PageOutputsSource {
  /** The page the card and the files are about, e.g. "/officials/ruben-gallego". */
  path: string
  /** The period or quarter shown. */
  query: Record<string, string>
  /** Goes in the names of the files. */
  name: string
  card: ShareCard
  files: (page: ExportPage) => CsvFile[]
  feed?: PageFeed
}

const cardMeta = (siteUrl: string, image: string, alt: string) => ({
  ogImage: new URL(image, siteUrl).href,
  ogImageAlt: alt,
  ogImageType: 'image/png' as const,
  ogImageWidth: CARD_SIZE.width,
  ogImageHeight: CARD_SIZE.height,
  twitterCard: 'summary_large_image' as const
})

/** The picture that links to the site show, unless a page has a card of its own. */
export function useSiteCard() {
  useSeoMeta({ ogSiteName: 'pac-track', ogType: 'website', ...cardMeta(useSiteUrl(), SITE_CARD_PATH, SITE_CARD_ALT) })
}

/** Builds a page's outputs and points its link previews at its card. Null until the page's data loads. */
export function usePageOutputs(source: () => PageOutputsSource | null) {
  const siteUrl = useSiteUrl()

  const outputs = computed<PageOutputs | null>(() => {
    const page = source()
    return page && {
      card: { image: `/api/cards${page.path}?${new URLSearchParams(page.query)}`, alt: shareCardText(page.card), query: page.query },
      embed: pageEmbed(page.path, page.query, page.card),
      files: page.files(exportPage(siteUrl, page.path, page.query, page.name)),
      feed: page.feed ?? null
    }
  })

  const meta = computed(() => outputs.value && cardMeta(siteUrl, outputs.value.card.image, outputs.value.card.alt))
  useSeoMeta({
    ogTitle: () => source()?.card.title,
    ogImage: () => meta.value?.ogImage,
    ogImageAlt: () => meta.value?.ogImageAlt
  })
  // Lets feed readers and browser extensions find the feed from the page's own address.
  useHead({
    link: () => {
      const feed = outputs.value?.feed
      return feed ? [{ rel: 'alternate', type: 'application/rss+xml', title: `${feed.title} · pac-track`, href: feed.path }] : []
    }
  })

  return outputs
}
