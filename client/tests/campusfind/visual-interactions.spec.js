import { test, expect } from '@playwright/test'
import { mockPublicItemListings, registerThroughUi } from './helpers.js'

async function expectOnlyOtherCardsBlurred(page, gridSelector, wrapperSelector, contentSelector) {
  const grid = page.locator(gridSelector)
  await expect(grid).toHaveClass(/has-spotlight/)
  const highlighted = page.locator(wrapperSelector + '.is-spotlighted')
  const others = page.locator(wrapperSelector + ':not(.is-spotlighted)')
  await expect(highlighted).toHaveCount(1)
  await expect(others.first()).toBeVisible()

  const highlightedFilter = await highlighted.evaluate((element) => getComputedStyle(element).filter)
  const otherFilter = await others.first().evaluate((element) => getComputedStyle(element).filter)
  const contentFilter = await page.locator(contentSelector).evaluate((element) => getComputedStyle(element).filter)

  expect(highlightedFilter).toBe('none')
  expect(otherFilter).toContain('blur')
  expect(contentFilter).toBe('none')
}

test.describe('Spotlight, navbar and motion interactions', () => {
  test('Lost page blurs only neighbouring cards on pointer hover', async ({ page }) => {
    await mockPublicItemListings(page, 'LOST')
    await page.goto('/lost')
    await page.locator('.lost-item-card').first().hover()
    await expectOnlyOtherCardsBlurred(page, '.lost-item-grid', '.lost-item-wrapper', '.lost-page-hero h1')

    const searchFilter = await page.locator('.lost-search-box').evaluate((element) => getComputedStyle(element).filter)
    expect(searchFilter).toBe('none')
    await page.mouse.move(0, 0)
    await expect(page.locator('.lost-item-grid')).not.toHaveClass(/has-spotlight/)
  })

  test('Lost page keyboard focus highlights one card without blurring controls', async ({ page }) => {
    await mockPublicItemListings(page, 'LOST')
    await page.goto('/lost')
    await page.locator('.lost-item-card').first().focus()
    await expectOnlyOtherCardsBlurred(page, '.lost-item-grid', '.lost-item-wrapper', '.lost-page-hero h1')
    await expect(page.getByLabel('Search by item name or description')).toBeVisible()
  })

  test('Found page blurs only neighbouring cards on pointer hover', async ({ page }) => {
    await mockPublicItemListings(page, 'FOUND')
    await page.goto('/found')
    await page.locator('.found-item-card').first().hover()
    await expectOnlyOtherCardsBlurred(page, '.found-item-grid', '.found-item-wrapper', '.found-page-hero h1')

    const searchFilter = await page.locator('.found-search-box').evaluate((element) => getComputedStyle(element).filter)
    expect(searchFilter).toBe('none')
  })

  test('Found page keyboard focus highlights one card without blurring controls', async ({ page }) => {
    await mockPublicItemListings(page, 'FOUND')
    await page.goto('/found')
    await page.locator('.found-item-card').first().focus()
    await expectOnlyOtherCardsBlurred(page, '.found-item-grid', '.found-item-wrapper', '.found-page-hero h1')
    await expect(page.getByLabel('Search found items by name or description')).toBeVisible()
  })

  test('notification bell rings on hover and profile/notification panels open', async ({ page }) => {
    await registerThroughUi(page)
    const notificationButton = page.getByRole('button', { name: 'Notifications' })
    await notificationButton.hover()
    const animationName = await notificationButton.locator('svg').evaluate(
      (element) => getComputedStyle(element).animationName,
    )
    expect(animationName).toContain('notification-bell-ring')

    await notificationButton.click()
    await expect(page.getByRole('region', { name: 'Notifications' })).toBeVisible()
    await page.getByRole('button', { name: 'Open profile menu' }).click()
    await expect(page.getByRole('region', { name: 'Account menu' })).toBeVisible()
    await expect(page.getByText('My Profile')).toBeVisible()
  })

  test('reduced-motion preference disables the bell animation', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    await registerThroughUi(page)
    const notificationButton = page.getByRole('button', { name: 'Notifications' })
    await notificationButton.hover()
    const animationName = await notificationButton.locator('svg').evaluate(
      (element) => getComputedStyle(element).animationName,
    )
    expect(animationName).toBe('none')
    await context.close()
  })
})
