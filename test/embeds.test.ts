import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { embedCode, pageEmbed, themedPath } from '../app/utils/embeds'
import type { ShareCard } from '../app/utils/shareCards'
import { embedMessage, embedPage } from '../server/utils/embedPage'
import { EMBED_POLICY } from '../server/utils/framing'

const SITE = 'https://pac-track.com'
const card: ShareCard = {
  eyebrow: 'U.S. Senator, Arizona', title: 'Pat "<b>" O\'Neil', tile: 'PO', party: 'DEM', pills: ['Incumbent'], heading: 'Campaign money, 2026',
  figures: [
    { label: 'From PACs', value: '$511K', stamp: 'As of Dec 20, 2026 · FEC filing 2032630' },
    { label: 'Outside spending for', value: 'Unavailable', stamp: null }
  ],
  note: 'Separate amounts, never added together.'
}
const page = { theme: 'auto' as const, siteUrl: SITE, pageUrl: `${SITE}/officials/pat-oneil?cycle=2026&x=1` }

describe('embedPage', () => {
  const html = embedPage(card, page)

  it('shows each figure with its stamp, and what is missing in words', () => {
    expect(html).toContain('<dt>From PACs</dt><dd class="value">$511K</dd><dd class="stamp">As of Dec 20, 2026 · FEC filing 2032630</dd>')
    expect(html).toContain('<dd class="value missing">Unavailable</dd></div>')
  })

  it('has no script, and nothing from the data is read as markup', () => {
    expect(html).not.toMatch(/<script|<b>|javascript:/)
    expect(html).toContain('Pat &quot;&lt;b&gt;&quot; O&#39;Neil')
  })

  it('opens every link in a new tab, with the period shown', () => {
    const links = html.match(/<a [^>]*>/g)!
    expect(links).toHaveLength(3)
    for (const a of links) expect(a).toContain('target="_blank" rel="noopener"')
    expect(html).toContain('href="https://pac-track.com/officials/pat-oneil?cycle=2026&amp;x=1"')
  })

  it('uses the design tokens\' colors in light and dark', () => {
    const tokens = readFileSync(new URL('../docs/design/tokens.css', import.meta.url), 'utf8')
    const [light, dark] = tokens.split('.dark {') as [string, string]
    const valueOf = (css: string, name: string) => css.match(new RegExp(`${name}: ([^;]+);`))?.[1]
    const colors = [...html.matchAll(/(--pt-[a-z0-9-]+): light-dark\((#\w+|oklch\([^)]*\)), (#\w+|oklch\([^)]*\))\);/g)]
    expect(colors.length).toBeGreaterThan(5)
    for (const [, name, inLight, inDark] of colors) expect([name, inLight, inDark]).toEqual([name, valueOf(light, name!), valueOf(dark, name!)])
  })

  it('says so when there is no card', () => {
    expect(embedMessage('This card is not on pac-track.', { ...page, pageUrl: SITE })).toContain('<p class="message">This card is not on pac-track.</p>')
  })
})

describe('the code to paste', () => {
  const embed = pageEmbed('/officials/pat-oneil', { cycle: '2026' }, card)

  it('frames the page\'s own card, with a name for screen readers', () => {
    const code = embedCode(SITE, embed, 'auto')
    expect(code).toMatch(/^<iframe src="https:\/\/pac-track\.com\/embed\/officials\/pat-oneil\?cycle=2026" title="[^"]*" [^<]*><\/iframe>$/)
    expect(code).toContain('title="Pat &quot;&lt;b&gt;&quot; O&#39;Neil, Campaign money, 2026, from pac-track"')
  })

  it('adds a theme only when one is picked', () => {
    expect(themedPath(embed, 'auto')).toBe('/embed/officials/pat-oneil?cycle=2026')
    expect(themedPath(embed, 'dark')).toBe('/embed/officials/pat-oneil?cycle=2026&theme=dark')
    expect(themedPath(pageEmbed('/bills/119/s-1582', {}, card), 'light')).toBe('/embed/bills/119/s-1582?theme=light')
  })
})

describe('EMBED_POLICY', () => {
  it('lets any site frame an embed, and lets the embed run and reach nothing', () => {
    expect(EMBED_POLICY).toContain('frame-ancestors *')
    expect(EMBED_POLICY).toContain('default-src \'none\'')
    expect(EMBED_POLICY).not.toMatch(/script-src|allow-scripts|allow-same-origin|allow-forms|allow-top-navigation/)
  })
})
