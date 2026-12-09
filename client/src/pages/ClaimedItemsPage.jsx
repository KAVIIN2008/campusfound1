import { useEffect, useState } from 'react'
import { CalendarDays, MapPin, PackageCheck, PackageSearch } from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import campusBg from '../assets/campus-background.webp'
import { answerItemClaimQuestion, getMyClaimedItems } from '../api/itemReports.js'
import './AuthPages.css'

function formatDate(value) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function ClaimedItemsPage() {
  const [items, setItems] = useState([])
  const [pending, setPending] = useState([])
  const [sending, setSending] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getMyClaimedItems()
      .then(({ reports, pending }) => {
        if (active) { setItems(reports); setPending(pending || []) }
      })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [])

  async function sendAnswer(event, reportId, claimId) {
    event.preventDefault()
    setSending(true)
    setError('')
    try {
      const answer = new FormData(event.currentTarget).get('answer')
      await answerItemClaimQuestion(reportId, claimId, answer)
      const result = await getMyClaimedItems()
      setPending(result.pending)
      setItems(result.reports)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="site-shell auth-page-shell" style={{ '--campus-background': 'url("' + campusBg + '")' }}>
      <Navbar />
      <main className="account-page-main page-width">
        <section className="account-reports-panel" aria-labelledby="claimed-items-heading">
          <div className="account-reports-heading">
            <div>
              <p className="auth-eyebrow">Your CampusFind activity</p>
              <h1 id="claimed-items-heading">Claimed items</h1>
              <p>Items whose claim requests were approved by their reporters.</p>
            </div>
          </div>
          {error && <p className="auth-error account-feedback" role="alert">{error}</p>}
          {pending.length > 0 && (
            <section aria-label="Pending claims">
              <h2>Pending claims</h2>
              {pending.map(({ reportId, name, claim }) => (
                <article key={claim.id}>
                  <h3>{name}</h3>
                  {claim.question ? <p>Finder question: {claim.question}</p> : <p>Waiting for finder review.</p>}
                  {claim.answer && <p>Your answer: {claim.answer}</p>}
                  {claim.question && !claim.answer && (
                    <form onSubmit={event => sendAnswer(event, reportId, claim.id)}>
                      <label>Your answer <textarea name="answer" minLength={3} maxLength={600} required /></label>
                      <button disabled={sending}>Send answer</button>
                    </form>
                  )}
                </article>
              ))}
            </section>
          )}
          {isLoading ? (
            <div className="account-reports-empty" role="status">Loading your claimed items…</div>
          ) : items.length === 0 ? (
            <div className="account-reports-empty">
              <span className="account-reports-empty-icon"><PackageCheck aria-hidden="true" /></span>
              <h2>No claimed items yet</h2>
              <p>When a reporter approves one of your claim requests, the item will appear here.</p>
            </div>
          ) : (
            <div className="account-report-list">
              {items.map((item) => (
                <article className="account-report-card" key={item.id}>
                  {item.image ? <img className="account-report-photo" src={item.image} alt={item.imageAlt || `Photo of ${item.name}`} loading="lazy" /> : <div className="account-report-icon is-found"><PackageCheck aria-hidden="true" /></div>}
                  <div className="account-report-main">
                    <div className="account-report-title-row">
                      <div><span className="account-report-type is-found">CLAIM APPROVED</span><h2>{item.name}</h2></div>
                      <span className="account-report-status is-complete">Claimed</span>
                    </div>
                    {item.finderEmail && <p>Finder contact: <a href={`mailto:${item.finderEmail}`}>{item.finderEmail}</a></p>}
                    <p className="account-report-description">{item.description}</p>
                    <div className="account-report-meta">
                      <span><PackageSearch aria-hidden="true" />{item.category}</span>
                      <span><MapPin aria-hidden="true" />{item.location}</span>
                      <span><CalendarDays aria-hidden="true" />Approved {formatDate(item.claimedAt)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

export default ClaimedItemsPage
