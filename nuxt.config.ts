import { fileURLToPath } from 'node:url'

/** Netlify's own address for the deploy being built: the site in production, the preview's address otherwise. */
const deployUrl = process.env.CONTEXT === 'production' ? process.env.URL : process.env.DEPLOY_PRIME_URL

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui'
  ],

  devtools: {
    enabled: true
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      titleTemplate: '%s · pac-track',
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }]
    }
  },

  css: ['~/assets/css/main.css'],

  colorMode: {
    preference: 'system',
    fallback: 'light',
    storageKey: 'pt-theme'
  },

  ui: {
    eslint: {
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    }
  },

  // Server-only settings for reading the database (server/utils/supabase.ts).
  // Set with NUXT_SUPABASE_URL, NUXT_SUPABASE_ANON_KEY and, in development only,
  // NUXT_DATABASE_URL (a Postgres connection used in place of the Supabase API).
  runtimeConfig: {
    supabaseUrl: '',
    supabaseAnonKey: '',
    databaseUrl: '',
    // Absolute address for share card images and CSV rows. Override with NUXT_PUBLIC_SITE_URL.
    public: {
      siteUrl: deployUrl || 'http://localhost:3000'
    }
  },

  routeRules: {
    // No other site may show our pages in a frame; embeds set a policy of their own (server/utils/framing.ts).
    '/**': { headers: { 'Content-Security-Policy': 'frame-ancestors \'self\'' } },
    '/': { prerender: true },
    '/methodology': { prerender: true },
    '/corrections': { prerender: true },
    '/disclosures': { prerender: true },
    '/privacy': { prerender: true },
    '/settings': { prerender: true },
    '/terms': { prerender: true },
    '/suggest': { redirect: '/report' }
  },

  compatibilityDate: '2026-06-30',

  nitro: {
    // Fonts for share cards and embeds (server/utils/shareCardImage.ts, server/routes/embed/fonts), packed with the server.
    serverAssets: [{
      baseName: 'card-fonts',
      dir: fileURLToPath(new URL('./node_modules/@fontsource', import.meta.url)),
      pattern: '{public-sans,libre-caslon-display,ibm-plex-mono}/files/*-latin{,-ext}-{400,600,800}-normal.woff'
    }]
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  fonts: {
    families: [
      { name: 'Public Sans', provider: 'npm', weights: [400, 500, 600, 700, 800] },
      { name: 'Libre Caslon Display', provider: 'npm', weights: [400] },
      { name: 'IBM Plex Mono', provider: 'npm', weights: [400, 500] }
    ]
  }
})
