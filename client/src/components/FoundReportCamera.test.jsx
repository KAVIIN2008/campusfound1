import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import FoundReportCamera from './FoundReportCamera.jsx'

function mockCamera(getUserMedia) {
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
}

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  vi.restoreAllMocks()
})

it('shows a gallery fallback when browser permission is denied', async () => {
  mockCamera(vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')))
  render(<FoundReportCamera onCancel={() => {}} onCapture={() => {}} />)
  expect((await screen.findByRole('alert')).textContent).toMatch(/access was denied/)
  expect(screen.getByRole('button', { name: 'Capture photo' }).disabled).toBe(true)
})

it('stops a camera stream returned after the dialog closes', async () => {
  let grantCamera
  mockCamera(vi.fn(() => new Promise(resolve => { grantCamera = resolve })))
  const stop = vi.fn()
  const { unmount } = render(<FoundReportCamera onCancel={() => {}} onCapture={() => {}} />)
  unmount()
  grantCamera({ getTracks: () => [{ stop }] })
  await waitFor(() => expect(stop).toHaveBeenCalledOnce())
})

it('captures a JPEG from the active preview and stops the stream on close', async () => {
  const stop = vi.fn()
  const stream = { getTracks: () => [{ stop }] }
  mockCamera(vi.fn().mockResolvedValue(stream))
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['photo'])))
  const onCapture = vi.fn()
  const { unmount } = render(<FoundReportCamera onCancel={() => {}} onCapture={onCapture} />)
  const preview = screen.getByLabelText('Live camera preview')
  await waitFor(() => expect(preview.srcObject).toBe(stream))
  Object.defineProperties(preview, { videoWidth: { value: 640 }, videoHeight: { value: 480 } })
  fireEvent.playing(preview)
  fireEvent.click(screen.getByRole('button', { name: 'Capture photo' }))
  expect(onCapture.mock.calls[0][0].type).toBe('image/jpeg')
  unmount()
  expect(stop).toHaveBeenCalledOnce()
})
