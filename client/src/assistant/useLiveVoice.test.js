import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLiveVoice } from './useLiveVoice.js'

const fixtures = vi.hoisted(() => ({
  events: new Map(),
  microphone: { stop: vi.fn(), mediaStreamTrack: { getSettings: () => ({ noiseSuppression: true }) } },
  createTrack: vi.fn(),
  publishTrack: vi.fn(),
  disconnect: vi.fn(),
  rpc: vi.fn(),
  startAudio: vi.fn(),
}))
vi.mock('../auth/authApi.js', () => ({
  getCsrfToken: async () => 'test-csrf',
  invalidateCsrfToken: vi.fn(),
}))
vi.mock('livekit-client', () => ({
  Room: class {
    name = 'gaira-test'
    localParticipant = { publishTrack: fixtures.publishTrack }
    remoteParticipants = new Map([['agent', { kind: 'agent' }]])
    on(event, callback) { fixtures.events.set(event, callback) }
    registerRpcMethod = fixtures.rpc
    startAudio = fixtures.startAudio
    disconnect = fixtures.disconnect
    async connect() {}
  },
  RoomEvent: {
    ParticipantConnected: 'participant', DataReceived: 'data',
    TrackSubscribed: 'subscribed', TrackUnsubscribed: 'unsubscribed',
    ParticipantDisconnected: 'participantDisconnected', Disconnected: 'disconnected',
  },
  ParticipantKind: { AGENT: 'agent' },
  Track: { Kind: { Audio: 'audio' }, Source: { Microphone: 'microphone' } },
  createLocalAudioTrack: fixtures.createTrack,
}))

const agent = { kind: 'agent' }
function workerStatus(value) {
  fixtures.events.get('data')(new TextEncoder().encode(value), agent, undefined, 'campusfind.gaira.status')
}

beforeEach(() => {
  fixtures.createTrack.mockResolvedValue(fixtures.microphone)
  fixtures.disconnect.mockResolvedValue()
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, json: async () => ({ data: { url: 'wss://example.test', token: 'synthetic' } }),
  })))
})

afterEach(() => {
  cleanup()
  fixtures.events.clear()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('keeps waiting until Gemini generates audio and playback is enabled, then executes a repeated RPC ID once', async () => {
  const execute = vi.fn(async () => 'Opened the draft')
  const { result } = renderHook(() => useLiveVoice('user', false, execute))
  await act(() => result.current.start())
  expect(result.current.status).toMatch(/Waiting for Gemini audio/)
  expect(fixtures.createTrack).toHaveBeenCalledWith({
    echoCancellation: true, noiseSuppression: true, autoGainControl: false,
  })
  expect(fixtures.publishTrack).toHaveBeenCalledWith(fixtures.microphone, { source: 'microphone' })

  const element = document.createElement('audio')
  element.play = vi.fn().mockRejectedValueOnce(new DOMException('Autoplay blocked', 'NotAllowedError'))
    .mockResolvedValueOnce(undefined)
  const track = { kind: 'audio', attach: () => element, detach: vi.fn() }
  await act(async () => {
    fixtures.events.get('subscribed')(track, null, agent)
    workerStatus('gemini-audio')
  })
  expect(result.current.status).toMatch(/Enable Gaira audio/)
  await act(() => result.current.enableAudio())
  expect(result.current.status).toBe('Gaira Live is listening')

  const onAction = fixtures.rpc.mock.calls[0][1]
  const request = { callerIdentity: 'agent', payload: '{"type":"report","target":"lost","name":"Wallet"}', requestId: 'same-id' }
  await expect(onAction(request)).resolves.toBe('Opened the draft')
  await expect(onAction(request)).resolves.toBe('Opened the draft')
  expect(execute).toHaveBeenCalledOnce()

  act(() => result.current.stop())
  expect(track.detach).toHaveBeenCalledWith(element)
  expect(fixtures.microphone.stop).toHaveBeenCalledOnce()
})

it('ends the session and releases capture on a Gemini quota error', async () => {
  const { result } = renderHook(() => useLiveVoice('user', false, vi.fn()))
  await act(() => result.current.start())
  act(() => workerStatus('gemini-quota'))
  expect(result.current.active).toBe(false)
  expect(result.current.status).toMatch(/\[gemini-quota\]/)
  expect(fixtures.microphone.stop).toHaveBeenCalledOnce()
})

it('stops a microphone that resolves after the session was cancelled', async () => {
  let resumeCapture
  fixtures.createTrack.mockImplementationOnce(() => new Promise(resolve => { resumeCapture = resolve }))
  const { result } = renderHook(() => useLiveVoice('user', false, vi.fn()))
  let starting
  await act(async () => {
    starting = result.current.start()
    await vi.waitFor(() => expect(resumeCapture).toBeTypeOf('function'))
  })
  act(() => result.current.stop())
  await act(async () => { resumeCapture(fixtures.microphone); await starting })
  expect(fixtures.microphone.stop).toHaveBeenCalledOnce()
  expect(fixtures.publishTrack).not.toHaveBeenCalled()
})
