/*
 * React keys its development/production build off NODE_ENV and only the
 * development build exports `act`, which @testing-library/react needs.
 * Force it so tests behave the same regardless of the host environment.
 */
process.env.NODE_ENV = 'test'

import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [{ find: /^@hskksk\/markdoc-react$/, replacement: resolve(root, 'src/index.ts') }],
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
