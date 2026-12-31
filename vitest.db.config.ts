import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Nuxt's alias for shared/, which server code imports from.
  resolve: { alias: { '#shared': fileURLToPath(new URL('./shared', import.meta.url)) } },
  test: {
    include: ['test/db/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000
  }
})
