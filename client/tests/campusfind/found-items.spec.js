import { Buffer } from 'node:buffer'
import { test, expect } from '@playwright/test'
import { mockPublicItemListings, registerThroughUi } from './helpers.js'

test.describe('Found Items', () => {
  test('reports a failed public request and can retry to an empty state', async ({
    page,
  }) => {
    await mockPublicItemListings(page, 'FOUND')

    let searchRequests = 0

    // Register before navigation. Let the shared fixture handle the initial
    // listing request, and fail only the deliberate search request.
    await page.route(/\/api\/items\?/, async (route) => {
      const url = new URL(route.request().url())

      if (url.searchParams.get('search') !== 'retry-test-item') {
        await route.fallback()
        return
      }

      searchRequests += 1

      if (searchRequests === 1) {
        await route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            message: 'Found listing temporarily unavailable.',
          }),
        })
        return
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            reports: [],
            pagination: {
              page: 1,
              limit: 12,
              total: 0,
              totalPages: 0,
              hasNextPage: false,
              hasPreviousPage: false,
            },
          },
        }),
      })
    })

    await page.goto('/found')

    // Wait for the lazy page and its initial API data before starting the
    // failure scenario; this prevents the initial request consuming the mock.
    await expect(page.locator('.found-item-card')).toHaveCount(6)

    const failedResponsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return url.pathname === '/api/items' &&
        url.searchParams.get('search') === 'retry-test-item' &&
        response.status() === 502
    })

    await page
      .getByLabel('Search found items by name or description')
      .fill('retry-test-item')

    await failedResponsePromise

    await expect(page.getByRole('alert')).toContainText(
      'Found listing temporarily unavailable.',
    )
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()

    const retryResponsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return url.pathname === '/api/items' &&
        url.searchParams.get('search') === 'retry-test-item' &&
        response.status() === 200
    })

    await page.getByRole('button', { name: 'Try again' }).click()

    await retryResponsePromise

    await expect(
      page.getByRole('heading', {
        name: 'No found items available.',
      }),
    ).toBeVisible()

    expect(searchRequests).toBe(2)
  })

  test.describe('normal listing behaviour', () => {
    test.beforeEach(async ({ page }) => {
      await mockPublicItemListings(page, 'FOUND')
      await page.goto('/found')
    })

    test('page heading, search, categories and item cards load', async ({
      page,
    }) => {
      await expect(
        page.getByRole('heading', {
          name: 'Someone found something.',
        }),
      ).toBeVisible()

      await expect(
        page.getByLabel('Search found items by name or description'),
      ).toBeVisible()

      await expect(
        page.getByRole('group', { name: 'Filter by category' }),
      ).toBeVisible()

      await expect(page.locator('.found-item-card')).toHaveCount(6)
    })

    test('shared campus background is loaded', async ({ page }) => {
      const background = await page
        .locator('.found-page-shell')
        .evaluate((element) =>
          getComputedStyle(element, '::before').backgroundImage,
        )

      expect(background).toContain('campus-background')
    })

    test('search and category filters work', async ({ page }) => {
      const search = page.getByLabel(
        'Search found items by name or description',
      )

      await search.fill('bottle')

      await expect(
        page.getByRole('button', {
          name: 'View details for Water Bottle',
        }),
      ).toBeVisible()

      await expect(page.locator('.found-item-card')).toHaveCount(1)

      await search.fill('')

      await page.getByRole('button', {
        name: 'Bags',
        exact: true,
      }).click()

      await expect(
        page.getByRole('button', {
          name: 'View details for Black Backpack',
        }),
      ).toBeVisible()

      await expect(page.locator('.found-item-card')).toHaveCount(1)
    })

    test('sorting switches between oldest and newest found records', async ({
      page,
    }) => {
      const sort = page.locator('.found-sort-control select')

      await sort.selectOption('oldest')

      await expect(page.locator('.found-item-card').first()).toHaveAttribute(
        'aria-label',
        'View details for Wristwatch',
      )

      await sort.selectOption('newest')

      await expect(page.locator('.found-item-card').first()).toHaveAttribute(
        'aria-label',
        'View details for Wireless Headphones',
      )
    })

    test('found item details direct signed-out visitors to sign in before claiming', async ({
      page,
    }) => {
      await page
        .getByRole('button', {
          name: 'View details for Wireless Headphones',
        })
        .click()

      const dialog = page.getByRole('dialog')

      await expect(dialog).toBeVisible()
      await expect(dialog).toContainText('Ownership verification')
      await expect(dialog).toContainText('Submit a claim request')

      await expect(
        dialog.getByRole('button', { name: 'Sign in to Claim' }),
      ).toBeEnabled()
    })

    test('found report modal rejects a non-image file', async ({ page }) => {
      await registerThroughUi(page)
      await page.goto('/found')
      await page.getByRole('button', { name: 'Report Found Item' }).click()
      const dialog = page.getByRole('dialog')

      await dialog.getByLabel('Choose a geotagged JPEG photo').setInputFiles({
        name: 'not-an-image.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('not an image'),
      })

      await expect(dialog.getByRole('alert')).toContainText('Choose an original JPEG photo')
      await expect(dialog.getByRole('button', { name: 'Submit found report' })).toBeDisabled()
    })

    test('a JPEG without GPS metadata supports manual location and report submission', async ({ page }) => {
      await registerThroughUi(page)
      await page.goto('/found')
      await page.getByRole('button', { name: 'Report Found Item' }).click()
      const dialog = page.getByRole('dialog')
      const jpeg = await page.evaluate(() => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 2
        return canvas.toDataURL('image/jpeg').split(',')[1]
      })

      await dialog.getByLabel('Choose a geotagged JPEG photo').setInputFiles({
        name: 'item.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from(jpeg, 'base64'),
      })
      await expect(dialog.getByRole('status')).toContainText('No EXIF metadata was found')
      await dialog.getByLabel('Item name').fill('QA Test Water Bottle')
      await dialog.getByLabel('Category').selectOption('Accessories')
      await dialog.getByLabel('Description').fill('A test-only item for a local E2E run.')
      await dialog.getByLabel('Where was it found?').fill('QA Test Hall')
      await dialog.getByLabel('Date and time found').fill('2026-10-12T09:00')

      await expect(dialog.getByRole('button', { name: 'Submit found report' })).toBeDisabled()
      await dialog.getByRole('checkbox', { name: 'I reviewed the photo and report details.' }).check()
      await expect(dialog.getByRole('button', { name: 'Submit found report' })).toBeEnabled()

      const submitted = page.waitForResponse(response =>
        new URL(response.url()).pathname === '/api/items' && response.request().method() === 'POST',
      )
      await dialog.getByRole('button', { name: 'Submit found report' }).click()
      const response = await submitted
      expect(response.status()).toBe(201)
      const { data } = await response.json()
      expect(data.report).toMatchObject({ type: 'FOUND', location: 'QA Test Hall' })
      expect(data.report.image).toMatch(/^\/api\/items\/photos\//)
      await expect(dialog).toBeHidden()
    })
  })
})
