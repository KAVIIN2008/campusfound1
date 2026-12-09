import { clearCsrfToken } from '../auth/authApi.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMyItemReport, formatPublicReport, getFoundItems, getLostItems, getPublicItemReports } from './itemReports.js'

afterEach(() => {
  clearCsrfToken()
  vi.unstubAllGlobals()
})

describe('public item report API', () => {
  it('requests public Lost reports with server-side filters and credentials', async () => {
    const payload = { reports: [], pagination: { page: 2, limit: 12, total: 20, totalPages: 2 } }
    const fetchMock = vi.fn(async () => Response.json({ success: true, data: payload }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await getLostItems({ search: ' blue bag ', category: 'Bags', sort: 'oldest', page: 2 })

    expect(result).toEqual(payload)
    const [url, options] = fetchMock.mock.calls[0]
    const requestUrl = new URL(url, 'http://localhost')
    expect(requestUrl.pathname).toBe('/api/items')
    expect(Object.fromEntries(requestUrl.searchParams)).toEqual({
      type: 'LOST', search: 'blue bag', category: 'Bags', sort: 'oldest', page: '2', limit: '12',
    })
    expect(options.credentials).toBe('include')
    expect(options.method).toBe('GET')
  })

  it('requests public Found reports and omits the all-categories placeholder', async () => {
    const fetchMock = vi.fn(async () => Response.json({
      success: true,
      data: { reports: [], pagination: { page: 1, limit: 12, total: 0, totalPages: 0 } },
    }))
    vi.stubGlobal('fetch', fetchMock)

    await getFoundItems({ category: 'All Items' })

    const requestUrl = new URL(fetchMock.mock.calls[0][0], 'http://localhost')
    expect(requestUrl.searchParams.get('type')).toBe('FOUND')
    expect(requestUrl.searchParams.has('category')).toBe(false)
  })

  it('reports HTTP errors and malformed successful listing payloads clearly', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(
      { success: false, message: 'Listing unavailable.' },
      { status: 503 },
    )))
    await expect(getPublicItemReports({ type: 'LOST' })).rejects.toThrow('Listing unavailable.')

    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ success: true, data: {} })))
    await expect(getPublicItemReports({ type: 'FOUND' })).rejects.toThrow('response was incomplete')
  })

  it('keeps the saved photo URL and accessible alt text in public report formatting', () => {
    const report = formatPublicReport({
      id: 'report-1',
      name: 'Blue backpack',
      image: '/api/items/photos/photo-1',
      imageAlt: 'Photo of Blue backpack',
      reportedAt: '2026-12-01T10:00:00.000Z',
    })

    expect(report.image).toBe('/api/items/photos/photo-1')
    expect(report.imageAlt).toBe('Photo of Blue backpack')
    expect(report.reportedDate).not.toBe('Date unavailable')
  })

})

it('shares one CSRF fetch across concurrent mutations and reuses its token', async () => {
  const fetchMock = vi.fn(async (url, options) => {
    if (url === '/api/auth/csrf') return Response.json({ data: { csrfToken: 'shared-token' } })
    expect(options.headers['X-CSRF-Token']).toBe('shared-token')
    return Response.json({ data: { report: JSON.parse(options.body) } })
  })
  vi.stubGlobal('fetch', fetchMock)
  await Promise.all([createMyItemReport({ name: 'Wallet' }), createMyItemReport({ name: 'Keys' })])
  await createMyItemReport({ name: 'Book' })
  expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/csrf')).toHaveLength(1)
  expect(fetchMock).toHaveBeenCalledTimes(4)
})
