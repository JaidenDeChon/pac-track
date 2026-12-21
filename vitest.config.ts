import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Nuxt's alias for shared/, which app code imports from.
  resolve: { alias: { '#shared': fileURLToPath(new URL('./shared', import.meta.url)) } },
  test: {
    include: ['test/**/*.test.ts'],
    // Database tests need Postgres; run them with `pnpm test:db`.
    exclude: ['test/db/**', '**/node_modules/**']
  }
})
