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

test('Found camera and opt-in AI preserve edits and upload only after review', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.context().grantPermissions(['geolocation'])
  await page.context().setGeolocation({ latitude: 10.91278, longitude: 76.98745, accuracy: 20 })
  await page.route('https://photon.komoot.io/reverse?*', async route => {
    const url = new URL(route.request().url())
    expect(url.searchParams.get('lat')).toBe('10.913')
    expect(url.searchParams.get('lon')).toBe('76.987')
    await route.fulfill({ json: { features: [{ properties: { name: 'Campus Library' } }] } })
  })
  await page.addInitScript(() => {
    window.testCameraStops = 0
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 32
      const context = canvas.getContext('2d')
      context.fillStyle = 'blue'
      context.fillRect(0, 0, 32, 32)
      const stream = canvas.captureStream(10)
      const frames = setInterval(() => context.fillRect(0, 0, 32, 32), 100)
      for (const track of stream.getTracks()) {
        const stop = track.stop.bind(track)
        track.stop = () => {
          clearInterval(frames)
          window.testCameraStops += 1
          stop()
        }
        track.requestFrame()
      }
      return stream
    }
  })
  await registerThroughUi(page)
  await page.goto('/found')
  const attempts = { analyze: 0, upload: 0, reports: 0 }
  await page.route('**/api/items/photos/analyze', async route => {
    attempts.analyze += 1
    if (attempts.analyze === 1) {
      await route.fulfill({ status: 503, json: { message: 'Enter the item details manually.' } })
      return
    }
    await route.fulfill({
      json: { success: true, data: { name: 'Blue backpack', category: 'Bags', description: 'Two zippers', color: 'Blue', brand: null } },
    })
  })
  await page.route('**/api/items/photos', route => {
    attempts.upload += 1
    return route.continue()
  })
  await page.route('**/api/items', route => {
    if (route.request().method() === 'POST') attempts.reports += 1
    return route.continue()
  })
  await page.getByRole('button', { name: 'Report Found Item' }).click()
  const dialog = page.getByRole('dialog')
  const capture = dialog.getByRole('button', { name: 'Capture photo' })
  await dialog.getByRole('button', { name: 'Take a photo' }).click()
  await expect(dialog.getByLabel('Live camera preview')).toBeVisible()
  await capture.click()
  await expect(dialog.getByRole('img', { name: /preview/i })).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.testCameraStops)).toBeGreaterThanOrEqual(1)
  await dialog.getByRole('button', { name: 'Retake photo' }).click()
  await capture.click()

  const name = dialog.getByLabel('Item name')
  await name.fill('My edited backpack')
  await expect(dialog.getByLabel('Date and time found')).not.toHaveValue('')
  expect(attempts).toEqual({ analyze: 0, upload: 0, reports: 0 })
  const analyze = dialog.getByRole('button', { name: 'Analyze with OpenAI' })
  await analyze.click()
  await expect(dialog.getByText('Enter the item details manually.', { exact: true })).toBeVisible()
  await analyze.click()
  await expect(dialog.getByLabel('Category')).toHaveValue('Bags')
  await expect(dialog.getByLabel('Description')).toHaveValue('Two zippers\nColor: Blue')
  await expect(name).toHaveValue('My edited backpack')
  await dialog.getByRole('button', { name: 'Use device location' }).click()
  await expect(dialog.getByLabel('Where was it found?')).toHaveValue('Campus Library')
  await dialog.getByLabel('Where was it found?').fill('Library entrance')
  const submit = dialog.getByRole('button', { name: 'Submit found report' })
  const review = dialog.getByRole('checkbox', { name: 'I reviewed the photo and report details.' })
  await expect(submit).toBeDisabled()
  await review.check()
  await dialog.getByLabel('Where was it found?').fill('Library first floor')
  await expect(review).not.toBeChecked()
  await expect(submit).toBeDisabled()
  expect(attempts).toEqual({ analyze: 2, upload: 0, reports: 0 })
  await review.check()
  await submit.evaluate(button => { button.click(); button.click() })
  await expect(dialog).toBeHidden()
  expect(attempts).toEqual({ analyze: 2, upload: 1, reports: 1 })
})
