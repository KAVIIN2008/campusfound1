import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, CheckCircle2, ClipboardList, Handshake, MapPin, PackageSearch, Plus, Search, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createMyItemReport, deleteMyItemReport, getMyItemReports, updateMyItemReportStatus } from '../api/itemReports.js'
import { startGoogleSignIn } from '../auth/authApi.js'
import { useAuth } from '../auth/useAuth.js'
import Navbar from '../components/Navbar.jsx'
import UserProfileSummary from '../components/UserProfileSummary.jsx'
import campusBg from '../assets/campus-background.webp'
import './AuthPages.css'

const categories = ['Electronics', 'Bags', 'ID Cards', 'Books', 'Accessories', 'Other']
const emptyForm = { type: 'LOST', name: '', category: '', description: '', location: '' }

function formatDate(value) {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date)
}

function getStatus(report) {
  if (report.type === 'FOUND') {
    if (report.status === 'CLAIMED') return { label: 'Claim approved', className: 'is-complete' }
    if (report.pendingClaimCount > 0) return { label: 'Claim pending', className: 'is-pending' }
    return report.status === 'HANDED_OVER'
      ? { label: 'Handed over', className: 'is-complete' }
      : { label: 'Awaiting handover', className: 'is-pending' }
  }
  return report.status === 'RETURNED'
    ? { label: 'Returned to owner', className: 'is-complete' }
    : { label: 'Still missing', className: 'is-pending' }
}

