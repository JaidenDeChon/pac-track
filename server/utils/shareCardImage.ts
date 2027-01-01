import { Resvg } from '@resvg/resvg-js'
import satori, { type Font } from 'satori'
import { CARD_SIZE, SITE_CARD_NOTE, SITE_CARD_TITLE, type ShareCard, type ShareCardFigure } from '../../app/utils/shareCards'
import { partyInfo, type PartyInfo } from '../../app/utils/record'

/*
 * Draws a share card as a PNG (DESIGN.md, Share cards). Satori lays out a small tree of flex boxes with the
 * site's own fonts and resvg turns the result into pixels, so no browser is needed on the server.
 */

/** Light theme values of docs/design/tokens.css. Satori reads no CSS variables or oklch(), so party colors are their hex equals. */
const COLOR = {
  paper: '#F5F6F8', surface: '#FFFFFF', tile: '#ECEEF2',
  ink: '#141820', ink2: '#485060', ink3: '#697184', rule: '#D8DCE4', brass: '#A47418'
}
const PARTY_COLOR: Record<PartyInfo['cls'], { solid: string, tint: string }> = {
  'p-dem': { solid: '#305EB7', tint: '#E5EFFF' },
  'p-rep': { solid: '#B02B27', tint: '#FFE9E6' },
  'p-oth': { solid: '#5D646F', tint: '#EDEEF2' }
}

/** The star of AppMark. */
const STAR = 'M12 2l2.9 6.9 7.1.6-5.4 4.7 1.7 7.1L12 17.6 5.7 21.3l1.7-7.1L2 9.5l7.1-.6z'

const MARGIN = 56
const HERO_TILE = 168
/** Longest titles that fit each size on two lines, largest size first. */
const TITLE_SIZES = [{ upTo: 26, size: 76 }, { upTo: 52, size: 58 }, { upTo: 90, size: 46 }]
const SMALLEST_TITLE = 36
/** Figures shrink as more share the row. */
const VALUE_SIZES: Record<number, number> = { 1: 64, 2: 60, 3: 52, 4: 44 }
const SMALLEST_VALUE = 38
/** "Unavailable" and the like, in words rather than an amount. */
const MISSING_VALUE = 30
/** With this many figures labels can wrap, so all of them keep room for two lines and the amounts line up. */
const NARROW_FIGURES = 4
const TWO_LABEL_LINES = 52

/** Each family, then the same face's file of less common letters, such as "Ł". */
const FONT = { text: 'text, text-more', display: 'display, display-more', mono: 'mono' }

type Style = Record<string, string | number>
interface Box {
  type: string
  props: Record<string, unknown>
}
type Child = Box | string | null

const box = (style: Style, ...children: Child[]): Box =>
  ({ type: 'div', props: { style: { display: 'flex', boxSizing: 'border-box', ...style }, children: children.filter(c => c !== null) } })
const column = (style: Style, ...children: Child[]) => box({ flexDirection: 'column', ...style }, ...children)

const star = (size: number): Box =>
  ({ type: 'svg', props: { width: size, height: size, viewBox: '0 0 24 24', children: [{ type: 'path', props: { d: STAR, fill: COLOR.brass } }] } })

const pill = (text: string) =>
  box({ padding: '4px 14px', border: `1px solid ${COLOR.rule}`, borderRadius: 999, fontSize: 20, color: COLOR.ink2 }, text)

function partyLetter(party: string | null, size: number) {
  const { letter, cls } = partyInfo(party)
  return box({
    width: size, height: size, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 999,
    backgroundColor: PARTY_COLOR[cls].solid, color: COLOR.surface, fontSize: size * 0.6, fontWeight: 600
  }, letter)
}

function partyPill(party: string | null) {
  const { name, cls } = partyInfo(party)
  return box({ alignItems: 'center', gap: 8, padding: '4px 14px 4px 5px', borderRadius: 999, backgroundColor: PARTY_COLOR[cls].tint, fontSize: 20, fontWeight: 600 },
    partyLetter(party, 26), name)
}

function hero(card: ShareCard) {
  const isPerson = card.party !== undefined
  const titleSize = TITLE_SIZES.find(t => card.title.length <= t.upTo)?.size ?? SMALLEST_TITLE
  const tile: Style = isPerson
    ? { backgroundColor: COLOR.tile, color: COLOR.ink3, borderBottom: `8px solid ${PARTY_COLOR[partyInfo(card.party).cls].solid}` }
    : { backgroundColor: COLOR.ink, color: COLOR.paper }
  return box({ alignItems: 'center', gap: 32 },
    box({ width: HERO_TILE, height: HERO_TILE, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 14, fontFamily: FONT.display, fontSize: 72, ...tile }, card.tile),
    column({ flex: 1, gap: 8 },
      box({ fontSize: 20, fontWeight: 600, letterSpacing: 1.6, textTransform: 'uppercase', color: COLOR.ink3 }, card.eyebrow),
      box({ fontFamily: FONT.display, fontSize: titleSize, lineHeight: 1.08 }, card.title),
      box({ flexWrap: 'wrap', gap: 8, marginTop: 4 }, isPerson ? partyPill(card.party ?? null) : null, ...card.pills.map(pill))
    )
  )
}

