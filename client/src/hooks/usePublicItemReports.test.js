import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getFoundItems, getLostItems } from '../api/itemReports.js'
import { usePublicItemReports } from './usePublicItemReports.js'

vi.mock('../api/itemReports.js', () => ({
  formatPublicReport: (report) => ({ ...report, reportedDate: '1 Jan 2026' }),
  getFoundItems: vi.fn(),
  getLostItems: vi.fn(),
}))

const listing = {
  reports: [{ id: 'report-1', name: 'Campus item', type: 'LOST', status: 'OPEN' }],
  pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
}

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.clearAllMocks()
})

describe('usePublicItemReports', () => {
  it('loads public Lost records and preserves pagination metadata', async () => {
    getLostItems.mockResolvedValue(listing)
    const { result } = renderHook(() => usePublicItemReports('LOST', {
      search: 'campus', category: 'Books', sort: 'oldest', page: 2, limit: 12,
    }))

    expect(result.current.isLoading).toBe(true)
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(getLostItems).toHaveBeenCalledWith(expect.objectContaining({
      search: 'campus', category: 'Books', sort: 'oldest', page: 2, limit: 12,
      signal: expect.any(AbortSignal),
    }))
    expect(result.current.reports[0].reportedDate).toBe('1 Jan 2026')
    expect(result.current.pagination).toEqual(listing.pagination)
  })

  it('uses the Found endpoint for Found results', async () => {
    getFoundItems.mockResolvedValue({ ...listing, reports: [{ ...listing.reports[0], type: 'FOUND' }] })
    const { result } = renderHook(() => usePublicItemReports('FOUND', {
      search: '', category: 'All Items', sort: 'newest', page: 1, limit: 12,
    }))

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(getFoundItems).toHaveBeenCalledOnce()
    expect(getLostItems).not.toHaveBeenCalled()
    expect(result.current.reports[0].type).toBe('FOUND')
  })

  it('shows request errors and retries the listing', async () => {
    getLostItems.mockRejectedValueOnce(new Error('Network unavailable.')).mockResolvedValueOnce(listing)
    const { result } = renderHook(() => usePublicItemReports('LOST', {
      search: '', category: 'All Items', sort: 'newest', page: 1, limit: 12,
    }))

    await waitFor(() => expect(result.current.error).toBe('Network unavailable.'))
    expect(result.current.isLoading).toBe(false)
    act(() => result.current.retry())
    await waitFor(() => expect(result.current.reports).toEqual([
      expect.objectContaining({ id: 'report-1', reportedDate: '1 Jan 2026' }),
    ]))
    expect(getLostItems).toHaveBeenCalledTimes(2)
  })

  it('reloads when server-side filters or page change', async () => {
    getLostItems.mockResolvedValue(listing)
    const initialFilters = { search: '', category: 'All Items', sort: 'newest', page: 1, limit: 12 }
    const { rerender } = renderHook(
      ({ filters }) => usePublicItemReports('LOST', filters),
      { initialProps: { filters: initialFilters } },
    )
    await waitFor(() => expect(getLostItems).toHaveBeenCalledTimes(1))

    rerender({ filters: { ...initialFilters, search: 'headphones', category: 'Electronics', sort: 'oldest', page: 2 } })
    await waitFor(() => expect(getLostItems).toHaveBeenCalledTimes(2))
    expect(getLostItems.mock.calls[1][0]).toEqual(expect.objectContaining({
      search: 'headphones', category: 'Electronics', sort: 'oldest', page: 2,
    }))
  })
})
