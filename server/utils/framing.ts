/*
 * Which sites may show our pages in a frame. Pages can be framed by the site itself only (routeRules in
 * nuxt.config.ts): a page with buttons, framed out of sight on another site, can be used to trick a reader into
 * pressing them. Embeds are made for other sites, and hold nothing to press but links.
 */

/**
 * An embed's own policy, in place of the site's. Any site may frame it. In return it runs no script, sends nothing,
 * and loads nothing but its fonts. `sandbox` gives it an origin of its own, so it can't read what this site saves in
 * the reader's browser, and lets it only open links in a new tab.
 */
export const EMBED_POLICY = [
  'default-src \'none\'',
  'style-src \'unsafe-inline\'',
  'font-src \'self\'',
  'base-uri \'none\'',
  'form-action \'none\'',
  'frame-ancestors *',
  'sandbox allow-popups allow-popups-to-escape-sandbox'
].join('; ')
