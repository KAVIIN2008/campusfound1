import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Check, MapPin, PackageSearch, X } from 'lucide-react'
import Navbar from '../components/Navbar.jsx'
import campusBg from '../assets/campus-background.webp'
import { askItemClaimQuestion, decideItemClaim, getReceivedClaimRequests } from '../api/itemReports.js'
import './AuthPages.css'

function formatDate(value) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function ClaimRequestsPage() {
  const [reports, setReports] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyClaimId, setBusyClaimId] = useState('')
  const [shareByClaim, setShareByClaim] = useState({})

  const loadRequests = useCallback(async () => {
    try {
      const items = await getReceivedClaimRequests()
      setReports(items)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    getReceivedClaimRequests()
      .then((items) => { if (active) setReports(items) })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [])

  const handleDecision = async (reportId, claimId, decision, question) => {
    setBusyClaimId(claimId)
    setError('')
    try {
      if (decision === 'question') await askItemClaimQuestion(reportId, claimId, question)
      else await decideItemClaim(reportId, claimId, decision, Boolean(shareByClaim[claimId]))
      await loadRequests()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyClaimId('')
    }
  }

  return (
    <div className="site-shell auth-page-shell" style={{ '--campus-background': 'url("' + campusBg + '")' }}>
      <Navbar />
      <main className="account-page-main page-width">
        <section className="account-reports-panel" aria-labelledby="claim-requests-heading">
          <div className="account-reports-heading">
            <div>
              <p className="auth-eyebrow">Review ownership requests</p>
              <h1 id="claim-requests-heading">Claim requests</h1>
              <p>Review people who believe an item you found belongs to them.</p>
            </div>
          </div>
          {error && <p className="auth-error account-feedback" role="alert">{error}</p>}
          {isLoading ? (
            <div className="account-reports-empty" role="status">Loading claim requests…</div>
          ) : reports.length === 0 ? (
            <div className="account-reports-empty">
              <span className="account-reports-empty-icon"><PackageSearch aria-hidden="true" /></span>
              <h2>No claim requests yet</h2>
              <p>Requests for items you reported as found will appear here.</p>
            </div>
          ) : (
            <div className="account-report-list">
              {reports.map((report) => (
                <article className="account-report-card" key={report.id}>
                  {report.image ? <img className="account-report-photo" src={report.image} alt={report.imageAlt || `Photo of ${report.name}`} loading="lazy" /> : <div className="account-report-icon is-found"><PackageSearch aria-hidden="true" /></div>}
                  <div className="account-report-main">
                    <div className="account-report-title-row">
                      <div><span className="account-report-type is-found">FOUND ITEM</span><h2>{report.name}</h2></div>
                      <span className={`account-report-status ${report.status === 'CLAIMED' ? 'is-complete' : 'is-pending'}`}>
                        {report.status === 'CLAIMED' ? 'Claimed' : 'Open'}
                      </span>
                    </div>
                    <p className="account-report-description">{report.description}</p>
                    <div className="account-report-meta">
                      <span><MapPin aria-hidden="true" />{report.location}</span>
                      <span><CalendarDays aria-hidden="true" />Reported {formatDate(report.reportedAt)}</span>
                    </div>
                    <div className="claim-request-list">
                      {report.claims.map((claim) => (
                        <div className="claim-request-row" key={claim.id}>
                          <div>
                            <strong>{claim.claimant.fullName || 'Campus member'}</strong>
                            {claim.proof && <p>Proof: {claim.proof}</p>}
                            {claim.question && <p>Question: {claim.question}</p>}
                            {claim.answer && <p>Answer: {claim.answer}</p>}
                            {claim.claimantEmail && <p><a href={`mailto:${claim.claimantEmail}`}>{claim.claimantEmail}</a></p>}
                            <span>Requested {formatDate(claim.createdAt)}</span>
                            <span className={`account-report-status ${claim.status === 'APPROVED' ? 'is-complete' : claim.status === 'PENDING' ? 'is-pending' : ''}`}>{claim.status}</span>
                          </div>
                          {claim.status === 'PENDING' && report.status === 'OPEN' && (
                            <div className="claim-request-actions">
                              {!claim.question && (
                                <form onSubmit={event => {
                                  event.preventDefault()
                                  const question = new FormData(event.currentTarget).get('question')
                                  void handleDecision(report.id, claim.id, 'question', question)
                                }}>
                                  <label>Verification question
                                    <textarea name="question" minLength={5} maxLength={300} required />
                                  </label>
                                  <button type="submit" disabled={Boolean(busyClaimId)}>Ask question</button>
                                </form>
                              )}
                              {claim.question && !claim.answer && <p>Waiting for an answer</p>}
                              <label><input type="checkbox" checked={Boolean(shareByClaim[claim.id])}
                                onChange={event => setShareByClaim({ ...shareByClaim, [claim.id]: event.target.checked })} />
                                Share my email with the claimant if approved
                              </label>
                              <button type="button" onClick={() => handleDecision(report.id, claim.id, 'approve')} disabled={Boolean(busyClaimId) || Boolean(claim.question && !claim.answer)}>
                                <Check aria-hidden="true" />{busyClaimId === claim.id ? 'Working…' : 'Approve'}
                              </button>
                              <button type="button" onClick={() => handleDecision(report.id, claim.id, 'reject')} disabled={Boolean(busyClaimId)}>
                                <X aria-hidden="true" />Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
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

export default ClaimRequestsPage
