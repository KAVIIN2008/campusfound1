import { useAssistantActions } from './actions.js'

export function useListingActions({
  path, isReportModalOpen, selectedItem, setIsReportModalOpen, setSelectedItem,
  clearFilters, setSearchTerm, retry, isLoading, error, visibleItems, handleSelectItem,
  page, pagination, setPage, user, setAssistantDraftName,
}) {
  useAssistantActions(path, action => {
    if (action.type === 'listResults') {
      if (isLoading) return { loading: true, message: 'Results are still loading.' }
      if (error) return { failure: true, message: 'Results could not be loaded.' }
      const summary = visibleItems.slice(0, 12).map((item, index) =>
        `${index + 1}. ${String(item.name).slice(0, 100)} (${item.category})`)
      return { message: summary.length ? summary.join(' ') : 'No items on this page match the search.' }
    }
    if (action.type === 'closeResult' && (isReportModalOpen || !selectedItem)) {
      return { failure: true, message: 'There is no open item result.' }
    }
    if (action.type === 'close' || action.type === 'closeResult') {
      if (!isReportModalOpen && !selectedItem) return { message: 'There is no open item or report.', failure: true }
      setIsReportModalOpen(false)
      setSelectedItem(null)
      return { message: 'Closed the open dialog.', state: 'cancelled' }
    }
    if (action.type === 'readItem' && selectedItem) {
      return { message: selectedItem.description || 'This item has no description.' }
    }
    if (selectedItem || isReportModalOpen) return { message: 'Close the current dialog first.', failure: true }
    switch (action.type) {
      case 'search':
        if (!action.query || action.query.length > 100) return { message: 'Use a search phrase of 100 characters or fewer.', failure: true }
        clearFilters()
        setSearchTerm(action.query)
        return { message: 'Search updated. Results will appear on this page.', state: 'searching' }
      case 'clear':
        clearFilters()
        return { message: 'Filters reset.', state: 'searching' }
      case 'latest':
        clearFilters()
        return { message: 'Showing reports by newest first.', state: 'searching' }
      case 'refresh':
        retry()
        return { message: 'Refreshing this listing.', state: 'searching' }
      case 'result': {
        const item = !isLoading && !error && visibleItems[action.index - 1]
        if (!item) return { message: 'That result is not currently available.', failure: true }
        handleSelectItem(item)
        return { message: `Opening ${item.name}.`, state: 'navigating' }
      }
      case 'next':
      case 'previous': {
        const next = page + (action.type === 'next' ? 1 : -1)
        if (isLoading || next < 1 || next > (pagination?.totalPages ?? 0)) {
          return { message: 'That page is not currently available.', failure: true }
        }
        setPage(next)
        return { message: `Opening results page ${next}.`, state: 'searching' }
      }
      case 'report':
        if (!user) return { message: 'Sign in to create a report.', failure: true }
        setAssistantDraftName(action.name.slice(0, 100))
        setIsReportModalOpen(true)
        return { message: 'Opening the report form. Attach a JPEG and complete the required fields.', state: 'filling form' }
      default:
        return { message: 'That command is unavailable on this listing.', failure: true }
    }
  })

}
