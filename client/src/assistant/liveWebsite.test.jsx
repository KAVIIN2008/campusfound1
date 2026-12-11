import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import FoundPage from '../pages/FoundPage.jsx'
import LostPage from '../pages/LostPage.jsx'
import VoiceAssistant from './VoiceAssistant.jsx'
import { parseLiveAction } from './liveActions.js'

let run
vi.mock('./useLiveVoice.js', () => ({
  useLiveVoice: (_session, _muted, execute) => {
    run = execute
    return { status: 'idle', active: true }
  },
}))
vi.mock('../auth/useAuth.js', () => ({
  useAuth: () => ({ user: { id: 'test-user', name: 'Test Student' } }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('uses the website handlers to search, open a result, then start and fill an unsaved report on another page', async () => {
  const wallet = { id: 'wallet', name: 'Black wallet', category: 'Accessories', location: 'Library', description: 'Synthetic test item' }
  const fetch = vi.fn(async path => {
    const url = new URL(path, 'http://127.0.0.1:5173')
    const reports = url.searchParams.get('type') === 'FOUND' && url.searchParams.get('search') === 'wallet' ? [wallet] : []
    return { ok: true, json: async () => ({ data: { reports, pagination: { totalPages: 1 } } }) }
  })
  vi.stubGlobal('fetch', fetch)
  render(
    <MemoryRouter>
      <VoiceAssistant>
        <Routes>
          <Route path="/" element={<main>CampusFind</main>} />
          <Route path="/found" element={<FoundPage />} />
          <Route path="/lost" element={<LostPage />} />
        </Routes>
      </VoiceAssistant>
    </MemoryRouter>,
  )

  const signal = new AbortController().signal
  function invoke(payload) {
    let response
    act(() => { response = run(parseLiveAction(JSON.stringify(payload)), signal) })
    return response
  }

  await expect(invoke({ type: 'search', target: 'found', query: 'wallet' })).resolves.toMatch(/1\. Black wallet/)
  await expect(invoke({ type: 'result', index: 1 })).resolves.toBe('Opening Black wallet.')
  expect(await screen.findByRole('dialog', { name: 'Black wallet' })).toBeTruthy()
  await expect(invoke({ type: 'report', target: 'lost', name: 'Black wallet' })).resolves.toMatch(/draft is open/)
  await expect(invoke({ type: 'fill', field: 'location', value: 'Near the library' })).resolves.toMatch(/location/i)
  expect(screen.getByRole('textbox', { name: 'Item name' }).value).toBe('Black wallet')
  expect(screen.getByRole('textbox', { name: 'Location (from photo)' }).value).toBe('Near the library')
  expect(fetch.mock.calls.every(([, options]) => !options?.method || options.method === 'GET')).toBe(true)
})
