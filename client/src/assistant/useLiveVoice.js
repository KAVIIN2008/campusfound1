import { useCallback, useEffect, useRef, useState } from 'react'
import { getCsrfToken, invalidateCsrfToken } from '../auth/authApi.js'
import { parseLiveAction } from './liveActions.js'

function muteAudio(elements, muted) {
  for (const element of elements) element.muted = muted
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
      for (const element of current.audio) element.remove()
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
    muteAudio(connection.current?.audio ?? [], muted)
  }, [muted])

  async function start() {
    if (!session || connection.current) return
    const ctx = { controller: new AbortController(), room: null, timer: null, audio: new Set() }
    const { signal } = ctx.controller
    connection.current = ctx
    setActive(true)
    setStatus('connecting Gaira Live')
    function fail(message) {
      if (connection.current !== ctx) return
      stop()
      setStatus(message)
    }
    ctx.timer = setTimeout(() => {
      fail('Gaira Live timed out while connecting to the voice room.')
    }, 20_000)

    try {
      const [{ Room, RoomEvent, ParticipantKind, Track }, csrf] = await Promise.all([
        import('livekit-client'), getCsrfToken(),
      ])
      if (signal.aborted) return
      const response = await fetch('/api/assistant/live/session', {
        method: 'POST', headers: { 'X-CSRF-Token': csrf }, credentials: 'include', signal,
      })
      invalidateCsrfToken(response.status, csrf)
      if (!response.ok) {
        fail(({ 401: 'Sign in manually before starting Gaira Live.',
          403: 'The API could not verify this page. Open 127.0.0.1:5173 and reload.',
          429: 'Too many voice sessions. Wait a minute and try again.',
          503: 'Gaira Live is disabled or incomplete in server/.env.',
        })[response.status] ?? `Gaira Live session failed (HTTP ${response.status}).`)
        return
      }
      const { data } = await response.json()
      if (signal.aborted) return

      const room = new Room({ audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } })
      ctx.room = room
      let executing = false
      room.registerRpcMethod('campusfind.action', async ({ callerIdentity, payload }) => {
        const caller = room.remoteParticipants.get(callerIdentity)
        const action = parseLiveAction(payload)
        if (signal.aborted || caller?.kind !== ParticipantKind.AGENT || !action) return 'Action unavailable.'
        if (executing) return 'The prior action is still running. Wait before sending another command.'
        executing = true
        try { return await dispatch.current(action, signal) } finally { executing = false }
      })
      let microphoneReady = false
      let agentReady = false
      function ready() {
        if (signal.aborted || !microphoneReady || !agentReady) return
        clearTimeout(ctx.timer)
        ctx.timer = setTimeout(stop, 5 * 60_000)
        setStatus('Gaira Live is listening')
      }
      room.on(RoomEvent.TrackSubscribed, (track, _publication, participant) => {
        if (signal.aborted || track.kind !== Track.Kind.Audio || participant.kind !== ParticipantKind.AGENT) return
        agentReady = true
        ready()
        const element = track.attach()
        element.muted = currentMute.current
        ctx.audio.add(element)
        document.body.appendChild(element)
        void element.play().catch(() => setStatus('Click Enable audio to hear Gaira'))
      })
      room.on(RoomEvent.TrackUnsubscribed, track => {
        for (const element of track.detach()) {
          ctx.audio.delete(element)
          element.remove()
        }
      })
      room.on(RoomEvent.ParticipantDisconnected, participant => {
        if (participant.kind === ParticipantKind.AGENT) fail('Gaira’s voice worker disconnected. Check the worker terminal.')
      })
      room.on(RoomEvent.Disconnected, () => fail('Gaira Live disconnected. Start a new session to retry.'))
      await room.connect(data.url, data.token)
      if (signal.aborted) return
      setStatus('LiveKit room connected. Starting microphone.')
      try {
        const track = await room.localParticipant.setMicrophoneEnabled(true)
        if (!track) throw new Error('Microphone track missing')
      } catch {
        fail('Gaira Live could not publish the microphone. Check browser permissions and your selected input.')
        return
      }
      if (signal.aborted) return
      microphoneReady = true
      clearTimeout(ctx.timer)
      if (!agentReady) {
        setStatus('Microphone on. Waiting for the Gaira worker.')
        ctx.timer = setTimeout(() => fail('Microphone connected, but no agent audio arrived. Check the worker terminal.'), 25_000)
      }
      ready()
    } catch {
      fail('Gaira Live could not connect. Check the API and worker terminals.')
    }
  }

  async function enableAudio() {
    try {
      await connection.current?.room?.startAudio()
      if (connection.current?.audio.size) setStatus('Gaira Live is listening')
    } catch {
      setStatus('Browser blocked Gaira audio')
    }
  }

  return { status, active, start, stop, enableAudio }
}
