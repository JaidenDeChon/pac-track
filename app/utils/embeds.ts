import type { ShareCard } from './shareCards'

/*
 * Embeds (DESIGN.md, Embeds): a page's share card as a small web page for a frame on another site. The server
 * writes it (server/utils/embedPage.ts); the Share dialog gives the code to paste.
 */

export const EMBED_THEMES = ['auto', 'light', 'dark'] as const
export type EmbedTheme = typeof EMBED_THEMES[number]
export const DEFAULT_THEME: EmbedTheme = 'auto'
export const EMBED_THEME_LABEL: Record<EmbedTheme, string> = { auto: 'Match the reader\'s device', light: 'Light', dark: 'Dark' }

export interface PageEmbed {
  /** Path and query of the embed, without a theme. */
  path: string
  /** Names the frame for screen readers. */
  title: string
  height: number
}

/** Pixels. A frame can't grow with what is in it, so the code gives each card the height it needs on a phone. */
export const EMBED_WIDTH = 600
const FRAME_HEIGHT = 320
const FIGURE_HEIGHT = 62

export function pageEmbed(path: string, query: Record<string, string>, card: ShareCard): PageEmbed {
  const search = new URLSearchParams(query).toString()
  return {
    path: `/embed${path}${search && `?${search}`}`,
    title: `${card.title}, ${card.heading}, from pac-track`,
    height: FRAME_HEIGHT + card.figures.length * FIGURE_HEIGHT
  }
}

/** The embed's path with the theme spelled out, unless it is the default. */
export function themedPath(embed: PageEmbed, theme: EmbedTheme): string {
  if (theme === DEFAULT_THEME) return embed.path
  return `${embed.path}${embed.path.includes('?') ? '&' : '?'}theme=${theme}`
}

const attribute = (text: string) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

/** The code to paste into another site. */
export function embedCode(siteUrl: string, embed: PageEmbed, theme: EmbedTheme): string {
  const src = new URL(themedPath(embed, theme), siteUrl).href
  return `<iframe src="${attribute(src)}" title="${attribute(embed.title)}" width="${EMBED_WIDTH}" height="${embed.height}" style="max-width: 100%; border: 0" loading="lazy"></iframe>`
}
