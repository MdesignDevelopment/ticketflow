import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// Windows: run tests from a terminal whose path starts with an upper-case drive letter (C:\…). When the working
// directory is reported as c:\…, Vitest loads itself twice and every suite fails with "reading 'config'".
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
})
