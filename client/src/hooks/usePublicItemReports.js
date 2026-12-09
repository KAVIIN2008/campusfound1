import { useCallback, useEffect, useState } from 'react'
import { formatPublicReport, getFoundItems, getLostItems } from '../api/itemReports.js'

export function usePublicItemReports(type, filters) {
  const { search, category, sort, page, limit = 12 } = filters
  const [resultState, setResultState] = useState({ requestKey: '', reports: [], pagination: null, error: '' })
  const [retryCount, setRetryCount] = useState(0)
  const requestKey = JSON.stringify([type, search, category, sort, page, limit, retryCount])

  useEffect(() => {
    const controller = new AbortController()
    const loadReports = type === 'FOUND' ? getFoundItems : getLostItems

    loadReports({ search, category, sort, page, limit, signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setResultState({
            requestKey,
            reports: result.reports.map(formatPublicReport),
            pagination: result.pagination,
            error: '',
          })
        }
      })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError' && !controller.signal.aborted) {
          setResultState({
            requestKey,
            reports: [],
            pagination: null,
            error: requestError.message || 'Items could not be loaded. Please try again.',
          })
        }
      })

    return () => controller.abort()
  }, [type, search, category, sort, page, limit, retryCount, requestKey])

  const retry = useCallback(() => setRetryCount((current) => current + 1), [])

  const isLoading = resultState.requestKey !== requestKey
  return {
    reports: resultState.reports,
    pagination: resultState.pagination,
    isLoading,
    error: isLoading ? '' : resultState.error,
    retry,
  }
}