function AccountPage() {
  const location = useLocation()
  const googleStatus = new URLSearchParams(location.search).get('google')
  const [googleError, setGoogleError] = useState('')
  const [googlePending, setGooglePending] = useState(false)
  const { user, logout, deleteAccount, deleteGoogleAccount, isSubmitting, error } = useAuth()
  const navigate = useNavigate()
  const [deletePassword, setDeletePassword] = useState('')
  const [reports, setReports] = useState([])
  const [activeType, setActiveType] = useState('ALL')
  const [isLoadingReports, setIsLoadingReports] = useState(true)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [updatingReportId, setUpdatingReportId] = useState('')
  const [reportsError, setReportsError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [form, setForm] = useState(emptyForm)

  useEffect(() => {
    let isMounted = true
    getMyItemReports()
      .then((items) => { if (isMounted) setReports(items) })
      .catch((requestError) => { if (isMounted) setReportsError(requestError.message) })
      .finally(() => { if (isMounted) setIsLoadingReports(false) })
    return () => { isMounted = false }
  }, [user?.id])

  const filteredReports = useMemo(
    () => activeType === 'ALL' ? reports : reports.filter((report) => report.type === activeType),
    [activeType, reports],
  )

  const counts = useMemo(() => ({
    all: reports.length,
    lost: reports.filter((report) => report.type === 'LOST').length,
    found: reports.filter((report) => report.type === 'FOUND').length,
    completed: reports.filter((report) => report.status !== 'OPEN').length,
  }), [reports])

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/', { replace: true })
    } catch {
      // Keep the signed-in account visible so the error can be read.
    }
  }

  const handleFieldChange = (event) => {
    const { name, value } = event.target
    setForm((currentForm) => ({ ...currentForm, [name]: value }))
    setReportsError('')
    setSuccessMessage('')
  }

  const handleCreateReport = async (event) => {
    event.preventDefault()
    setIsSaving(true)
    setReportsError('')
    setSuccessMessage('')
    try {
      const savedReport = await createMyItemReport({ ...form, reportedAt: new Date().toISOString() })
      setReports((currentReports) => [savedReport, ...currentReports])
      setForm(emptyForm)
      setIsFormOpen(false)
      setActiveType(savedReport.type)
      setSuccessMessage('Your report has been saved to your account.')
    } catch (requestError) {
      setReportsError(requestError.message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleStatusChange = async (report) => {
    const nextStatus = report.type === 'FOUND' ? 'HANDED_OVER' : 'RETURNED'
    setUpdatingReportId(report.id)
    setReportsError('')
    setSuccessMessage('')
    try {
      const updatedReport = await updateMyItemReportStatus(report.id, nextStatus)
      setReports((currentReports) => currentReports.map((item) => (
        item.id === updatedReport.id ? updatedReport : item
      )))
      setSuccessMessage(report.type === 'FOUND' ? 'Marked as handed over.' : 'Marked as returned to you.')
    } catch (requestError) {
      setReportsError(requestError.message)
    } finally {
      setUpdatingReportId('')
    }
  }

  const handleDeleteAccount = async (event) => {
    event.preventDefault()
    if (!window.confirm('Permanently delete your account, reports, photos and claims?')) return
    try {
      await deleteAccount(deletePassword)
    } catch {
      // AuthContext displays the request error.
    }
  }

  const handleGoogleDeletion = async () => {
    setGoogleError('')
    if (googleStatus === 'verified') {
      if (!window.confirm('Permanently delete your account, reports, photos and claims?')) return
      try {
        await deleteGoogleAccount()
      } catch (requestError) {
        setGoogleError(requestError.message)
        navigate('/account', { replace: true })
      }
      return
    }
    setGooglePending(true)
    try {
      await startGoogleSignIn({ forDeletion: true })
    } catch (requestError) {
      setGoogleError(requestError.message)
      setGooglePending(false)
    }
  }

  const handleDeleteReport = async (report) => {
    if (!window.confirm(`Permanently delete “${report.name}” and its attached photo?`)) return
    setUpdatingReportId(report.id)
    setReportsError('')
    setSuccessMessage('')
    try {
      await deleteMyItemReport(report.id)
      setReports(current => current.filter(item => item.id !== report.id))
      setSuccessMessage('Report deleted.')
    } catch (requestError) {
      setReportsError(requestError.message)
    } finally {
      setUpdatingReportId('')
    }
  }

  return (
    <div className="site-shell auth-page-shell" style={{ '--campus-background': `url("${campusBg}")` }}>
      <Navbar />
      <main className="account-page-main page-width">
        <div className="account-dashboard">
          <section className="auth-panel account-panel account-profile-panel" aria-labelledby="account-heading">
            <div className="account-profile-heading">
              <p className="auth-eyebrow">Your CampusFind profile</p>
              <h1 id="account-heading">Account details</h1>
              <p className="account-panel-intro">Your profile and activity in the campus lost and found network.</p>
            </div>
            <div className="account-profile-actions">
              <UserProfileSummary user={user} />
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit account-logout-button" type="button" onClick={handleLogout} disabled={isSubmitting}>
                {isSubmitting ? 'Signing out…' : 'Log out'}
              </button>
              {user?.role !== 'ADMIN' && (
                <details open={user?.authProvider === 'google' && Boolean(googleStatus) ? true : undefined}>
                  <summary>Delete account</summary>
                  {user?.authProvider === 'google' ? (
                    <div className="auth-form">
                      {googleStatus === 'failed' && <p role="alert">Google account verification failed. Try again with the same Google account.</p>}
                      {googleError && <p role="alert">{googleError}</p>}
                      <button type="button" disabled={isSubmitting || googlePending} onClick={handleGoogleDeletion}>
                        {googleStatus === 'verified' ? 'Permanently delete account' : 'Verify with Google to delete account'}
                      </button>
                    </div>
                  ) : (
                  <form className="auth-form" onSubmit={handleDeleteAccount}>
                    <label>Current password
                      <input type="password" required autoComplete="current-password" value={deletePassword}
                        onChange={event => setDeletePassword(event.target.value)} />
                    </label>
                    <button type="submit" disabled={isSubmitting}>Permanently delete account</button>
                  </form>
                  )}
                </details>
              )}
            </div>
          </section>

          <section className="account-reports-panel" aria-labelledby="my-reports-heading">
            <div className="account-reports-heading">
              <div>
                <p className="auth-eyebrow">Your activity</p>
                <h2 id="my-reports-heading">My reports</h2>
                <p>Keep track of items you have lost or found, and update their handover status.</p>
              </div>
              <button className="account-add-report-button" type="button" onClick={() => {
                setIsFormOpen((open) => !open)
                setReportsError('')
                setSuccessMessage('')
              }}>
                {isFormOpen ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}
                {isFormOpen ? 'Close form' : 'Add report'}
              </button>
            </div>

            <div className="account-report-stats" aria-label="Report summary">
              <div className="account-stat-card">
                <ClipboardList aria-hidden="true" /><strong>{counts.all}</strong><span>Total reports</span>
              </div>
              <div className="account-stat-card account-stat-card--lost">
                <Search aria-hidden="true" /><strong>{counts.lost}</strong><span>Lost items</span>
              </div>
              <div className="account-stat-card account-stat-card--found">
                <PackageSearch aria-hidden="true" /><strong>{counts.found}</strong><span>Found items</span>
              </div>
              <div className="account-stat-card account-stat-card--complete">
                <CheckCircle2 aria-hidden="true" /><strong>{counts.completed}</strong><span>Resolved</span>
              </div>
            </div>

            {isFormOpen && (
              <form className="account-report-form" onSubmit={handleCreateReport}>
                <div className="account-report-form-heading">
                  <div><h3>Create an item report</h3><p>Save a lost or found item to your account.</p></div>
                </div>
                <div className="account-report-form-fields">
                  <label>
                    Report type
                    <select className="campus-text-control" name="type" value={form.type} onChange={handleFieldChange}>
                      <option value="LOST">I lost an item</option>
                      <option value="FOUND">I found an item</option>
                    </select>
                  </label>
                  <label>
                    Item name
                    <input className="campus-text-control" name="name" value={form.name} onChange={handleFieldChange} maxLength={100} required placeholder="e.g. Black backpack" />
                  </label>
                  <label>
                    Category
                    <select className="campus-text-control" name="category" value={form.category} onChange={handleFieldChange} required>
                      <option value="" disabled>Select a category</option>
                      {categories.map((category) => <option value={category} key={category}>{category}</option>)}
                    </select>
                  </label>
                  <label>
                    Location
                    <input className="campus-text-control" name="location" value={form.location} onChange={handleFieldChange} maxLength={160} required placeholder="Where was it lost or found?" />
                  </label>
                  <label className="account-report-form-full">
                    Description
                    <textarea className="campus-text-control" name="description" value={form.description} onChange={handleFieldChange} rows={3} maxLength={1000} required placeholder="Add identifying details to help the right person recognise it." />
                  </label>
                </div>
                <div className="account-report-form-footer">
                  <span>New reports start as open until the item is returned or handed over.</span>
                  <button className="auth-submit" type="submit" disabled={isSaving}>{isSaving ? 'Saving report…' : 'Save report'}</button>
                </div>
              </form>
            )}

            {reportsError && <p className="auth-error account-feedback" role="alert">{reportsError}</p>}
            {successMessage && <p className="account-success" role="status">{successMessage}</p>}

            <div className="account-report-filters" role="group" aria-label="Filter your reports">
              {[
                { label: 'All reports', value: 'ALL', count: counts.all },
                { label: 'Lost by me', value: 'LOST', count: counts.lost },
                { label: 'Found by me', value: 'FOUND', count: counts.found },
              ].map((filter) => (
                <button type="button" className={activeType === filter.value ? 'is-active' : ''} aria-pressed={activeType === filter.value} key={filter.value} onClick={() => setActiveType(filter.value)}>
                  {filter.label}<span>{filter.count}</span>
                </button>
              ))}
            </div>

            {isLoadingReports ? (
              <div className="account-reports-empty"><span>Loading your reports…</span></div>
            ) : filteredReports.length === 0 ? (
              <div className="account-reports-empty">
                <span className="account-reports-empty-icon"><PackageSearch aria-hidden="true" /></span>
                <h3>{activeType === 'LOST' ? 'No lost items reported yet' : activeType === 'FOUND' ? 'No found items reported yet' : 'You have no reports yet'}</h3>
                <p>{activeType === 'ALL'
                  ? 'When you report an item, it will appear here so you can track its progress.'
                  : activeType === 'LOST'
                    ? 'Items you report as lost will appear here.'
                    : 'Items you report as found will appear here.'}</p>
                {!isFormOpen && <button type="button" onClick={() => setIsFormOpen(true)}><Plus aria-hidden="true" />Add your first report</button>}
              </div>
            ) : (
              <div className="account-report-list">
                {filteredReports.map((report) => {
                  const status = getStatus(report)
                  const canUpdate = report.status === 'OPEN'
                  const isUpdating = updatingReportId === report.id
                  return (
                    <article className="account-report-card" key={report.id}>
                      <div className={`account-report-icon ${report.type === 'LOST' ? 'is-lost' : 'is-found'}`}>
                        {report.type === 'LOST' ? <Search aria-hidden="true" /> : <PackageSearch aria-hidden="true" />}
                      </div>
                      <div className="account-report-main">
                        <div className="account-report-title-row">
                          <div>
                            <span className={`account-report-type ${report.type === 'LOST' ? 'is-lost' : 'is-found'}`}>{report.type === 'LOST' ? 'LOST ITEM' : 'FOUND ITEM'}</span>
                            <h3>{report.name}</h3>
                          </div>
                          <span className={`account-report-status ${status.className}`}>{status.label}</span>
                        </div>
                        <p className="account-report-description">{report.description}</p>
                        <div className="account-report-meta">
                          <span><PackageSearch aria-hidden="true" />{report.category}</span>
                          <span><MapPin aria-hidden="true" />{report.location}</span>
                          <span><CalendarDays aria-hidden="true" />{formatDate(report.reportedAt)}</span>
                        </div>
                        {canUpdate && (
                          <button type="button" className="account-report-status-button" onClick={() => handleStatusChange(report)} disabled={isUpdating}>
                            <Handshake aria-hidden="true" />
                            {isUpdating ? 'Updating…' : report.type === 'FOUND' ? 'Mark as handed over' : 'Mark as returned to me'}
                          </button>
                        )}
                        <button type="button" className="account-report-status-button" disabled={isUpdating}
                          onClick={() => handleDeleteReport(report)}>Delete report</button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}

export default AccountPage
