import { test, expect } from '@playwright/test'

test.describe('Homepage and navigation', () => {
  test('homepage displays CampusFind branding and the main message', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/CampusFind/)
    await expect(page.getByRole('link', { name: 'CampusFind home' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Lost something? Found something?' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Lost Items', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Found Items', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Matched', exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Login' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Register' })).toBeVisible()
  })

  test('main navigation opens the Lost and Found pages', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Lost Items', exact: true }).click()
    await expect(page).toHaveURL(/\/lost$/)
    await expect(page.getByRole('heading', { name: "Find what you've lost." })).toBeVisible()

    await page.getByRole('link', { name: 'Found Items', exact: true }).click()
    await expect(page).toHaveURL(/\/found$/)
    await expect(page.getByRole('heading', { name: 'Someone found something.' })).toBeVisible()
  })

  test('main navigation opens the Matched page', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('link', { name: 'Matched', exact: true }).click()
    await expect(page).toHaveURL(/\\/matched$/)
    await expect(page.getByRole('heading', { name: 'Lost meets found.' })).toBeVisible()
  })

  test('homepage campus background asset is present', async ({ page }) => {
    await page.goto('/')
    const background = await page.locator('.site-shell#home').evaluate((element) => (
      getComputedStyle(element).getPropertyValue('--campus-background')
    ))
    expect(background).toContain('campus-background')
  })
})
