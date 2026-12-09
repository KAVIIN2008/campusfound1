import { test, expect } from '@playwright/test'

const publicRoutes = ['/', '/lost', '/found', '/login', '/register']

test.describe('Browser console and network health', () => {
  for (const route of publicRoutes) {
    test(route + ' has no unhandled browser errors or HTTP 5xx responses', async ({ page }) => {
      const pageErrors = []
      const consoleErrors = []
      const serverErrors = []
      const expectedSessionChecks = []
      const unexpectedUnauthorizedResponses = []

      page.on('pageerror', (error) => pageErrors.push(error.message))
      page.on('console', (message) => {
        if (message.type() === 'error') {
          const text = message.text()
          // The app intentionally checks the current session on public routes.
          // Chromium logs the expected unauthenticated /api/auth/me 401 as a console error.
          if (!/\b401\b|unauthorized/i.test(text)) {
            consoleErrors.push(text)
          }
        }
      })
      page.on('response', (response) => {
        const url = new URL(response.url())
        if (response.status() >= 500) {
          serverErrors.push(response.status() + ' ' + url.pathname)
        }
        if (response.status() === 401) {
          if (url.pathname === '/api/auth/me' && response.request().method() === 'GET') {
            expectedSessionChecks.push(response.url())
          } else {
            unexpectedUnauthorizedResponses.push(response.status() + ' ' + url.pathname)
          }
        }
      })

      // Keep this local app health check independent of Google's font service.
      await page.route('https://fonts.googleapis.com/**', (route) =>
        route.fulfill({ contentType: 'text/css', body: '' }),
      )
      await page.goto(route)
      await expect(page.locator('h1')).toBeVisible()
      await page.waitForLoadState('networkidle')

      expect(pageErrors, 'Uncaught page errors on ' + route).toEqual([])
      expect(serverErrors, 'HTTP 5xx responses on ' + route).toEqual([])
      expect(consoleErrors, 'Unexpected console errors on ' + route).toEqual([])
      expect(
        unexpectedUnauthorizedResponses,
        'Unexpected HTTP 401 responses on ' + route,
      ).toEqual([])
      expect(
        expectedSessionChecks.length,
        'The app should check the anonymous session on ' + route,
      ).toBeGreaterThan(0)
    })
  }
})
