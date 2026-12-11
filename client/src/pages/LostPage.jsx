import { useListingActions } from '../assistant/useListingActions.js'

import { lazy, Suspense, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { Plus, Search, X } from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import LostItemCard from '../components/LostItemCard.jsx'
import ListingSkeleton from '../components/ListingSkeleton.jsx'
const LostItemDetailsModal = lazy(() => import('../components/LostItemDetailsModal.jsx'))
const LostReportModal = lazy(() => import('../components/LostReportModal.jsx'))
import campusBg from '../assets/campus-background.webp'
import { usePublicItemReports } from '../hooks/usePublicItemReports.js'
import './LostPage.css'

const categories = [
  'All Items',
  'Electronics',
  'Bags',
  'ID Cards',
  'Books',
  'Accessories',
  'Other',
]

function LostPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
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
  } = usePublicItemReports('LOST', {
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

  // Activate spotlight immediately when the pointer enters a card.
  // Do not activate it for touch interactions.
  const handleCardPointerMove = (event, itemId) => {
    if (event.pointerType === 'touch') return
    setHoveredItemId(itemId)
  }

  const handleSelectItem = (item) => {
    setHoveredItemId(null)
    setSelectedItem(item)
  }

  useListingActions({
    path: '/lost', isReportModalOpen, selectedItem, setIsReportModalOpen, setSelectedItem,
    clearFilters, setSearchTerm, retry, isLoading, error, visibleItems, handleSelectItem,
    page, pagination, setPage, user, setAssistantDraftName,
  })

  return (
    <div
      className="site-shell lost-page-shell"
      style={{ '--campus-background': `url("${campusBg}")` }}
    >
      <Navbar />

      <main className="lost-page-content page-width">
        <header className="lost-page-hero">
          <div className="lost-hero-copy">
            <p className="lost-page-eyebrow">
              Lost &amp; Found · Campus community
            </p>
            <h1>Find what you&apos;ve lost.</h1>
            <p className="lost-page-intro">
              Search reported items and reconnect with what belongs to you.
            </p>
          </div>

          <div className="lost-hero-action">
            <span>Something missing?</span>
            <button
              className="report-lost-button"
              type="button"
              onClick={() => {
                if (!user) return navigate('/login')
                setAssistantDraftName('')
                setIsReportModalOpen(true)
              }}
            >
              <Plus aria-hidden="true" />
              Report Lost Item
            </button>
          </div>
        </header>

        <section
          className="lost-search-section"
          aria-label="Search lost items"
        >
          <div className="lost-search-box">
            <Search aria-hidden="true" />

            <label
              className="visually-hidden"
              htmlFor="lost-item-search"
            >
              Search by item name or description
            </label>

            <input
              className="campus-text-control campus-text-control--search"
              id="lost-item-search"
              type="text"
              placeholder="Search by item name..."
              value={searchTerm}
              onChange={(event) => {
                setHoveredItemId(null)
                setSearchTerm(event.target.value)
                setPage(1)
              }}
            />

            {searchTerm && (
              <button
                className="clear-search-button"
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

          <div
            className="lost-category-scroller"
            aria-label="Filter by category"
          >
            <div
              className="lost-category-filters"
              role="group"
              aria-label="Item categories"
            >
              {categories.map((category) => (
                <button
                  className={`lost-filter-chip${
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
          className="lost-listing-section"
          aria-labelledby="lost-listing-heading"
        >
          <div className="lost-listing-heading">
            <div>
              <p className="lost-listing-eyebrow">
                Campus community listings
              </p>
              <h2 id="lost-listing-heading">Recently reported</h2>
            </div>

            <label className="lost-sort-control">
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
            <ListingSkeleton label="Loading lost items" />
          ) : error ? (
            <div className="lost-empty-state" role="alert">
              <h3>Lost items could not be loaded.</h3>
              <p>{error}</p>
              <button type="button" onClick={retry}>
                Try again
              </button>
            </div>
          ) : visibleItems.length > 0 ? (
            <div
              className={`lost-item-grid${
                activeHoveredItemId ? ' has-spotlight' : ''
              }`}
              onPointerLeave={() => setHoveredItemId(null)}
            >
              {visibleItems.map((item) => (
                <div
                  className={`lost-item-wrapper${
                    activeHoveredItemId === item.id
                      ? ' is-spotlighted'
                      : ''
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
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="lost-empty-state">
              <span className="lost-empty-icon" aria-hidden="true">
                <Search />
              </span>

              <h3>
                {searchTerm || selectedCategory !== 'All Items'
                  ? 'No lost items found.'
                  : 'No lost items have been reported yet.'}
              </h3>

              <p>
                {searchTerm || selectedCategory !== 'All Items'
                  ? 'Try another search term or category.'
                  : 'New open lost reports will appear here.'}
              </p>

              <button type="button" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          )}

          {!isLoading && !error && pagination?.totalPages > 1 && (
            <nav
              className="lost-pagination"
              aria-label="Lost item pages"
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
          <LostItemDetailsModal
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
          />
        </Suspense>
      )}

      {isReportModalOpen && (
        <Suspense fallback={<div className="modal-loading-fallback" role="status">Loading report form…</div>}>
          <LostReportModal initialName={assistantDraftName} onClose={() => setIsReportModalOpen(false)} onCreated={retry} />
        </Suspense>
      )}
    </div>
  )
}

export default LostPage