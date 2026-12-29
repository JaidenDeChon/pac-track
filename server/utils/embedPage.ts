import { escapeMarkup } from '#shared/utils/markup'
import type { EmbedTheme } from '../../app/utils/embeds'
import { partyInfo } from '../../app/utils/record'
import type { ShareCard, ShareCardFigure } from '../../app/utils/shareCards'

/*
 * Writes an embed (DESIGN.md, Embeds): a page's share card as plain HTML with no script, for a frame on
 * another site. Colors are the values of docs/design/tokens.css, light then dark.
 */

const COLORS = `
  --pt-paper: light-dark(#F5F6F8, #0D1015);
  --pt-surface: light-dark(#FFFFFF, #151920);
  --pt-surface-2: light-dark(#ECEEF2, #1F242D);
  --pt-ink: light-dark(#141820, #E9EBEF);
  --pt-ink-2: light-dark(#485060, #AAB1BD);
  --pt-rule: light-dark(#D8DCE4, #2A303B);
  --pt-brass: light-dark(#A47418, #D8A645);
  --pt-dem: light-dark(oklch(0.50 0.15 262), oklch(0.72 0.12 262));
  --pt-rep: light-dark(oklch(0.50 0.17 27), oklch(0.72 0.13 27));
  --pt-oth: light-dark(oklch(0.50 0.02 262), oklch(0.72 0.02 262));`

const STYLE = `
@font-face { font-family: "Public Sans"; font-weight: 400; src: url("/embed/fonts/text.woff") format("woff"); font-display: swap }
@font-face { font-family: "Public Sans"; font-weight: 600 800; src: url("/embed/fonts/text-strong.woff") format("woff"); font-display: swap }
@font-face { font-family: "Libre Caslon Display"; src: url("/embed/fonts/display.woff") format("woff"); font-display: swap }
@font-face { font-family: "IBM Plex Mono"; src: url("/embed/fonts/mono.woff") format("woff"); font-display: swap }
:root {${COLORS}
  color-scheme: light dark;
}
:root[data-theme="light"] { color-scheme: light }
:root[data-theme="dark"] { color-scheme: dark }
* { box-sizing: border-box; margin: 0 }
body { min-height: 100vh; display: flex; flex-direction: column; border: 1px solid var(--pt-rule); background: var(--pt-paper); color: var(--pt-ink); font: 14px/1.4 "Public Sans", system-ui, sans-serif }
body::before { content: ""; height: 8px; border-top: 5px solid var(--pt-brass); border-bottom: 1px solid var(--pt-ink) }
a { color: inherit; text-underline-offset: 3px }
a:focus-visible { outline: 2px solid var(--pt-brass); outline-offset: 2px; border-radius: 2px }
main { flex: 1; padding: 14px 12px }
header { display: flex; align-items: center; gap: 14px }
.tile { flex: none; display: grid; place-items: center; width: 64px; height: 64px; border-radius: 10px; background: var(--pt-ink); color: var(--pt-paper); font: 28px "Libre Caslon Display", Georgia, serif }
.tile.person { background: var(--pt-surface-2); color: var(--pt-ink-2); border-bottom: 4px solid var(--party) }
.eyebrow { font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--pt-ink-2) }
h1 { font: 400 26px/1.1 "Libre Caslon Display", Georgia, serif; overflow-wrap: anywhere }
h1 a { text-decoration: none }
h1 a:hover { text-decoration: underline }
.pills { font-size: 12px; color: var(--pt-ink-2) }
h2 { margin: 14px 0 6px; font-size: 15px; font-weight: 800 }
dl { border: 1px solid var(--pt-rule); border-radius: 10px; background: var(--pt-surface) }
dl > div { display: grid; grid-template-columns: 1fr auto; gap: 0 12px; padding: 8px 10px }
dl > div + div { border-top: 1px solid var(--pt-rule) }
dt { color: var(--pt-ink-2) }
.value { font-size: 17px; font-weight: 600; line-height: 1.2; text-align: right; font-variant-numeric: tabular-nums }
.missing { font-size: 14px; color: var(--pt-ink-2) }
.stamp { grid-column: 1 / -1; font: 11px/1.5 "IBM Plex Mono", ui-monospace, monospace; color: var(--pt-ink-2) }
.note { margin-top: 8px; font-size: 12px; color: var(--pt-ink-2) }
.party { display: inline-grid; place-items: center; width: 17px; height: 17px; margin-right: 6px; border-radius: 50%; background: var(--party); color: var(--pt-surface); font-size: 11px; font-weight: 600 }
.dem { --party: var(--pt-dem) } .rep { --party: var(--pt-rep) } .oth { --party: var(--pt-oth) }
footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border-top: 1px solid var(--pt-rule); font-size: 13px }
.mark { display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 800; text-decoration: none }
.mark svg { width: 15px; fill: var(--pt-brass) }
.message { display: grid; place-items: center; min-height: 100px; text-align: center }`

