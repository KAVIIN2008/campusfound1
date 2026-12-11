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
  engine = undefined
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
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

it('starts Live directly by click without using browser speech recognition', () => {
  fireEvent.click(screen.getByRole('checkbox', { name: /^Gaira Live/ }))
  expect(live.start).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Start microphone' }))
  expect(live.start).toHaveBeenCalledOnce()
  expect(engine).toBeUndefined()
})

it('accepts a built-in spoken command directly after clicking the microphone', () => {
  fireEvent.click(screen.getByRole('button', { name: 'Start microphone' }))
  act(() => engine.onresult(transcript('Open found items')))
  expect(screen.getByRole('log').textContent).toContain('Opening found items.')
  expect(live.start).not.toHaveBeenCalled()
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
