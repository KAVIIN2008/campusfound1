import './ListingSkeleton.css'

function ListingSkeleton({ label }) {
  return (
    <div className="listing-skeleton-grid" role="status" aria-label={label} aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="listing-skeleton-card" key={index} aria-hidden="true">
          <span className="listing-skeleton-image" />
          <span className="listing-skeleton-content">
            <span className="listing-skeleton-line listing-skeleton-line--title" />
            <span className="listing-skeleton-line listing-skeleton-line--category" />
            <span className="listing-skeleton-line listing-skeleton-line--meta" />
          </span>
        </div>
      ))}
    </div>
  )
}

export default ListingSkeleton
