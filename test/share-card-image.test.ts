import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { CARD_SIZE, type ShareCard } from '../app/utils/shareCards'
import { shareCardImage } from '../server/utils/shareCardImage'

const FONTS = fileURLToPath(new URL('../node_modules/@fontsource/', import.meta.url))
/** Set to a folder to keep the pictures and look at them. */
const { SHARE_CARD_DIR } = process.env

const PNG_SIGNATURE = '89504e470d0a1a0a'
/** Where a PNG holds its width and height, four bytes each. */
const PNG_WIDTH_AT = 16
const PNG_HEIGHT_AT = 20

const card = (over: Partial<ShareCard> = {}): ShareCard => ({
  eyebrow: 'U.S. Representative, North Carolina\'s 14th district', title: 'Łucja Ñúñez-O\'Brien', tile: 'ŁÑ', party: 'DEM', pills: ['Incumbent'],
  heading: 'Campaign money, career',
  figures: ['From PACs', 'From individuals', 'Via conduits', 'Outside spending for', 'Outside spending against']
    .map(label => ({ label, value: '$123.45M', stamp: 'As of Dec 20, 2026 · FEC filing 2032630' })),
  note: 'Separate amounts, never added together.',
  ...over
})

beforeAll(() => {
  vi.stubGlobal('useStorage', () => ({ getItemRaw: (file: string) => readFile(FONTS + file) }))
})

describe('shareCardImage', () => {
  it.each<[string, ShareCard | null]>([
    ['site', null],
    ['official', card()],
    ['long-committee-name', card({
      party: undefined, tile: 'MN', eyebrow: 'Political action committee', pills: ['C00002469'],
      title: 'Machinists Non Partisan Political League of the International Association of Machinists & Aerospace Workers'
    })],
    ['four-candidates', card({
      party: undefined, tile: 'NC',
      figures: ['DEM', 'REP', 'LIB', null].map(party => ({ label: 'Alexandria Montgomery-Fitzgerald III · Lost', value: '$1.95M', stamp: 'As of Dec 20, 2026 · FEC filing 2061098', party }))
    })],
    ['nothing-on-file', card({ figures: [], note: 'No campaign finance filings on file for 2026.' })],
    ['unavailable', card({ figures: card().figures.map(f => ({ ...f, value: 'Unavailable', stamp: null })) })]
  ])('draws the %s card at the size link previews ask for', async (name, content) => {
    const png = await shareCardImage(content, 'pac-track.com')
    if (SHARE_CARD_DIR) await writeFile(`${SHARE_CARD_DIR}/${name}.png`, png)
    expect(png.subarray(0, PNG_SIGNATURE.length / 2).toString('hex')).toBe(PNG_SIGNATURE)
    expect({ width: png.readUInt32BE(PNG_WIDTH_AT), height: png.readUInt32BE(PNG_HEIGHT_AT) }).toEqual(CARD_SIZE)
  })
})
