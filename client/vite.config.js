import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
      },
    },
  },
  test: {
    environment: 'jsdom',
    // Keep Vitest unit tests separate from the Playwright E2E suite in tests/campusfind.
    include: ['src/**/*.{test,spec}.{js,jsx}'],
  },
})
