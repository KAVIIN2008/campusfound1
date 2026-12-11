import { useReportActions } from '../assistant/useReportActions.js'
import { useEffect, useRef, useState } from 'react'
import { Camera, RotateCcw, Trash2, Upload } from 'lucide-react'
import ModalDialog from './ModalDialog.jsx'
import { createMyItemReport, uploadItemPhoto } from '../api/itemReports.js'
import { readPhotoMetadata, reverseGeocode } from '../utils/photoMetadata.js'

const maximumImageSize = 10 * 1024 * 1024

function FoundReportModal({ categories, onClose, onCreated, initialName = '' }) {
  const [image, setImage] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [imageError, setImageError] = useState('')
  const [metadataStatus, setMetadataStatus] = useState('idle')
  const [metadataMessage, setMetadataMessage] = useState('')
  const [reportError, setReportError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [form, setForm] = useState({
    name: initialName,
    category: '',
    description: '',
    location: '',
    foundAt: '',
  })
  const formRef = useRef(null)
  const submitLock = useRef(false)
  const photoUpload = useRef(null)
  const cameraInputRef = useRef(null)
  const fileInputRef = useRef(null)
  const metadataRequestRef = useRef(0)

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const handleImageChange = async (event) => {
    const [file] = event.target.files ?? []
    event.target.value = ''
    if (!file) return
    if (/\.hei[cf]$/i.test(file.name) || /^image\/hei[cf](?:-sequence)?$/i.test(file.type)) {
      setImageError('HEIC and HEIF are unsupported. Export a JPEG and enter the location and time manually if metadata is missing.')
      return
    }
    if (!['image/jpeg', 'image/jpg'].includes(file.type) || file.size === 0 || file.size > maximumImageSize) {
      setImageError('Choose an original JPEG photo smaller than 10 MB.')
      return
    }

    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current)
      return URL.createObjectURL(file)
    })
    const metadataRequest = ++metadataRequestRef.current
    setImage(file)
    setImageError('')
    setReportError('')
    setMetadataMessage('')
    setMetadataStatus('reading')
    setForm((current) => ({ ...current, location: '', foundAt: '' }))

    try {
      const metadata = await readPhotoMetadata(file)
      if (metadataRequest !== metadataRequestRef.current) return
      if (metadata.capturedAt) {
        setForm((current) => ({ ...current, foundAt: metadata.capturedAt }))
      }
      if (metadata.hasGps) {
        setMetadataStatus('geocoding')
        const address = await reverseGeocode(metadata.latitude, metadata.longitude)
        if (metadataRequest !== metadataRequestRef.current) return
        setForm((current) => ({ ...current, location: address.slice(0, 160) }))
        setMetadataStatus('complete')
        setMetadataMessage(metadata.capturedAt
          ? 'Photo address and capture time were filled automatically.'
          : 'Photo address was filled. Enter the found date and time manually.')
      } else if (metadata.capturedAt) {
        setMetadataStatus('partial')
        setMetadataMessage('Photo time was filled, but GPS data is missing. Enter the found location manually.')
      } else {
        setMetadataStatus('missing')
        setMetadataMessage('This photo has no GPS or capture time metadata. Enter both fields manually.')
      }
    } catch (error) {
      if (metadataRequest !== metadataRequestRef.current) return
      setMetadataStatus('missing')
      setMetadataMessage(error.message)
    }
  }

  const clearImage = () => {
    metadataRequestRef.current += 1
    setImage(null)
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current)
      return ''
    })
    setImageError('')
    setMetadataStatus('idle')
    setMetadataMessage('')
    setForm((current) => ({ ...current, location: '', foundAt: '' }))
  }

  const handleFieldChange = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  const save = async () => {
    if (!image || submitLock.current) return { message: 'The report is not ready to submit.', failure: true }
    submitLock.current = true
    setIsSubmitting(true)
    setReportError('')
    try {
      if (photoUpload.current?.image !== image) {
        photoUpload.current = { image, id: await uploadItemPhoto(image) }
      }
      const photoId = photoUpload.current.id
      await createMyItemReport({
        type: 'FOUND',
        name: form.name,
        category: form.category,
        description: form.description,
        location: form.location,
        reportedAt: new Date(form.foundAt).toISOString(),
        photoId,
      })
      onCreated?.()
      onClose()
      return { message: 'Report saved.' }
    } catch (error) {
      setReportError(error.message || 'The found report could not be saved. Please try again.')
      return { message: 'The server did not confirm the report. Check the form and My Reports before retrying.', failure: true }
    } finally {
      submitLock.current = false
      setIsSubmitting(false)
    }
  }

  useReportActions({
    form, setForm, categories, dateField: 'foundAt', image, formRef, save,
    busy: isSubmitting || ['reading', 'geocoding'].includes(metadataStatus),
  })

  const handleSubmit = event => {
    event.preventDefault()
    void save()
  }

  return (
    <ModalDialog
      className="found-report-modal"
      backdropClassName="found-report-modal-backdrop"
      title="Report a found item"
      description="Add the original geotagged JPEG photo. Its address and capture time will be filled automatically when available."
      onClose={onClose}
    >
      <form ref={formRef} className="found-report-form" onSubmit={handleSubmit}>
        <section className="found-report-photo" aria-labelledby="found-report-photo-heading">
          <div className="found-report-section-heading">
            <h3 id="found-report-photo-heading">Geotagged item photo</h3>
            <p>Use the original camera JPEG (up to 10 MB). Screenshots and shared copies may lose EXIF metadata.</p>
          </div>

          {image ? (
            <div className="found-report-preview">
              <img src={previewUrl} alt={`Preview of ${image.name}`} />
              <div className="found-report-image-actions">
                <button type="button" onClick={() => cameraInputRef.current?.click()} aria-label="Retake photo">
                  <RotateCcw aria-hidden="true" /> Retake
                </button>
                <button type="button" onClick={() => fileInputRef.current?.click()}>
                  <Upload aria-hidden="true" /> Choose another
                </button>
                <button type="button" onClick={clearImage}>
                  <Trash2 aria-hidden="true" /> Remove image
                </button>
              </div>
            </div>
          ) : (
            <div className="found-report-photo-actions">
              <button type="button" onClick={() => cameraInputRef.current?.click()}>
                <Camera aria-hidden="true" /> Take a photo
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()}>
                <Upload aria-hidden="true" /> Choose image
              </button>
            </div>
          )}

          <input ref={cameraInputRef} className="found-report-file-input" type="file" accept="image/jpeg" capture="environment" aria-label="Take or retake a geotagged JPEG photo" tabIndex={-1} onChange={handleImageChange} />
          <input ref={fileInputRef} className="found-report-file-input" type="file" accept="image/jpeg" aria-label="Choose a geotagged JPEG photo" tabIndex={-1} onChange={handleImageChange} />
          <p className="found-report-help">If your camera does not save GPS metadata, you can enter the address and time manually.</p>
          {imageError && <p className="found-report-error" role="alert">{imageError}</p>}
          {metadataStatus === 'reading' && <p className="found-report-help" role="status">Reading photo metadata…</p>}
          {metadataStatus === 'geocoding' && <p className="found-report-help" role="status">Looking up the photo address…</p>}
          {metadataMessage && <p className={metadataStatus === 'complete' ? 'found-report-gps-success' : 'found-report-error'} role="status">{metadataMessage}</p>}
        </section>

        <div className="found-report-fields">
          <label>
            Item name
            <input className="campus-text-control" name="name" type="text" autoComplete="off" maxLength={100} required value={form.name} onChange={handleFieldChange} />
          </label>
          <label>
            Category
            <select className="campus-text-control" name="category" required value={form.category} onChange={handleFieldChange}>
              <option value="" disabled>Select a category</option>
              {categories.filter((category) => category !== 'All Items').map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </label>
          <label className="found-report-field-full">
            Description
            <textarea className="campus-text-control" name="description" rows="3" maxLength={1000} required value={form.description} onChange={handleFieldChange} />
          </label>
          <label>
            Where was it found?
            <input className="campus-text-control" name="location" type="text" autoComplete="off" maxLength={160} required value={form.location} onChange={handleFieldChange} placeholder="Filled from photo GPS when available" />
          </label>
          <label>
            Date and time found
            <input className="campus-text-control" name="foundAt" type="datetime-local" step="1" required value={form.foundAt} onChange={handleFieldChange} />
          </label>
        </div>

        <p className="found-report-backend-note">
          The original photo is processed to read EXIF first, then re-encoded without embedded GPS metadata before upload. GPS coordinates are sent to the OpenStreetMap-based Photon service to look up the readable address.
        </p>
        {reportError && <p className="found-report-error" role="alert">{reportError}</p>}
        <button className="found-report-submit" type="submit" disabled={!image || isSubmitting || metadataStatus === 'reading' || metadataStatus === 'geocoding'}>
          {isSubmitting ? 'Saving report…' : 'Submit found report'}
        </button>
      </form>
    </ModalDialog>
  )
}

export default FoundReportModal
