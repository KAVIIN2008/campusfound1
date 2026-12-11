import { useCallback, useEffect, useRef, useState } from 'react'
import { getCsrfToken, invalidateCsrfToken } from '../auth/authApi.js'
import { parseLiveAction } from './liveActions.js'

const captureOptions = { echoCancellation: true, noiseSuppression: true, autoGainControl: false }
const providerErrors = {
  'gemini-auth': 'Gemini authentication failed',
  'gemini-model': 'Gemini rejected the configured model',
  'gemini-quota': 'Gemini quota or rate limit reached',
  'gemini-connection': 'Gemini Live connection failed',
}

export function useLiveVoice(session, muted, execute) {
  const [status, setStatus] = useState('idle')
  const [active, setActive] = useState(false)
  const currentMute = useRef(muted)
  const connection = useRef(null)
  const dispatch = useRef(execute)
  useEffect(() => { dispatch.current = execute }, [execute])

  const stop = useCallback(() => {
    const current = connection.current
    connection.current = null
    if (current) {
      clearTimeout(current.timer)
      current.controller.abort()
      current.microphone?.stop()
      for (const [track, element] of current.audio) {
        track.detach(element)
        element.remove()
      }
      current.audio.clear()
      void current.room?.disconnect().catch(() => {})
    }
    setActive(false)
    setStatus('idle')
  }, [])

  useEffect(() => {
    const hidden = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', hidden)
    return () => {
      document.removeEventListener('visibilitychange', hidden)
      stop()
    }
  }, [session, stop])

  useEffect(() => {
    currentMute.current = muted
    const current = connection.current
    if (!current) return
    for (const element of current.audio.values()) element.muted = muted
    current.refresh()
  }, [muted])

  async function start() {
    if (!session || connection.current) return
    const ctx = { controller: new AbortController(), room: null, timer: null, audio: new Map() }
    const { signal } = ctx.controller
    connection.current = ctx
    setActive(true)
    setStatus('Requesting Gaira Live session')
    let stage = 'session request'
    let microphoneReady = false
    let workerJoined = false
    let geminiAudio = false
    let playback = 'pending'
    let running = false

    function fail(message) {
      if (signal.aborted) return
      stop()
      setStatus(message)
    }

    ctx.refresh = () => {
      if (signal.aborted || !microphoneReady) return
      if (geminiAudio && ctx.audio.size && !running) {
        running = true
        clearTimeout(ctx.timer)
        ctx.timer = setTimeout(stop, 5 * 60_000)
      }
      if (running && currentMute.current) setStatus('Gaira Live is listening. Voice output is muted.')
      else if (playback === 'blocked') setStatus('Click Enable Gaira audio to allow playback')
      else if (running && playback === 'playing') setStatus('Gaira Live is listening')
      else if (geminiAudio) setStatus('Gemini replied. Waiting for browser audio playback.')
      else if (workerJoined) setStatus('Gaira worker joined. Waiting for Gemini audio.')
      else setStatus('Microphone published. Waiting for the Gaira worker.')
    }

    ctx.resume = () => {
      playback = 'playing'
      ctx.refresh()
    }
    ctx.timer = setTimeout(() => fail(`Gaira Live timed out during ${stage}.`), 20_000)

    try {
      const [{ Room, RoomEvent, ParticipantKind, Track, createLocalAudioTrack }, csrf] = await Promise.all([
        import('livekit-client'), getCsrfToken(),
      ])
      if (signal.aborted) return
      const response = await fetch('/api/assistant/live/session', {
        method: 'POST', headers: { 'X-CSRF-Token': csrf }, credentials: 'include', signal,
      })
      invalidateCsrfToken(response.status, csrf)
      if (!response.ok) {
        fail(({ 401: 'Sign in manually before starting Gaira Live.',
          403: 'Gaira Live request refused (HTTP 403). Check sign-in and reload http://127.0.0.1:5173.',
          429: 'Too many voice sessions (HTTP 429). Wait a minute and try again.',
          503: 'Gaira Live unavailable (HTTP 503). Check the API configuration.',
        })[response.status] ?? `Gaira Live session refused (HTTP ${response.status}).`)
        return
      }
      const { data } = await response.json()
      if (signal.aborted) return

      const room = new Room()
      ctx.room = room
      setStatus('Connecting to the LiveKit room')
      stage = 'LiveKit room connection'

      let executing = false
      const requests = new Map()
      room.registerRpcMethod('campusfind.action', async ({ callerIdentity, payload, requestId }) => {
        const caller = room.remoteParticipants.get(callerIdentity)
        const action = parseLiveAction(payload)
        if (signal.aborted || caller?.kind !== ParticipantKind.AGENT || !action) return 'Action unavailable.'
        if (requests.has(requestId)) return requests.get(requestId)
        if (executing) return 'The prior action is still running. Wait before sending another command.'
        executing = true
        const result = Promise.resolve().then(() => signal.aborted ? 'Action unavailable.' : dispatch.current(action, signal))
        requests.set(requestId, result)
        try { return await result } finally { executing = false }
      })
      room.on(RoomEvent.ParticipantConnected, participant => {
        if (participant.kind !== ParticipantKind.AGENT) return
        workerJoined = true
        ctx.refresh()
      })
      room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        if (signal.aborted || topic !== 'campusfind.gaira.status' || participant?.kind !== ParticipantKind.AGENT) return
        const message = new TextDecoder().decode(payload)
        if (Object.hasOwn(providerErrors, message)) {
          fail(`${providerErrors[message]} [${message}]. Built-in commands are available.`)
        } else if (message === 'gemini-audio') {
          geminiAudio = true
          ctx.refresh()
        }
      })
      room.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
        if (signal.aborted || track.kind !== Track.Kind.Audio || participant.kind !== ParticipantKind.AGENT) return
        const element = track.attach()
        element.muted = currentMute.current
        ctx.audio.set(track, element)
        document.body.appendChild(element)
        void element.play().then(() => {
          playback = 'playing'
          ctx.refresh()
        }, () => {
          playback = 'blocked'
          ctx.refresh()
        })
      })
      room.on(RoomEvent.TrackUnsubscribed, track => {
        const element = ctx.audio.get(track)
        if (!element) return
        track.detach(element)
        ctx.audio.delete(track)
        element.remove()
        fail('Gaira’s response track was lost. Start a new conversation.')
      })
      room.on(RoomEvent.ParticipantDisconnected, participant => {
        if (participant.kind === ParticipantKind.AGENT) fail('Gaira’s voice worker disconnected. Check the worker terminal.')
      })
      room.on(RoomEvent.Disconnected, () => fail('Gaira Live disconnected. Start a new session to retry.'))
      await room.connect(data.url, data.token)
      if (signal.aborted) return
      console.info('[Gaira Live] Browser joined room', room.name)
      workerJoined ||= [...room.remoteParticipants.values()].some(participant => participant.kind === ParticipantKind.AGENT)

      setStatus('LiveKit room connected. Starting microphone capture.')
      stage = 'microphone capture'
      const microphone = await createLocalAudioTrack(captureOptions)
      if (signal.aborted) {
        microphone.stop()
        return
      }
      ctx.microphone = microphone
      const settings = microphone.mediaStreamTrack.getSettings()
      console.info('[Gaira Live] Microphone settings', {
        echoCancellation: settings.echoCancellation ?? 'unreported',
        noiseSuppression: settings.noiseSuppression ?? 'unreported',
        autoGainControl: settings.autoGainControl ?? 'unreported',
      })
      setStatus('Microphone captured. Publishing to LiveKit.')
      stage = 'microphone publishing'
      await room.localParticipant.publishTrack(microphone, { source: Track.Source.Microphone })
      if (signal.aborted) return
      microphoneReady = true
      clearTimeout(ctx.timer)
      ctx.timer = setTimeout(() => {
        if (!workerJoined) fail('Microphone published, but no Gaira worker joined. Check for a worker job.')
        else if (!geminiAudio) fail('Gaira worker joined, but no Gemini audio was generated. Check the worker terminal.')
        else fail('Gemini generated audio, but the browser received no response track.')
      }, 30_000)
      ctx.refresh()
    } catch {
      fail(`Gaira Live failed during ${stage}. Check the browser and worker terminals.`)
    }
  }

  async function enableAudio() {
    const current = connection.current
    if (!current?.room) return
    try {
      await Promise.all([current.room.startAudio(), ...[...current.audio.values()].map(element => element.play())])
      current.resume?.()
    } catch {
      if (!current.controller.signal.aborted) setStatus('Browser blocked Gaira audio')
    }
  }

  return { status, active, start, stop, enableAudio }
}
