import { test, expect } from '@playwright/test'
import { logoutThroughUi, registerThroughUi } from './helpers.js'

test.describe('Authentication', () => {
  test('login page presents labelled email and password fields', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible()
    await expect(page.getByLabel('Email address')).toBeVisible()
    await expect(page.getByLabel('Password')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Login' })).toBeEnabled()
  })

  test('registration page offers Student and Faculty account types', async ({ page }) => {
    await page.goto('/register')
    await expect(page.getByRole('heading', { name: 'Join your campus network.' })).toBeVisible()
    await expect(page.getByLabel('Full name')).toBeVisible()
    const roleSelect = page.getByLabel('Account type')
    await expect(roleSelect).toHaveValue('STUDENT')
    await expect(roleSelect.locator('option')).toHaveCount(2)
    await expect(roleSelect.locator('option[value="FACULTY"]')).toHaveText('Faculty')
  })

  test('required registration fields are validated by the browser', async ({ page }) => {
    await page.goto('/register')
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(page.getByLabel('Full name')).toBeFocused()
    const isValid = await page.locator('.auth-form').evaluate((form) => form.checkValidity())
    expect(isValid).toBe(false)
  })

  test('Student registration creates a session that survives a refresh', async ({ page }) => {
    const user = await registerThroughUi(page, 'STUDENT')
    await page.reload()
    await page.getByRole('button', { name: 'Open profile menu' }).click()
    await expect(page.getByText(user.fullName)).toBeVisible()
    await expect(page.locator('.profile-role-chip')).toHaveText('Student')
  })

  test('Faculty registration retains the Faculty role', async ({ page }) => {
    const user = await registerThroughUi(page, 'FACULTY')
    await page.getByRole('button', { name: 'Open profile menu' }).click()
    await expect(page.getByText(user.fullName)).toBeVisible()
    await expect(page.locator('.profile-role-chip')).toHaveText('Faculty (self-reported)')
  })

  test('incorrect credentials show an error and valid credentials can sign in', async ({ page }) => {
    const user = await registerThroughUi(page)
    await logoutThroughUi(page)
    await page.goto('/login')

    await page.getByLabel('Email address').fill(user.email)
    await page.getByLabel('Password').fill('wrong-password-for-qa')
    await page.getByRole('button', { name: 'Login' }).click()
    await expect(page.getByRole('alert')).toContainText(/incorrect/i)

    await page.getByLabel('Password').fill(user.password)
    await page.getByRole('button', { name: 'Login' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('button', { name: 'Open profile menu' })).toBeVisible()
  })

  test('unauthenticated visitors are redirected away from the Account page', async ({ page }) => {
    await page.goto('/account')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible()
  })
})
