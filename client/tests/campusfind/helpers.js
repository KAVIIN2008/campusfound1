
import { expect } from '@playwright/test'

const listingItems = {
  LOST: [
    [
      'Wireless Headphones',
      'Electronics',
      'North Library',
      'Wireless over-ear headphones reported missing near the library study area.',
    ],
    [
      'Black Backpack',
      'Bags',
      'Campus Canteen',
      'A black backpack reported missing from the canteen seating area.',
    ],
    [
      'Student ID Card',
      'ID Cards',
      'Block A',
      'A campus student ID card reported missing near Block A.',
    ],
    [
      'Notebook',
      'Books',
      'Seminar Hall',
      'A notebook reported missing after a seminar in the main hall.',
    ],
    [
      'Wristwatch',
      'Accessories',
      'Sports Ground',
      'A wristwatch reported missing near the sports ground seating.',
    ],
    [
      'Water Bottle',
      'Accessories',
      'Classroom',
      'A reusable water bottle reported missing from a classroom.',
    ],
  ],

  FOUND: [
    [
      'Wireless Headphones',
      'Electronics',
      'College Library',
      'Wireless over-ear headphones found near the library study area.',
    ],
    [
      'Black Backpack',
      'Bags',
      'Campus Canteen',
      'A black backpack found in the canteen seating area.',
    ],
    [
      'Student ID Card',
      'ID Cards',
      'Block A',
      'A campus ID card found near the Block A entrance.',
    ],
    [
      'Water Bottle',
      'Accessories',
      'Classroom',
      'A reusable water bottle found in a classroom after a lecture.',
    ],
    [
      'Notebook',
      'Books',
      'Seminar Hall',
      'A notebook found in the seminar hall.',
    ],
    [
      'Wristwatch',
      'Accessories',
      'Sports Ground',
      'A wristwatch found near the sports ground seating.',
    ],
  ],
}

export async function mockPublicItemListings(page, type, count = 6) {
  const items = listingItems[type]

  if (!items) {
    throw new Error(`Unsupported public listing type: ${type}`)
  }

  const reports = Array.from({ length: count }, (_, index) => {
    const [baseName, category, location, description] = items[index % items.length]
    const name = index < items.length ? baseName : `${baseName} ${index + 1}`
    const reportedAt = new Date(
      Date.UTC(2026, 9, 28 - index * 2),
    ).toISOString()

    return {
      id: `${type.toLowerCase()}-${index}`,
      type,
      name,
      category,
      location,
      description,
      status: 'OPEN',
      reportedAt,
      createdAt: reportedAt,
    }
  })

  await page.route(/\/api\/items\?/, async (route) => {
    const url = new URL(route.request().url())

    const search = (url.searchParams.get('search') || '').toLocaleLowerCase()
    const category = url.searchParams.get('category')
    const sort = url.searchParams.get('sort') || 'newest'
    const pageNumber = Number(url.searchParams.get('page') || 1)
    const limit = Number(url.searchParams.get('limit') || 12)

    const filtered = reports
      .filter((report) => (
        !search ||
        `${report.name} ${report.description} ${report.location}`
          .toLocaleLowerCase()
          .includes(search)
      ))
      .filter((report) => !category || report.category === category)
      .sort((first, second) => (
        (Date.parse(first.reportedAt) - Date.parse(second.reportedAt)) *
        (sort === 'oldest' ? 1 : -1)
      ))

    const total = filtered.length
    const totalPages = Math.ceil(total / limit)

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        message: 'Public item reports were retrieved.',
        data: {
          reports: filtered.slice(
            (pageNumber - 1) * limit,
            pageNumber * limit,
          ),
          pagination: {
            page: pageNumber,
            limit,
            total,
            totalPages,
            hasNextPage: pageNumber < totalPages,
            hasPreviousPage: pageNumber > 1,
          },
        },
      }),
    })
  })
}

export function uniqueEmail(prefix = 'campusfind-e2e') {
  const suffix = Date.now() + '-' + Math.random().toString(16).slice(2)

  return `${prefix}-${suffix}@example.test`
}

export function createTestUser(role = 'STUDENT') {
  return {
    fullName: role === 'FACULTY' ? 'QA Faculty Member' : 'QA Campus Student',
    email: uniqueEmail(role.toLowerCase()),
    password: 'CampusFind-E2E-Password-2026!',
    role,
  }
}

export async function registerThroughUi(page, role = 'STUDENT') {
  const user = createTestUser(role)

  // DOM readiness is sufficient here; form locators wait for visibility.
  await page.goto('/register', {
    waitUntil: 'domcontentloaded',
  })

  await page.getByLabel('Full name').fill(user.fullName)
  await page.getByLabel('Account type').selectOption(user.role)
  await page.getByLabel('Email address').fill(user.email)
  await page.getByLabel('Password').fill(user.password)

  await page.getByRole('button', { name: 'Create account' }).click()

  await expect(page.getByLabel('Verification code')).toBeVisible()
  const message = await page.request.get('http://127.0.0.1:5000/__qa/mail', { params: { email: user.email } })
  expect(message.ok()).toBe(true)
  await page.getByLabel('Verification code').fill((await message.json()).code)
  await page.getByRole('button', { name: 'Verify email' }).click()

  await expect(page).toHaveURL(/\/$/)

  return user
}

export async function logoutThroughUi(page) {
  await page.getByRole('button', { name: 'Open profile menu' }).click()
  await page.locator('.profile-logout-button').click()

  await expect(page.getByRole('link', { name: 'Login' })).toBeVisible()
}
