import { useEffect, useRef, useState } from 'react'

export default function FoundReportCamera({ onCapture, onCancel }) {
  const videoRef = useRef(null)
  const [facingMode, setFacingMode] = useState('environment')
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const capturePending = useRef(false)

  useEffect(() => {
    const video = videoRef.current
    let active = true
    let stream

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 } },
          audio: false,
        })
        if (!active) {
          stream.getTracks().forEach(track => track.stop())
          return
        }
        video.srcObject = stream
        await video.play()
      } catch (cause) {
        if (!active) return
        stream?.getTracks().forEach(track => track.stop())
        setReady(false)
        setError(cause.name === 'NotAllowedError'
          ? 'Camera access was denied. Allow access in your browser settings or choose an image.'
          : 'The camera is unavailable or in use. Choose an image or try again.')
      }
    }

    if (navigator.mediaDevices?.getUserMedia) void start()
    return () => {
      active = false
      stream?.getTracks().forEach(track => track.stop())
      video.srcObject = null
    }
  }, [facingMode])

  function capture() {
    const video = videoRef.current
    if (!video.videoWidth || !video.videoHeight || capturePending.current) return
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) {
      setError('The photo could not be captured. Choose an image or try again.')
      return
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const stream = video.srcObject
    capturePending.current = true
    canvas.toBlob(blob => {
      capturePending.current = false
      if (video.srcObject !== stream) return
      if (blob) onCapture(new File([blob], 'found-item.jpg', { type: 'image/jpeg' }))
      else setError('The photo could not be captured. Choose an image or try again.')
    }, 'image/jpeg', 0.9)
  }

  const supported = Boolean(navigator.mediaDevices?.getUserMedia)

  return (
    <div className="found-report-preview">
      <video ref={videoRef} muted playsInline aria-label="Live camera preview" onPlaying={() => setReady(true)} />
      {!supported && <p role="alert">Camera access requires HTTPS or localhost and a supported browser. Choose an image instead.</p>}
      {error && <p role="alert">{error}</p>}
      <div className="found-report-image-actions">
        <button type="button" disabled={!ready} onClick={capture}>Capture photo</button>
        <button type="button" disabled={!ready} onClick={() => {
          setReady(false)
          setError('')
          setFacingMode(current => current === 'environment' ? 'user' : 'environment')
        }}>Switch camera</button>
        <button type="button" onClick={onCancel}>Close camera</button>
      </div>
    </div>
  )
}
