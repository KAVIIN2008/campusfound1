import { useEffect, useState } from 'react'
import { ArrowLeftRight, MapPin, RefreshCw, Search } from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import campusBg from '../assets/campus-background.webp'
import { getAutomaticItemMatches } from '../api/itemReports.js'
import './LostPage.css'
import './MatchedPage.css'

function MatchedReportPanel({ report, label, variant }) {
  return (
    <article className={`matched-report-panel matched-report-panel--${variant}`}>
      <div className="matched-report-label">{label}</div>
      {report.image ? (
        <img
          className="matched-report-image"
          src={report.image}
          alt={report.imageAlt}
          loading="lazy"
        />
      ) : (
        <div className="matched-report-image matched-report-image--empty">
          <Search aria-hidden="true" />
          <span>No photo provided</span>
        </div>
      )}
      <div className="matched-report-copy">
        <h3>{report.name}</h3>
        <span className="matched-report-category">{report.category}</span>
        <p className="matched-report-description">{report.description}</p>
        <div className="matched-report-location">
          <MapPin aria-hidden="true" />
          <span>{report.location}</span>
        </div>
        <p className="matched-report-date">Reported {report.reportedDate}</p>
      </div>
    </article>
  )
}

function MatchedPage() {
  const [matches, setMatches] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getAutomaticItemMatches({ signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) {
          setMatches(result)
          setError('')
        }
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(requestError.message || 'Matched items could not be loaded.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [reloadCount])

  return (
    <div
      className="site-shell lost-page-shell matched-page-shell"
      style={{ '--campus-background': `url("${campusBg}")` }}
    >
      <Navbar />

      <main className="lost-page-content page-width">
        <header className="lost-page-hero matched-page-hero">
          <div className="lost-hero-copy">
            <p className="lost-page-eyebrow">CampusFind · Smart matching</p>
            <h1>Lost meets found.</h1>
            <p className="lost-page-intro">
              Possible matches are identified by comparing item names, categories,
              descriptions and reported locations.
            </p>
          </div>
          <div className="lost-hero-action">
            <span>Keep your search up to date</span>
            <button
              className="matched-refresh-button"
              type="button"
              onClick={() => {
                setIsLoading(true)
                setError('')
                setReloadCount((count) => count + 1)
              }}
              disabled={isLoading}
            >
              <RefreshCw aria-hidden="true" />
              {isLoading ? 'Checking…' : 'Refresh matches'}
            </button>
          </div>
        </header>

        <section className="lost-listing-section matched-listing-section" aria-labelledby="matched-listing-heading">
          <div className="lost-listing-heading">
            <div>
              <p className="lost-listing-eyebrow">Automatic suggestions</p>
              <h2 id="matched-listing-heading">Matched items</h2>
            </div>
            {!isLoading && !error && (
              <span className="matched-count" aria-live="polite">
                {matches.length} {matches.length === 1 ? 'match' : 'matches'}
              </span>
            )}
          </div>

          {isLoading ? (
            <div className="lost-empty-state" role="status">
              <span className="matched-loading-icon"><RefreshCw aria-hidden="true" /></span>
              <h3>Checking lost and found reports…</h3>
              <p>Comparing item details to find possible matches.</p>
            </div>
          ) : error ? (
            <div className="lost-empty-state" role="alert">
              <h3>Matched items could not be loaded.</h3>
              <p>{error}</p>
              <button type="button" onClick={() => {
                setIsLoading(true)
                setError('')
                setReloadCount((count) => count + 1)
              }}>
                Try again
              </button>
            </div>
          ) : matches.length === 0 ? (
            <div className="lost-empty-state">
              <span className="lost-empty-icon" aria-hidden="true"><Search /></span>
              <h3>No matches yet</h3>
              <p>
                When an open Lost report and an open Found report share enough
                details, their pair will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="matched-pair-list">
              {matches.map((match) => (
                <article className="matched-pair-card" key={match.id}>
                  <div className="matched-pair-heading">
                    <div className="matched-pair-title">
                      <span className="matched-status-pill">Possible match</span>
                      <span className="matched-confidence">
                        {match.score >= 80 ? 'Strong match' : 'Likely match'} · {match.score}% match score
                      </span>
                    </div>
                    <div className="matched-connection-icon" aria-label="Linked lost and found reports">
                      <ArrowLeftRight aria-hidden="true" />
                    </div>
                  </div>

                  <div className="matched-pair-grid">
                    <MatchedReportPanel report={match.lost} label="Lost report" variant="lost" />
                    <MatchedReportPanel report={match.found} label="Found report" variant="found" />
                  </div>

                  <div className="matched-pair-reasons">
                    <span>Matched using</span>
                    {match.matchedOn.map((reason) => (
                      <span className="matched-reason-chip" key={reason}>{reason}</span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}

          <p className="matched-page-note">
            These are automated suggestions, not confirmed returns. Report statuses
            remain unchanged until the normal claim or handover process is completed.
          </p>
        </section>
      </main>
    </div>
  )
}

export default MatchedPage
