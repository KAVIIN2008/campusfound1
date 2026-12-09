import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthApiError, authRequest } from './authApi.js'

afterEach(() => vi.unstubAllGlobals())

describe('authRequest response handling', () => {
  it('returns a JSON API response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ success: true })))

    await expect(authRequest('/me')).resolves.toEqual({ success: true })
  })

  it('preserves a JSON API error and status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(
      { success: false, message: 'Authentication is required.' },
      { status: 401 },
    )))

    await expect(authRequest('/me')).rejects.toMatchObject({
      name: 'AuthApiError',
      message: 'Authentication is required.',
      status: 401,
    })
  })

  it('handles an empty gateway response without a JSON parsing exception', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 502 })))

    await expect(authRequest('/me')).rejects.toEqual(expect.objectContaining({
      message: 'The authentication service is temporarily unavailable. Please try again.',
      status: 502,
    }))
  })

  it('handles a non-JSON gateway response without exposing its body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>gateway error</html>', {
      status: 502,
      headers: { 'Content-Type': 'text/html' },
    })))

    const request = authRequest('/me')
    await expect(request).rejects.toBeInstanceOf(AuthApiError)
    await expect(request).rejects.toMatchObject({
      message: 'The authentication service is temporarily unavailable. Please try again.',
      status: 502,
    })
  })

  it('rejects an empty successful response as an invalid API response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 200 })))

    await expect(authRequest('/me')).rejects.toMatchObject({
      message: 'The authentication service returned an invalid response. Please try again.',
      status: 200,
    })
  })
})
