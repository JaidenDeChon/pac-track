import { FONT_FILE } from '../../../utils/fontFile'

/** The embeds' fonts, from the files packed for share cards (nitro.serverAssets in nuxt.config.ts). */
const FONTS: Record<string, string> = {
  'text.woff': FONT_FILE.text,
  'text-strong.woff': FONT_FILE.textStrong,
  'display.woff': FONT_FILE.display,
  'mono.woff': FONT_FILE.mono
}

const MONTH_SECONDS = 30 * 24 * 60 * 60

export default defineEventHandler(async (event) => {
  const file = FONTS[getRouterParam(event, 'file') ?? '']
  const font = file && await useStorage('assets:card-fonts').getItemRaw<Buffer>(file)
  if (!font) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  setResponseHeaders(event, {
    'Content-Type': 'font/woff',
    'Cache-Control': `public, max-age=${MONTH_SECONDS}`,
    // An embed has an origin of its own (EMBED_POLICY), so its fonts come from another site as the browser sees it.
    'Access-Control-Allow-Origin': '*'
  })
  return font
})
