import { useState } from 'react'
import { useAuth } from '../auth/useAuth.js'
import { flagItemReport } from '../api/itemReports.js'

export default function ReportAbuseForm({ reportId }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [status, setStatus] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!user) return null
  if (!open) return <button type="button" onClick={() => setOpen(true)}>Report abuse</button>

  async function submit(event) {
    event.preventDefault()
    setSubmitting(true)
    try {
      await flagItemReport(reportId, reason)
      setReason('')
      setStatus('Report sent for moderation.')
    } catch (error) {
      setStatus(error.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <label>
        Reason for reporting
        <textarea required minLength={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
      </label>
      <button type="submit" disabled={submitting}>Send report</button>
      {status && <p role="status">{status}</p>}
    </form>
  )
}
