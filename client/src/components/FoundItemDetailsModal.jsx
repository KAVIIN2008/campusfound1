import { useState } from 'react'
import ReportAbuseForm from './ReportAbuseForm.jsx'
import { CalendarDays, ImageOff, MapPin, PackageCheck, ShieldCheck } from 'lucide-react'
import ModalDialog from './ModalDialog.jsx'

function FoundItemDetailsModal({ item, onClose, onClaim, onLogin, isAuthenticated, isSubmittingClaim, claimMessage, claimError }) {
  const [proof, setProof] = useState('')
  const [shareEmail, setShareEmail] = useState(false)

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