/** The star of AppMark. */
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.9 7.1.6-5.4 4.7 1.7 7.1L12 17.6 5.7 21.3l1.7-7.1L2 9.5l7.1-.6z"/></svg>'

const PARTY_CLASS = { 'p-dem': 'dem', 'p-rep': 'rep', 'p-oth': 'oth' }

/** Opens in a new tab: a link that opened inside the frame would put the whole page in it. */
const link = (href: string, content: string, className = '') =>
  `<a href="${escapeMarkup(href)}" target="_blank" rel="noopener"${className && ` class="${className}"`}>${content}</a>`

function figure({ label, value, stamp, party }: ShareCardFigure): string {
  const { letter, cls } = partyInfo(party)
  const chip = party === undefined ? '' : `<span class="party ${PARTY_CLASS[cls]}">${escapeMarkup(letter)}</span>`
  return `<div><dt>${chip}${escapeMarkup(label)}</dt>`
    + `<dd class="value${stamp ? '' : ' missing'}">${escapeMarkup(value)}</dd>`
    + (stamp ? `<dd class="stamp">${escapeMarkup(stamp)}</dd>` : '')
    + '</div>'
}

function cardBody(card: ShareCard, pageUrl: string): string {
  const isPerson = card.party !== undefined
  const { name, cls } = partyInfo(card.party)
  const pills = [...(isPerson ? [name] : []), ...card.pills].join(' · ')
  return `<header><div class="tile${isPerson ? ` person ${PARTY_CLASS[cls]}` : ''}" aria-hidden="true">${escapeMarkup(card.tile)}</div>`
    + `<div><p class="eyebrow">${escapeMarkup(card.eyebrow)}</p><h1>${link(pageUrl, escapeMarkup(card.title))}</h1><p class="pills">${escapeMarkup(pills)}</p></div></header>`
    + `<h2>${escapeMarkup(card.heading)}</h2>`
    + (card.figures.length ? `<dl>${card.figures.map(figure).join('')}</dl>` : '')
    + `<p class="note">${escapeMarkup(card.note)}</p>`
}

interface EmbedPage {
  title: string
  theme: EmbedTheme
  /** What the footer's links open: the page the card is from. */
  pageUrl: string
  siteUrl: string
  body: string
}

function embedHtml({ title, theme, pageUrl, siteUrl, body }: EmbedPage): string {
  return `<!DOCTYPE html>
<html lang="en" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeMarkup(title)} · pac-track</title>
<style>${STYLE}</style>
</head>
<body>
<main>${body}</main>
<footer>${link(siteUrl, `${STAR}pac-track`, 'mark')}${link(pageUrl, 'Full page and sources')}</footer>
</body>
</html>
`
}

export const embedPage = (card: ShareCard, page: Omit<EmbedPage, 'title' | 'body'>): string =>
  embedHtml({ ...page, title: card.title, body: cardBody(card, page.pageUrl) })

/** Shown in the frame when there is no card, so a site that holds an old address doesn't show a broken frame. */
export const embedMessage = (message: string, page: Omit<EmbedPage, 'title' | 'body'>): string =>
  embedHtml({ ...page, title: message, body: `<p class="message">${escapeMarkup(message)}</p>` })
