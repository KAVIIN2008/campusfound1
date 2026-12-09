import ReportAbuseForm from './ReportAbuseForm.jsx'
import { CalendarDays, ImageOff, MapPin, RotateCcw } from 'lucide-react'
import ModalDialog from './ModalDialog.jsx'

function LostItemDetailsModal({ item, onClose }) {
  return (
    <ModalDialog
      className="lost-item-modal"
      backdropClassName="lost-item-modal-backdrop"
      title={item.name}
      description={`${item.category} reported ${item.reportedDate}.`}
      onClose={onClose}
    >
      {item.image ? (
        <img className="lost-detail-image" src={item.image} alt={item.imageAlt} />
      ) : (
        <div className="lost-detail-image-placeholder" role="img" aria-label="No item photo provided">
          <ImageOff aria-hidden="true" />
          <span>No item photo provided</span>
        </div>
      )}
      <div className="lost-detail-badges">
        <span className="lost-detail-category">{item.category}</span>
        <span className="lost-detail-status">Lost item</span>
      </div>
      <section className="lost-detail-section" aria-labelledby="lost-description-heading">
        <h3 id="lost-description-heading">Description</h3>
        <p className="lost-detail-description">{item.description}</p>
        {item.identifyingDetails && <p className="lost-detail-identifying">{item.identifyingDetails}</p>}
      </section>
      <div className="lost-detail-facts">
        <section className="lost-detail-fact" aria-labelledby="lost-location-heading">
          <h3 id="lost-location-heading"><MapPin aria-hidden="true" />Lost location</h3>
          <p>{item.location}</p>
        </section>
        <section className="lost-detail-fact" aria-labelledby="lost-date-heading">
          <h3 id="lost-date-heading"><CalendarDays aria-hidden="true" />Date reported</h3>
          <p>{item.reportedDate}</p>
        </section>
      </div>
      <aside className="lost-recovery-action" aria-label="Recovery action">
        <div>
          <strong>Recovery support</strong>
          <span>Owner contact and recovery tools are not available yet.</span>
        </div>
        <button type="button" disabled>
          <RotateCcw aria-hidden="true" />
          Recovery options coming soon
        </button>
      </aside>
      <ReportAbuseForm reportId={item.id} />
    </ModalDialog>
  )
}

export default LostItemDetailsModal
