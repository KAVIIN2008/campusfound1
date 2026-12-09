import { test, expect } from '@playwright/test'

const testUser = {
  fullName: 'API Security Test User',
  email: 'api-security-test@example.test',
  password: 'CampusFind-API-Test-Password!',
  role: 'STUDENT',
}

test.describe('API health and security boundaries', () => {
  test('health endpoint returns the expected success response', async ({ request }) => {
    const response = await request.get('/api/health')
    expect(response.status()).toBe(200)
    const body = await response.json()
    expect(body.success).toBe(true)
    expect(body.message).toContain('CampusFind API')
  })

  test('personal item reports require an authenticated session', async ({ request }) => {
    const response = await request.get('/api/items/mine')
    expect(response.status()).toBe(401)
  })

  test('untrusted browser origins are rejected by the API', async ({ request }) => {
    const response = await request.get('/api/health', {
      headers: { Origin: 'https://untrusted.example.invalid' },
    })
    expect(response.status()).toBe(403)
  })

  test('registration without a CSRF cookie and header is rejected', async ({ request, baseURL }) => {
    const response = await request.post('/api/auth/register', {
      headers: { Origin: baseURL },
      data: testUser,
    })
    expect(response.status()).toBe(403)
  })
})
