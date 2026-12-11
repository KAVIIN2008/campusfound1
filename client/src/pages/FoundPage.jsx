import { useListingActions } from '../assistant/useListingActions.js'

import { lazy, Suspense, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Camera, Search, X } from 'lucide-react'
import campusBg from '../assets/campus-background.webp'
const FoundReportModal = lazy(() => import('../components/FoundReportModal.jsx'))
const FoundItemDetailsModal = lazy(() => import('../components/FoundItemDetailsModal.jsx'))
import LostItemCard from '../components/LostItemCard.jsx'
import ListingSkeleton from '../components/ListingSkeleton.jsx'
import Navbar from '../components/Navbar.jsx'
import { usePublicItemReports } from '../hooks/usePublicItemReports.js'
import { useAuth } from '../auth/useAuth.js'
import { submitItemClaim } from '../api/itemReports.js'
import './FoundPage.css'

const categories = [
  'All Items',
  'Electronics',
  'Bags',
  'ID Cards',
  'Books',
  'Accessories',
  'Other',
]

function FoundPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const claimLock = useRef(false)
  const [isSubmittingClaim, setIsSubmittingClaim] = useState(false)
  const [claimMessage, setClaimMessage] = useState('')
  const [claimError, setClaimError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All Items')
  const [sortOrder, setSortOrder] = useState('newest')
  const [page, setPage] = useState(1)
  const [selectedItem, setSelectedItem] = useState(null)
  const [assistantDraftName, setAssistantDraftName] = useState('')
  const [isReportModalOpen, setIsReportModalOpen] = useState(false)
  const [hoveredItemId, setHoveredItemId] = useState(null)

  const {
    reports: visibleItems,
    pagination,
    isLoading,
    error,
    retry,
  } = usePublicItemReports('FOUND', {
    search: searchTerm,
    category: selectedCategory,
    sort: sortOrder,
    page,
    limit: 12,
  })

  const clearFilters = () => {
    setHoveredItemId(null)
    setSearchTerm('')
    setSelectedCategory('All Items')
    setSortOrder('newest')
    setPage(1)
  }

  const activeHoveredItemId = visibleItems.some(
    (item) => item.id === hoveredItemId,
  )
    ? hoveredItemId
    : null

  const handleCardPointerMove = (event, itemId) => {
    if (event.pointerType === 'touch') return
    setHoveredItemId(itemId)
  }

  const handleSelectItem = (item) => {
    setHoveredItemId(null)
    setClaimMessage('')
    setClaimError('')
    setSelectedItem(item)
  }

  const handleClaimItem = async (details) => {
    if (!selectedItem || !user || isSubmittingClaim || claimLock.current) return { message: 'This claim is unavailable.', failure: true }
    claimLock.current = true
    setIsSubmittingClaim(true)
    setClaimError('')
    try {
      await submitItemClaim(selectedItem.id, details)
      setClaimMessage('Your request has been sent. The reporter will review it from their account.')
      return { message: 'Claim request sent for review.' }
    } catch (requestError) {
      setClaimError(requestError.message)
      return { message: 'The claim was not confirmed by the server. Check the claim form.', failure: true }
    } finally {
      claimLock.current = false
      setIsSubmittingClaim(false)
    }
  }

  useListingActions({
    path: '/found', isReportModalOpen, selectedItem, setIsReportModalOpen, setSelectedItem,
    clearFilters, setSearchTerm, retry, isLoading, error, visibleItems, handleSelectItem,
    page, pagination, setPage, user, setAssistantDraftName,
  })

  return (
    <div
      className="site-shell found-page-shell"
      style={{ '--campus-background': `url("${campusBg}")` }}
    >
      <Navbar />

      <main className="found-page-content page-width">
        <header className="found-page-hero">
          <div className="found-hero-copy">
            <p className="found-page-eyebrow">
              Found items · Campus community
            </p>

            <h1>Someone found something.</h1>

            <p className="found-page-intro">
              Browse items found around your campus and help reconnect them
              with their owners.
            </p>
          </div>

          <div className="found-hero-action">
            <span>Found something?</span>

            <button
              className="found-report-trigger"
              type="button"
              onClick={() => {
                if (!user) return navigate('/login')
                setAssistantDraftName('')
                setIsReportModalOpen(true)
              }}
            >
              <Camera aria-hidden="true" />
              Report Found Item
            </button>
          </div>
        </header>

        <section
          className="found-search-section"
          aria-label="Search found items"
        >
          <div className="found-search-box">
            <Search aria-hidden="true" />

            <label
              className="visually-hidden"
              htmlFor="found-item-search"
            >
              Search found items by name or description
            </label>

            <input
              className="campus-text-control campus-text-control--search"
              id="found-item-search"
              type="text"
              placeholder="Search found items..."
              value={searchTerm}
              onChange={(event) => {
                setHoveredItemId(null)
                setSearchTerm(event.target.value)
                setPage(1)
              }}
            />

            {searchTerm && (
              <button
                className="found-clear-search"
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setHoveredItemId(null)
                  setSearchTerm('')
                  setPage(1)
                }}
              >
                <X aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="found-category-scroller">
            <div
              className="found-category-filters"
              role="group"
              aria-label="Filter by category"
            >
              {categories.map((category) => (
                <button
                  className={`found-filter-chip${
                    selectedCategory === category ? ' is-selected' : ''
                  }`}
                  type="button"
                  key={category}
                  aria-pressed={selectedCategory === category}
                  onClick={() => {
                    setHoveredItemId(null)
                    setSelectedCategory(category)
                    setPage(1)
                  }}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section
          className="found-listing-section"
          aria-labelledby="found-listing-heading"
        >
          <div className="found-listing-heading">
            <div>
              <p className="found-listing-eyebrow">
                Campus community listings
              </p>

              <h2 id="found-listing-heading">Recently found</h2>
            </div>

            <label className="found-sort-control">
              <span>Sort by</span>

              <select
                className="campus-text-control"
                value={sortOrder}
                onChange={(event) => {
                  setHoveredItemId(null)
                  setSortOrder(event.target.value)
                  setPage(1)
                }}
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>
            </label>
          </div>

          {isLoading ? (
            <ListingSkeleton label="Loading found items" />
          ) : error ? (
            <div className="found-empty-state" role="alert">
              <h3>Found items could not be loaded.</h3>
              <p>{error}</p>

              <button type="button" onClick={retry}>
                Try again
              </button>
            </div>
          ) : visibleItems.length > 0 ? (
            <div
              className={`found-item-grid${
                activeHoveredItemId ? ' has-spotlight' : ''
              }`}
              onPointerLeave={() => setHoveredItemId(null)}
            >
              {visibleItems.map((item) => {
                const isSpotlighted = activeHoveredItemId === item.id
                return (
                  <div
                    className={`found-item-wrapper${
                      isSpotlighted ? ' is-spotlighted' : ''
                    }`}
                    key={item.id}
                    onPointerEnter={(event) =>
                      handleCardPointerMove(event, item.id)
                    }
                    onPointerMove={(event) =>
                      handleCardPointerMove(event, item.id)
                    }
                    onPointerLeave={() => setHoveredItemId(null)}
                    onFocusCapture={() => setHoveredItemId(item.id)}
                    onBlurCapture={(event) => {
                      if (
                        !event.currentTarget.contains(event.relatedTarget)
                      ) {
                        setHoveredItemId(null)
                      }
                    }}
                  >
                    <LostItemCard
                      item={item}
                      onSelect={handleSelectItem}
                      status="Found"
                      variant="found"
                    />
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="found-empty-state">
              <span className="found-empty-icon" aria-hidden="true">
                <Search />
              </span>

              <h3>
                {searchTerm || selectedCategory !== 'All Items'
                  ? 'No found items available.'
                  : 'No items have been reported as found yet.'}
              </h3>

              <p>
                {searchTerm || selectedCategory !== 'All Items'
                  ? 'Try another search term or category.'
                  : 'New open found reports will appear here.'}
              </p>

              <button type="button" onClick={clearFilters}>
                Clear Filters
              </button>
            </div>
          )}

          {!isLoading && !error && pagination?.totalPages > 1 && (
            <nav
              className="found-pagination"
              aria-label="Found item pages"
            >
              <button
                type="button"
                onClick={() => setPage((current) => current - 1)}
                disabled={!pagination.hasPreviousPage}
              >
                Previous
              </button>

              <span aria-live="polite">
                Page {pagination.page} of {pagination.totalPages}
              </span>

              <button
                type="button"
                onClick={() => setPage((current) => current + 1)}
                disabled={!pagination.hasNextPage}
              >
                Next
              </button>
            </nav>
          )}
        </section>
      </main>

      {selectedItem && (
        <Suspense fallback={<div className="modal-loading-fallback" role="status">Loading item details…</div>}>
          <FoundItemDetailsModal key={selectedItem.id}
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
            isAuthenticated={Boolean(user)}
            onClaim={handleClaimItem}
            onLogin={() => navigate('/login')}
            isSubmittingClaim={isSubmittingClaim}
            claimMessage={claimMessage}
            claimError={claimError}
          />
        </Suspense>
      )}

      {isReportModalOpen && (
        <Suspense fallback={<div className="modal-loading-fallback" role="status">Loading report form…</div>}>
          <FoundReportModal
            initialName={assistantDraftName}
            categories={categories}
            onClose={() => setIsReportModalOpen(false)}
            onCreated={retry}
          />
        </Suspense>
      )}
    </div>
  )
}

export default FoundPage