function figureCell(figure: ShareCardFigure, count: number, isFirst: boolean) {
  const valueSize = VALUE_SIZES[count] ?? SMALLEST_VALUE
  const [asOf, source] = figure.stamp?.split(' · ') ?? []
  return column({ flex: 1, padding: '18px 20px', borderLeft: isFirst ? 'none' : `1px solid ${COLOR.rule}` },
    box({ alignItems: 'flex-start', gap: 8, minHeight: count < NARROW_FIGURES ? 0 : TWO_LABEL_LINES, fontSize: 20, lineHeight: 1.25, color: COLOR.ink2 },
      figure.party === undefined ? null : partyLetter(figure.party, 24),
      box({ flex: 1 }, figure.label)),
    box({ marginTop: 6, fontSize: figure.stamp ? valueSize : Math.min(valueSize, MISSING_VALUE), color: figure.stamp ? COLOR.ink : COLOR.ink3, fontWeight: 600, letterSpacing: -0.5 }, figure.value),
    figure.stamp
      ? column({ marginTop: 10, fontFamily: FONT.mono, fontSize: 15, lineHeight: 1.4, color: COLOR.ink2 }, box({}, asOf ?? ''), box({ wordBreak: 'break-word' }, source ?? ''))
      : null)
}

function figures(card: ShareCard) {
  return column({ gap: 12 },
    box({ fontSize: 24, fontWeight: 800, letterSpacing: -0.4 }, card.heading),
    card.figures.length
      ? box({ border: `1px solid ${COLOR.rule}`, borderRadius: 14, backgroundColor: COLOR.surface }, ...card.figures.map((f, i) => figureCell(f, card.figures.length, i === 0)))
      : null,
    box({ fontSize: 18, color: COLOR.ink2 }, card.note))
}

function wordmark(host: string) {
  return box({ alignItems: 'center', justifyContent: 'space-between' },
    box({ alignItems: 'center', gap: 10, fontSize: 28, fontWeight: 800, letterSpacing: -0.6 }, star(26), 'pac-track'),
    box({ fontSize: 20, color: COLOR.ink3 }, host))
}

/** A thick brass rule over a thin ink one, as on old ledgers and banknotes. */
const doubleRule = () => column({ gap: 4 },
  box({ height: 10, backgroundColor: COLOR.brass }),
  box({ height: 2, backgroundColor: COLOR.ink }))

/** The page frame: the double rule across the top, and the wordmark at the foot. */
function frame(host: string, ...content: Child[]) {
  return column({ ...CARD_SIZE, backgroundColor: COLOR.paper, color: COLOR.ink, fontFamily: FONT.text },
    doubleRule(),
    column({ flex: 1, justifyContent: 'space-between', padding: `36px ${MARGIN}px 32px` }, ...content, wordmark(host)))
}

const cardTree = (card: ShareCard, host: string) => frame(host, hero(card), figures(card))

/** The card for pages with no card of their own. */
const siteTree = (host: string) => frame(host,
  column({ flex: 1, justifyContent: 'center', gap: 24 },
    star(72),
    box({ fontFamily: FONT.display, fontSize: 88, lineHeight: 1.05 }, SITE_CARD_TITLE),
    box({ fontSize: 30, color: COLOR.ink2 }, SITE_CARD_NOTE)))

const FONT_FILES: { name: string, weight: Font['weight'], file: string }[] = [
  { name: 'text', weight: 400, file: 'public-sans/files/public-sans-latin-400-normal.woff' },
  { name: 'text', weight: 600, file: 'public-sans/files/public-sans-latin-600-normal.woff' },
  { name: 'text', weight: 800, file: 'public-sans/files/public-sans-latin-800-normal.woff' },
  { name: 'display', weight: 400, file: 'libre-caslon-display/files/libre-caslon-display-latin-400-normal.woff' },
  { name: 'mono', weight: 400, file: 'ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff' },
  { name: 'text-more', weight: 600, file: 'public-sans/files/public-sans-latin-ext-600-normal.woff' },
  { name: 'display-more', weight: 400, file: 'libre-caslon-display/files/libre-caslon-display-latin-ext-400-normal.woff' }
]

let fonts: Promise<Font[]> | undefined
const loadFonts = () => fonts ??= Promise.all(FONT_FILES.map(async ({ name, weight, file }) => {
  const data = await useStorage('assets:card-fonts').getItemRaw<Buffer>(file)
  if (!data) throw new Error(`Share card font not found: ${file}`)
  return { name, weight, style: 'normal' as const, data }
})).catch((error) => {
  // Try again for the next card in place of keeping the failure.
  fonts = undefined
  throw error
})

/** The PNG for a card, or for the site when there is none. `host` is the address printed on it. */
export async function shareCardImage(card: ShareCard | null, host: string): Promise<Buffer> {
  const tree = card ? cardTree(card, host) : siteTree(host)
  const svg = await satori(tree as Parameters<typeof satori>[0], { ...CARD_SIZE, fonts: await loadFonts() })
  return new Resvg(svg, { font: { loadSystemFonts: false } }).render().asPng()
}
