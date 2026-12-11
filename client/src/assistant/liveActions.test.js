import { describe, expect, it } from 'vitest'
import { parseLiveAction } from './liveActions.js'
import { runLiveAction } from './runLiveAction.js'

describe('Live voice actions', () => {
  it('allows only named CampusFind pages and bounded inputs', () => {
    expect(parseLiveAction('{"type":"navigate","target":"my reports"}')).toEqual({ type: 'navigate', target: 'my reports' })
    for (const action of [
      { type: 'navigate', target: 'sign in' },
      { type: 'navigate', target: 'https://example.com' },
      { type: 'submitReport' }, { type: 'confirmed' }, { type: 'delete' },
      { type: 'fill', field: 'proof', value: 'private data' },
      { type: 'result', index: 0 }, { type: 'search', target: 'lost', query: 'a'.repeat(101) },
    ]) expect(parseLiveAction(JSON.stringify(action))).toBeNull()
  })

  it('routes search and draft edits through active website handlers', async () => {
    const current = { current: { user: 'test-session', path: '/lost' } }
    const scopes = { current: new Map([
      ['/lost', action => ({ message: action.type === 'search' ? 'Searching' : '1. Wallet' })],
      ['form', action => ({ message: `Updated ${action.field}` })],
    ]) }
    const signal = new AbortController().signal
    await expect(runLiveAction({ type: 'search', target: 'lost', query: 'wallet' }, signal, current, scopes)).resolves.toBe('1. Wallet')
    await expect(runLiveAction({ type: 'fill', field: 'location', value: 'library' }, signal, current, scopes)).resolves.toBe('Updated location')
    current.current.user = null
    await expect(runLiveAction({ type: 'review' }, signal, current, scopes)).resolves.toMatch(/Sign in manually/)
  })
})
