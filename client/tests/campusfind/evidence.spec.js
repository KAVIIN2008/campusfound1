import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { test, expect } from '@playwright/test'
import { registerThroughUi } from './helpers.js'

const evidenceDirectory = resolve(process.cwd(), 'test-results', 'evidence')

test('captures real CampusFind desktop and mobile evidence screenshots', async ({ page }) => {
  await mkdir(evidenceDirectory, { recursive: true })
  const publicScreenshots = [
    { path: '/', file: 'homepage-desktop.png' },
    { path: '/lost', file: 'lost-items-desktop.png' },
    { path: '/found', file: 'found-items-desktop.png' },
    { path: '/login', file: 'login-desktop.png' },
    { path: '/register', file: 'registration-desktop.png' },
  ]

  for (const screenshot of publicScreenshots) {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(screenshot.path)
    await expect(page.locator('h1')).toBeVisible()
    await page.screenshot({
      path: resolve(evidenceDirectory, screenshot.file),
      fullPage: true,
    })
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/lost')
  await expect(page.getByRole('heading', { name: "Find what you've lost." })).toBeVisible()
  await page.screenshot({
    path: resolve(evidenceDirectory, 'lost-items-mobile.png'),
    fullPage: true,
  })

  await page.setViewportSize({ width: 1440, height: 900 })
  await registerThroughUi(page)
  await page.goto('/account')
  await expect(page.getByRole('heading', { name: 'My reports' })).toBeVisible()
  await page.screenshot({
    path: resolve(evidenceDirectory, 'account-desktop.png'),
    fullPage: true,
  })
})
