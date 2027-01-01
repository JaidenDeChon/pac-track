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
    databaseUrl: ''
  },

  routeRules: {
    '/': { prerender: true },
    '/methodology': { prerender: true },
    '/coverage': { prerender: true },
    '/corrections': { prerender: true },
    '/disclosures': { prerender: true },
    '/privacy': { prerender: true },
    '/settings': { prerender: true },
    '/terms': { prerender: true },
    '/suggest': { redirect: '/report' }
  },

  compatibilityDate: '2026-06-30',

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
