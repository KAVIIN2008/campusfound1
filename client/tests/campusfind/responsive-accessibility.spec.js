import { test, expect } from '@playwright/test'
import { registerThroughUi } from './helpers.js'

const routes = [
  { path: '/', heading: 'Lost something? Found something?' },
  { path: '/lost', heading: "Find what you've lost." },
  { path: '/found', heading: 'Someone found something.' },
  { path: '/login', heading: 'Welcome back.' },
  { path: '/register', heading: 'Join your campus network.' },
]

test.describe('Responsive layout and accessibility checks', () => {
  test('public pages remain usable at desktop, laptop, tablet and mobile widths', async ({ page }) => {
    const viewports = [
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 375, height: 667 },
    ]

    for (const viewport of viewports) {
      await page.setViewportSize(viewport)
      for (const route of routes) {
        await page.goto(route.path)
        await expect(page.getByRole('heading', { name: route.heading })).toBeVisible()
        const dimensions = await page.evaluate(() => ({
          viewportWidth: document.documentElement.clientWidth,
          contentWidth: document.documentElement.scrollWidth,
        }))
        expect(
          dimensions.contentWidth,
          'Horizontal overflow at ' + viewport.width + 'px on ' + route.path,
        ).toBeLessThanOrEqual(dimensions.viewportWidth + 2)
      }
    }
  })

  test('mobile navigation opens and routes to Lost Items', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const menuButton = page.getByRole('button', { name: 'Open navigation menu' })
    await expect(menuButton).toBeVisible()
    await menuButton.click()

    const mobileNavigation = page.getByRole('navigation', { name: 'Mobile navigation' })
    await expect(mobileNavigation.getByRole('link', { name: 'Lost Items' })).toBeVisible()
    await mobileNavigation.getByRole('link', { name: 'Lost Items' }).click()
    await expect(page).toHaveURL(/\/lost$/)
  })

  test('account dashboard fits a mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await registerThroughUi(page)
    await page.goto('/account')
    await expect(page.getByRole('heading', { name: 'My reports' })).toBeVisible()
    const dimensions = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      contentWidth: document.documentElement.scrollWidth,
    }))
    expect(dimensions.contentWidth).toBeLessThanOrEqual(dimensions.viewportWidth + 2)
  })

  test('public pages expose one main heading, labelled controls and image alt text', async ({ page }) => {
    for (const route of routes) {
      await page.goto(route.path)
      await expect(page.locator('h1')).toHaveCount(1)

      const missingLabels = await page.locator('input:not([type="hidden"]), select, textarea').evaluateAll((elements) => (
        elements
          .filter((element) => (
            !element.labels?.length
            && !element.getAttribute('aria-label')
            && !element.getAttribute('aria-labelledby')
          ))
          .map((element) => element.tagName.toLowerCase() + '[name="' + (element.getAttribute('name') || '') + '"]')
      ))
      expect(missingLabels, 'Unlabelled controls on ' + route.path).toEqual([])

      const missingAlt = await page.locator('img').evaluateAll((images) => (
        images.filter((image) => image.getAttribute('alt') === null).length
      ))
      expect(missingAlt, 'Images missing alt attributes on ' + route.path).toBe(0)
    }
  })
})
