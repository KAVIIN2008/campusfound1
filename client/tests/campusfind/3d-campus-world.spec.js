import { test, expect } from '@playwright/test'

test.describe('experimental 3D campus preview', () => {
  test('3D route mounts a visible canvas and its navigation HUD', async ({ page }) => {
    // The route should keep working even when the optional external avatar host is unavailable.
    await page.route('https://models.codelove.in/**', (route) => route.abort())

    await page.goto('/campus-world', { waitUntil: 'domcontentloaded' })

    await expect(page.locator('.campus-world-page')).toBeVisible()
    await expect(page.locator('canvas')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Exit 3D preview' })).toHaveAttribute('href', '/')
    await expect(page.getByRole('status')).toContainText('Walk toward one of the four glowing portals')

    const canvasSize = await page.locator('canvas').evaluate((canvas) => {
      const rect = canvas.getBoundingClientRect()
      return { width: rect.width, height: rect.height }
    })
    expect(canvasSize.width).toBeGreaterThan(0)
    expect(canvasSize.height).toBeGreaterThan(0)

    const hasWebGLContext = await page.locator('canvas').evaluate((canvas) => (
      Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
    ))
    expect(hasWebGLContext).toBe(true)
  })

  test('landing page exposes the opt-in 3D preview without replacing regular navigation', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('link', { name: /Enter 3D campus/ })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Lost Items', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Found Items', exact: true })).toBeVisible()

    await page.getByRole('link', { name: /Enter 3D campus/ }).click()
    await expect(page).toHaveURL(/\/campus-world$/)
    await expect(page.locator('canvas')).toBeVisible()
  })
})
