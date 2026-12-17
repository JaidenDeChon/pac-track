import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Database tests need Postgres; run them with `pnpm test:db`.
    exclude: ['test/db/**', '**/node_modules/**']
  }
})
