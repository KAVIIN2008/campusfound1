import { useAssistantActions } from '../assistant/actions.js'
import { useRef, useState } from 'react'
import ReportAbuseForm from './ReportAbuseForm.jsx'
import { CalendarDays, ImageOff, MapPin, PackageCheck, ShieldCheck } from 'lucide-react'
import ModalDialog from './ModalDialog.jsx'

function FoundItemDetailsModal({ item, onClose, onClaim, onLogin, isAuthenticated, isSubmittingClaim, claimMessage, claimError }) {
  const [proof, setProof] = useState('')
  const [shareEmail, setShareEmail] = useState(false)

  const pendingClaim = useRef(null)
  const previousProof = useRef(null)
  useAssistantActions('form', action => {
    if (action.live) return { message: 'A found item is open. Enter ownership proof manually and use the claim controls.' }
    if (!isAuthenticated || isSubmittingClaim || claimMessage || item.status === 'CLAIMED') {
      return { message: 'This claim is unavailable.', failure: true }
    }
    if (action.type === 'fill' && action.field === 'proof' && action.value.length <= 600) {
      previousProof.current = { before: proof, after: action.value }
      setProof(action.value)
      return { message: 'Updated the ownership proof.', state: 'filling form' }
    }
    if (action.type === 'undo' && previousProof.current?.after === proof) {
      setProof(previousProof.current.before)
      previousProof.current = null
      return { message: 'Ownership proof edit undone.', state: 'filling form' }
    }
    if (action.type === 'review') {
      return { spoken: 'Review the claim details in the assistant panel.', message: proof.trim().length < 10
        ? 'Enter at least 10 characters of ownership proof.'
        : `Claim for ${item.name}. Proof: ${proof}. Share email if approved: ${shareEmail ? 'yes' : 'no'}.` }
    }
    if (action.type === 'submitClaim' && proof.trim().length >= 10) {
      const token = Symbol('claim')
      pendingClaim.current = { token, proof, shareEmail, itemId: item.id }
      return { confirm: {
        kind: 'claim', token,
        label: `Submit claim for ${item.name}? Proof: ${proof}. Share email if approved: ${shareEmail ? 'yes' : 'no'}.`,
      } }
    }
    if (action.type === 'confirmed' && action.kind === 'claim') {
      const snapshot = pendingClaim.current
      pendingClaim.current = null
      if (snapshot?.token === action.token && snapshot.proof === proof
        && snapshot.shareEmail === shareEmail && snapshot.itemId === item.id) return onClaim({ proof, shareEmail })
      return { message: 'The claim changed. Review it and request submission again.', failure: true }
    }
    return { message: 'Use “Set proof to …”, “Review claim”, or “Submit claim” after entering your proof.', failure: true }
  })

  return (
    <ModalDialog
      className="found-item-modal"
      backdropClassName="found-item-modal-backdrop"
      title={item.name}
      description={`${item.category} found at ${item.location}, reported ${item.reportedDate}.`}
      onClose={onClose}
    >
      <div className="found-modal-layout">
        <div className="found-modal-image-column">
          {item.image ? (
            <img className="found-modal-image" src={item.image} alt={item.imageAlt} />
          ) : (
            <div className="found-modal-image-placeholder" role="img" aria-label="No item photo provided">
              <ImageOff aria-hidden="true" />
              <span>No item photo provided</span>
            </div>
          )}
        </div>
        <div className="found-modal-content">
          <span className="found-modal-status"><PackageCheck aria-hidden="true" /> Found item</span>
          <h2>{item.name}</h2>
          <span className="found-modal-category">{item.category}</span>
          <section className="found-modal-description" aria-labelledby="found-description-heading">
            <h3 id="found-description-heading">Description</h3>
            <p>{item.description}</p>
          </section>
          <div className="found-modal-facts">
            <section aria-labelledby="found-location-heading">
              <h3 id="found-location-heading"><MapPin aria-hidden="true" /> Found location</h3>
              <p>{item.location}</p>
            </section>
            <section aria-labelledby="found-date-heading">
              <h3 id="found-date-heading"><CalendarDays aria-hidden="true" /> Date reported</h3>
              <p>{item.reportedDate}</p>
            </section>
          </div>
          <section className="found-verification" aria-labelledby="found-verification-heading">
            <h3 id="found-verification-heading"><ShieldCheck aria-hidden="true" /> Ownership verification</h3>
            <p>
              Submit a claim request to the person who reported this item. They will review it
              before the item is marked as claimed.
            </p>
          </section>
          <div className="found-claim-action">
            {isAuthenticated && !claimMessage && (
              <>
                <label>Proof of ownership
                  <textarea value={proof} maxLength={600} onChange={event => setProof(event.target.value)}
                    placeholder="Describe a detail that only the owner would know" />
                </label>
                <label><input type="checkbox" checked={shareEmail}
                  onChange={event => setShareEmail(event.target.checked)} /> Share my email with the finder if approved</label>
              </>
            )}
            <button
              type="button"
              onClick={isAuthenticated ? () => onClaim({ proof, shareEmail }) : onLogin}
              disabled={isSubmittingClaim || item.status === 'CLAIMED' || Boolean(claimMessage) || (isAuthenticated && proof.trim().length < 10)}
              aria-describedby="claim-pending-note"
            >
              {isSubmittingClaim ? 'Sending request…' : claimMessage ? 'Request Sent' : isAuthenticated ? 'Request to Claim' : 'Sign in to Claim'}
            </button>
            <p id="claim-pending-note">
              {claimMessage || 'The reporter will review your request before ownership is transferred.'}
            </p>
            {claimError && <p className="auth-error" role="alert">{claimError}</p>}
          </div>
        </div>
      </div>
      <ReportAbuseForm reportId={item.id} />
    </ModalDialog>
  )
}

export default FoundItemDetailsModal
