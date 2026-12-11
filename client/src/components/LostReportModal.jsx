import { useReportActions } from '../assistant/useReportActions.js'
import { useEffect, useRef, useState } from 'react'
import { Camera, RotateCcw, Trash2, Upload } from 'lucide-react'
import ModalDialog from './ModalDialog.jsx'
import { readPhotoMetadata, reverseGeocode } from '../utils/photoMetadata.js'
import { createMyItemReport, uploadItemPhoto } from '../api/itemReports.js'

const maximumImageSize = 10 * 1024 * 1024
const categories = ['Electronics', 'Bags', 'ID Cards', 'Books', 'Accessories', 'Other']

function LostReportModal({ onClose, onCreated, initialName = '' }) {
  const [image, setImage] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [imageError, setImageError] = useState('')
  const [metadataStatus, setMetadataStatus] = useState('idle')
  const [metadataMessage, setMetadataMessage] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [form, setForm] = useState({
    name: initialName,
    category: '',
    description: '',
    location: '',
    lostAt: '',
  })
  const formRef = useRef(null)
  const submitLock = useRef(false)
  const photoUpload = useRef(null)
  const cameraInputRef = useRef(null)
  const fileInputRef = useRef(null)
  const metadataRequestRef = useRef(0)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleImageChange = async (event) => {
    const [file] = event.target.files ?? []
    event.target.value = ''
    if (!file) return

    if (/\.hei[cf]$/i.test(file.name) || /^image\/hei[cf](?:-sequence)?$/i.test(file.type)) {
      setImageError('HEIC and HEIF are unsupported. Export a JPEG and enter the location and time manually if metadata is missing.')
      return
    }
    if (file.type !== 'image/jpeg' && file.type !== 'image/jpg') {
      setImageError('Choose the original JPEG photo so its geotag metadata can be read.')
      return
    }
    if (file.size === 0 || file.size > maximumImageSize) {
      setImageError('Choose a non-empty image smaller than 10 MB.')
      return
    }

    setPreviewUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl)
      return URL.createObjectURL(file)
    })
    const metadataRequest = ++metadataRequestRef.current
    setImage(file)
    setForm((current) => ({ ...current, location: '', lostAt: '' }))
    setImageError('')
    setMetadataMessage('')
    setMetadataStatus('reading')

    try {
      const metadata = await readPhotoMetadata(file)
      if (metadataRequest !== metadataRequestRef.current) return
      if (!metadata.capturedAt && !metadata.hasGps) {
        setMetadataStatus('missing')
        setMetadataMessage('This photo has no GPS location or capture time in its EXIF metadata. Use the original geotagged camera photo.')
        return
      }

      if (metadata.capturedAt) {
        setForm((current) => ({ ...current, lostAt: metadata.capturedAt }))
      }

      if (metadata.hasGps) {
        setMetadataStatus('geocoding')
        try {
          const address = await reverseGeocode(metadata.latitude, metadata.longitude)
          if (metadataRequest !== metadataRequestRef.current) return
          setForm((current) => ({ ...current, location: address.slice(0, 160) }))
          setMetadataStatus('complete')
          setMetadataMessage(metadata.capturedAt
            ? 'Photo location and capture time were read and filled automatically.'
            : 'Photo location was read and filled automatically. The photo did not contain a capture time.')
        } catch (error) {
          if (metadataRequest !== metadataRequestRef.current) return
          setMetadataStatus('partial')
          setMetadataMessage(error.message)
        }
      } else {
        setMetadataStatus('partial')
        setMetadataMessage('Photo capture time was filled automatically, but this photo has no GPS coordinates.')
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
    setPreviewUrl((currentUrl) => {
      if (currentUrl) URL.revokeObjectURL(currentUrl)
      return ''
    })
    setImageError('')
    setMetadataStatus('idle')
    setMetadataMessage('')
    setForm((current) => ({ ...current, location: '', lostAt: '' }))
  }

  const save = async () => {
    if (!image || submitLock.current) return { message: 'The report is not ready to submit.', failure: true }
    submitLock.current = true
    setIsSubmitting(true)
    setSubmitError('')
    try {
      if (photoUpload.current?.image !== image) {
        photoUpload.current = { image, id: await uploadItemPhoto(image) }
      }
      const photoId = photoUpload.current.id
      await createMyItemReport({
        type: 'LOST',
        name: form.name,
        category: form.category,
        description: form.description,
        location: form.location,
        reportedAt: new Date(form.lostAt).toISOString(),
        photoId,
      })
      onCreated?.()
      onClose()
      return { message: 'Report saved.' }
    } catch (error) {
      setSubmitError(error.message || 'The report could not be saved. Please try again.')
      return { message: 'The server did not confirm the report. Check the form and My Reports before retrying.', failure: true }
    } finally {
      submitLock.current = false
      setIsSubmitting(false)
    }
  }

  const handleFieldChange = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  useReportActions({
    form, setForm, categories, dateField: 'lostAt', image, formRef, save,
    busy: isSubmitting || ['reading', 'geocoding'].includes(metadataStatus),
  })

  const handleSubmit = event => {
    event.preventDefault()
    void save()
  }

  return (
    <ModalDialog
      className="lost-report-modal"
      title="Report a lost item"
      description="Upload the original geotagged photo. We will read its GPS location and capture time automatically."
      onClose={onClose}
    >
      <form ref={formRef} className="lost-report-content" onSubmit={handleSubmit}>
        <section className="lost-report-photo" aria-labelledby="lost-report-photo-heading">
          <div className="lost-report-section-heading">
            <h3 id="lost-report-photo-heading">Geotagged item photo</h3>
            <p>Use the original JPEG photo from your camera (up to 10 MB). Screenshots and photos shared through some apps may lose EXIF data.</p>
          </div>

          {image ? (
            <div className="lost-report-preview">
              <img src={previewUrl} alt={`Preview of ${image.name}`} />
              <div className="lost-report-image-actions">
                <button type="button" onClick={() => cameraInputRef.current?.click()}>
                  <RotateCcw aria-hidden="true" /> Retake photo
                </button>
                <button type="button" onClick={() => fileInputRef.current?.click()}>
                  <Upload aria-hidden="true" /> Choose another
                </button>
                <button type="button" onClick={clearImage}>
                  <Trash2 aria-hidden="true" /> Remove photo
                </button>
              </div>
            </div>
          ) : (
            <div className="lost-report-photo-actions">
              <button type="button" onClick={() => cameraInputRef.current?.click()}>
                <Camera aria-hidden="true" /> Open camera
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()}>
                <Upload aria-hidden="true" /> Choose geotagged photo
              </button>
            </div>
          )}

          <input ref={cameraInputRef} className="lost-report-file-input" type="file" accept="image/jpeg" capture="environment" aria-label="Take a geotagged photo" tabIndex={-1} onChange={handleImageChange} />
          <input ref={fileInputRef} className="lost-report-file-input" type="file" accept="image/jpeg" aria-label="Choose a geotagged JPEG photo" tabIndex={-1} onChange={handleImageChange} />
          {imageError && <p className="lost-report-error" role="alert">{imageError}</p>}
          {metadataStatus === 'reading' && <p className="lost-report-help" role="status">Reading photo metadata…</p>}
          {metadataStatus === 'geocoding' && <p className="lost-report-help" role="status">GPS found. Looking up the readable address…</p>}
          {metadataMessage && (
            <p className={metadataStatus === 'complete' ? 'lost-report-gps-success' : 'lost-report-error'} role="status">
              {metadataMessage}
            </p>
          )}
        </section>

        <div className="lost-report-fields">
          <label>
            Item name
            <input className="campus-text-control" name="name" value={form.name} onChange={handleFieldChange} maxLength={100} required />
          </label>
          <label>
            Category
            <select className="campus-text-control" name="category" value={form.category} onChange={handleFieldChange} required>
              <option value="" disabled>Select a category</option>
              {categories.map((category) => <option value={category} key={category}>{category}</option>)}
            </select>
          </label>
          <label className="lost-report-field-full">
            Description
            <textarea className="campus-text-control" name="description" value={form.description} onChange={handleFieldChange} rows={3} maxLength={1000} required />
          </label>
          <label>
            Location (from photo)
            <input className="campus-text-control" name="location" value={form.location} onChange={handleFieldChange} maxLength={160} required placeholder="Automatically filled from GPS metadata" />
          </label>
          <label>
            Date and time (from photo)
            <input className="campus-text-control" name="lostAt" type="datetime-local" value={form.lostAt} onChange={handleFieldChange} required />
          </label>
        </div>

        <p className="lost-report-note" role="note">
          EXIF data is read before upload. The saved image is re-encoded to remove embedded GPS metadata. GPS coordinates are sent to the OpenStreetMap-based Photon service to look up the readable address. If metadata is missing, enter those fields manually.
        </p>
        {submitError && <p className="lost-report-error" role="alert">{submitError}</p>}
        <div className="lost-report-submit-row">
          <button className="lost-report-submit" type="submit" disabled={!image || isSubmitting || metadataStatus === 'reading' || metadataStatus === 'geocoding'}>
            {isSubmitting ? 'Saving report…' : 'Submit lost report'}
          </button>
        </div>
      </form>
    </ModalDialog>
  )
}

export default LostReportModal
