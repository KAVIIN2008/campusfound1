import { useEffect, useRef, useState } from 'react'
import { Camera, RotateCcw, Trash2, Upload } from 'lucide-react'
import FoundReportCamera from './FoundReportCamera.jsx'
import ModalDialog from './ModalDialog.jsx'
import { analyzeItemPhoto, createMyItemReport, uploadItemPhoto } from '../api/itemReports.js'
import { readPhotoMetadata, reverseGeocode } from '../utils/photoMetadata.js'

const maximumImageSize = 10 * 1024 * 1024

function FoundReportModal({ categories, onClose, onCreated }) {
  const [image, setImage] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [imageError, setImageError] = useState('')
  const [metadataStatus, setMetadataStatus] = useState('idle')
  const [metadataMessage, setMetadataMessage] = useState('')
  const [reportError, setReportError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [form, setForm] = useState({
    name: '',
    category: '',
    description: '',
    location: '',
    foundAt: '',
  })
  const [cameraOpen, setCameraOpen] = useState(false)
  const [analysisPending, setAnalysisPending] = useState(false)
  const [analysisMessage, setAnalysisMessage] = useState('')
  const analysisRequest = useRef(null)
  const visionFields = useRef(new Set())
  const [confirmed, setConfirmed] = useState(false)
  const submissionPending = useRef(false)
  const editedFields = useRef(new Set())
  const fileInputRef = useRef(null)
  const metadataRequestRef = useRef(0)

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  useEffect(() => () => analysisRequest.current?.abort(), [])

  const resetAnalysis = () => {
    analysisRequest.current?.abort()
    analysisRequest.current = null
    setAnalysisPending(false)
    setAnalysisMessage('')
    for (const field of visionFields.current) applySuggestion(field, '')
    visionFields.current.clear()
  }

  const analyze = async () => {
    if (!image || analysisRequest.current) return
    const request = new AbortController()
    analysisRequest.current = request
    setAnalysisPending(true)
    setAnalysisMessage('')
    setConfirmed(false)
    try {
      const details = await analyzeItemPhoto(image, request.signal)
      if (request.signal.aborted) return
      const applyVisionField = (field, value) => {
        if (!value || editedFields.current.has(field)) return
        visionFields.current.add(field)
        applySuggestion(field, value)
      }
      applyVisionField('name', details.name)
      if (categories.includes(details.category)) applyVisionField('category', details.category)
      const description = [
        details.description,
        details.color && 'Color: ' + details.color,
        details.brand && 'Visible brand: ' + details.brand,
      ].filter(Boolean).join('\n')
      applyVisionField('description', description)
      setAnalysisMessage('Review the suggestions and correct any details that are inaccurate.')
    } catch (error) {
      if (!request.signal.aborted) setAnalysisMessage(error.message || 'Enter the item details manually.')
    } finally {
      if (analysisRequest.current === request) {
        analysisRequest.current = null
        setAnalysisPending(false)
      }
    }
  }

  const applySuggestion = (name, value) => {
    if (editedFields.current.has(name)) return
    setConfirmed(false)
    setForm(current => ({ ...current, [name]: value }))
  }

  const localTime = () => {
    const now = new Date()
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 19)
  }

  const handleImageChange = (event) => {
    const [file] = event.target.files ?? []
    event.target.value = ''
    if (file) void selectImage(file)
  }

  const selectImage = async (file, captured = false) => {
    if (/\.hei[cf]$/i.test(file.name) || /^image\/hei[cf](?:-sequence)?$/i.test(file.type)) {
      setImageError('HEIC and HEIF are unsupported. Export a JPEG and enter the location and time manually if metadata is missing.')
      return
    }
    if (!['image/jpeg', 'image/jpg'].includes(file.type) || file.size === 0 || file.size > maximumImageSize) {
      setImageError('Choose an original JPEG photo smaller than 10 MB.')
      return
    }

    resetAnalysis()
    setCameraOpen(false)
    setConfirmed(false)
    setPreviewUrl(URL.createObjectURL(file))
    const metadataRequest = ++metadataRequestRef.current
    setImage(file)
    setImageError('')
    setReportError('')
    setMetadataMessage('')
    setMetadataStatus('reading')
    applySuggestion('location', '')
    applySuggestion('foundAt', localTime())

    if (captured) {
      setMetadataStatus('idle')
      setMetadataMessage('Device time was suggested. Edit it to match when the item was found.')
      return
    }

    try {
      const metadata = await readPhotoMetadata(file)
      if (metadataRequest !== metadataRequestRef.current) return
      if (metadata.capturedAt) {
        applySuggestion('foundAt', metadata.capturedAt)
      }
      if (metadata.hasGps) {
        setMetadataStatus('geocoding')
        const address = await reverseGeocode(metadata.latitude, metadata.longitude, { approximate: true })
        if (metadataRequest !== metadataRequestRef.current) return
        applySuggestion('location', address.slice(0, 160))
        setMetadataStatus('complete')
        setMetadataMessage(metadata.capturedAt
          ? 'Photo address and capture time were filled automatically.'
          : 'Photo address was filled. Review the suggested device time.')
      } else if (metadata.capturedAt) {
        setMetadataStatus('partial')
        setMetadataMessage('Photo time was filled, but GPS data is missing. Enter the found location manually.')
      } else {
        setMetadataStatus('missing')
        setMetadataMessage('Review the suggested device time and enter the found location.')
      }
    } catch (error) {
      if (metadataRequest !== metadataRequestRef.current) return
      setMetadataStatus('missing')
      setMetadataMessage(error.message + ' Review the suggested device time.')
    }
  }

  const clearImage = () => {
    resetAnalysis()
    metadataRequestRef.current += 1
    setImage(null)
    setPreviewUrl('')
    setConfirmed(false)
    setImageError('')
    setMetadataStatus('idle')
    setMetadataMessage('')
  }

  const handleFieldChange = (event) => {
    const { name, value } = event.target
    editedFields.current.add(name)
    setConfirmed(false)
    setForm((current) => ({ ...current, [name]: value }))
  }

  const suggestLocation = () => {
    if (!navigator.geolocation) {
      setMetadataMessage('Device location is unavailable. Enter a campus landmark manually.')
      return
    }
    const request = ++metadataRequestRef.current
    setConfirmed(false)
    setMetadataStatus('geocoding')
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      if (request !== metadataRequestRef.current) return
      try {
        if (coords.accuracy > 150) throw new Error('Device location is too imprecise.')
        const location = await reverseGeocode(coords.latitude, coords.longitude, { approximate: true })
        if (request !== metadataRequestRef.current) return
        applySuggestion('location', location.slice(0, 160))
        setMetadataStatus('complete')
        setMetadataMessage('Review the location and use a campus building or landmark if possible.')
      } catch {
        if (request !== metadataRequestRef.current) return
        setMetadataStatus('missing')
        setMetadataMessage('A nearby place could not be found. Enter a campus landmark manually.')
      }
    }, () => {
      if (request !== metadataRequestRef.current) return
      setMetadataStatus('missing')
      setMetadataMessage('Device location was denied or unavailable. Enter a campus landmark manually.')
    }, { timeout: 8000, maximumAge: 0 })
  }

  const metadataPending = metadataStatus === 'reading' || metadataStatus === 'geocoding'
  const validForm = form.name.trim().length >= 2 && form.category && form.description.trim().length >= 3
    && form.location.trim().length >= 2 && Number.isFinite(new Date(form.foundAt).getTime())
  const canSubmit = image && confirmed && validForm && !isSubmitting && !metadataPending && !cameraOpen && !analysisPending

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!canSubmit || submissionPending.current) return
    submissionPending.current = true
    setIsSubmitting(true)
    setReportError('')
    try {
      const photoId = await uploadItemPhoto(image)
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
    } catch (error) {
      setReportError(error.message || 'The found report could not be saved. Please try again.')
    } finally {
      submissionPending.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <ModalDialog
      className="found-report-modal"
      backdropClassName="found-report-modal-backdrop"
      title="Report a found item"
      description="Take or choose a JPEG photo, then review the details before submitting."
      onClose={onClose}
    >
      <form className="found-report-form" onSubmit={handleSubmit}>
        <section className="found-report-photo" aria-labelledby="found-report-photo-heading">
          <div className="found-report-section-heading">
            <h3 id="found-report-photo-heading">Item photo</h3>
            <p>Choose a JPEG up to 10 MB or take a photo.</p>
          </div>

          {cameraOpen ? (
            <FoundReportCamera onCancel={() => setCameraOpen(false)} onCapture={file => void selectImage(file, true)} />
          ) : image ? (
            <div className="found-report-preview">
              <img src={previewUrl} alt={`Preview of ${image.name}`} />
              <div className="found-report-image-actions">
                <button type="button" onClick={() => setCameraOpen(true)} aria-label="Retake photo">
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
              <button type="button" onClick={() => setCameraOpen(true)}>
                <Camera aria-hidden="true" /> Take a photo
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()}>
                <Upload aria-hidden="true" /> Choose image
              </button>
            </div>
          )}

          <input ref={fileInputRef} className="found-report-file-input" type="file" accept="image/jpeg" aria-label="Choose a geotagged JPEG photo" tabIndex={-1} onChange={handleImageChange} />
          <p className="found-report-help">Review the suggested time and enter the location manually or use the device location.</p>
          {imageError && <p className="found-report-error" role="alert">{imageError}</p>}
          {metadataStatus === 'reading' && <p className="found-report-help" role="status">Reading photo metadata…</p>}
          {metadataStatus === 'geocoding' && <p className="found-report-help" role="status">Looking up the photo address…</p>}
          {metadataMessage && <p className={metadataStatus === 'complete' ? 'found-report-gps-success' : 'found-report-error'} role="status">{metadataMessage}</p>}
        </section>

        {image && !cameraOpen && (
          <div>
            <p className="found-report-help">Choose Analyze with OpenAI to send this photo to OpenAI for suggestions. You can enter details yourself instead.</p>
            <button type="button" onClick={analyze} disabled={analysisPending || isSubmitting}>
              {analysisPending ? 'Analyzing photo…' : 'Analyze with OpenAI'}
            </button>
            {analysisMessage && <p role="status">{analysisMessage}</p>}
          </div>
        )}

        <div className="found-report-fields">
          <label>
            Item name
            <input className="campus-text-control" name="name" type="text" minLength={2} autoComplete="off" maxLength={100} required value={form.name} onChange={handleFieldChange} />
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
            <textarea className="campus-text-control" name="description" minLength={3} rows="3" maxLength={1000} required value={form.description} onChange={handleFieldChange} />
          </label>
          <label>
            Where was it found?
            <input className="campus-text-control" name="location" type="text" minLength={2} autoComplete="off" maxLength={160} required value={form.location} onChange={handleFieldChange} placeholder="Campus building or landmark" />
            <button type="button" disabled={metadataPending} onClick={suggestLocation}>Use device location</button>
          </label>
          <label>
            Date and time found
            <input className="campus-text-control" name="foundAt" type="datetime-local" step="1" required value={form.foundAt} onChange={handleFieldChange} />
          </label>
        </div>

        <p className="found-report-backend-note">
          The original photo is processed to read EXIF first, then re-encoded without embedded GPS metadata before upload. Approximate photo or device coordinates are sent to the OpenStreetMap-based Photon service to look up a readable place.
        </p>
        <label>
          <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
          I reviewed the photo and report details.
        </label>
        {reportError && <p className="found-report-error" role="alert">{reportError}</p>}
        <button className="found-report-submit" type="submit" disabled={!canSubmit}>
          {isSubmitting ? 'Saving report…' : 'Submit found report'}
        </button>
      </form>
    </ModalDialog>
  )
}

export default FoundReportModal
