import { test, expect } from '@playwright/test'

test('female avatar GLB is readable by the browser from CampusFind', async ({ page }) => {
  await page.goto('/campus-world', { waitUntil: 'domcontentloaded' })

  const asset = await page.evaluate(async () => {
    try {
      const response = await fetch(
        'https://models.codelove.in/library/animated-characters-retro/human-female-a.glb',
        { mode: 'cors' },
      )
      const bytes = await response.arrayBuffer()
      return {
        status: response.status,
        ok: response.ok,
        byteLength: bytes.byteLength,
        contentType: response.headers.get('content-type'),
      }
    } catch (error) {
      return { error: String(error) }
    }
  })

  expect(asset.error, 'The female avatar URL must permit browser CORS').toBeUndefined()
  expect(asset.ok).toBe(true)
  expect(asset.byteLength).toBeGreaterThan(10_000)
})
