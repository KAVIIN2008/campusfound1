import { test, expect } from '@playwright/test'
import { mockPublicItemListings, registerThroughUi } from './helpers.js'

test.describe('Lost Items', () => {
  test('shows a loading state, retries failed listing requests, and renders an empty response', async ({
    page,
  }) => {
    await mockPublicItemListings(page, 'LOST')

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
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            message: 'Temporary listing failure.',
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

    await page.goto('/lost')

    // Wait for the lazy page and its initial API data before starting the
    // failure scenario; this prevents the initial request consuming the mock.
    await expect(page.locator('.lost-item-card')).toHaveCount(6)

    const failedResponsePromise = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return url.pathname === '/api/items' &&
        url.searchParams.get('search') === 'retry-test-item' &&
        response.status() === 503
    })

    await page
      .getByLabel('Search by item name or description')
      .fill('retry-test-item')

    await failedResponsePromise

    await expect(page.getByRole('alert')).toContainText(
      'Temporary listing failure.',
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
        name: 'No lost items found.',
      }),
    ).toBeVisible()

    expect(searchRequests).toBe(2)
  })

  test.describe('normal listing behaviour', () => {
    test.beforeEach(async ({ page }) => {
      await mockPublicItemListings(page, 'LOST')
      await page.goto('/lost')
    })

    test('page heading, search, filters and item cards load', async ({
      page,
    }) => {
      await expect(
        page.getByRole('heading', {
          name: "Find what you've lost.",
        }),
      ).toBeVisible()

      await expect(
        page.getByLabel('Search by item name or description'),
      ).toBeVisible()

      await expect(
        page.getByRole('group', { name: 'Item categories' }),
      ).toBeVisible()

      await expect(page.locator('.lost-item-card')).toHaveCount(6)
    })

    test('requests and displays later pages from the server', async ({
      page,
    }) => {
      let requestedPage = 0

      await page.route(/\/api\/items\?/, async (route) => {
        const url = new URL(route.request().url())

        requestedPage = Number(url.searchParams.get('page'))

        const reports = Array.from({ length: 13 }, (_, index) => ({
          id: `page-item-${index}`,
          type: 'LOST',
          name: `Page item ${index + 1}`,
          category: 'Books',
          description: 'A paginated listing fixture.',
          location: 'Campus library',
          reportedAt: new Date(
            Date.UTC(2026, 9, 28 - index),
          ).toISOString(),
          status: 'OPEN',
        }))

        const pageNumber = requestedPage || 1

        const selected = reports.slice(
          (pageNumber - 1) * 12,
          pageNumber * 12,
        )

        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              reports: selected,
              pagination: {
                page: pageNumber,
                limit: 12,
                total: 13,
                totalPages: 2,
                hasNextPage: pageNumber < 2,
                hasPreviousPage: pageNumber > 1,
              },
            },
          }),
        })
      })

      await page.goto('/lost')

      await expect(
        page.getByRole('button', {
          name: 'View details for Page item 1',
          exact: true,
        }),
      ).toBeVisible()

      await page.getByRole('button', {
        name: 'Next',
        exact: true,
      }).click()

      await expect(
        page.getByRole('button', {
          name: 'View details for Page item 13',
          exact: true,
        }),
      ).toBeVisible()

      await expect(page.getByText('Page 2 of 2')).toBeVisible()

      expect(requestedPage).toBe(2)
    })

    test('autumn campus background is loaded', async ({ page }) => {
      const background = await page
        .locator('.lost-page-shell')
        .evaluate((element) =>
          getComputedStyle(element, '::before').backgroundImage,
        )

      expect(background).toContain('campus-background')
    })

    test('search narrows the list and the clear button restores it', async ({
      page,
    }) => {
      const search = page.getByLabel(
        'Search by item name or description',
      )

      await search.fill('headphones')

      await expect(
        page.getByRole('button', {
          name: 'View details for Wireless Headphones',
        }),
      ).toBeVisible()

      await expect(
        page.getByRole('button', {
          name: 'View details for Black Backpack',
        }),
      ).toHaveCount(0)

      await page.getByRole('button', {
        name: 'Clear search',
      }).click()

      await expect(page.locator('.lost-item-card')).toHaveCount(6)
    })

    test('category filtering only shows items in the selected category', async ({
      page,
    }) => {
      await page.getByRole('button', {
        name: 'Bags',
        exact: true,
      }).click()

      await expect(
        page.getByRole('button', {
          name: 'View details for Black Backpack',
        }),
      ).toBeVisible()

      await expect(page.locator('.lost-item-card')).toHaveCount(1)
    })

    test('sort order changes the first visible item', async ({ page }) => {
      const sort = page.locator('.lost-sort-control select')

      await sort.selectOption('oldest')

      await expect(page.locator('.lost-item-card').first()).toHaveAttribute(
        'aria-label',
        'View details for Water Bottle',
      )

      await sort.selectOption('newest')

      await expect(page.locator('.lost-item-card').first()).toHaveAttribute(
        'aria-label',
        'View details for Wireless Headphones',
      )
    })

    test('no-results state and Clear filters are functional', async ({
      page,
    }) => {
      await page
        .getByLabel('Search by item name or description')
        .fill('no-item-with-this-name')

      await expect(
        page.getByRole('heading', {
          name: 'No lost items found.',
        }),
      ).toBeVisible()

      await page.getByRole('button', {
        name: 'Clear filters',
      }).click()

      await expect(page.locator('.lost-item-card')).toHaveCount(6)
    })

    test('item details modal opens and closes with its close button', async ({
      page,
    }) => {
      await page.getByRole('button', {
        name: 'View details for Wireless Headphones',
      }).click()

      const dialog = page.getByRole('dialog')

      await expect(dialog).toBeVisible()

      await expect(
        dialog.getByRole('heading', {
          name: 'Wireless Headphones',
        }),
      ).toBeVisible()

      await expect(dialog.getByText('Recovery support')).toBeVisible()

      await dialog.getByRole('button', {
        name: 'Close dialog',
      }).click()

      await expect(dialog).toBeHidden()
    })

    test('item details modal closes with Escape', async ({ page }) => {
      await page.getByRole('button', {
        name: 'View details for Black Backpack',
      }).click()

      const dialog = page.getByRole('dialog')

      await expect(dialog).toBeVisible()

      await page.keyboard.press('Escape')

      await expect(dialog).toBeHidden()
    })

    test('signed-in users can open the lost report form', async ({ page }) => {
      await registerThroughUi(page)
      await page.goto('/lost')
      await page.getByRole('button', { name: 'Report Lost Item' }).click()

      const dialog = page.getByRole('dialog', { name: 'Report a lost item' })
      await expect(dialog).toBeVisible()
      await expect(dialog.getByLabel('Choose a geotagged JPEG photo')).toBeAttached()
      await expect(dialog.getByRole('button', { name: 'Submit lost report' })).toBeDisabled()
    })
  })
})
