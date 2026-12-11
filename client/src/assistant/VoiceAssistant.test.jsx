import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import VoiceAssistant from './VoiceAssistant.jsx'

const live = vi.hoisted(() => ({
  status: 'idle', active: false, start: vi.fn(), stop: vi.fn(),
}))
vi.mock('./useLiveVoice.js', () => ({ useLiveVoice: () => live }))
vi.mock('../auth/useAuth.js', () => ({ useAuth: () => ({ user: { id: 'test-user' } }) }))

let engine
const speak = vi.fn()

function transcript(...options) {
  const result = options.map(text => ({ transcript: text }))
  result.isFinal = true
  return { results: [result] }
}

beforeEach(() => {
  vi.stubEnv('VITE_GAIRA_LIVE_ENABLED', 'true')
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn(), getVoices: () => [] })
  vi.stubGlobal('SpeechRecognition', class {
    constructor() { engine = this }
    start() { this.onstart() }
    stop = vi.fn()
    abort = vi.fn()
  })
  render(<MemoryRouter><VoiceAssistant><main>CampusFind</main></VoiceAssistant></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: 'Open Gaira voice assistant' }))
  fireEvent.click(screen.getByRole('checkbox', { name: /^Gaira Live/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Start microphone' }))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it('accepts an alternate wake transcript and starts Live once after recognition releases capture', () => {
  act(() => engine.onresult(transcript('Wake up guy or', 'Wake up Gaira')))
  expect(engine.stop).toHaveBeenCalledOnce()
  expect(engine.abort).not.toHaveBeenCalled()
  expect(live.start).not.toHaveBeenCalled()
  act(() => { engine.onend(); engine.onend() })
  expect(live.start).toHaveBeenCalledOnce()
})

it('shows a missed wake phrase silently without displaying or acting on unrelated speech', () => {
  act(() => { engine.onresult(transcript('Open found items')); engine.onend() })
  expect(screen.getByRole('status').textContent).toMatch(/Wake phrase not recognized/)
  expect(screen.queryByText(/Heard:/)).toBeNull()
  expect(live.start).not.toHaveBeenCalled()
  expect(speak).not.toHaveBeenCalled()
})

it('keeps the spoken acknowledgement playing when a typed command changes pages', () => {
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    constructor(text) { this.text = text }
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Assistant command' }), {
    target: { value: 'Open found items' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Send', exact: true }))
  expect(screen.getByRole('log').textContent).toContain('Opening found items.')
  expect(speak).toHaveBeenCalledOnce()
  expect(window.speechSynthesis.cancel).not.toHaveBeenCalled()
})
