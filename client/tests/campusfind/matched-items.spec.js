import { test, expect } from '@playwright/test'

const matchedPair = {
  id: 'lost-report-1:found-report-1',
  score: 88,
  matchedOn: ['item name', 'category', 'location'],
  lost: {
    id: 'lost-report-1',
    type: 'LOST',
    name: 'Black Samsung phone',
    category: 'Electronics',
    description: 'Black Samsung phone with a blue protective case.',
    location: 'Central library',
    image: null,
    imageAlt: 'No item photo was provided',
    reportedAt: '2026-12-08T08:30:00.000Z',
    status: 'OPEN',
  },
  found: {
    id: 'found-report-1',
    type: 'FOUND',
    name: 'Samsung black smartphone',
    category: 'Electronics',
    description: 'Identifying details are reserved for claim review.',
    location: 'Library central entrance',
    image: null,
    imageAlt: 'No item photo was provided',
    reportedAt: '2026-12-08T09:15:00.000Z',
    status: 'OPEN',
  },
}

async function mockMatches(page, matches = [matchedPair]) {
  await page.route('**/api/items/matched', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      success: true,
      message: 'Automatically matched reports were retrieved.',
      data: { matches },
    }),
  }))
}

test.describe('Matched Items', () => {
  test('shows a lost and found pair with its match score and matching signals', async ({ page }) => {
    await mockMatches(page)
    await page.goto('/matched')

    await expect(page.getByRole('heading', { name: 'Lost meets found.' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Matched items' })).toBeVisible()
    await expect(page.getByText('Black Samsung phone', { exact: true })).toBeVisible()
    await expect(page.getByText('Samsung black smartphone', { exact: true })).toBeVisible()
    await expect(page.getByText('88% match score')).toBeVisible()
    await expect(page.getByText('item name', { exact: true })).toBeVisible()
    await expect(page.getByText('category', { exact: true })).toBeVisible()
    await expect(page.getByText('location', { exact: true })).toBeVisible()
    await expect(page.getByText('Identifying details are reserved for claim review.')).toBeVisible()
    await expect(page.getByText('serial number 8842')).toHaveCount(0)
  })

  test('opens the existing Found details and ownership verification modal', async ({ page }) => {
    await mockMatches(page)
    await page.goto('/matched')

    await page.getByRole('button', { name: 'View report details' }).nth(1).click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText('Samsung black smartphone')
    await expect(dialog).toContainText('Ownership verification')
    await expect(dialog).toContainText('Identifying details are reserved for claim review.')
    await expect(dialog.getByRole('button', { name: 'Sign in to Claim' })).toBeVisible()
  })

  test('shows a useful empty state when there are no matching reports', async ({ page }) => {
    await mockMatches(page, [])
    await page.goto('/matched')

    await expect(page.getByRole('heading', { name: 'No matches yet' })).toBeVisible()
    await expect(page.getByText(/share enough details/i)).toBeVisible()
  })

  test('refreshes the matched reports on request', async ({ page }) => {
    let requests = 0
    let refreshRequested = false
    await page.route('**/api/items/matched', (route) => {
      requests += 1
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { matches: refreshRequested ? [matchedPair] : [] },
        }),
      })
    })

    await page.goto('/matched')
    await expect(page.getByRole('heading', { name: 'No matches yet' })).toBeVisible()
    const initialRequests = requests
    refreshRequested = true
    await page.getByRole('button', { name: 'Refresh matches' }).click()

    await expect(page.getByText('88% match score')).toBeVisible()
    expect(requests).toBeGreaterThan(initialRequests)
  })
})
